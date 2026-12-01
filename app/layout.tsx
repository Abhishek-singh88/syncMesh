import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "SyncMesh — Distributed CRDT Collaboration Engine",
  description:
    "Low-latency real-time collaborative workspaces powered by Yjs CRDTs, Fastify WebSockets, Redis Pub/Sub, and debounced MongoDB snapshots.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased dark`}
    >
      <body className="min-h-full flex flex-col bg-[#09090B] text-zinc-100 font-sans selection:bg-emerald-500/25 selection:text-emerald-100">
        {children}
      </body>
    </html>
  );
}
