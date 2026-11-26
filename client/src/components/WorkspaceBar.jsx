// src/components/WorkspaceBar.jsx
import React, { useEffect, useState } from 'react';
import { Cloud, FolderGit2, Plus, Sparkles } from 'lucide-react';
import { api } from '../services/api';

export function WorkspaceBar({
  workspaces = [],
  setWorkspaces,
  activeWorkspace,
  onSelectWorkspace,
  onWorkspaceCreated,
}) {
  const [templates, setTemplates] = useState([]);
  const [name, setName] = useState('');
  const [templateSlug, setTemplateSlug] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;

    async function loadInitialData() {
      try {
        const [tplRes, wsRes] = await Promise.all([
          api.getTemplates(),
          api.getWorkspaces(),
        ]);
        if (!active) return;

        const fetchedTemplates = Array.isArray(tplRes)
          ? tplRes
          : tplRes.templates || [];
        const fetchedWorkspaces = Array.isArray(wsRes)
          ? wsRes
          : wsRes.workspaces || [];

        setTemplates(fetchedTemplates);
        setWorkspaces?.(fetchedWorkspaces);

        if (fetchedTemplates.length > 0 && !templateSlug) {
          setTemplateSlug(fetchedTemplates[0].slug);
        }
        if (!activeWorkspace && fetchedWorkspaces.length > 0) {
          onSelectWorkspace?.(fetchedWorkspaces[0]._id);
        }
      } catch (err) {
        if (active) setError(err.message);
      }
    }

    loadInitialData();
    return () => {
      active = false;
    };
  }, []);

  async function handleCreate(e) {
    e.preventDefault();
    if (!name.trim() || !templateSlug) return;

    setLoading(true);
    setError('');
    try {
      const created = await api.createWorkspace({
        name: name.trim(),
        templateSlug,
      });
      if (created.workspace) {
        setWorkspaces?.((prev) => [created.workspace, ...(prev || [])]);
      }
      setName('');
      onWorkspaceCreated?.(created);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <header className="workspace-bar">
      <div className="flex flex-wrap items-center gap-3">
        <div className="workspace-brand">
          <div className="workspace-brand-badge">
            <Cloud className="w-4 h-4" />
          </div>
          <div>
            <div className="workspace-brand-title">ForgeCloud IDE</div>
            <div className="workspace-brand-sub">Sandboxed Cloud Workspace</div>
          </div>
        </div>

        <div className="workspace-switcher">
          <FolderGit2 className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
          <label htmlFor="workspace-select">Workspace</label>
          <select
            id="workspace-select"
            value={activeWorkspace?._id || ''}
            onChange={(e) => e.target.value && onSelectWorkspace?.(e.target.value)}
          >
            <option value="" disabled>
              Select a workspace
            </option>
            {(workspaces || []).map((ws) => (
              <option key={ws._id} value={ws._id}>
                {ws.name} ({ws.runtime})
              </option>
            ))}
          </select>
        </div>

        {activeWorkspace?.runtime && (
          <span className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-mono font-medium bg-indigo-500/10 text-indigo-300 border border-indigo-500/25">
            <Sparkles className="w-3 h-3" />
            {activeWorkspace.runtime}
          </span>
        )}
      </div>

      <form className="create-workspace-form" onSubmit={handleCreate}>
        <input
          type="text"
          placeholder="New workspace name..."
          value={name}
          onChange={(e) => setName(e.target.value)}
          disabled={loading}
        />
        <select
          value={templateSlug}
          onChange={(e) => setTemplateSlug(e.target.value)}
          disabled={loading}
        >
          {templates.map((tpl) => (
            <option key={tpl.slug} value={tpl.slug}>
              {tpl.name}
            </option>
          ))}
        </select>
        <button
          type="submit"
          className="create-workspace-btn"
          disabled={loading || !name.trim()}
        >
          <Plus className="w-3.5 h-3.5" />
          {loading ? 'Creating...' : 'Create Workspace'}
        </button>
      </form>

      {error && <p className="error-text">{error}</p>}
    </header>
  );
}

export default WorkspaceBar;