"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, ArrowUpRight, Terminal } from "lucide-react";
import { BrandMark } from "../components/BrandMark";
import { CrdtSandbox } from "../components/CrdtSandbox";

const ARCHITECTURE_SPECS = [
  {
    index: "01",
    label: "BINARY TRANSPORT",
    title: "Fastify WebSockets",
    description:
      "Streams raw Yjs Uint8Array updates directly over /workspace/:id without JSON serialization overhead.",
    meta: "ws · binary arraybuffer",
  },
  {
    index: "02",
    label: "MULTI-NODE FAN-OUT",
    title: "Redis Pub/Sub Backplane",
    description:
      "Subscribes active rooms to room:<id> channels and hydrates joining peers from hot doc_cache:<id> state.",
    meta: "ioredis · room:<id>",
  },
  {
    index: "03",
    label: "BACKPRESSURE GUARD",
    title: "Sliding Rate Limiter",
    description:
      "Atomic Redis pipeline enforces a 200 ops/sec ceiling per session ID with automatic 2-second bucket expiry.",
    meta: "200 ops/s · 2s ttl",
  },
  {
    index: "04",
    label: "LAZY PERSISTENCE",
    title: "Debounced Snapshots",
    description:
      "Sliding 2500ms activity window batches rapid edits and flushes binary snapshots to MongoDB on idle or exit.",
    meta: "2500ms window · mongodb",
  },
];

