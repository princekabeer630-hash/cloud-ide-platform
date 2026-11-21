import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Code2,
  Cpu,
  FolderGit2,
  Play,
  Plus,
  Search,
  Square,
  Trash2,
} from 'lucide-react';
import { INITIAL_WORKSPACES, LANGUAGE_TEMPLATES } from '../data/mockWorkspaces';

const WORKSPACES_STORAGE_KEY = 'forgecloud_workspaces_list_v1';

function buildStarterFiles(template) {
  if (template?.id === 'python-ml') {
    return [
      {
        id: `py-${Date.now()}`,
        path: 'main.py',
        language: 'python',
        content: `def greet(name: str) -> str:\n    return f"Hello from {name} sandbox!"\n\nif __name__ == "__main__":\n    print(greet("ForgeCloud"))\n`,
      },
    ];
  }

  if (template?.id === 'cpp-systems') {
    return [
      {
        id: `cpp-${Date.now()}`,
        path: 'src/main.cpp',
        language: 'cpp',
        content: `#include <iostream>\n\nint main() {\n    std::cout << "ForgeCloud C++20 sandbox ready.\\n";\n    return 0;\n}\n`,
      },
    ];
  }

  return [
    {
      id: `js-${Date.now()}`,
      path: 'src/index.js',
      language: 'javascript',
      content: `const http = require('http');\n\nconst server = http.createServer((req, res) => {\n  res.writeHead(200, { 'Content-Type': 'application/json' });\n  res.end(JSON.stringify({ service: 'forgecloud-node', status: 'ok' }));\n});\n\nserver.listen(3000, () => console.log('Server listening on port 3000'));\n`,
    },
  ];
}

