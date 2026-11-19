import React from 'react';
import { useParams, Link } from 'react-router-dom';
import { ArrowLeft, Code2, TerminalSquare, FolderTree } from 'lucide-react';

export default function IdeWorkspacePage({ workspaces }) {
  const { workspaceId } = useParams();
  const workspace = workspaces.find((w) => w.id === workspaceId) || workspaces[0];

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            to="/workspaces"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>All Workspaces</span>
          </Link>
          <div>
            <h1 className="text-lg font-bold text-slate-900">{workspace.name}</h1>
            <p className="text-xs text-slate-500">
              Runtime: {workspace.language} • ID: {workspace.id}
            </p>
          </div>
        </div>
        <span className="rounded-lg bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
          Day 1 Shell Ready • Monaco & PTY Coming Next
        </span>
      </div>

      {/* Multi-pane IDE skeleton */}
      <div className="grid min-h-[520px] grid-cols-1 overflow-hidden rounded-2xl border border-slate-200 bg-slate-950 text-slate-200 shadow-lg lg:grid-cols-12">
        <aside className="border-b border-slate-800 bg-slate-900/80 p-4 lg:col-span-3 lg:border-b-0 lg:border-r">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
            <FolderTree className="h-4 w-4 text-indigo-400" />
            <span>Project Explorer</span>
          </div>
          <ul className="mt-4 space-y-2 text-sm text-slate-300">
            <li className="rounded-lg bg-indigo-500/15 px-3 py-1.5 font-medium text-indigo-300">
              index.js
            </li>
            <li className="rounded-lg px-3 py-1.5 text-slate-400 hover:bg-slate-800/60">
              package.json
            </li>
            <li className="rounded-lg px-3 py-1.5 text-slate-400 hover:bg-slate-800/60">
              README.md
            </li>
          </ul>
        </aside>

        <section className="flex flex-col justify-between lg:col-span-9">
          <div className="flex-1 p-6">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
              <Code2 className="h-4 w-4 text-emerald-400" />
              <span>Editor Canvas (Monaco Integration Scheduled)</span>
            </div>
            <pre className="mt-4 overflow-x-auto rounded-xl border border-slate-800 bg-slate-900 p-4 font-mono text-sm text-emerald-300">
{`// Workspace: ${workspace.name}
console.log("ForgeCloud IDE workspace initialized.");`}
            </pre>
          </div>

          <div className="border-t border-slate-800 bg-slate-900 p-4">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
              <TerminalSquare className="h-4 w-4 text-amber-400" />
              <span>Sandbox Terminal (xterm.js + node-pty Scheduled)</span>
            </div>
            <p className="mt-2 font-mono text-xs text-slate-400">
              $ container --runtime={workspace.language} --status=standby
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}