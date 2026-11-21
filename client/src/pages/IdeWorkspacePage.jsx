import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import Editor from '@monaco-editor/react';
import {
  ArrowLeft,
  ChevronDown,
  ChevronRight,
  Cpu,
  FileCode2,
  FilePlus2,
  Folder,
  Play,
  RotateCcw,
  Save,
  Terminal,
} from 'lucide-react';
import EditorTabs from '../components/EditorTabs';
import { INITIAL_WORKSPACES } from '../data/mockWorkspaces';

const WORKSPACES_STORAGE_KEY = 'forgecloud_workspaces_list_v1';
const STORAGE_PREFIX = 'forgecloud_workspace_files_v1_';

function loadAllWorkspaces() {
  try {
    const saved = localStorage.getItem(WORKSPACES_STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // Fallback to initial fixtures on parse/storage error
  }
  return INITIAL_WORKSPACES;
}

function inferLanguage(filePath) {
  const ext = filePath.split('.').pop()?.toLowerCase();
  const map = {
    js: 'javascript',
    jsx: 'javascript',
    ts: 'typescript',
    tsx: 'typescript',
    py: 'python',
    cpp: 'cpp',
    cc: 'cpp',
    h: 'cpp',
    json: 'json',
    md: 'markdown',
    html: 'html',
    css: 'css',
    sh: 'shell',
  };
  return map[ext] || 'plaintext';
}

export default function IdeWorkspacePage() {
  const { workspaceId } = useParams();

  const workspace = useMemo(() => {
    const allWorkspaces = loadAllWorkspaces();
    return (
      allWorkspaces.find((ws) => ws.id === workspaceId) ||
      allWorkspaces[0] ||
      INITIAL_WORKSPACES[0]
    );
  }, [workspaceId]);

  const storageKey = `${STORAGE_PREFIX}${workspace.id}`;

  const [files, setFiles] = useState(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // Fallback to workspace files if localStorage fails
    }
    return workspace.files || [];
  });

  const [openTabIds, setOpenTabIds] = useState(() =>
    files.slice(0, 2).map((f) => f.id)
  );
  const [activeFileId, setActiveFileId] = useState(() => files[0]?.id || null);
  const [dirtyFileIds, setDirtyFileIds] = useState([]);
  const [collapsedFolders, setCollapsedFolders] = useState({});
  const [isCreatingFile, setIsCreatingFile] = useState(false);
  const [newFilePath, setNewFilePath] = useState('');
  const [consoleLogs, setConsoleLogs] = useState([
    `[sandbox:${workspace.id}] Container ready (${workspace.runtime} • ${workspace.cpu} / ${workspace.memory})`,
  ]);

  useEffect(() => {
    let loadedFiles = workspace.files || [];
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          loadedFiles = parsed;
        }
      }
    } catch {
      // Ignore storage parse errors
    }
    setFiles(loadedFiles);
    setOpenTabIds(loadedFiles.slice(0, 2).map((f) => f.id));
    setActiveFileId(loadedFiles[0]?.id || null);
    setDirtyFileIds([]);
    setConsoleLogs([
      `[sandbox:${workspace.id}] Container ready (${workspace.runtime} • ${workspace.cpu} / ${workspace.memory})`,
    ]);
  }, [workspace, storageKey]);

  const activeFile = useMemo(
    () => files.find((f) => f.id === activeFileId) || null,
    [files, activeFileId]
  );

  const openFiles = useMemo(
    () =>
      openTabIds
        .map((id) => files.find((f) => f.id === id))
        .filter(Boolean),
    [openTabIds, files]
  );

  const groupedTree = useMemo(() => {
    const folders = {};
    const rootFiles = [];

    files.forEach((file) => {
      const slashIndex = file.path.indexOf('/');
      if (slashIndex === -1) {
        rootFiles.push(file);
      } else {
        const folderName = file.path.slice(0, slashIndex);
        if (!folders[folderName]) folders[folderName] = [];
        folders[folderName].push(file);
      }
    });

    return { folders, rootFiles };
  }, [files]);

  const syncWorkspaceRecord = (nextFiles) => {
    try {
      const allWorkspaces = loadAllWorkspaces();
      const updatedList = allWorkspaces.map((item) =>
        item.id === workspace.id
          ? { ...item, files: nextFiles, updatedAt: 'Just now' }
          : item
      );
      localStorage.setItem(WORKSPACES_STORAGE_KEY, JSON.stringify(updatedList));
    } catch {
      // Ignore storage write errors
    }
  };

  const handleSaveAll = () => {
    localStorage.setItem(storageKey, JSON.stringify(files));
    syncWorkspaceRecord(files);
    setDirtyFileIds([]);
    const time = new Date().toLocaleTimeString();
    setConsoleLogs((prev) => [
      ...prev,
      `[${time}] Saved workspace state to localStorage (${files.length} files synced).`,
    ]);
  };

  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleSaveAll();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  });

  const handleOpenFile = (fileId) => {
    if (!openTabIds.includes(fileId)) {
      setOpenTabIds((prev) => [...prev, fileId]);
    }
    setActiveFileId(fileId);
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

  const handleResetWorkspace = () => {
    const defaultFiles = workspace.files || [];
    localStorage.removeItem(storageKey);
    setFiles(defaultFiles);
    setOpenTabIds(defaultFiles.slice(0, 2).map((f) => f.id));
    setActiveFileId(defaultFiles[0]?.id || null);
    setDirtyFileIds([]);
    setConsoleLogs((prev) => [
      ...prev,
      `[reset] Restored default template files for ${workspace.name}.`,
    ]);
  };

  const handleCreateFile = (e) => {
    e.preventDefault();
    const cleaned = newFilePath.trim().replace(/^\/+/, '');
    if (!cleaned) return;

    const existing = files.find((f) => f.path === cleaned);
    if (existing) {
      handleOpenFile(existing.id);
      setNewFilePath('');
      setIsCreatingFile(false);
      return;
    }

    const created = {
      id: `file-${Date.now()}`,
      path: cleaned,
      language: inferLanguage(cleaned),
      content: `// ${cleaned}\n`,
    };

    const nextFiles = [...files, created];
    setFiles(nextFiles);
    localStorage.setItem(storageKey, JSON.stringify(nextFiles));
    syncWorkspaceRecord(nextFiles);
    setOpenTabIds((prev) => [...prev, created.id]);
    setActiveFileId(created.id);
    setNewFilePath('');
    setIsCreatingFile(false);
  };

  const handleRunActiveFile = () => {
    if (!activeFile) return;
    handleSaveAll();
    const time = new Date().toLocaleTimeString();
    setConsoleLogs((prev) => [
      ...prev,
      `[${time}] $ sandbox-exec --container=${workspace.id} ${activeFile.path}`,
      `[stdout] Executed ${activeFile.path} (${activeFile.content.split('\n').length} lines) — Exit code 0`,
    ]);
  };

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
          <span className="font-semibold text-sm text-white truncate">
            {workspace.name}
          </span>
          <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded bg-indigo-500/10 text-indigo-300 border border-indigo-500/20 text-xs">
            <Cpu className="w-3 h-3" />
            {workspace.runtime}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleResetWorkspace}
            title="Reset to template defaults"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </button>

          <button
            type="button"
            onClick={handleSaveAll}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 transition-colors"
          >
            <Save className="w-3.5 h-3.5 text-indigo-400" />
            Save{dirtyFileIds.length > 0 ? ` (${dirtyFileIds.length})` : ''}
          </button>

          <button
            type="button"
            onClick={handleRunActiveFile}
            disabled={!activeFile}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white transition-colors"
          >
            <Play className="w-3.5 h-3.5" />
            Run File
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
              onClick={() => setIsCreatingFile((v) => !v)}
              title="New File"
              className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-white"
            >
              <FilePlus2 className="w-4 h-4" />
            </button>
          </div>

          {isCreatingFile && (
            <form
              onSubmit={handleCreateFile}
              className="p-2 border-b border-slate-800 bg-slate-950"
            >
              <input
                type="text"
                value={newFilePath}
                onChange={(e) => setNewFilePath(e.target.value)}
                placeholder="e.g. src/utils.js"
                autoFocus
                className="w-full px-2 py-1 text-xs bg-slate-900 border border-slate-700 rounded text-white focus:outline-none focus:border-indigo-500"
              />
            </form>
          )}

          <div className="flex-1 overflow-y-auto py-2 text-xs">
            {Object.entries(groupedTree.folders).map(([folderName, folderFiles]) => {
              const isCollapsed = !!collapsedFolders[folderName];
              return (
                <div key={folderName} className="mb-1">
                  <button
                    type="button"
                    onClick={() =>
                      setCollapsedFolders((prev) => ({
                        ...prev,
                        [folderName]: !prev[folderName],
                      }))
                    }
                    className="w-full px-3 py-1.5 flex items-center gap-1.5 text-slate-300 hover:bg-slate-800/60 font-medium"
                  >
                    {isCollapsed ? (
                      <ChevronRight className="w-3.5 h-3.5 text-slate-500" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
                    )}
                    <Folder className="w-3.5 h-3.5 text-indigo-400" />
                    <span>{folderName}</span>
                  </button>

                  {!isCollapsed &&
                    folderFiles.map((file) => {
                      const active = file.id === activeFileId;
                      return (
                        <button
                          key={file.id}
                          type="button"
                          onClick={() => handleOpenFile(file.id)}
                          className={`w-full pl-8 pr-3 py-1.5 flex items-center gap-2 text-left transition-colors ${
                            active
                              ? 'bg-indigo-600/20 text-indigo-200 font-medium'
                              : 'text-slate-400 hover:bg-slate-800/50 hover:text-slate-200'
                          }`}
                        >
                          <FileCode2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="truncate">
                            {file.path.slice(folderName.length + 1)}
                          </span>
                        </button>
                      );
                    })}
                </div>
              );
            })}

            {groupedTree.rootFiles.map((file) => {
              const active = file.id === activeFileId;
              return (
                <button
                  key={file.id}
                  type="button"
                  onClick={() => handleOpenFile(file.id)}
                  className={`w-full px-3 py-1.5 flex items-center gap-2 text-left transition-colors ${
                    active
                      ? 'bg-indigo-600/20 text-indigo-200 font-medium'
                      : 'text-slate-400 hover:bg-slate-800/50 hover:text-slate-200'
                  }`}
                >
                  <FileCode2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span className="truncate">{file.path}</span>
                </button>
              );
            })}
          </div>
        </aside>

        <div className="flex-1 flex flex-col min-w-0">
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
                language={activeFile.language || inferLanguage(activeFile.path)}
                value={activeFile.content}
                onChange={handleEditorChange}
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

          <div className="h-40 bg-slate-950 border-t border-slate-800 flex flex-col shrink-0">
            <div className="h-8 px-4 bg-slate-900 border-b border-slate-800 flex items-center justify-between text-xs text-slate-400">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <Terminal className="w-3.5 h-3.5 text-emerald-400" />
                Sandbox Console Output
              </span>
              <button
                type="button"
                onClick={() => setConsoleLogs([])}
                className="text-slate-500 hover:text-slate-300"
              >
                Clear
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-3 font-mono text-xs space-y-1 text-slate-300">
              {consoleLogs.length === 0 ? (
                <div className="text-slate-600">Console cleared.</div>
              ) : (
                consoleLogs.map((line, idx) => (
                  <div key={idx} className="leading-relaxed">
                    {line}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}