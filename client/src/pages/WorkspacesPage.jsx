// src/pages/WorkspacesPage.jsx
import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  Code2,
  Cpu,
  FolderGit2,
  Play,
  Plus,
  Search,
  Square,
  Trash2,
} from 'lucide-react';
import { api } from '../services/api';

export default function WorkspacesPage() {
  const [templates, setTemplates] = useState([]);
  const [workspaces, setWorkspaces] = useState([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [name, setName] = useState('');
  const [selectedTemplateSlug, setSelectedTemplateSlug] = useState('');
  const [feedback, setFeedback] = useState('');
  const [successBanner, setSuccessBanner] = useState('');
  const [activityLog, setActivityLog] = useState([]);

  useEffect(() => {
    let active = true;
    async function loadData() {
      try {
        const [tplRes, wsRes] = await Promise.all([
          api.getTemplates(),
          api.getWorkspaces(),
        ]);
        if (!active) return;

        const fetchedTemplates = Array.isArray(tplRes)
          ? tplRes
          : tplRes?.templates || [];
        const fetchedWorkspaces = Array.isArray(wsRes)
          ? wsRes
          : wsRes?.workspaces || [];

        setTemplates(fetchedTemplates);
        setWorkspaces(fetchedWorkspaces);
        if (fetchedTemplates[0]?.slug) {
          setSelectedTemplateSlug(fetchedTemplates[0].slug);
        }
      } catch (err) {
        if (active) setFeedback(err.message);
      } finally {
        if (active) setLoading(false);
      }
    }
    loadData();
    return () => {
      active = false;
    };
  }, []);

  const handleCreateWorkspace = async (e) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setFeedback('Enter a workspace name first (for example: billing-api-worker).');
      setSuccessBanner('');
      return;
    }

    setCreating(true);
    setFeedback('');
    try {
      const created = await api.createWorkspace({
        name: trimmed,
        templateSlug: selectedTemplateSlug,
      });
      const ws = created.workspace;
      if (ws) {
        setWorkspaces((prev) => [ws, ...prev]);
        const timestamp = new Date().toLocaleTimeString();
        const successMsg = `Workspace "${ws.name}" (${ws.runtime}) created successfully.`;
        setSuccessBanner(successMsg);
        setActivityLog((prev) => [`[${timestamp}] ${successMsg}`, ...prev]);
      }
      setName('');
    } catch (err) {
      setFeedback(err.message);
      setSuccessBanner('');
    } finally {
      setCreating(false);
    }
  };

  const toggleStatus = async (ws) => {
    const id = ws._id || ws.id;
    const nextStatus = (ws.status || 'Running') === 'Running' ? 'Stopped' : 'Running';
    setWorkspaces((prev) =>
      prev.map((item) =>
        (item._id || item.id) === id ? { ...item, status: nextStatus } : item
      )
    );
    const timestamp = new Date().toLocaleTimeString();
    setActivityLog((logs) => [
      `[${timestamp}] Workspace "${ws.name}" switched to ${nextStatus}.`,
      ...logs,
    ]);
    await api.updateWorkspace?.(id, { status: nextStatus }).catch(() => {});
  };

  const handleDelete = async (ws) => {
    const id = ws._id || ws.id;
    setWorkspaces((prev) => prev.filter((item) => (item._id || item.id) !== id));
    const timestamp = new Date().toLocaleTimeString();
    setActivityLog((logs) => [
      `[${timestamp}] Workspace "${ws.name}" deleted.`,
      ...logs,
    ]);
    await api.deleteWorkspace?.(id).catch(() => {});
  };

  const filteredWorkspaces = workspaces.filter((ws) => {
    const status = ws.status || 'Running';
    const matchesStatus = statusFilter === 'All' || status === statusFilter;
    const q = query.trim().toLowerCase();
    const matchesQuery =
      !q ||
      ws.name.toLowerCase().includes(q) ||
      (ws.runtime || '').toLowerCase().includes(q);
    return matchesStatus && matchesQuery;
  });

  return (
    <div className="min-h-full bg-slate-950 text-slate-100">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between mb-8">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-3 py-1 text-xs font-medium text-indigo-300 mb-2">
              <FolderGit2 className="h-3.5 w-3.5" />
              <span>Workspace Provisioning</span>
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
              onChange={(e) => {
                setName(e.target.value);
                if (feedback) setFeedback('');
              }}
              placeholder="e.g. billing-api-worker"
              disabled={creating}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div className="md:col-span-4">
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
              Runtime Template
            </label>
            <select
              value={selectedTemplateSlug}
              onChange={(e) => setSelectedTemplateSlug(e.target.value)}
              disabled={creating}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
            >
              {templates.map((tpl) => (
                <option key={tpl.slug} value={tpl.slug}>
                  {tpl.name} ({tpl.runtime})
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3">
            <button
              type="submit"
              disabled={creating}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-indigo-600 to-indigo-500 px-4 py-2 text-sm font-semibold text-white hover:from-indigo-500 hover:to-indigo-400 disabled:opacity-50 transition-all"
            >
              <Plus className="h-4 w-4" />
              <span>{creating ? 'Provisioning...' : 'Create Workspace'}</span>
            </button>
          </div>

          {feedback && (
            <p className="md:col-span-12 text-xs text-rose-400">{feedback}</p>
          )}
          {successBanner && (
            <p className="md:col-span-12 inline-flex items-center gap-1.5 text-xs text-emerald-300">
              <CheckCircle2 className="h-4 w-4" />
              <span>{successBanner}</span>
            </p>
          )}
        </form>

        {/* Search & Status Filters */}
        <div className="flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between mb-6">
          <div className="relative flex-1 max-w-md">
            <Search className="h-4 w-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search workspaces by name or runtime..."
              className="w-full rounded-lg border border-slate-800 bg-slate-900 pl-9 pr-3.5 py-2 text-sm text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-2">
            {['All', 'Running', 'Stopped'].map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold border transition-colors ${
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

        {/* Workspaces Grid */}
        {loading ? (
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-8 text-center text-sm text-slate-400">
            Loading workspaces...
          </div>
        ) : filteredWorkspaces.length === 0 ? (
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-8 text-center text-sm text-slate-400">
            No workspaces found. Create one above to launch IDE Studio.
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {filteredWorkspaces.map((ws) => {
              const wsId = ws._id || ws.id;
              const status = ws.status || 'Running';
              return (
                <div
                  key={wsId}
                  className="rounded-xl border border-slate-800 bg-slate-900/90 p-5 flex flex-col justify-between gap-4 hover:border-indigo-500/40 transition-all"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-sm font-bold text-white truncate">
                        {ws.name}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium shrink-0 ${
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

                    <div className="mt-2 inline-flex items-center gap-1.5 text-xs text-indigo-300 font-mono">
                      <Cpu className="h-3.5 w-3.5" />
                      <span>{ws.runtime}</span>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-800 flex items-center justify-between gap-2">
                    <Link
                      to={`/ide/${wsId}`}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 px-3 py-1.5 text-xs font-semibold text-white transition-colors"
                    >
                      <Code2 className="h-3.5 w-3.5" />
                      <span>Open IDE</span>
                    </Link>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => toggleStatus(ws)}
                        title={status === 'Running' ? 'Stop' : 'Start'}
                        className="p-1.5 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-300"
                      >
                        {status === 'Running' ? (
                          <Square className="h-3.5 w-3.5 text-amber-400" />
                        ) : (
                          <Play className="h-3.5 w-3.5 text-emerald-400" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDelete(ws)}
                        title="Delete workspace"
                        className="p-1.5 rounded-lg border border-slate-700 bg-slate-800 hover:bg-rose-950/60 hover:border-rose-500/40 text-slate-400 hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {activityLog.length > 0 && (
          <div className="mt-8 rounded-xl border border-slate-800 bg-slate-900/80 p-4">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
              Provisioning Activity
            </h2>
            <div className="space-y-1 font-mono text-xs text-slate-300">
              {activityLog.map((entry, idx) => (
                <div key={idx}>{entry}</div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}