export default function LandingPage() {
  const router = useRouter();
  const [isGenerating, setIsGenerating] = useState(false);
  const [roomInput, setRoomInput] = useState("");

  const handleCreateWorkspace = () => {
    setIsGenerating(true);
    const newWorkspaceId = crypto.randomUUID().split("-")[0];
    router.push(`/workspace/${newWorkspaceId}`);
  };

  const handleJoinRoom = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = roomInput
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-_]/g, "-")
      .replace(/^-+|-+$/g, "");
    if (!cleaned) {
      handleCreateWorkspace();
      return;
    }
    setIsGenerating(true);
    router.push(`/workspace/${cleaned}`);
  };

  return (
    <div className="min-h-screen bg-[#09090B] text-zinc-100 relative flex flex-col">
      {/* Subtle Architectural Grid Backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-architectural-grid [mask-image:radial-gradient(ellipse_75%_55%_at_50%_0%,#000_60%,transparent_100%)]"
      />

      {/* Top Navigation */}
      <header className="relative z-10 border-b border-zinc-800/80 bg-[#09090B]/85 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-6 h-14 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <BrandMark className="w-6 h-6" />
            <span className="text-sm font-semibold tracking-tight text-zinc-100">
              SyncMesh
            </span>
            <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded border border-zinc-800 bg-zinc-900/80 text-[11px] font-mono text-zinc-400">
              CRDT Engine
            </span>
          </div>

          <nav className="flex items-center gap-5 text-xs font-medium text-zinc-400">
            <a
              href="#architecture"
              className="hidden sm:inline-block hover:text-zinc-100 transition-colors"
            >
              Architecture
            </a>
            <a
              href="https://github.com/Abhishek-singh88/syncMesh"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 hover:text-zinc-100 transition-colors"
            >
              <span>GitHub</span>
              <ArrowUpRight className="w-3.5 h-3.5 text-zinc-500" />
            </a>
            <button
              type="button"
              onClick={handleCreateWorkspace}
              disabled={isGenerating}
              className="cursor-pointer px-3.5 py-1.5 rounded-md bg-zinc-100 hover:bg-white text-zinc-950 font-medium transition-colors disabled:opacity-60"
            >
              Open Workspace
            </button>
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main className="relative z-10 flex-1">
        {/* Hero Split */}
        <section className="max-w-6xl mx-auto px-6 pt-16 pb-20 lg:pt-24 lg:pb-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-10 items-center">
            {/* Left Copy & Controls */}
            <div className="lg:col-span-6 flex flex-col items-start">
              <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md border border-zinc-800 bg-zinc-900/70 mb-6">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                <span className="text-[11px] font-mono uppercase tracking-wider text-zinc-300">
                  Yjs Binary Sync · Redis Pub/Sub
                </span>
              </div>

              <h1 className="text-4xl sm:text-5xl lg:text-[3.25rem] font-semibold tracking-tight text-zinc-50 leading-[1.08] mb-5">
                Deterministic real-time collaboration.
              </h1>

              <p className="text-base sm:text-lg text-zinc-400 leading-relaxed max-w-xl mb-8">
                A horizontally scalable CRDT backend built for low-latency text
                synchronization. Stream binary diffs over Fastify WebSockets,
                coordinate across nodes with Redis, and flush snapshots safely
                to MongoDB.
              </p>

              {/* Action Controls */}
              <div className="w-full max-w-lg flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                <button
                  type="button"
                  onClick={handleCreateWorkspace}
                  disabled={isGenerating}
                  className="cursor-pointer inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-zinc-100 hover:bg-white text-zinc-950 text-sm font-medium transition-all active:scale-[0.99] disabled:opacity-70 shrink-0"
                >
                  {isGenerating ? (
                    <span className="w-4 h-4 border-2 border-zinc-400 border-t-zinc-950 rounded-full animate-spin" />
                  ) : (
                    <>
                      <span>Create Workspace</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>

                <form
                  onSubmit={handleJoinRoom}
                  className="flex-1 flex items-center rounded-lg border border-zinc-800 bg-[#111114] focus-within:border-zinc-600 transition-colors p-1"
                >
                  <Terminal className="w-3.5 h-3.5 text-zinc-500 ml-2.5 shrink-0" />
                  <input
                    type="text"
                    value={roomInput}
                    onChange={(e) => setRoomInput(e.target.value)}
                    placeholder="custom-room-id"
                    aria-label="Custom workspace room ID"
                    className="w-full bg-transparent px-2.5 py-1.5 text-xs font-mono text-zinc-200 placeholder:text-zinc-600 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={isGenerating}
                    className="cursor-pointer px-3 py-1.5 rounded-md bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-medium transition-colors shrink-0"
                  >
                    Join
                  </button>
                </form>
              </div>

              {/* Technical Metadata Row */}
              <div className="mt-8 pt-6 border-t border-zinc-800/80 w-full max-w-lg grid grid-cols-3 gap-4">
                <div>
                  <div className="text-[11px] font-mono uppercase tracking-wider text-zinc-500">
                    Payload
                  </div>
                  <div className="text-sm font-mono text-zinc-200 mt-0.5">
                    Binary CRDT
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-mono uppercase tracking-wider text-zinc-500">
                    Rate Limit
                  </div>
                  <div className="text-sm font-mono text-zinc-200 mt-0.5">
                    200 ops/sec
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-mono uppercase tracking-wider text-zinc-500">
                    Flush Debounce
                  </div>
                  <div className="text-sm font-mono text-zinc-200 mt-0.5">
                    2,500 ms
                  </div>
                </div>
              </div>
            </div>

            {/* Right Interactive Simulator */}
            <div className="lg:col-span-6">
              <div className="mb-2.5 flex items-center justify-between px-1">
                <span className="text-[11px] font-mono uppercase tracking-wider text-zinc-500">
                  Interactive Client Convergence Demo
                </span>
                <span className="text-[11px] font-mono text-zinc-500">
                  Edit either pane to test Yjs merge
                </span>
              </div>
              <CrdtSandbox />
            </div>
          </div>
        </section>

        {/* System Architecture Grid */}
        <section
          id="architecture"
          className="border-t border-zinc-800/80 bg-[#0B0B0E]"
        >
          <div className="max-w-6xl mx-auto px-6 py-16">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
              <div>
                <div className="text-[11px] font-mono uppercase tracking-wider text-emerald-400 mb-2">
                  Pipeline Architecture
                </div>
                <h2 className="text-2xl font-semibold tracking-tight text-zinc-100">
                  Engineered for predictable state convergence
                </h2>
              </div>
              <p className="text-sm text-zinc-400 max-w-md">
                Every keystroke traverses a stateless edge, a Redis Pub/Sub
                mesh, and a sliding-window persistence layer.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 border border-zinc-800/90 rounded-xl overflow-hidden divide-y md:divide-y-0 md:divide-x divide-zinc-800/90 bg-[#111114]">
              {ARCHITECTURE_SPECS.map((spec) => (
                <div
                  key={spec.index}
                  className="p-6 flex flex-col justify-between hover:bg-zinc-900/50 transition-colors"
                >
                  <div>
                    <div className="flex items-center justify-between mb-4">
                      <span className="text-[11px] font-mono tracking-wider text-zinc-500">
                        {spec.index} / {spec.label}
                      </span>
                    </div>
                    <h3 className="text-base font-semibold text-zinc-100 mb-2">
                      {spec.title}
                    </h3>
                    <p className="text-sm text-zinc-400 leading-relaxed">
                      {spec.description}
                    </p>
                  </div>
                  <div className="mt-6 pt-3 border-t border-zinc-800/70 text-[11px] font-mono text-zinc-500">
                    {spec.meta}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="relative z-10 border-t border-zinc-800/80 bg-[#09090B]">
        <div className="max-w-6xl mx-auto px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-zinc-500">
          <div className="flex items-center gap-2 font-mono">
            <span>SyncMesh</span>
            <span className="text-zinc-700">/</span>
            <span>Next.js · Fastify · Yjs · Redis · MongoDB</span>
          </div>
          <a
            href="https://github.com/Abhishek-singh88/syncMesh"
            target="_blank"
            rel="noreferrer"
            className="hover:text-zinc-300 transition-colors font-mono"
          >
            github.com/Abhishek-singh88/syncMesh
          </a>
        </div>
      </footer>
    </div>
  );
}
