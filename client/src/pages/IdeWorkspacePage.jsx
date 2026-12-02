// client/src/pages/IdeWorkspacePage.jsx
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import Editor from '@monaco-editor/react';
import {
  AlertTriangle,
  ArrowLeft,
  ChevronDown,
  ChevronRight,
  Cpu,
  FileCode2,
  FilePlus2,
  Folder,
  FolderOpen,
  Play,
  RefreshCw,
  Save,
  Square,
  TerminalSquare,
  Trash2,
  X,
} from 'lucide-react';
import EditorTabs from '../components/EditorTabs';
import { TerminalPane } from '../components/TerminalPane';
import { useLspClient } from '../hooks/useLspClient';
import { api } from '../services/api';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:4000';

function inferLanguage(filePath = '') {
  const ext = filePath.split('.').pop()?.toLowerCase();
  const map = {
    js: 'javascript',
    jsx: 'javascript',
    ts: 'typescript',
    tsx: 'typescript',
    py: 'python',
    cpp: 'cpp',
    cc: 'cpp',
    cxx: 'cpp',
    h: 'cpp',
    json: 'json',
    md: 'markdown',
    html: 'html',
    css: 'css',
    sh: 'shell',
  };
  return map[ext] || 'plaintext';
}

function inferStreamRuntime(filePath = '', fallbackRuntime = '') {
  const ext = filePath.split('.').pop()?.toLowerCase();
  if (ext === 'py') return 'python';
  if (ext === 'cpp' || ext === 'cc' || ext === 'cxx' || ext === 'h' || ext === 'hpp') {
    return 'cpp';
  }
  if (ext === 'js' || ext === 'mjs' || ext === 'cjs') return 'node';

  const normalized = String(fallbackRuntime || '').toLowerCase();
  if (normalized.startsWith('py')) return 'python';
  if (normalized.startsWith('cpp') || normalized.startsWith('c++') || normalized.startsWith('gcc')) {
    return 'cpp';
  }
  return 'node';
}

function getFilePath(file) {
  if (file.path) return file.path;
  return file.folder ? `${file.folder}/${file.name}` : file.name;
}

function buildNestedTree(files) {
  const root = { type: 'folder', name: 'root', path: '', children: {} };

  files.forEach((file) => {
    const fullPath = getFilePath(file);
    const parts = fullPath.split('/').filter(Boolean);
    let current = root;

    parts.forEach((part, index) => {
      const isLeaf = index === parts.length - 1;
      const currentPath = parts.slice(0, index + 1).join('/');

      if (!current.children[part]) {
        current.children[part] = isLeaf
          ? { type: 'file', name: part, path: currentPath, file }
          : { type: 'folder', name: part, path: currentPath, children: {} };
      }
      if (!isLeaf) {
        current = current.children[part];
      }
    });
  });

  const sortLevel = (childrenObj) =>
    Object.values(childrenObj)
      .sort((a, b) => {
        if (a.type !== b.type) return a.type === 'folder' ? -1 : 1;
        return a.name.localeCompare(b.name);
      })
      .map((node) =>
        node.type === 'folder'
          ? { ...node, items: sortLevel(node.children) }
          : node
      );

  return sortLevel(root.children);
}

