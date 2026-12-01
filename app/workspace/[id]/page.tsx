"use client";

import { use, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import * as Y from "yjs";
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  Maximize2,
  Minimize2,
  Plus,
  RefreshCw,
  Share2,
} from "lucide-react";
import { BrandMark } from "../../../components/BrandMark";
import {
  Editor,
  type CursorPosition,
  type EditorStats,
} from "../../../components/Editor";

const WS_URL_BASE = process.env.NEXT_PUBLIC_WS_URL || "ws://localhost:3001";
const MAX_AUTO_RETRIES = 4;

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

export default function WorkspacePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const resolvedParams = use(params);
  const documentId = resolvedParams.id;
  const WS_URL = `${WS_URL_BASE}/workspace/${documentId}`;
  const router = useRouter();

  const [doc] = useState(() => new Y.Doc());
  const [yText] = useState(() => doc.getText("shared-workspace"));

  const [status, setStatus] = useState<
    "connecting" | "connected" | "disconnected"
  >("connecting");
  const [reconnectTick, setReconnectTick] = useState(0);
  const [retryExhausted, setRetryExhausted] = useState(false);
  const retryCountRef = useRef(0);
  const [isLinkCopied, setIsLinkCopied] = useState(false);
  const [isIdCopied, setIsIdCopied] = useState(false);
  const [fontMode, setFontMode] = useState<"mono" | "sans">("mono");
  const [wideLayout, setWideLayout] = useState(false);
  const [stats, setStats] = useState<EditorStats>({
    chars: 0,
    words: 0,
    lines: 1,
  });
  const [cursor, setCursor] = useState<CursorPosition>({ line: 1, col: 1 });
  const [stateBytes, setStateBytes] = useState<number>(
    () => Y.encodeStateAsUpdate(doc).byteLength
  );
  const [lastSyncTime, setLastSyncTime] = useState<string | null>(null);

  useEffect(() => {
    let ws: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let disposed = false;

    ws = new WebSocket(WS_URL);
    ws.binaryType = "arraybuffer";

    ws.onopen = () => {
      if (disposed || !ws) return;
      retryCountRef.current = 0;
      setRetryExhausted(false);
      setStatus("connected");
      const state = Y.encodeStateAsUpdate(doc);
      setStateBytes(state.byteLength);
      ws.send(state);
      setLastSyncTime(new Date().toLocaleTimeString([], { hour12: false }));
    };

    ws.onmessage = (event: MessageEvent) => {
      if (disposed) return;
      const update = new Uint8Array(event.data);
      Y.applyUpdate(doc, update, "websocket");
      setStateBytes(Y.encodeStateAsUpdate(doc).byteLength);
      setLastSyncTime(new Date().toLocaleTimeString([], { hour12: false }));
    };

    ws.onclose = () => {
      if (disposed) return;
      setStatus("disconnected");
      if (retryCountRef.current < MAX_AUTO_RETRIES) {
        const delayMs = 2000 * Math.pow(2, retryCountRef.current);
        retryCountRef.current += 1;
        reconnectTimer = setTimeout(() => {
          if (!disposed) {
            setStatus("connecting");
            setReconnectTick((t) => t + 1);
          }
        }, delayMs);
      } else {
        setRetryExhausted(true);
      }
    };

    ws.onerror = () => {
      if (disposed) return;
      setStatus("disconnected");
    };

    const handleUpdate = (update: Uint8Array, origin: unknown) => {
      setStateBytes(Y.encodeStateAsUpdate(doc).byteLength);
      if (origin !== "websocket" && ws && ws.readyState === WebSocket.OPEN) {
        ws.send(update);
        setLastSyncTime(new Date().toLocaleTimeString([], { hour12: false }));
      }
    };

    doc.on("update", handleUpdate);

    return () => {
      disposed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      doc.off("update", handleUpdate);
      ws?.close();
    };
  }, [doc, WS_URL, reconnectTick]);

  const handleCopyShareLink = () => {
    navigator.clipboard.writeText(window.location.href);
    setIsLinkCopied(true);
    setTimeout(() => setIsLinkCopied(false), 2000);
  };

  const handleCopyRoomId = () => {
    navigator.clipboard.writeText(documentId);
    setIsIdCopied(true);
    setTimeout(() => setIsIdCopied(false), 1800);
  };

  const handleDownload = useCallback(() => {
    const content = yText.toString();
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${documentId}.txt`;
    link.click();
    URL.revokeObjectURL(url);
  }, [yText, documentId]);

  const handleNewWorkspace = () => {
    const newId = crypto.randomUUID().split("-")[0];
    router.push(`/workspace/${newId}`);
  };

  return (
    <div className="flex flex-col h-screen bg-[#09090B] text-zinc-100 font-sans">
      {/* Studio Top Bar */}
      <header className="h-14 shrink-0 flex items-center justify-between px-4 sm:px-6 bg-[#0F0F12] border-b border-zinc-800/90 z-20">
        {/* Left Navigation & Room Identifier */}
        <div className="flex items-center gap-3 min-w-0">
          <Link
            href="/"
            className="flex items-center gap-2.5 text-zinc-100 hover:opacity-85 transition-opacity shrink-0"
          >
            <BrandMark className="w-5 h-5" />
            <span className="text-sm font-semibold tracking-tight hidden sm:inline">
              SyncMesh
            </span>
          </Link>

          <span className="text-zinc-700 hidden sm:inline">/</span>

          <button
            type="button"
            onClick={handleCopyRoomId}
            title="Copy workspace ID"
            className="cursor-pointer group flex items-center gap-2 px-2.5 py-1 rounded-md bg-zinc-900 border border-zinc-800 hover:border-zinc-700 transition-colors min-w-0"
          >
            <span className="text-xs font-mono text-zinc-200 truncate max-w-[130px] sm:max-w-[200px]">
              {documentId}
            </span>
            {isIdCopied ? (
              <Check className="w-3 h-3 text-emerald-400 shrink-0" />
            ) : (
              <Copy className="w-3 h-3 text-zinc-500 group-hover:text-zinc-300 shrink-0" />
            )}
          </button>

          <button
            type="button"
            onClick={handleNewWorkspace}
            title="Create another workspace"
            className="cursor-pointer hidden md:inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800/70 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New</span>
          </button>
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-2 sm:gap-2.5">
          {/* Connection Status */}
          <div
            className="flex items-center gap-2 px-2.5 py-1 rounded-md bg-zinc-900/90 border border-zinc-800"
            title={`WebSocket status: ${status}`}
          >
            <span className="relative flex h-2 w-2">
              {status === "connected" && (
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-60" />
              )}
              <span
                className={`relative inline-flex rounded-full h-2 w-2 ${status === "connected"
                  ? "bg-emerald-500"
                  : status === "connecting"
                    ? "bg-amber-400"
                    : "bg-red-500"
                  }`}
              />
            </span>
            <span className="text-xs font-mono text-zinc-300 capitalize hidden sm:inline">
              {status}
            </span>
          </div>

          {/* Font Toggle */}
          <div className="hidden sm:flex items-center rounded-md border border-zinc-800 bg-zinc-900 p-0.5 text-xs font-mono">
            <button
              type="button"
              onClick={() => setFontMode("mono")}
              className={`cursor-pointer px-2 py-0.5 rounded transition-colors ${fontMode === "mono"
                ? "bg-zinc-800 text-zinc-100"
                : "text-zinc-500 hover:text-zinc-300"
                }`}
            >
              Mono
            </button>
            <button
              type="button"
              onClick={() => setFontMode("sans")}
              className={`cursor-pointer px-2 py-0.5 rounded transition-colors ${fontMode === "sans"
                ? "bg-zinc-800 text-zinc-100"
                : "text-zinc-500 hover:text-zinc-300"
                }`}
            >
              Sans
            </button>
          </div>

          {/* Width Toggle */}
          <button
            type="button"
            onClick={() => setWideLayout((w) => !w)}
            title={wideLayout ? "Switch to focused column" : "Expand editor width"}
            className="cursor-pointer hidden md:inline-flex items-center justify-center p-1.5 rounded-md border border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-zinc-100 hover:border-zinc-700 transition-colors"
          >
            {wideLayout ? (
              <Minimize2 className="w-3.5 h-3.5" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5" />
            )}
          </button>

          {/* Export */}
          <button
            type="button"
            onClick={handleDownload}
            title="Download document (.txt)"
            className="cursor-pointer inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-zinc-800 bg-zinc-900 hover:bg-zinc-800 text-zinc-300 hover:text-zinc-100 text-xs font-medium transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">Export</span>
          </button>

          {/* Copy Invite Link */}
          <button
            type="button"
            onClick={handleCopyShareLink}
            className={`cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors active:scale-[0.98] ${isLinkCopied
              ? "bg-emerald-500/15 border border-emerald-500/40 text-emerald-300"
              : "bg-zinc-100 hover:bg-white text-zinc-950 border border-transparent"
              }`}
          >
            {isLinkCopied ? (
              <Check className="w-3.5 h-3.5" />
            ) : (
              <Share2 className="w-3.5 h-3.5" />
            )}
            <span className="hidden sm:inline">
              {isLinkCopied ? "Copied" : "Share"}
            </span>
          </button>
        </div>
      </header>

      {/* Disconnected Warning Strip */}
      {status === "disconnected" && (
        <div className="shrink-0 bg-amber-500/10 border-b border-amber-500/20 px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs text-amber-200">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span>
              Unable to reach WebSocket server at{" "}
              <code className="font-mono text-amber-100">{WS_URL_BASE}</code>.{" "}
              <strong className="font-semibold text-amber-100">
                The server is deployed on free Render, so it may take up to 30
                seconds to start.
              </strong>
              {retryExhausted
                ? " Auto retry paused, click Reconnect once the server is awake."
                : " Local edits remain buffered in Yjs and will merge on reconnect."}
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              retryCountRef.current = 0;
              setRetryExhausted(false);
              setStatus("connecting");
              setReconnectTick((t) => t + 1);
            }}
            className="cursor-pointer inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-200 text-xs font-mono shrink-0 transition-colors"
          >
            <RefreshCw className="w-3 h-3" />
            <span>Reconnect</span>
          </button>
        </div>
      )}

      {/* Main Workbench Canvas */}
      <main className="flex-1 min-h-0 p-3 sm:p-6 flex flex-col">
        <div
          className={`w-full h-full mx-auto flex flex-col rounded-xl border border-zinc-800/90 bg-[#111114] shadow-2xl shadow-black/50 overflow-hidden transition-all duration-200 ${wideLayout ? "max-w-7xl" : "max-w-4xl"
            }`}
        >
          {/* Sheet Header */}
          <div className="shrink-0 flex items-center justify-between px-5 py-2.5 border-b border-zinc-800/80 bg-[#141418] text-[11px] font-mono text-zinc-500">
            <div className="flex items-center gap-2">
              <span className="text-zinc-300">shared-workspace</span>
              <span className="text-zinc-700">·</span>
              <span>CRDT Document</span>
            </div>
            <div className="flex items-center gap-3">
              <span>
                {lastSyncTime ? `Synced ${lastSyncTime}` : "Awaiting sync"}
              </span>
            </div>
          </div>

          {/* Editor Surface */}
          <div className="flex-1 min-h-0 overflow-hidden">
            <Editor
              yText={yText}
              fontMode={fontMode}
              onStatsChange={setStats}
              onCursorChange={setCursor}
            />
          </div>

          {/* Bottom Telemetry Status Bar */}
          <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-5 py-2 border-t border-zinc-800/80 bg-[#0D0D10] text-[11px] font-mono text-zinc-500">
            <div className="flex items-center gap-4">
              <span>
                Ln {cursor.line}, Col {cursor.col}
              </span>
              <span className="hidden sm:inline">UTF-8</span>
              <span className="hidden md:inline">Yjs Binary · WS</span>
            </div>
            <div className="flex items-center gap-4">
              <span>{stats.lines} lines</span>
              <span>{stats.words} words</span>
              <span>{stats.chars} chars</span>
              <span className="text-zinc-400">
                CRDT: {formatBytes(stateBytes)}
              </span>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
