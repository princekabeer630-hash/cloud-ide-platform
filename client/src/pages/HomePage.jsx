import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Cpu, Layers, Lock, Zap } from 'lucide-react';

const HIGHLIGHTS = [
  {
    icon: Zap,
    title: 'Ephemeral Micro-Sandboxes',
    desc: 'Spin up isolated execution environments per workspace with sub-second readiness.',
  },
  {
    icon: Lock,
    title: 'cgroups, Namespaces & seccomp',
    desc: 'Enforce strict CPU, RAM, PID, and syscall boundaries so untrusted code stays contained.',
  },
  {
    icon: Layers,
    title: 'Dedicated Multi-Page Workflows',
    desc: 'Clean separation across workspace management, sandbox policies, and live coding views.',
  },
  {
    icon: Cpu,
    title: 'Real-Time PTY & LSP Ready',
    desc: 'Structured architecture ready for interactive shells, language servers, and live logs.',
  },
];

export default function HomePage({ workspaces }) {
  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
      {/* Hero Banner */}
      <section className="rounded-3xl border border-slate-200 bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 p-8 text-white shadow-xl sm:p-12">
        <div className="inline-flex items-center gap-2 rounded-full border border-indigo-400/30 bg-indigo-500/10 px-3.5 py-1 text-xs font-medium text-indigo-200">
          Day 1 Foundation • Distributed Cloud IDE Platform
        </div>
        <h1 className="mt-5 max-w-3xl text-3xl font-extrabold tracking-tight sm:text-5xl">
          Code, execute, and isolate workloads in the browser—without local setup friction.
        </h1>
        <p className="mt-4 max-w-2xl text-base text-slate-300 sm:text-lg">
          A multi-page developer cloud platform designed for clean modularity, strict container
          sandboxing, and real-time browser tooling.
        </p>

        <div className="mt-8 flex flex-wrap items-center gap-4">
          <Link
            to="/workspaces"
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-500 px-5 py-3 text-sm font-semibold text-white transition hover:bg-indigo-400"
          >
            <span>Open Workspaces</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            to="/sandboxes"
            className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-5 py-3 text-sm font-semibold text-white transition hover:bg-white/10"
          >
            <span>Inspect Sandbox Quotas</span>
          </Link>
        </div>

        {/* Quick Live Summary Strip */}
        <div className="mt-10 grid grid-cols-2 gap-4 border-t border-white/10 pt-6 sm:grid-cols-4">
          <div>
            <p className="text-2xl font-bold text-white">{workspaces.length}</p>
            <p className="text-xs text-slate-400">Active Workspaces</p>
          </div>
          <div>
            <p className="text-2xl font-bold text-emerald-400">seccomp</p>
            <p className="text-xs text-slate-400">Syscall Guardrail</p>
          </div>
          <div>
            <p className="text-2xl font-bold text-indigo-300">WSS</p>
            <p className="text-xs text-slate-400">PTY & LSP Transport</p>
          </div>
          <div>
            <p className="text-2xl font-bold text-amber-300">$0 / mo</p>
            <p className="text-xs text-slate-400">Self-Hosted Stack</p>
          </div>
        </div>
      </section>

      {/* Feature Cards */}
      <section className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {HIGHLIGHTS.map(({ icon: Icon, title, desc }) => (
          <div
            key={title}
            className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
              <Icon className="h-5 w-5" />
            </div>
            <h2 className="mt-4 text-base font-semibold text-slate-900">{title}</h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">{desc}</p>
          </div>
        ))}
      </section>
    </div>
  );
}