import type { WebSocket } from "ws";
import * as Y from "yjs";
import { redisPub, redisSub } from "./redis";
import { DocumentSnapshot } from "./db";
import { Debouncer } from "./debouncer";
import crypto from "crypto";

// Extend standard WebSocket to hold our Session ID for Rate Limiting
export interface SyncSocket extends WebSocket {
  sessionId?: string;
}

const localActiveRooms = new Map<string, Set<SyncSocket>>();
const localDocs = new Map<string, Y.Doc>();
const localRateBuckets = new Map<string, number>();
const writeDebouncer = new Debouncer(2500);

function isRedisPubReady(): boolean {
  return redisPub.status === "ready";
}

function isRedisSubReady(): boolean {
  return redisSub.status === "ready";
}

// Re-subscribe all active rooms if Redis reconnects after an outage
redisSub.on("ready", () => {
  for (const roomId of localActiveRooms.keys()) {
    redisSub.subscribe(`room:${roomId}`).catch((err) => {
      console.error(`[Redis Sub] Re-subscribe failed for ${roomId}:`, err);
    });
  }
});

// Global listener for Pub/Sub
redisSub.on("messageBuffer", (channelBuffer, messageBuffer) => {
  const channel = channelBuffer.toString();

  if (channel.startsWith("room:")) {
    const roomId = channel.split(":")[1];

    const doc = localDocs.get(roomId);
    if (doc) {
      Y.applyUpdate(doc, messageBuffer, "redis");
    }

    const room = localActiveRooms.get(roomId);
    if (room) {
      for (const client of room) {
        if (client.readyState === 1) {
          client.send(messageBuffer);
        }
      }
    }
  }
});

async function flushToDatabase(roomId: string, fallbackState?: Buffer) {
  try {
    let binaryState: Buffer | null = null;

    if (isRedisPubReady()) {
      const cacheKey = `doc_cache:${roomId}`;
      binaryState = await redisPub.getBuffer(cacheKey);
    }

    if (!binaryState) {
      const doc = localDocs.get(roomId);
      if (doc) {
        binaryState = Buffer.from(Y.encodeStateAsUpdate(doc));
      } else if (fallbackState) {
        binaryState = fallbackState;
      }
    }

    if (!binaryState) {
      return;
    }

    await DocumentSnapshot.findOneAndUpdate(
      { documentId: roomId },
      {
        documentId: roomId,
        binaryState,
        lastUpdated: new Date(),
      },
      { upsert: true, new: true }
    );

    console.log(`[Debouncer] Successfully flushed ${roomId} to MongoDB.`);
  } catch (err) {
    console.error(`[Debouncer] MongoDB flush failed for ${roomId}:`, err);
  }
}

export async function registerConnection(roomId: string, socket: SyncSocket) {
  // Generate a unique session ID to track this connection for Rate Limiting
  socket.sessionId = crypto.randomUUID();

  let room = localActiveRooms.get(roomId);
  const isNewRoom = !room;

  if (!room) {
    room = new Set();
    localActiveRooms.set(roomId, room);

    const doc = new Y.Doc();
    localDocs.set(roomId, doc);
  }

  // Register socket immediately so messages arriving during hydration aren't missed
  room.add(socket);

  if (isNewRoom) {
    const channelName = `room:${roomId}`;
    if (isRedisSubReady()) {
      redisSub.subscribe(channelName).catch((err) => {
        console.error(`[Redis Sub] Subscribe failed for ${roomId}:`, err);
      });
    }

    const doc = localDocs.get(roomId);
    if (doc) {
      const cacheKey = `doc_cache:${roomId}`;
      let initialState: Buffer | null = null;

      if (isRedisPubReady()) {
        try {
          initialState = await redisPub.getBuffer(cacheKey);
        } catch (err) {
          console.error(`[Redis Pub] Cache read failed for ${roomId}:`, err);
        }
      }

      if (initialState) {
        Y.applyUpdate(doc, initialState);
      } else {
        const dbSnapshot = await DocumentSnapshot.findOne({ documentId: roomId });
        if (dbSnapshot && dbSnapshot.binaryState) {
          Y.applyUpdate(doc, dbSnapshot.binaryState);
          if (isRedisPubReady()) {
            redisPub.set(cacheKey, dbSnapshot.binaryState).catch(() => {});
          }
        }
      }
    }
  }

  const currentDoc = localDocs.get(roomId);
  if (currentDoc && socket.readyState === 1) {
    const currentState = Y.encodeStateAsUpdate(currentDoc);
    socket.send(currentState);
  }

  console.log(`[RoomManager] Socket ${socket.sessionId} joined ${roomId}.`);
}

