import type { Metadata } from "next";
import Link from "next/link";
import React from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "AI Order Supervisor - Operations Console",
  description: "Durable workflow and agent orchestration dashboard.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark">
      <body className="bg-zinc-950 text-zinc-100 min-h-screen flex antialiased">
        {/* Left Sidebar */}
        <aside className="w-64 bg-zinc-900/50 border-r border-white/10 flex flex-col shrink-0">
          <div className="p-6 border-b border-white/10">
            <div className="text-lg font-bold tracking-tight text-white flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse"></span>
              Sentinel Console
            </div>
            <p className="text-xs text-zinc-500 mt-1 font-mono">AI Order Supervisor</p>
          </div>
          <nav className="flex-1 p-4 space-y-1.5">
            <Link
              href="/"
              className="flex items-center gap-3 px-4 py-3 text-sm font-medium rounded-xl text-zinc-300 hover:text-white hover:bg-white/5 transition-all duration-200"
            >
              <svg className="w-5 h-5 opacity-70" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 6a2 2 0 012-2h2a2 2 0 012 2v4a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v4a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v4a2 2 0 01-2 2H6a2 2 0 01-2-2v-4zM14 16a2 2 0 012-2h2a2 2 0 012 2v4a2 2 0 01-2 2h-2a2 2 0 01-2-2v-4z" />
              </svg>
              Dashboard
            </Link>
            <Link
              href="/runs"
              className="flex items-center gap-3 px-4 py-3 text-sm font-medium rounded-xl text-zinc-300 hover:text-white hover:bg-white/5 transition-all duration-200"
            >
              <svg className="w-5 h-5 opacity-70" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" />
              </svg>
              All Order Runs
            </Link>
            <Link
              href="/supervisor"
              className="flex items-center gap-3 px-4 py-3 text-sm font-medium rounded-xl text-zinc-300 hover:text-white hover:bg-white/5 transition-all duration-200"
            >
              <svg className="w-5 h-5 opacity-70" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 6V4m0 2a2 2 0 100 4m0-4a2 2 0 110 4m-6 8a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4m6 6v10m6-2a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4" />
              </svg>
              Supervisor Config
            </Link>
          </nav>
          <div className="p-4 border-t border-white/5 text-[10px] font-mono text-zinc-600 text-center">
            Sentinel OS v1.0.0
          </div>
        </aside>

        {/* Main Content Area */}
        <div className="flex-1 flex flex-col min-h-screen overflow-hidden">
          {/* Top Header Context strip */}
          <header className="h-16 border-b border-white/10 flex items-center justify-between px-8 bg-zinc-950 shrink-0">
            <div className="text-[11px] font-mono text-zinc-500 uppercase tracking-wider">
              Control Plane: <span className="text-emerald-400 font-semibold">Active</span>
            </div>
            <div className="text-[11px] font-mono text-zinc-500 uppercase tracking-wider">
              Local Orchestration: <span className="text-purple-400 font-semibold">Temporal IO + Ollama</span>
            </div>
          </header>
          
          <main className="flex-1 overflow-auto bg-zinc-950">
            {children}
          </main>
        </div>
      </body>
    </html>
  );
}