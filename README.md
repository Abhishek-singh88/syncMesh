# SyncMesh

SyncMesh is a real-time collaborative text workspace built on Conflict-free Replicated Data Types (CRDTs). Clients exchange binary Yjs state updates over stateful WebSockets, fan updates out across nodes via Redis Pub/Sub, and persist document snapshots to MongoDB using a sliding-window debouncer.

---

## Architecture

```text
+-------------------+        Binary Yjs (Uint8Array)        +------------------------+
|  Next.js Client   | <===================================> | Fastify WebSocket Node |
|  (Y.Doc / Y.Text) |         ws://.../workspace/:id        |    (server/index.ts)   |
+-------------------+                                       +-----------+------------+
                                                                        |
                                        +-------------------------------+-------------------------------+
                                        |                                                               |
                                        v                                                               v
                        +-------------------------------+                               +-------------------------------+
                        |             Redis             |                               |            MongoDB            |
                        |  - Pub/Sub: room:<id>         |                               |  - Collection:                |
                        |  - Hot state: doc_cache:<id>  |                               |    DocumentSnapshot           |
                        |  - Rate limit: 200 ops/sec    |                               |  - Flushed via 2500ms         |
                        +-------------------------------+                               |    sliding-window debouncer   |
                                                                                        +-------------------------------+
```

### Key Components

| Layer | File | Responsibility |
| --- | --- | --- |
| Landing & CRDT Demo | `app/page.tsx`, `components/CrdtSandbox.tsx` | Workspace launcher, custom room join, and an interactive in-browser dual-peer Yjs partition/merge simulator. |
| Workspace Workbench | `app/workspace/[id]/page.tsx`, `components/Editor.tsx` | Real-time `Y.Text` editor with prefix/suffix diffing, cursor preservation across remote deltas, live telemetry (line/col, words, chars, CRDT byte size), export, and capped exponential-backoff reconnects. |
| WebSocket Server | `server/index.ts` | Fastify server exposing `GET /` (healthcheck) and `GET /workspace/:documentId` (WebSocket upgrade). |
| Room & Sync Engine | `server/roomManager.ts` | Manages local room membership, hydrates new rooms from Redis (`doc_cache:<id>`) or MongoDB fallback, broadcasts binary updates via Redis Pub/Sub (`room:<id>`), and enforces per-session rate limiting. |
| Debounced Persistence | `server/debouncer.ts`, `server/db.ts` | Resets a `2500ms` timer on document activity and flushes `binaryState` to MongoDB on idle or immediately when the last client disconnects. |
| Redis Clients | `server/redis.ts` | Separate `ioredis` connections for publishing/commands (`redisPub`) and channel subscriptions (`redisSub`). |

---

## Tech Stack

- **Frontend:** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4, Yjs, Lucide React
- **Backend:** Fastify 4, `@fastify/websocket`, `ws`, Yjs
- **Infrastructure:** Redis (`ioredis`), MongoDB (`mongoose`)
- **Testing:** Artillery (`load-test.yml`)

---

## Prerequisites

- Node.js 20+
- Redis instance (local or managed)
- MongoDB instance (local or MongoDB Atlas)

---

## Environment Variables

Create a `.env` file in the project root:

```env
# WebSocket URL used by the Next.js browser client
# Local backend: ws://localhost:3001
# Deployed TLS backend (e.g. Render): wss://your-service.onrender.com
NEXT_PUBLIC_WS_URL=ws://localhost:3001

# Backend connections
REDIS_URL=redis://127.0.0.1:6379
MONGO_URI=mongodb://127.0.0.1:27017/syncmesh

# Optional Fastify WebSocket server port (defaults to 3001)
PORT=3001
```

Note: Next.js inlines `NEXT_PUBLIC_*` variables at startup/build time. Restart `npm run dev` (or rebuild) after changing `NEXT_PUBLIC_WS_URL`.

---

## Getting Started

1. **Install dependencies:**

   ```bash
   npm install
   ```

2. **Start the WebSocket backend server (Terminal 1):**

   ```bash
   npm run server
   ```

   This runs `tsx server/index.ts` and listens on `ws://localhost:3001` (or `PORT`).

3. **Start the Next.js frontend (Terminal 2):**

   ```bash
   npm run dev
   ```

   Open `http://localhost:3000` in your browser.

4. **Test real-time sync:**

   Create a workspace (or enter a custom room ID) and open the same `/workspace/<id>` URL in two browser tabs or devices.

---

## Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Starts the Next.js development server on port `3000`. |
| `npm run server` | Starts the Fastify WebSocket orchestration server on port `3001`. |
| `npm run build` | Builds the Next.js production bundle. |
| `npm run start` | Runs the compiled Next.js production server. |
| `npm run lint` | Runs ESLint across the repository. |
| `npm run test:load` | Runs the Artillery WebSocket load test (`load-test.yml`). |

---

## Rate Limiting and Persistence Details

- **Per-Session Rate Limiting:** Each WebSocket connection is assigned a UUID `sessionId`. Incoming updates increment `rate_limit:<sessionId>:<epochSecond>` via an atomic Redis pipeline (`INCR` + `EXPIRE` 2s). Payloads exceeding `200` operations per second are dropped.
- **Hot Cache & Cold Hydration:** When a room is first opened on a server node, `roomManager.ts` checks `doc_cache:<roomId>` in Redis and falls back to the `DocumentSnapshot` collection in MongoDB if the cache is empty.
- **Sliding-Window Debouncer:** Active edits reset a `2500ms` timer per document. MongoDB writes occur only after edits settle or immediately via `forceFlush` when the final socket leaves a room.

---

## Load Testing

An Artillery configuration is included in `load-test.yml` targeting `ws://localhost:3001/workspace/load-test`:

- **Warm-up phase:** 30s at 5 virtual users/sec
- **Stress phase:** 60s at 20 virtual users/sec
- **Per-user flow:** 50 WebSocket payloads at 100ms intervals (`10 ops/sec` per user)

Run with the backend server active:

```bash
npm run test:load
```

---

## Deployment Notes

- **Frontend (e.g., Vercel):** Set `NEXT_PUBLIC_WS_URL` to your deployed backend WebSocket URL using `wss://` (for example, `wss://your-service.onrender.com`).
- **Backend (e.g., Render):** Run `npm run server` as the start command with `REDIS_URL`, `MONGO_URI`, and `PORT` configured. On free-tier instances that spin down after inactivity, cold starts can take up to 30 seconds; the workspace UI buffers local Yjs edits offline and retries with exponential backoff (`2s`, `4s`, `8s`, `16s`) before pausing for manual reconnect.