export function unregisterConnection(roomId: string, socket: SyncSocket) {
  const room = localActiveRooms.get(roomId);
  if (room) {
    room.delete(socket);
    console.log(`[RoomManager] Socket ${socket.sessionId} left ${roomId}.`);

    if (room.size === 0) {
      const doc = localDocs.get(roomId);
      const snapshot = doc ? Buffer.from(Y.encodeStateAsUpdate(doc)) : undefined;

      localActiveRooms.delete(roomId);
      localDocs.delete(roomId);
      if (isRedisSubReady()) {
        redisSub.unsubscribe(`room:${roomId}`).catch(() => {});
      }

      writeDebouncer.forceFlush(roomId, () => flushToDatabase(roomId, snapshot));
    }
  }
}

/**
 * Validates the socket against a Redis-backed Sliding Window Rate Limiter.
 * Falls back to an in-memory per-second bucket if Redis is unavailable.
 * Max 200 operations per second per session.
 */
async function isRateLimited(sessionId: string): Promise<boolean> {
  const currentSecond = Math.floor(Date.now() / 1000);
  const rateLimitKey = `rate_limit:${sessionId}:${currentSecond}`;

  if (isRedisPubReady()) {
    try {
      const pipeline = redisPub.multi();
      pipeline.incr(rateLimitKey);
      pipeline.expire(rateLimitKey, 2);

      const results = await pipeline.exec();
      if (results && results[0]) {
        const count = results[0][1] as number;
        return count > 200;
      }
    } catch {
      // Fall through to in-memory check on transient Redis error
    }
  }

  const count = (localRateBuckets.get(rateLimitKey) ?? 0) + 1;
  localRateBuckets.set(rateLimitKey, count);
  if (localRateBuckets.size > 1000) {
    for (const key of localRateBuckets.keys()) {
      const keySec = Number(key.split(":").pop());
      if (keySec < currentSecond - 2) {
        localRateBuckets.delete(key);
      }
    }
  }
  return count > 200;
}

export async function broadcastToRoom(
  roomId: string,
  senderSocket: SyncSocket,
  message: Buffer | Uint8Array
) {
  if (!senderSocket.sessionId) return;

  // 1. Check Rate Limit
  const throttled = await isRateLimited(senderSocket.sessionId);
  if (throttled) {
    console.warn(
      `[Security] Socket ${senderSocket.sessionId} exceeded 200 ops/sec! Dropping payload.`
    );
    return;
  }

  const payload = Buffer.isBuffer(message) ? message : Buffer.from(message);

  // 2. Apply local state and schedule debounced MongoDB flush
  const doc = localDocs.get(roomId);
  if (doc) {
    Y.applyUpdate(doc, payload);

    if (isRedisPubReady()) {
      const fullState = Buffer.from(Y.encodeStateAsUpdate(doc));
      redisPub.set(`doc_cache:${roomId}`, fullState).catch(() => {});
    }

    writeDebouncer.registerActivity(roomId, () => flushToDatabase(roomId));
  }

  // 3. Fan out via Redis Pub/Sub when available; otherwise broadcast locally
  if (isRedisPubReady() && isRedisSubReady()) {
    redisPub.publish(`room:${roomId}`, payload).catch(() => {});
  } else {
    const room = localActiveRooms.get(roomId);
    if (room) {
      for (const client of room) {
        if (client !== senderSocket && client.readyState === 1) {
          client.send(payload);
        }
      }
    }
  }
}
