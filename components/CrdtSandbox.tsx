"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import * as Y from "yjs";
import { RotateCcw, Unplug, Link2 } from "lucide-react";

const INITIAL_TEXT = `// syncmesh.room.config
transport: binary-ws
pubsub: redis-cluster
flush_window_ms: 2500
rate_limit: 200 ops/sec`;

function applyTextDiff(yText: Y.Text, nextValue: string, origin: string) {
  const prevValue = yText.toString();
  if (prevValue === nextValue) return;

  let start = 0;
  const minLen = Math.min(prevValue.length, nextValue.length);
  while (start < minLen && prevValue[start] === nextValue[start]) {
    start++;
  }

  let prevEnd = prevValue.length;
  let nextEnd = nextValue.length;
  while (
    prevEnd > start &&
    nextEnd > start &&
    prevValue[prevEnd - 1] === nextValue[nextEnd - 1]
  ) {
    prevEnd--;
    nextEnd--;
  }

  const deleteCount = prevEnd - start;
  const insertStr = nextValue.slice(start, nextEnd);

  yText.doc?.transact(() => {
    if (deleteCount > 0) yText.delete(start, deleteCount);
    if (insertStr.length > 0) yText.insert(start, insertStr);
  }, origin);
}

export function CrdtSandbox() {
  const docARef = useRef<Y.Doc | null>(null);
  const docBRef = useRef<Y.Doc | null>(null);
  const pendingToBRef = useRef<Uint8Array[]>([]);
  const pendingToARef = useRef<Uint8Array[]>([]);
  const linkOnlineRef = useRef(true);

  const [textA, setTextA] = useState(INITIAL_TEXT);
  const [textB, setTextB] = useState(INITIAL_TEXT);
  const [linkOnline, setLinkOnline] = useState(true);
  const [queuedBytes, setQueuedBytes] = useState(0);
  const [lastPacketBytes, setLastPacketBytes] = useState<number | null>(null);
  const [totalPackets, setTotalPackets] = useState(0);

  const setupDocs = useCallback(() => {
    docARef.current?.destroy();
    docBRef.current?.destroy();

    const docA = new Y.Doc();
    const docB = new Y.Doc();

    const yA = docA.getText("shared");
    docA.transact(() => {
      yA.insert(0, INITIAL_TEXT);
    }, "init");

    const initialState = Y.encodeStateAsUpdate(docA);
    Y.applyUpdate(docB, initialState, "init");

    docA.on("update", (update: Uint8Array, origin: unknown) => {
      if (origin === "from-b" || origin === "init") return;
      setLastPacketBytes(update.byteLength);
      setTotalPackets((n) => n + 1);

      if (linkOnlineRef.current) {
        Y.applyUpdate(docB, update, "from-a");
      } else {
        pendingToBRef.current.push(update);
        setQueuedBytes((b) => b + update.byteLength);
      }
    });

    docB.on("update", (update: Uint8Array, origin: unknown) => {
      if (origin === "from-a" || origin === "init") return;
      setLastPacketBytes(update.byteLength);
      setTotalPackets((n) => n + 1);

      if (linkOnlineRef.current) {
        Y.applyUpdate(docA, update, "from-b");
      } else {
        pendingToARef.current.push(update);
        setQueuedBytes((b) => b + update.byteLength);
      }
    });

    docA.getText("shared").observe((event) => {
      if (event.transaction.origin === "init") return;
      setTextA(docA.getText("shared").toString());
    });
    docB.getText("shared").observe((event) => {
      if (event.transaction.origin === "init") return;
      setTextB(docB.getText("shared").toString());
    });

    docARef.current = docA;
    docBRef.current = docB;
    pendingToARef.current = [];
    pendingToBRef.current = [];
    linkOnlineRef.current = true;
  }, []);

  useEffect(() => {
    setupDocs();
    return () => {
      docARef.current?.destroy();
      docBRef.current?.destroy();
    };
  }, [setupDocs]);

  const handleReset = () => {
    setupDocs();
    setTextA(INITIAL_TEXT);
    setTextB(INITIAL_TEXT);
    setLinkOnline(true);
    setQueuedBytes(0);
    setLastPacketBytes(null);
    setTotalPackets(0);
  };

  const toggleLink = () => {
    const nextOnline = !linkOnline;
    linkOnlineRef.current = nextOnline;
    setLinkOnline(nextOnline);

    if (nextOnline && docARef.current && docBRef.current) {
      const toB = pendingToBRef.current;
      const toA = pendingToARef.current;
      pendingToBRef.current = [];
      pendingToARef.current = [];

      for (const patch of toB) {
        Y.applyUpdate(docBRef.current, patch, "from-a");
      }
      for (const patch of toA) {
        Y.applyUpdate(docARef.current, patch, "from-b");
      }
      setQueuedBytes(0);
    }
  };

  const handleChangeA = (value: string) => {
    setTextA(value);
    if (!docARef.current) return;
    applyTextDiff(docARef.current.getText("shared"), value, "local-a");
  };

  const handleChangeB = (value: string) => {
    setTextB(value);
    if (!docBRef.current) return;
    applyTextDiff(docBRef.current.getText("shared"), value, "local-b");
  };

  const converged = textA === textB;

  return (
    <div className="rounded-xl border border-zinc-800 bg-[#111114] shadow-2xl shadow-black/60 overflow-hidden">
      {/* Sandbox Top Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-zinc-800/90 bg-[#151519]">
        <div className="flex items-center gap-2.5">
          <span
            className={`h-2 w-2 rounded-full ${
              linkOnline
                ? "bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.65)]"
                : "bg-amber-400"
            }`}
          />
          <span className="text-xs font-mono font-medium text-zinc-200 tracking-tight">
            live-crdt-mesh
          </span>
          <span className="text-[11px] font-mono text-zinc-500">
            {linkOnline ? "synced" : "partitioned"}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleLink}
            className={`cursor-pointer inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-mono transition-colors border ${
              linkOnline
                ? "bg-zinc-900 border-zinc-700/80 text-zinc-300 hover:text-white hover:border-zinc-600"
                : "bg-emerald-500/10 border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/20"
            }`}
          >
            {linkOnline ? (
              <>
                <Unplug className="w-3 h-3" />
                <span>Simulate Partition</span>
              </>
            ) : (
              <>
                <Link2 className="w-3 h-3" />
                <span>Reconnect &amp; Merge</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleReset}
            title="Reset simulator"
            className="cursor-pointer p-1.5 rounded-md border border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-zinc-100 hover:border-zinc-700 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Dual Peer Editors */}
      <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-zinc-800/90">
        <div className="flex flex-col">
          <div className="flex items-center justify-between px-3.5 py-2 border-b border-zinc-800/60 bg-zinc-950/40">
            <span className="text-[11px] font-mono uppercase tracking-wider text-zinc-400">
              Peer A · Node 01
            </span>
            <span className="text-[11px] font-mono text-zinc-500">
              editable
            </span>
          </div>
          <textarea
            value={textA}
            onChange={(e) => handleChangeA(e.target.value)}
            spellCheck={false}
            aria-label="CRDT Peer A editor"
            rows={6}
            className="w-full bg-transparent p-3.5 text-xs leading-relaxed font-mono text-zinc-200 focus:outline-none resize-none selection:bg-emerald-500/25"
          />
        </div>

        <div className="flex flex-col">
          <div className="flex items-center justify-between px-3.5 py-2 border-b border-zinc-800/60 bg-zinc-950/40">
            <span className="text-[11px] font-mono uppercase tracking-wider text-zinc-400">
              Peer B · Node 02
            </span>
            <span className="text-[11px] font-mono text-zinc-500">
              editable
            </span>
          </div>
          <textarea
            value={textB}
            onChange={(e) => handleChangeB(e.target.value)}
            spellCheck={false}
            aria-label="CRDT Peer B editor"
            rows={6}
            className="w-full bg-transparent p-3.5 text-xs leading-relaxed font-mono text-zinc-200 focus:outline-none resize-none selection:bg-emerald-500/25"
          />
        </div>
      </div>

      {/* Wire Telemetry Footer */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-t border-zinc-800/90 bg-zinc-950/70 text-[11px] font-mono text-zinc-400">
        <div className="flex items-center gap-3">
          <span>
            State:{" "}
            <strong
              className={
                converged
                  ? "text-emerald-400 font-medium"
                  : "text-amber-400 font-medium"
              }
            >
              {converged ? "Converged" : "Diverged (Offline)"}
            </strong>
          </span>
          {!linkOnline && queuedBytes > 0 && (
            <span className="text-amber-300">Queued: {queuedBytes} B</span>
          )}
        </div>
        <div className="flex items-center gap-3 text-zinc-500">
          <span>
            Last delta: {lastPacketBytes !== null ? `${lastPacketBytes} B` : "ready"}
          </span>
          <span>Updates: {totalPackets}</span>
        </div>
      </div>
    </div>
  );
}
