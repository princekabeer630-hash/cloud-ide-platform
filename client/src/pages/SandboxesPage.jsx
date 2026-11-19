import React from 'react';
import { Shield, Cpu, HardDrive, Network } from 'lucide-react';

const POLICIES = [
  {
    name: 'CPU Quota (cgroups v2)',
    detail: 'Caps per-container CPU shares so noisy loops cannot starve host or peer containers.',
    icon: Cpu,
  },
  {
    name: 'Memory & Swap Ceiling',
    detail: 'Enforces hard memory limits and OOM protection per ephemeral workspace container.',
    icon: HardDrive,
  },
  {
    name: 'Linux Namespaces & seccomp',
    detail: 'Isolates PID, mount, and network namespaces while blocking risky kernel syscalls.',
    icon: Shield,
  },
  {
    name: 'Egress & Lateral Isolation',
    detail: 'Prevents cross-container access and restricts outbound network traffic by default.',
    icon: Network,
  },
];

export default function SandboxesPage({ workspaces }) {
  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <h1 className="text-2xl font-bold text-slate-900">Sandbox & Security Guardrails</h1>
      <p className="mt-1 text-sm text-slate-600">
        Resource isolation standards enforced across every execution container.
      </p>

      <div className="mt-6 grid gap-5 sm:grid-cols-2">
        {POLICIES.map(({ name, detail, icon: Icon }) => (
          <div
            key={name}
            className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                <Icon className="h-5 w-5" />
              </div>
              <h2 className="font-semibold text-slate-900">{name}</h2>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-slate-600">{detail}</p>
          </div>
        ))}
      </div>

      <div className="mt-8 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 px-6 py-4">
          <h2 className="font-semibold text-slate-900">Allocated Workspace Quotas</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-6 py-3">Workspace</th>
                <th className="px-6 py-3">Runtime</th>
                <th className="px-6 py-3">CPU</th>
                <th className="px-6 py-3">Memory</th>
                <th className="px-6 py-3">State</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {workspaces.map((ws) => (
                <tr key={ws.id}>
                  <td className="px-6 py-3.5 font-medium text-slate-900">{ws.name}</td>
                  <td className="px-6 py-3.5 text-slate-600">{ws.language}</td>
                  <td className="px-6 py-3.5 text-slate-600">{ws.cpuCores} vCPU</td>
                  <td className="px-6 py-3.5 text-slate-600">{ws.memoryMb} MB</td>
                  <td className="px-6 py-3.5">
                    <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">
                      {ws.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}