// src/components/WorkspaceBar.jsx
import { useEffect, useState } from 'react';
import { api } from '../services/api';

export function WorkspaceBar({
  workspaces,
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

        const fetchedTemplates = tplRes.templates || [];
        const fetchedWorkspaces = wsRes.workspaces || [];

        setTemplates(fetchedTemplates);
        setWorkspaces(fetchedWorkspaces);

        if (fetchedTemplates.length > 0 && !templateSlug) {
          setTemplateSlug(fetchedTemplates[0].slug);
        }
        if (!activeWorkspace && fetchedWorkspaces.length > 0) {
          onSelectWorkspace(fetchedWorkspaces[0]._id);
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
      setWorkspaces((prev) => [created.workspace, ...prev]);
      setName('');
      onWorkspaceCreated(created);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="workspace-bar">
      <div className="workspace-switcher">
        <label htmlFor="workspace-select">Workspace:</label>
        <select
          id="workspace-select"
          value={activeWorkspace?._id || ''}
          onChange={(e) => e.target.value && onSelectWorkspace(e.target.value)}
        >
          <option value="" disabled>
            Select a workspace
          </option>
          {workspaces.map((ws) => (
            <option key={ws._id} value={ws._id}>
              {ws.name} ({ws.runtime})
            </option>
          ))}
        </select>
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
        <button type="submit" disabled={loading || !name.trim()}>
          {loading ? 'Creating...' : 'Create Workspace'}
        </button>
      </form>

      {error && <p className="error-text">{error}</p>}
    </div>
  );
}