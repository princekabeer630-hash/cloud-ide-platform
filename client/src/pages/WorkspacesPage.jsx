import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Play, Folder, Cpu, HardDrive } from 'lucide-react';
import { LANGUAGE_TEMPLATES } from '../data/mockWorkspaces';

export default function WorkspacesPage({ workspaces, onCreateWorkspace }) {
  const [name, setName] = useState('');
  const [templateId, setTemplateId] = useState(LANGUAGE_TEMPLATES[0].id);

  const handleSubmit = (e) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;

    const chosen =
      LANGUAGE_TEMPLATES.find((t) => t.id === templateId) || LANGUAGE_TEMPLATES[0];

    onCreateWorkspace({
      id: `ws-${Date.now()}`,
      name: trimmed,
      templateId: chosen.id,
      language: chosen.name,
      status: 'Ready',
      lastEdited: 'Just now',
      memoryMb: chosen.defaultMemoryMb,
      cpuCores: chosen.defaultCpuCores,
    });
    setName('');
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Workspaces</h1>
          <p className="mt-1 text-sm text-slate-600">
            Create isolated project workspaces from pre-configured language runtimes.
          </p>
        </div>
      </div>

      {/* Create Workspace Form */}
      <form
        onSubmit={handleSubmit}
        className="mt-6 grid gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:grid-cols-12 sm:items-end"
      >
        <div className="sm:col-span-5">
          <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500">
            Workspace Name
          </label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g., rust-worker-service"
            className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
        </div>

        <div className="sm:col-span-4">
          <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500">
            Runtime Template
          </label>
          <select
            value={templateId}
            onChange={(e) => setTemplateId(e.target.value)}
            className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          >
            {LANGUAGE_TEMPLATES.map((tpl) => (
              <option key={tpl.id} value={tpl.id}>
                {tpl.name}
              </option>
            ))}
          </select>
        </div>

        <div className="sm:col-span-3">
          <button
            type="submit"
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-500"
          >
            <Plus className="h-4 w-4" />
            <span>Create Workspace</span>
          </button>
        </div>
      </form>

      {/* Workspace Cards */}
      <div className="mt-8 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        {workspaces.map((ws) => (
          <div
            key={ws.id}
            className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
          >
            <div>
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
                    <Folder className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="font-semibold text-slate-900">{ws.name}</h2>
                    <p className="text-xs text-slate-500">{ws.language}</p>
                  </div>
                </div>
                <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700">
                  {ws.status}
                </span>
              </div>

              <div className="mt-5 flex items-center gap-4 border-t border-slate-100 pt-4 text-xs text-slate-600">
                <span className="inline-flex items-center gap-1">
                  <Cpu className="h-3.5 w-3.5 text-slate-400" />
                  {ws.cpuCores} vCPU
                </span>
                <span className="inline-flex items-center gap-1">
                  <HardDrive className="h-3.5 w-3.5 text-slate-400" />
                  {ws.memoryMb} MB RAM
                </span>
                <span className="ml-auto text-slate-400">{ws.lastEdited}</span>
              </div>
            </div>

            <Link
              to={`/ide/${ws.id}`}
              className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-slate-800"
            >
              <Play className="h-4 w-4" />
              <span>Launch IDE</span>
            </Link>
          </div>
        ))}
      </div>
    </div>
  );
}