export default function WorkspacesPage() {
  const [workspaces, setWorkspaces] = useState(() => {
    try {
      const saved = localStorage.getItem(WORKSPACES_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // Fallback to initial fixtures on storage error
    }
    return INITIAL_WORKSPACES;
  });

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [name, setName] = useState('');
  const [selectedTemplateId, setSelectedTemplateId] = useState(
    LANGUAGE_TEMPLATES[0]?.id || 'node-api'
  );

  useEffect(() => {
    try {
      localStorage.setItem(WORKSPACES_STORAGE_KEY, JSON.stringify(workspaces));
    } catch {
      // Ignore quota or storage errors
    }
  }, [workspaces]);

  const handleCreateWorkspace = (e) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;

    const template =
      LANGUAGE_TEMPLATES.find((t) => t.id === selectedTemplateId) ||
      LANGUAGE_TEMPLATES[0];

    const slug = trimmed
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-|-$/g, '');

    const newWs = {
      id: `ws-${slug || 'custom'}-${Date.now().toString().slice(-4)}`,
      name: slug || trimmed,
      templateId: template.id,
      runtime: template.runtime,
      status: 'Running',
      cpu: template.cpu,
      memory: template.memory,
      updatedAt: 'Just now',
      files: buildStarterFiles(template),
    };

    setWorkspaces((prev) => [newWs, ...prev]);
    setName('');
  };

  const toggleStatus = (id) => {
    setWorkspaces((prev) =>
      prev.map((ws) =>
        ws.id === id
          ? {
              ...ws,
              status: ws.status === 'Running' ? 'Stopped' : 'Running',
              updatedAt: 'Just now',
            }
          : ws
      )
    );
  };

  const handleDelete = (id) => {
    setWorkspaces((prev) => prev.filter((ws) => ws.id !== id));
  };

  const filteredWorkspaces = workspaces.filter((ws) => {
    const matchesStatus = statusFilter === 'All' || ws.status === statusFilter;
    const q = query.trim().toLowerCase();
    const matchesQuery =
      !q ||
      ws.name.toLowerCase().includes(q) ||
      ws.runtime.toLowerCase().includes(q);
    return matchesStatus && matchesQuery;
  });

  return (
    <div className="min-h-full bg-slate-950 text-slate-100">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between mb-8">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-3 py-1 text-xs font-medium text-indigo-300 mb-2">
              <FolderGit2 className="h-3.5 w-3.5" />
              <span>Day 3 • Workspace Provisioning</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-white">
              Developer Workspaces
            </h1>
            <p className="text-sm text-slate-400 mt-1">
              Create isolated workspaces from runtime templates, manage container states, and launch Monaco IDE.
            </p>
          </div>
        </div>

        {/* Create Workspace Form */}
        <form
          onSubmit={handleCreateWorkspace}
          className="rounded-xl border border-slate-800 bg-slate-900/90 p-5 mb-8 grid gap-4 md:grid-cols-12 items-end"
        >
          <div className="md:col-span-5">
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
              Workspace Name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. billing-api-worker"
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div className="md:col-span-4">
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
              Runtime Template
            </label>
            <select
              value={selectedTemplateId}
              onChange={(e) => setSelectedTemplateId(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
            >
              {LANGUAGE_TEMPLATES.map((tpl) => (
                <option key={tpl.id} value={tpl.id}>
                  {tpl.name} ({tpl.runtime})
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3">
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-indigo-600 to-indigo-500 px-4 py-2 text-sm font-semibold text-white hover:from-indigo-500 hover:to-indigo-400 transition-all"
            >
              <Plus className="h-4 w-4" />
              <span>Create Workspace</span>
            </button>
          </div>
        </form>

        {/* Search & Status Filter */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
          <div className="relative flex-1 max-w-md">
            <Search className="h-4 w-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter by workspace name or runtime..."
              className="w-full rounded-lg border border-slate-800 bg-slate-900/90 pl-9 pr-3.5 py-2 text-xs sm:text-sm text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-2">
            {['All', 'Running', 'Stopped'].map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium border transition-colors ${
                  statusFilter === status
                    ? 'border-indigo-500/40 bg-indigo-500/15 text-indigo-300'
                    : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-slate-200'
                }`}
              >
                {status}
              </button>
            ))}
          </div>
        </div>

        {/* Workspace Cards */}
        {filteredWorkspaces.length === 0 ? (
          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-10 text-center text-sm text-slate-400">
            No workspaces match your current filter. Create one above to get started.
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {filteredWorkspaces.map((ws) => (
              <div
                key={ws.id}
                className="rounded-xl border border-slate-800 bg-slate-900/90 p-5 flex flex-col justify-between gap-4 hover:border-indigo-500/40 transition-colors"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-base font-semibold text-white truncate">
                      {ws.name}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium shrink-0 ${
                        ws.status === 'Running'
                          ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                          : 'border-amber-500/30 bg-amber-500/10 text-amber-300'
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          ws.status === 'Running' ? 'bg-emerald-400' : 'bg-amber-400'
                        }`}
                      />
                      {ws.status}
                    </span>
                  </div>

                  <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-slate-400">
                    <span className="inline-flex items-center gap-1 text-indigo-300">
                      <Cpu className="h-3.5 w-3.5" />
                      {ws.runtime}
                    </span>
                    <span>•</span>
                    <span>{ws.cpu}</span>
                    <span>•</span>
                    <span>{ws.memory}</span>
                    <span>•</span>
                    <span>Updated {ws.updatedAt}</span>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-800/80">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => toggleStatus(ws.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700 transition-colors"
                    >
                      {ws.status === 'Running' ? (
                        <>
                          <Square className="h-3.5 w-3.5 text-amber-400" />
                          <span>Stop</span>
                        </>
                      ) : (
                        <>
                          <Play className="h-3.5 w-3.5 text-emerald-400" />
                          <span>Start</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDelete(ws.id)}
                      title="Delete workspace"
                      className="inline-flex items-center justify-center rounded-lg border border-slate-800 bg-slate-950 p-1.5 text-slate-400 hover:border-rose-500/40 hover:text-rose-300 transition-colors"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>

                  <Link
                    to={`/ide/${ws.id}`}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-500/15 border border-indigo-500/30 px-3.5 py-1.5 text-xs font-semibold text-indigo-300 hover:bg-indigo-500/25 transition-colors"
                  >
                    <Code2 className="h-3.5 w-3.5" />
                    <span>Open in IDE</span>
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}