// src/pages/HomePage.jsx
import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Cpu, ShieldCheck, Terminal, Zap } from 'lucide-react';
import { INITIAL_WORKSPACES } from '../data/mockWorkspaces';
import { api } from '../services/api';

export default function HomePage() {
  const [workspaces, setWorkspaces] = useState(INITIAL_WORKSPACES);

  useEffect(() => {
    let active = true;
    api
      .getWorkspaces()
      .then((res) => {
        if (!active) return;
        const list = Array.isArray(res) ? res : res?.workspaces || [];
        if (list.length > 0) setWorkspaces(list);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const highlights = [
    {
      title: 'Instant Browser IDE',
      desc: 'Edit multi-file projects in Monaco Editor with syntax highlighting and instant tab switching.',
      icon: Terminal,
      accent: 'text-indigo-400 bg-indigo-500/10 border-indigo-500/20',
    },
    {
      title: 'Isolated Sandboxes',
      desc: 'Run Node.js, Python, and C++ workloads inside resource-bounded container profiles.',
      icon: ShieldCheck,
      accent: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20',
    },
    {
      title: 'Fast Backend Persistence',
      desc: 'Keep your workspace files and edits saved in MongoDB while running live Docker shells.',
      icon: Zap,
      accent: 'text-cyan-400 bg-cyan-500/10 border-cyan-500/20',
    },
  ];

  const primaryWorkspaceId = workspaces[0]?._id || workspaces[0]?.id || '';

  return (
    <div className="relative min-h-full bg-slate-950 text-slate-100 overflow-hidden">
      <div className="pointer-events-none absolute -top-28 left-1/2 h-80 w-[42rem] -translate-x-1/2 rounded-full bg-indigo-600/20 blur-3xl" />

      <section className="relative mx-auto max-w-7xl px-4 pt-12 pb-16 sm:px-6">
        <div className="max-w-3xl">
          <div className="inline-flex items-center gap-2 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-3 py-1 text-xs font-medium text-indigo-300 mb-5">
            <Cpu className="h-3.5 w-3.5" />
            <span>Cloud-Native Developer Workspace Platform</span>
          </div>

          <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-white leading-tight">
            Code, isolate, and ship from{' '}
            <span className="bg-gradient-to-r from-indigo-400 via-cyan-300 to-emerald-300 bg-clip-text text-transparent">
              any browser
            </span>
          </h1>

          <p className="mt-4 text-base sm:text-lg text-slate-300 leading-relaxed">
            Spin up pre-configured development environments, switch across multi-file codebases, and monitor isolated execution sandboxes without heavy local setup.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link
              to={primaryWorkspaceId ? `/ide/${primaryWorkspaceId}` : '/ide'}
              className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-indigo-600 to-indigo-500 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-950/60 hover:from-indigo-500 hover:to-indigo-400 transition-all"
            >
              <span>Launch IDE Studio</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              to="/workspaces"
              className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-5 py-2.5 text-sm font-semibold text-slate-200 hover:border-slate-600 hover:bg-slate-800 transition-colors"
            >
              <span>Browse Workspaces</span>
            </Link>
          </div>
        </div>

        {/* Feature Grid */}
        <div className="mt-14 grid gap-5 md:grid-cols-3">
          {highlights.map(({ title, desc, icon: Icon, accent }) => (
            <div
              key={title}
              className="rounded-xl border border-slate-800 bg-slate-900/90 p-6 transition-all duration-200 hover:border-indigo-500/40 hover:bg-slate-900"
            >
              <div className={`inline-flex h-10 w-10 items-center justify-center rounded-lg border ${accent} mb-4`}>
                <Icon className="h-5 w-5" />
              </div>
              <h2 className="text-base font-semibold text-white">{title}</h2>
              <p className="mt-2 text-sm text-slate-400 leading-relaxed">{desc}</p>
            </div>
          ))}
        </div>

        {/* Active Workspaces Preview */}
        <div className="mt-14">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-bold text-white">Active Workspaces</h2>
            <Link to="/workspaces" className="text-xs font-medium text-indigo-400 hover:text-indigo-300">
              View all →
            </Link>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {workspaces.slice(0, 4).map((ws) => {
              const wsId = ws._id || ws.id;
              const status = ws.status || 'Running';
              return (
                <div
                  key={wsId}
                  className="rounded-xl border border-slate-800 bg-slate-900/90 p-5 flex items-center justify-between gap-4 transition-all duration-200 hover:border-indigo-500/40 hover:bg-slate-900"
                >
                  <div>
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono text-sm font-semibold text-white">{ws.name}</span>
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                          status === 'Running'
                            ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                            : 'border-amber-500/30 bg-amber-500/10 text-amber-300'
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            status === 'Running' ? 'bg-emerald-400' : 'bg-amber-400'
                          }`}
                        />
                        {status}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs text-slate-400">
                      {ws.runtime} {ws.cpu ? `• ${ws.cpu}` : ''} {ws.memory ? `• ${ws.memory}` : ''}
                    </p>
                  </div>

                  <Link
                    to={`/ide/${wsId}`}
                    className="shrink-0 rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-3.5 py-2 text-xs font-semibold text-indigo-300 hover:bg-indigo-500/20 transition-colors"
                  >
                    Open Editor
                  </Link>
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}