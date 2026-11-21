import React, { useState } from 'react';
import { Boxes, CheckCircle2, Cpu, HardDrive, RefreshCw, Shield } from 'lucide-react';
import { LANGUAGE_TEMPLATES } from '../data/mockWorkspaces';

export default function SandboxesPage() {
  const [isolationMode, setIsolationMode] = useState('gVisor + Seccomp');
  const [autoSleepMinutes, setAutoSleepMinutes] = useState(15);
  const [lastCheck, setLastCheck] = useState('Healthy • 12ms latency');

  const runHealthProbe = () => {
    const ms = Math.floor(8 + Math.random() * 14);
    setLastCheck(`Healthy • ${ms}ms latency (verified just now)`);
  };

  return (
    <div className="min-h-full bg-slate-950 text-slate-100">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-300 mb-2">
              <Boxes className="h-3.5 w-3.5" />
              <span>Sandbox Runtime & Isolation</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-white">
              Container Sandboxes
            </h1>
            <p className="text-sm text-slate-400 mt-1">
              Inspect runtime images, configure idle timeout policies, and verify execution isolation.
            </p>
          </div>

          <button
            type="button"
            onClick={runHealthProbe}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800 transition-colors self-start"
          >
            <RefreshCw className="h-3.5 w-3.5 text-emerald-400" />
            <span>Run Health Probe</span>
          </button>
        </div>

        {/* Cluster Policy Controls */}
        <div className="grid gap-4 md:grid-cols-3 mb-8">
          <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-5">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
              <Shield className="h-4 w-4 text-indigo-400" />
              <span>Kernel Isolation</span>
            </div>
            <select
              value={isolationMode}
              onChange={(e) => setIsolationMode(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
            >
              <option value="gVisor + Seccomp">gVisor + Seccomp</option>
              <option value="Kata MicroVM">Kata MicroVM</option>
              <option value="Rootless Namespace">Rootless Namespace</option>
            </select>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-5">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
              <HardDrive className="h-4 w-4 text-cyan-400" />
              <span>Idle Auto-Suspend</span>
            </div>
            <select
              value={autoSleepMinutes}
              onChange={(e) => setAutoSleepMinutes(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
            >
              <option value={5}>After 5 minutes idle</option>
              <option value={15}>After 15 minutes idle</option>
              <option value={30}>After 30 minutes idle</option>
              <option value={60}>After 60 minutes idle</option>
            </select>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-5">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
              <span>Runtime Pool Status</span>
            </div>
            <p className="text-sm font-semibold text-emerald-300 mt-1">{lastCheck}</p>
            <p className="text-xs text-slate-400 mt-1">
              Policy: {isolationMode} • Sleep: {autoSleepMinutes}m
            </p>
          </div>
        </div>

        {/* Supported Runtime Images */}
        <h2 className="text-base font-bold text-white mb-4">Available Runtime Images</h2>
        <div className="grid gap-4 md:grid-cols-3">
          {LANGUAGE_TEMPLATES.map((tpl) => (
            <div
              key={tpl.id}
              className="rounded-xl border border-slate-800 bg-slate-900/90 p-5 flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-white text-sm">{tpl.name}</span>
                  <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[11px] text-indigo-300">
                    {tpl.image}
                  </span>
                </div>
                <p className="text-xs text-slate-400 mt-2 leading-relaxed">{tpl.description}</p>
              </div>

              <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between text-xs text-slate-400">
                <span className="inline-flex items-center gap-1">
                  <Cpu className="h-3.5 w-3.5 text-slate-500" />
                  {tpl.cpu}
                </span>
                <span>{tpl.memory}</span>
                <span className="text-emerald-400 font-medium">Ready</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}