function buildRunCommand(activeFile, runtime = '') {
  const rawPath = (activeFile?.path || activeFile?.name || 'src/main.cpp')
    .replace(/\\/g, '/')
    .replace(/^\/+/, '')
    .replace(/^workspace\//, '');
  const containerPath = `/workspace/${rawPath}`;
  const ext = rawPath.split('.').pop()?.toLowerCase();
  const normalizedRuntime = String(runtime || '').toLowerCase();

  if (
    ext === 'cpp' ||
    ext === 'cc' ||
    ext === 'cxx' ||
    normalizedRuntime === 'cpp'
  ) {
    return `cd /workspace && g++ -std=c++20 -O2 "${containerPath}" -o /tmp/a.out && /tmp/a.out\r`;
  }
  if (ext === 'c') {
    return `cd /workspace && gcc -O2 "${containerPath}" -o /tmp/a.out && /tmp/a.out\r`;
  }
  if (ext === 'py' || normalizedRuntime === 'python') {
    return `cd /workspace && python3 "${containerPath}"\r`;
  }
  if (ext === 'js' || ext === 'mjs' || normalizedRuntime === 'node') {
    return `cd /workspace && node "${containerPath}"\r`;
  }

  return `cd /workspace && ls -la\r`;
}

export default function IdeWorkspacePage() {
  const { workspaceId } = useParams();
  const navigate = useNavigate();

  const editorRef = useRef(null);
  const monacoRef = useRef(null);
  const [monacoReady, setMonacoReady] = useState(false);

  const [workspaces, setWorkspaces] = useState([]);
  const [workspace, setWorkspace] = useState(null);
  const [files, setFiles] = useState([]);
  const [openTabIds, setOpenTabIds] = useState([]);
  const [activeFileId, setActiveFileId] = useState(null);
  const [dirtyFileIds, setDirtyFileIds] = useState([]);
  const [collapsedFolders, setCollapsedFolders] = useState({});
  const [isCreatingFile, setIsCreatingFile] = useState(false);
  const [newFilePath, setNewFilePath] = useState('');
  const [fileError, setFileError] = useState('');
  const [saving, setSaving] = useState(false);
  const [running, setRunning] = useState(false);
  const [loading, setLoading] = useState(true);
  const [runSignal, setRunSignal] = useState(null);
  const [sandboxStatus, setSandboxStatus] = useState({
    mode: 'connecting',
    connected: false,
    message: '',
  });
  const [syncBanner, setSyncBanner] = useState(null);

  const [runnerOpen, setRunnerOpen] = useState(false);
  const [runnerRuntime, setRunnerRuntime] = useState('python');
  const [runnerCode, setRunnerCode] = useState('');
  const [runnerStdin, setRunnerStdin] = useState('');
  const [runnerTimeoutMs, setRunnerTimeoutMs] = useState(8000);
  const [runnerStatus, setRunnerStatus] = useState('idle');
  const [runnerLogs, setRunnerLogs] = useState([]);
  const runnerAbortRef = useRef(null);

  const syncWorkspaceToContainer = useCallback(
    async (targetWsId = workspace?._id) => {
      if (!targetWsId) return null;

      try {
        const data =
          typeof api.syncWorkspace === 'function'
            ? await api.syncWorkspace(targetWsId)
            : await (async () => {
                const res = await fetch(
                  `${API_BASE}/api/workspaces/${targetWsId}/sync`,
                  {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                  }
                );

                if (!res.ok) {
                  const errBody = await res.json().catch(() => ({}));
                  throw new Error(
                    errBody.error ||
                      errBody.message ||
                      'Failed to sync workspace files to sandbox'
                  );
                }

                return res.json();
              })();

        if (data && data.synced === false) {
          setSyncBanner({
            type: 'warning',
            title:
              'Workspace files saved to database, but container sync was skipped.',
            detail:
              data.reason === 'no-active-container'
                ? 'No active Docker container is registered for this workspace. Start Docker Desktop and click "Reconnect Sandbox" in the terminal.'
                : data.message ||
                  'Sandbox container is not ready to receive workspace files.',
          });
          return data;
        }

        setSyncBanner(null);
        return data;
      } catch (err) {
        setSyncBanner({
          type: 'error',
          title: 'Container file sync failed (POST /api/workspaces/:id/sync).',
          detail:
            err?.response?.data?.message ||
            err?.message ||
            'Unable to sync files into /workspace inside the sandbox.',
        });
        throw err;
      }
    },
    [workspace?._id]
  );

  const loadWorkspace = useCallback(
    async (targetId) => {
      setLoading(true);
      setSyncBanner(null);
      try {
        const wsRes = await api.getWorkspaces();
        const wsList = Array.isArray(wsRes) ? wsRes : wsRes?.workspaces || [];
        setWorkspaces(wsList);

        const resolvedId =
          targetId && wsList.some((w) => w._id === targetId)
            ? targetId
            : wsList[0]?._id;

        if (!resolvedId) {
          setWorkspace(null);
          setFiles([]);
          return;
        }

        if (resolvedId !== workspaceId) {
          navigate(`/ide/${resolvedId}`, { replace: true });
        }

        const { workspace: wsDoc, files: wsFiles = [] } =
          await api.getWorkspace(resolvedId);

        const normalizedFiles = wsFiles.map((f) => ({
          ...f,
          id: f._id,
          path: getFilePath(f),
        }));

        setWorkspace(wsDoc);
        setFiles(normalizedFiles);

        const initialActiveId =
          wsDoc.activeFileId &&
          normalizedFiles.some((f) => f.id === wsDoc.activeFileId)
            ? wsDoc.activeFileId
            : normalizedFiles[0]?.id || null;

        setOpenTabIds(
          initialActiveId
            ? [
                initialActiveId,
                ...normalizedFiles
                  .filter((f) => f.id !== initialActiveId)
                  .slice(0, 1)
                  .map((f) => f.id),
              ]
            : []
        );
        setActiveFileId(initialActiveId);
        setDirtyFileIds([]);
        setFileError('');
      } finally {
        setLoading(false);
      }
    },
    [workspaceId, navigate]
  );

  useEffect(() => {
    loadWorkspace(workspaceId);
  }, [workspaceId, loadWorkspace]);

  const activeFile = useMemo(
    () => files.find((f) => f.id === activeFileId) || null,
    [files, activeFileId]
  );

  const activeLanguage = useMemo(
    () => activeFile?.language || inferLanguage(activeFile?.path || ''),
    [activeFile]
  );

  useLspClient({
    wsBaseUrl: API_BASE,
    workspaceId: workspace?._id,
    language: activeLanguage,
    activeFile,
    monacoRef,
    editorRef,
    monacoReady,
  });

  const openFiles = useMemo(
    () =>
      openTabIds
        .map((id) => files.find((f) => f.id === id))
        .filter(Boolean),
    [openTabIds, files]
  );

  const treeNodes = useMemo(() => buildNestedTree(files), [files]);

  const stopQuickRunner = useCallback(() => {
    if (runnerAbortRef.current) {
      runnerAbortRef.current.abort();
      runnerAbortRef.current = null;
    }
    setRunnerStatus((prev) => (prev === 'running' ? 'aborted' : prev));
  }, []);

  useEffect(() => {
    return () => {
      if (runnerAbortRef.current) {
        runnerAbortRef.current.abort();
        runnerAbortRef.current = null;
      }
    };
  }, []);

  const toggleQuickRunner = useCallback(() => {
    setRunnerOpen((prev) => {
      const next = !prev;
      if (next) {
        const activePath = activeFile?.path || activeFile?.name || '';
        setRunnerRuntime(inferStreamRuntime(activePath, workspace?.runtime));
        if (!runnerCode && typeof activeFile?.content === 'string') {
          setRunnerCode(activeFile.content);
        }
      }
      return next;
    });
  }, [activeFile, workspace?.runtime, runnerCode]);

  const handleLoadActiveIntoRunner = useCallback(() => {
    if (!activeFile) return;
    setRunnerRuntime(
      inferStreamRuntime(activeFile.path || activeFile.name, workspace?.runtime)
    );
    setRunnerCode(activeFile.content || '');
  }, [activeFile, workspace?.runtime]);

  const handleStreamScript = useCallback(
    async (e) => {
      e?.preventDefault?.();
      if (!runnerCode.trim() || runnerStatus === 'running') return;

      if (runnerAbortRef.current) {
        runnerAbortRef.current.abort();
      }

      const controller = new AbortController();
      runnerAbortRef.current = controller;

      setRunnerLogs([]);
      setRunnerStatus('running');

      const appendLog = (stream, text) => {
        setRunnerLogs((prev) => [
          ...prev,
          {
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            stream,
            text,
          },
        ]);
      };

      try {
        const res = await fetch(`${API_BASE}/api/execute/stream`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            runtime: runnerRuntime,
            code: runnerCode,
            stdin: runnerStdin,
            timeoutMs: Number(runnerTimeoutMs) || 8000,
          }),
          signal: controller.signal,
        });

        if (!res.ok || !res.body) {
          throw new Error(`HTTP ${res.status}: Failed to start execution stream.`);
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const blocks = buffer.split('\n\n');
          buffer = blocks.pop() || '';

          for (const block of blocks) {
            const dataLine = block
              .split('\n')
              .find((line) => line.startsWith('data:'));
            if (!dataLine) continue;

            const rawJson = dataLine.slice(5).trim();
            if (!rawJson) continue;

            let event;
            try {
              event = JSON.parse(rawJson);
            } catch {
              appendLog('sys', `${rawJson}\n`);
              continue;
            }

            if (event.type === 'status') {
              appendLog(
                'sys',
                `[${event.mode} | ${event.runtime} | timeout ${event.timeoutMs}ms]\n`
              );
            } else if (event.type === 'log') {
              appendLog(event.stream === 'stderr' ? 'stderr' : 'stdout', event.data);
            } else if (
              event.type === 'timeout' ||
              event.type === 'truncated' ||
              event.type === 'aborted'
            ) {
              appendLog('sys', `[${event.type}] ${event.message}\n`);
            } else if (event.type === 'error') {
              appendLog('stderr', `[error] ${event.message}\n`);
              setRunnerStatus('error');
            } else if (event.type === 'exit') {
              appendLog(
                'sys',
                `\n[exit code=${event.exitCode} | timedOut=${Boolean(event.timedOut)} | truncated=${Boolean(event.outputTruncated)}]\n`
              );
              setRunnerStatus(
                event.exitCode === 0 && !event.timedOut ? 'done' : 'error'
              );
            }
          }
        }
      } catch (err) {
        if (err?.name === 'AbortError') {
          appendLog('sys', '\n[aborted] Execution stream cancelled.\n');
          setRunnerStatus('aborted');
        } else {
          appendLog('stderr', `\n[stream error] ${err.message}\n`);
          setRunnerStatus('error');
        }
      } finally {
        if (runnerAbortRef.current === controller) {
          runnerAbortRef.current = null;
        }
      }
    },
    [runnerCode, runnerStatus, runnerRuntime, runnerStdin, runnerTimeoutMs]
  );

  const handleOpenFile = async (fileId) => {
    if (!openTabIds.includes(fileId)) {
      setOpenTabIds((prev) => [...prev, fileId]);
    }
    setActiveFileId(fileId);
    if (workspace?._id) {
      await api
        .updateWorkspace(workspace._id, { activeFileId: fileId })
        .catch(() => {});
    }
  };

  const handleCloseTab = (fileId) => {
    const updated = openTabIds.filter((id) => id !== fileId);
    setOpenTabIds(updated);
    if (activeFileId === fileId) {
      setActiveFileId(updated[updated.length - 1] || null);
    }
  };

  const handleEditorChange = (value) => {
    if (!activeFile) return;
    const nextContent = value ?? '';
    setFiles((prev) =>
      prev.map((f) =>
        f.id === activeFile.id ? { ...f, content: nextContent } : f
      )
    );
    setDirtyFileIds((prev) =>
      prev.includes(activeFile.id) ? prev : [...prev, activeFile.id]
    );
  };

  const handleSaveAll = useCallback(
    async ({ syncAfter = true } = {}) => {
      if (!workspace?._id) return;
      if (dirtyFileIds.length === 0 && !activeFile && !syncAfter) return;

      setSaving(true);
      setFileError('');
      try {
        const toSave =
          dirtyFileIds.length > 0
            ? files.filter((f) => dirtyFileIds.includes(f.id))
            : [];

        if (toSave.length > 0) {
          await Promise.all(
            toSave.map((f) =>
              api.updateFile(f._id, { content: f.content, isDirty: false })
            )
          );
          setDirtyFileIds([]);
        }

        if (syncAfter) {
          await syncWorkspaceToContainer(workspace._id);
        }
      } catch (err) {
        setFileError(err.message || 'Failed to save or sync workspace files.');
        throw err;
      } finally {
        setSaving(false);
      }
    },
    [workspace?._id, dirtyFileIds, activeFile, files, syncWorkspaceToContainer]
  );

  const handleRunCode = useCallback(async () => {
    if (!activeFile || !workspace?._id || running) return;

    setRunning(true);
    setFileError('');
    try {
      await handleSaveAll({ syncAfter: false });
      await syncWorkspaceToContainer(workspace._id);

      const command = buildRunCommand(activeFile, workspace.runtime);
      setRunSignal({
        id: Date.now(),
        command,
      });
    } catch (err) {
      setFileError(err.message || 'Could not prepare or run file in sandbox.');
    } finally {
      setRunning(false);
    }
  }, [
    activeFile,
    workspace?._id,
    workspace?.runtime,
    running,
    handleSaveAll,
    syncWorkspaceToContainer,
  ]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleSaveAll({ syncAfter: true }).catch(() => {});
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleSaveAll]);

  const handleCreateFile = async (e) => {
    e.preventDefault();
    const cleaned = newFilePath.trim().replace(/^\/+/, '');
    if (!cleaned || !workspace?._id) return;

    setFileError('');

    const existing = files.find((f) => f.path === cleaned);
    if (existing) {
      handleOpenFile(existing.id);
      setNewFilePath('');
      setIsCreatingFile(false);
      return;
    }

    try {
      const res = await api.createFile(workspace._id, {
        path: cleaned,
        name: cleaned.split('/').pop(),
        language: inferLanguage(cleaned),
        content: '',
      });
      const created = res.file || res;
      const normalized = {
        ...created,
        id: created._id || created.id,
        path: getFilePath(created),
      };

      setFiles((prev) => [...prev, normalized]);
      setOpenTabIds((prev) => [...prev, normalized.id]);
      setActiveFileId(normalized.id);
      setNewFilePath('');
      setIsCreatingFile(false);

      await syncWorkspaceToContainer(workspace._id).catch(() => {});
    } catch (err) {
      setFileError(err.message || 'Could not create file.');
    }
  };

  const handleDeleteFile = async (fileId) => {
    if (files.length <= 1) return;
    await api.deleteFile(fileId);
    const nextFiles = files.filter((f) => f.id !== fileId);
    const nextTabs = openTabIds.filter((id) => id !== fileId);
    const nextDirty = dirtyFileIds.filter((id) => id !== fileId);

    setFiles(nextFiles);
    setOpenTabIds(nextTabs);
    setDirtyFileIds(nextDirty);
    if (activeFileId === fileId) {
      setActiveFileId(nextTabs[nextTabs.length - 1] || nextFiles[0]?.id || null);
    }

    if (workspace?._id) {
      await syncWorkspaceToContainer(workspace._id).catch(() => {});
    }
  };

  const renderTreeNode = (node, depth = 0) => {
    const paddingLeft = 12 + depth * 12;

    if (node.type === 'folder') {
      const isCollapsed = !!collapsedFolders[node.path];
      return (
        <div key={node.path}>
          <button
            type="button"
            onClick={() =>
              setCollapsedFolders((prev) => ({
                ...prev,
                [node.path]: !prev[node.path],
              }))
            }
            style={{ paddingLeft }}
            className="w-full pr-2 py-1.5 flex items-center gap-1.5 text-slate-300 hover:bg-slate-800/60 font-medium text-left"
          >
            {isCollapsed ? (
              <ChevronRight className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            )}
            {isCollapsed ? (
              <Folder className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
            ) : (
              <FolderOpen className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
            )}
            <span className="truncate">{node.name}</span>
          </button>

          {!isCollapsed &&
            node.items.map((child) => renderTreeNode(child, depth + 1))}
        </div>
      );
    }

    const file = node.file;
    const active = file.id === activeFileId;
    const isDirty = dirtyFileIds.includes(file.id);

    return (
      <div
        key={file.id}
        style={{ paddingLeft }}
        onClick={() => handleOpenFile(file.id)}
        className={`group pr-2 py-1.5 flex items-center justify-between cursor-pointer transition-colors ${
          active
            ? 'bg-indigo-600/20 text-indigo-200 font-medium'
            : 'text-slate-400 hover:bg-slate-800/50 hover:text-slate-200'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <FileCode2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <span className="truncate">{node.name}</span>
          {isDirty && (
            <span
              title="Unsaved changes"
              className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0"
            />
          )}
        </div>

        {files.length > 1 && (
          <button
            type="button"
            title={`Delete ${file.path}`}
            onClick={(e) => {
              e.stopPropagation();
              handleDeleteFile(file.id);
            }}
            className="opacity-0 group-hover:opacity-100 p-0.5 text-slate-500 hover:text-rose-400 transition-opacity"
          >
            <Trash2 className="w-3 h-3" />
          </button>
        )}
      </div>
    );
  };

  if (loading) {
    return (
      <div className="h-[calc(100vh-4rem)] flex items-center justify-center bg-slate-950 text-sm text-slate-400">
        Loading workspace environment...
      </div>
    );
  }

  if (!workspace) {
    return (
      <div className="h-[calc(100vh-4rem)] flex flex-col items-center justify-center gap-4 bg-slate-950 text-slate-300">
        <p className="text-sm">No workspace available yet.</p>
        <Link
          to="/workspaces"
          className="rounded-lg bg-indigo-600 hover:bg-indigo-500 px-4 py-2 text-xs font-semibold text-white"
        >
          Create Your First Workspace
        </Link>
      </div>
    );
  }

  const showInactiveDockerBanner = sandboxStatus.mode === 'local-pty';
  const showSandboxErrorBanner = sandboxStatus.mode === 'error';
  const hasBanners =
    showInactiveDockerBanner || showSandboxErrorBanner || Boolean(syncBanner);

  return (
    <div className="h-[calc(100vh-4rem)] flex flex-col bg-slate-950 text-slate-100">
      <div className="h-12 bg-slate-900 border-b border-slate-800 px-4 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            to="/workspaces"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-white transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Workspaces
          </Link>
          <span className="text-slate-700">/</span>

          <select
            value={workspace._id}
            onChange={(e) => navigate(`/ide/${e.target.value}`)}
            className="bg-slate-950 border border-slate-700 rounded-md px-2.5 py-1 text-xs font-semibold text-white focus:border-indigo-500 focus:outline-none"
          >
            {workspaces.map((ws) => (
              <option key={ws._id} value={ws._id}>
                {ws.name}
              </option>
            ))}
          </select>

          <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded bg-indigo-500/10 text-indigo-300 border border-indigo-500/20 text-xs">
            <Cpu className="w-3 h-3" />
            {workspace.runtime}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleQuickRunner}
            title="Toggle Quick Script Stream Runner"
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium border transition-colors ${
              runnerOpen
                ? 'bg-sky-600/20 text-sky-200 border-sky-500/40'
                : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
            }`}
          >
            <TerminalSquare className="w-3.5 h-3.5 text-sky-400" />
            Stream Runner
          </button>

          <button
            type="button"
            onClick={() => handleSaveAll({ syncAfter: true }).catch(() => {})}
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 transition-colors"
          >
            <Save className="w-3.5 h-3.5 text-indigo-400" />
            {saving
              ? 'Saving...'
              : `Save${dirtyFileIds.length > 0 ? ` (${dirtyFileIds.length})` : ''}`}
          </button>

          <button
            type="button"
            onClick={handleRunCode}
            disabled={!activeFile || running || saving}
            title="Save, sync files to sandbox, and run active file"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white transition-colors"
          >
            <Play className="w-3.5 h-3.5" />
            {running ? 'Running...' : 'Run'}
          </button>
        </div>
      </div>

      <div className="flex-1 flex min-h-0">
        <aside className="w-60 bg-slate-900/80 border-r border-slate-800 flex flex-col shrink-0">
          <div className="h-10 px-3 border-b border-slate-800 flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Explorer
            </span>
            <button
              type="button"
              onClick={() => {
                setFileError('');
                setIsCreatingFile((v) => !v);
              }}
              title="New File"
              className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-white"
            >
              <FilePlus2 className="w-4 h-4" />
            </button>
          </div>

          {isCreatingFile && (
            <form
              onSubmit={handleCreateFile}
              className="p-2 border-b border-slate-800 bg-slate-950 space-y-1.5"
            >
              <input
                type="text"
                value={newFilePath}
                onChange={(e) => {
                  setNewFilePath(e.target.value);
                  if (fileError) setFileError('');
                }}
                placeholder="e.g. src/hello.cpp"
                autoFocus
                className="w-full px-2 py-1 text-xs bg-slate-900 border border-slate-700 rounded text-white focus:outline-none focus:border-indigo-500"
              />
              {fileError && (
                <p className="text-[11px] text-rose-400 leading-tight">{fileError}</p>
              )}
            </form>
          )}

          <div className="flex-1 overflow-y-auto py-2 text-xs">
            {treeNodes.map((node) => renderTreeNode(node, 0))}
          </div>
        </aside>

        <div className="flex-1 flex flex-col min-w-0">
          {hasBanners && (
            <div className="flex flex-col gap-2 px-3 pt-2 bg-slate-950">
              {showInactiveDockerBanner && (
                <div
                  role="alert"
                  className="flex items-start justify-between gap-3 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-200"
                >
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                    <div>
                      <p className="font-medium text-amber-100">
                        Inactive Docker Sandbox — Running in Local Shell Fallback Mode
                      </p>
                      <p className="mt-0.5 text-amber-200/80">
                        No active Docker container is running for this session, so
                        container file sync and isolated runtime execution are
                        unavailable. Start Docker Desktop, then click{' '}
                        <span className="font-semibold text-amber-100">
                          Reconnect Sandbox
                        </span>{' '}
                        in the terminal header.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {showSandboxErrorBanner && (
                <div
                  role="alert"
                  className="flex items-start justify-between gap-3 rounded-md border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200"
                >
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                    <div>
                      <p className="font-medium text-rose-100">
                        Sandbox Terminal Connection Error
                      </p>
                      <p className="mt-0.5 text-rose-200/85">
                        {sandboxStatus.message ||
                          'Failed to connect to the sandbox WebSocket terminal.'}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {syncBanner && (
                <div
                  role="alert"
                  className={`flex items-start justify-between gap-3 rounded-md border px-3 py-2 text-xs ${
                    syncBanner.type === 'error'
                      ? 'border-rose-500/40 bg-rose-500/10 text-rose-200'
                      : 'border-amber-500/40 bg-amber-500/10 text-amber-200'
                  }`}
                >
                  <div className="flex items-start gap-2">
                    <RefreshCw
                      className={`mt-0.5 h-4 w-4 shrink-0 ${
                        syncBanner.type === 'error'
                          ? 'text-rose-400'
                          : 'text-amber-400'
                      }`}
                    />
                    <div>
                      <p className="font-medium">{syncBanner.title}</p>
                      <p className="mt-0.5 opacity-85">{syncBanner.detail}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSyncBanner(null)}
                    aria-label="Dismiss sync banner"
                    className="rounded p-0.5 opacity-75 hover:opacity-100"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>
          )}

          <EditorTabs
            openFiles={openFiles}
            activeFileId={activeFileId}
            dirtyFileIds={dirtyFileIds}
            onSelectTab={setActiveFileId}
            onCloseTab={handleCloseTab}
          />

          <div className="flex-1 min-h-0">
            {activeFile ? (
              <Editor
                height="100%"
                theme="vs-dark"
                path={activeFile.path}
                language={activeLanguage}
                value={activeFile.content}
                onChange={handleEditorChange}
                onMount={(editor, monaco) => {
                  editorRef.current = editor;
                  monacoRef.current = monaco;
                  setMonacoReady(true);
                }}
                options={{
                  fontSize: 14,
                  minimap: { enabled: false },
                  scrollBeyondLastLine: false,
                  automaticLayout: true,
                  tabSize: 2,
                }}
              />
            ) : (
              <div className="h-full flex items-center justify-center text-sm text-slate-500">
                Select or create a file in the Explorer to start editing.
              </div>
            )}
          </div>

          {runnerOpen && (
            <section
              aria-label="Quick Script Stream Runner"
              className="border-t border-slate-800 bg-slate-900 px-3 py-2.5 flex flex-col gap-2 shrink-0"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-sky-300">
                    Quick Script Runner
                  </span>

                  <select
                    value={runnerRuntime}
                    onChange={(e) => setRunnerRuntime(e.target.value)}
                    disabled={runnerStatus === 'running'}
                    className="bg-slate-950 border border-slate-700 rounded px-2 py-1 text-xs text-slate-100"
                  >
                    <option value="python">Python (3.12)</option>
                    <option value="node">Node.js (20)</option>
                    <option value="cpp">C++ (g++ / C++20)</option>
                  </select>

                  <input
                    type="number"
                    min={1000}
                    max={30000}
                    step={500}
                    value={runnerTimeoutMs}
                    onChange={(e) => setRunnerTimeoutMs(e.target.value)}
                    disabled={runnerStatus === 'running'}
                    title="Execution timeout in milliseconds"
                    className="w-24 bg-slate-950 border border-slate-700 rounded px-2 py-1 text-xs text-slate-100"
                  />

                  {activeFile && (
                    <button
                      type="button"
                      onClick={handleLoadActiveIntoRunner}
                      disabled={runnerStatus === 'running'}
                      className="px-2 py-1 text-xs rounded bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 disabled:opacity-50"
                    >
                      Load Active File
                    </button>
                  )}

                  <span className="text-[11px] text-slate-400 capitalize">
                    Status: {runnerStatus}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  {runnerStatus === 'running' ? (
                    <button
                      type="button"
                      onClick={stopQuickRunner}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded bg-rose-600 hover:bg-rose-500 text-white"
                    >
                      <Square className="w-3 h-3" />
                      Stop
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleStreamScript}
                      disabled={!runnerCode.trim()}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white"
                    >
                      <Play className="w-3 h-3" />
                      Run Stream
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      stopQuickRunner();
                      setRunnerLogs([]);
                      setRunnerStatus('idle');
                    }}
                    className="px-2 py-1 text-xs rounded bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700"
                  >
                    Clear
                  </button>

                  <button
                    type="button"
                    onClick={() => setRunnerOpen(false)}
                    aria-label="Close Quick Script Runner"
                    className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
                <div className="flex flex-col gap-1.5">
                  <textarea
                    rows={4}
                    value={runnerCode}
                    onChange={(e) => setRunnerCode(e.target.value)}
                    placeholder="Enter a short Python, Node.js, or C++ script to stream stdout/stderr..."
                    className="w-full font-mono text-xs bg-slate-950 border border-slate-700 rounded p-2 text-slate-100 focus:outline-none focus:border-sky-500"
                  />
                  <input
                    type="text"
                    value={runnerStdin}
                    onChange={(e) => setRunnerStdin(e.target.value)}
                    placeholder="Optional stdin..."
                    className="w-full font-mono text-xs bg-slate-950 border border-slate-700 rounded px-2 py-1 text-slate-200 focus:outline-none focus:border-sky-500"
                  />
                </div>

                <div className="font-mono text-xs bg-black border border-slate-800 rounded p-2 h-32 overflow-y-auto whitespace-pre-wrap">
                  {runnerLogs.length === 0 ? (
                    <span className="text-slate-500">
                      Live stdout / stderr stream output will appear here...
                    </span>
                  ) : (
                    runnerLogs.map((entry) => (
                      <span
                        key={entry.id}
                        className={
                          entry.stream === 'stderr'
                            ? 'text-rose-400'
                            : entry.stream === 'sys'
                            ? 'text-amber-300'
                            : 'text-emerald-300'
                        }
                      >
                        {entry.text}
                      </span>
                    ))
                  )}
                </div>
              </div>
            </section>
          )}

          <div className="h-52 bg-slate-950 border-t border-slate-800 flex flex-col shrink-0">
            <TerminalPane
              workspaceId={workspace._id}
              runtime={workspace.runtime || 'node'}
              runSignal={runSignal}
              onStatusChange={setSandboxStatus}
            />
          </div>
        </div>
      </div>
    </div>
  );
}