// client/src/pages/IdeWorkspacePage.jsx
import { runWasmFallback } from '../services/wasmFallback';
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
  FolderPlus,
  Pencil,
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
import { useYjsMonaco } from '../hooks/useYjsMonaco';
import { api } from '../services/api';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:4000';
const YJS_WS_URL =
  import.meta.env.VITE_YJS_WS_URL ||
  `${API_BASE.replace(/^http/, 'ws')}/yjs`;

const FILE_BACKUP_PREFIX = 'forgecloud_ws_backup_v1_';

function readWorkspaceBackup(workspaceId) {
  if (!workspaceId) return {};
  try {
    const raw = localStorage.getItem(`${FILE_BACKUP_PREFIX}${workspaceId}`);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function getFileLookupKeys(file) {
  if (!file) return [];
  const pathKey = getFilePath(file);
  return [file._id, file.id, pathKey].filter(Boolean);
}

function getBackedUpContentForFile(workspaceId, file, backupMap = null) {
  if (!workspaceId || !file || isFolderNode(file)) return null;
  const map = backupMap || readWorkspaceBackup(workspaceId);
  const keys = getFileLookupKeys(file);

  for (const key of keys) {
    const val = map[key];
    if (typeof val === 'string' && val.trim().length > 0) {
      return val;
    }
    if (
      val &&
      typeof val === 'object' &&
      typeof val.content === 'string' &&
      val.content.trim().length > 0
    ) {
      return val.content;
    }
  }
  return null;
}

function writeWorkspaceBackup(workspaceId, filesList = []) {
  if (!workspaceId) return;
  try {
    const existing = readWorkspaceBackup(workspaceId);
    const map = { ...existing };

    for (const f of filesList) {
      if (!f || isFolderNode(f)) continue;
      if (typeof f.content !== 'string') continue;

      const keys = getFileLookupKeys(f);
      const backedUp = getBackedUpContentForFile(workspaceId, f, existing);

      const finalContent =
        f.content.trim().length === 0 &&
        typeof backedUp === 'string' &&
        backedUp.trim().length > 0
          ? backedUp
          : f.content;

      for (const key of keys) {
        map[key] = finalContent;
      }
    }

    localStorage.setItem(`${FILE_BACKUP_PREFIX}${workspaceId}`, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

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

function isFolderNode(item) {
  return item?.nodeType === 'folder' || item?.type === 'folder';
}

function buildNestedTree(files) {
  const root = { type: 'folder', name: 'root', path: '', children: {} };

  files.forEach((item) => {
    if (!isFolderNode(item)) return;
    const folderPath = getFilePath(item).replace(/^\/+|\/+$/g, '');
    if (!folderPath) return;
    const parts = folderPath.split('/').filter(Boolean);
    let current = root;

    parts.forEach((part, index) => {
      const currentPath = parts.slice(0, index + 1).join('/');
      if (!current.children[part]) {
        current.children[part] = {
          type: 'folder',
          name: part,
          path: currentPath,
          node: index === parts.length - 1 ? item : null,
          children: {},
        };
      } else if (index === parts.length - 1 && !current.children[part].node) {
        current.children[part].node = item;
      }
      current = current.children[part];
    });
  });

  files.forEach((file) => {
    if (isFolderNode(file)) return;
    const fullPath = getFilePath(file).replace(/^\/+|\/+$/g, '');
    const parts = fullPath.split('/').filter(Boolean);
    let current = root;

    parts.forEach((part, index) => {
      const isLeaf = index === parts.length - 1;
      const currentPath = parts.slice(0, index + 1).join('/');

      if (!current.children[part]) {
        current.children[part] = isLeaf
          ? { type: 'file', name: part, path: currentPath, file }
          : { type: 'folder', name: part, path: currentPath, node: null, children: {} };
      } else if (isLeaf) {
        current.children[part] = {
          ...current.children[part],
          type: 'file',
          file,
        };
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
  const buildDir = '/workspace/.build';
  const binPath = `${buildDir}/a.out`;
  const ext = rawPath.split('.').pop()?.toLowerCase();
  const normalizedRuntime = String(runtime || '').toLowerCase();

  if (
    ext === 'cpp' ||
    ext === 'cc' ||
    ext === 'cxx' ||
    normalizedRuntime === 'cpp'
  ) {
    return `cd /workspace && mkdir -p "${buildDir}" && g++ -std=c++20 "${containerPath}" -o "${binPath}" && "${binPath}"\r`;
  }
  if (ext === 'c') {
    return `cd /workspace && mkdir -p "${buildDir}" && gcc "${containerPath}" -o "${binPath}" && "${binPath}"\r`;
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
  const pythonCompletionRegisteredRef = useRef(false);
  const ignoreNextEditorChangeRef = useRef(false);
  const lastLoadedContentRef = useRef('');

  const [monacoReady, setMonacoReady] = useState(false);
  const [activeEditorInstance, setActiveEditorInstance] = useState(null);
  const [activeModelInstance, setActiveModelInstance] = useState(null);

  const [workspaces, setWorkspaces] = useState([]);
  const [workspace, setWorkspace] = useState(null);
  const [files, setFiles] = useState([]);
  const [openTabIds, setOpenTabIds] = useState([]);
  const [activeFileId, setActiveFileId] = useState(null);
  const [dirtyFileIds, setDirtyFileIds] = useState([]);
  const [collapsedFolders, setCollapsedFolders] = useState({});
  const [selectedFolderPath, setSelectedFolderPath] = useState('src');

  const [createMode, setCreateMode] = useState(null);
  const [newEntryPath, setNewEntryPath] = useState('');
  const [renamingKey, setRenamingKey] = useState(null);
  const [renameValue, setRenameValue] = useState('');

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

  const filesRef = useRef(files);
  filesRef.current = files;
  const dirtyRef = useRef(dirtyFileIds);
  dirtyRef.current = dirtyFileIds;
  const activeFileIdRef = useRef(activeFileId);
  activeFileIdRef.current = activeFileId;

  useEffect(() => {
    const handleUnhandledRejection = (event) => {
      const reason = event?.reason;
      const isMonacoCanceled =
        reason === 'Canceled' ||
        reason?.name === 'Canceled' ||
        reason?.message === 'Canceled';

      if (isMonacoCanceled) {
        event.preventDefault();
      }
    };

    window.addEventListener('unhandledrejection', handleUnhandledRejection);
    return () => {
      window.removeEventListener('unhandledrejection', handleUnhandledRejection);
    };
  }, []);

  const syncWorkspaceToContainer = useCallback(
    async (targetWsId = workspace?._id) => {
      if (!targetWsId) return null;
      try {
        const res = await fetch(`${API_BASE}/api/workspaces/${targetWsId}/sync`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.error || data.message || 'Sync failed');
        }
        if (data?.synced === false) {
          setSyncBanner({
            type: 'warning',
            title: 'Saved to DB; container sync skipped.',
            detail:
              data.reason === 'no-active-container'
                ? 'No active container registered. Click Reconnect Sandbox in terminal.'
                : data.message || 'Sandbox container not ready.',
          });
          return data;
        }
        setSyncBanner(null);
        return data;
      } catch (err) {
        setSyncBanner({
          type: 'error',
          title: 'Container file sync failed.',
          detail: err?.message || 'Unable to sync files into /workspace.',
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
          setDirtyFileIds([]);
          return;
        }

        if (resolvedId !== workspaceId) {
          navigate(`/ide/${resolvedId}`, { replace: true });
        }

        const { workspace: wsDoc, files: wsFiles = [] } =
          await api.getWorkspace(resolvedId);

        const backupMap = readWorkspaceBackup(resolvedId);
        const normalizedFiles = wsFiles.map((f) => {
          const id = f._id || f.id;
          const pathKey = getFilePath(f);
          const backedUpContent = getBackedUpContentForFile(
            resolvedId,
            { ...f, id, path: pathKey },
            backupMap
          );

          const serverContent = typeof f.content === 'string' ? f.content : '';
          const hasBackupContent =
            typeof backedUpContent === 'string' && backedUpContent.length > 0;

          const resolvedContent = hasBackupContent ? backedUpContent : serverContent;

          return {
            ...f,
            id,
            path: pathKey,
            content: resolvedContent,
          };
        });

        writeWorkspaceBackup(resolvedId, normalizedFiles);

        const selectableFiles = normalizedFiles.filter((f) => !isFolderNode(f));

        ignoreNextEditorChangeRef.current = true;
        setWorkspace(wsDoc);
        setFiles(normalizedFiles);

        const initialActiveId =
          wsDoc.activeFileId &&
          selectableFiles.some((f) => f.id === wsDoc.activeFileId)
            ? wsDoc.activeFileId
            : selectableFiles[0]?.id || null;

        const initialFile = selectableFiles.find((f) => f.id === initialActiveId);
        lastLoadedContentRef.current =
          typeof initialFile?.content === 'string' ? initialFile.content : '';

        setOpenTabIds(initialActiveId ? [initialActiveId] : []);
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
    () => files.find((f) => f.id === activeFileId && !isFolderNode(f)) || null,
    [files, activeFileId]
  );

  const activeLanguage = useMemo(
    () => activeFile?.language || inferLanguage(activeFile?.path || ''),
    [activeFile]
  );

  useEffect(() => {
    if (!activeFile) return;
    ignoreNextEditorChangeRef.current = true;
    lastLoadedContentRef.current =
      typeof activeFile.content === 'string' ? activeFile.content : '';

    const editor = editorRef.current;
    if (
      editor &&
      typeof editor.getValue === 'function' &&
      typeof editor.setValue === 'function' &&
      workspace?._id
    ) {
      const backedUpVal = getBackedUpContentForFile(workspace._id, activeFile);
      const desiredContent =
        typeof backedUpVal === 'string' && backedUpVal.length > 0
          ? backedUpVal
          : typeof activeFile.content === 'string'
          ? activeFile.content
          : '';

      const currentEditorVal = editor.getValue();
      if (
        desiredContent.length > 0 &&
        (!currentEditorVal || currentEditorVal.trim() === '')
      ) {
        editor.setValue(desiredContent);
      }
    }

    const timer = setTimeout(() => {
      ignoreNextEditorChangeRef.current = false;
    }, 150);
    return () => clearTimeout(timer);
  }, [activeFile?.id, workspace?._id, activeEditorInstance]);

  useEffect(() => {
    if (!activeEditorInstance || !activeFile) {
      setActiveModelInstance(null);
      return;
    }
    setActiveModelInstance(activeEditorInstance.getModel?.() || null);
  }, [activeEditorInstance, activeFile?.id, activeFile?.path, activeLanguage]);

  const handlePersistCollabFile = useCallback(async (nextContent) => {
    const file = filesRef.current.find(
      (f) => f.id === activeFileIdRef.current && !isFolderNode(f)
    );
    if (!file?._id || typeof nextContent !== 'string') return;
    await api
      .updateFile(file._id, { content: nextContent, isDirty: false })
      .catch(() => {});
  }, []);

  useYjsMonaco({
    editor: activeEditorInstance,
    model: activeModelInstance,
    wsUrl: YJS_WS_URL,
    workspaceId: workspace?._id,
    filePath: activeFile?.path,
    onPersist: handlePersistCollabFile,
    debounceMs: 2000,
  });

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
        .map((id) => files.find((f) => f.id === id && !isFolderNode(f)))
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
        const liveText = editorRef.current?.getValue?.();
        if (!runnerCode && typeof liveText === 'string') {
          setRunnerCode(liveText);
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
    const liveText = editorRef.current?.getValue?.() ?? activeFile.content ?? '';
    setRunnerCode(liveText);
  }, [activeFile, workspace?.runtime]);

  const handleStreamScript = useCallback(
    async (e) => {
      e?.preventDefault?.();
      if (!runnerCode.trim() || runnerStatus === 'running') return;
      if (runnerAbortRef.current) runnerAbortRef.current.abort();

      const controller = new AbortController();
      runnerAbortRef.current = controller;
      setRunnerLogs([]);
      setRunnerStatus('running');

      const appendLog = (stream, text) => {
        setRunnerLogs((prev) => [
          ...prev,
          { id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, stream, text },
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
            const dataLine = block.split('\n').find((line) => line.startsWith('data:'));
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
              appendLog('sys', `[${event.mode} | ${event.runtime} | timeout ${event.timeoutMs}ms]\n`);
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
              setRunnerStatus(event.exitCode === 0 && !event.timedOut ? 'done' : 'error');
            }
          }
        }
      } catch (err) {
        if (err?.name === 'AbortError') {
          appendLog('sys', '\n[aborted] Execution stream cancelled.\n');
          setRunnerStatus('aborted');
        } else {
          appendLog(
            'sys',
            `\n[stream error] ${err.message} — running client-side WASM fallback...\n`
          );
          try {
            const fallbackRes = await runWasmFallback({
              runtime: runnerRuntime,
              code: runnerCode,
              stdin: runnerStdin,
              onLog: appendLog,
            });
            setRunnerStatus(fallbackRes?.ok ? 'done' : 'error');
          } catch (fallbackErr) {
            appendLog('stderr', `\n[wasm-fallback error] ${fallbackErr.message}\n`);
            setRunnerStatus('error');
          }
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
    const target = filesRef.current.find((f) => f.id === fileId);
    if (target) {
      const parts = getFilePath(target).split('/').filter(Boolean);
      setSelectedFolderPath(parts.length > 1 ? parts.slice(0, -1).join('/') : '');
      ignoreNextEditorChangeRef.current = true;
      lastLoadedContentRef.current = typeof target.content === 'string' ? target.content : '';
    }
    setOpenTabIds((prev) => (prev.includes(fileId) ? prev : [...prev, fileId]));
    setActiveFileId(fileId);
    if (workspace?._id) {
      api.updateWorkspace(workspace._id, { activeFileId: fileId }).catch(() => {});
    }
  };

  const handleCloseTab = (fileId) => {
    const updated = openTabIds.filter((id) => id !== fileId);
    setOpenTabIds(updated);
    if (activeFileId === fileId) {
      setActiveFileId(updated[updated.length - 1] || null);
    }
  };

  const handleEditorChange = () => {
    if (ignoreNextEditorChangeRef.current) return;
    const currentId = activeFileIdRef.current;
    if (!currentId || !workspace?._id) return;

    const liveText = editorRef.current?.getValue?.();
    if (typeof liveText !== 'string') return;
    if (liveText === lastLoadedContentRef.current) return;

    const currentFile = filesRef.current.find((f) => f.id === currentId);
    const existingBackup = getBackedUpContentForFile(workspace._id, currentFile);
    const hadNonEmptyContent =
      (typeof lastLoadedContentRef.current === 'string' &&
        lastLoadedContentRef.current.trim().length > 0) ||
      (typeof existingBackup === 'string' && existingBackup.trim().length > 0);

    if (liveText.trim().length === 0 && hadNonEmptyContent) {
      return;
    }

    lastLoadedContentRef.current = liveText;
    setDirtyFileIds((prev) =>
      prev.includes(currentId) ? prev : [...prev, currentId]
    );

    setFiles((prev) => {
      const nextList = prev.map((f) =>
        f.id === currentId ? { ...f, content: liveText } : f
      );
      writeWorkspaceBackup(workspace._id, nextList);
      return nextList;
    });
  };

  const handleSaveAll = useCallback(
    async ({ syncAfter = false, forceActive = true } = {}) => {
      if (!workspace?._id) return;
      const currentDirty = dirtyRef.current;
      const currentActiveId = activeFileIdRef.current;
      const currentFiles = filesRef.current;

      setSaving(true);
      setFileError('');
      try {
        const liveText = editorRef.current?.getValue?.();
        let toSave = currentFiles.filter(
          (f) => currentDirty.includes(f.id) && !isFolderNode(f)
        );

        if (toSave.length === 0 && forceActive && currentActiveId) {
          const activeTarget = currentFiles.find(
            (f) => f.id === currentActiveId && !isFolderNode(f)
          );
          if (activeTarget) {
            toSave = [activeTarget];
          }
        }

        if (toSave.length > 0) {
          const savedMap = new Map();

          for (const f of toSave) {
            const targetId = f._id || f.id;
            const nextContent =
              f.id === currentActiveId && typeof liveText === 'string'
                ? liveText
                : typeof f.content === 'string'
                ? f.content
                : '';

            if (targetId) {
              await api.updateFile(targetId, { content: nextContent, isDirty: false });
            }
            savedMap.set(f.id, nextContent);
          }

          lastLoadedContentRef.current =
            typeof liveText === 'string'
              ? liveText
              : savedMap.get(currentActiveId) ?? lastLoadedContentRef.current;

          setFiles((prev) => {
            const nextList = prev.map((f) =>
              savedMap.has(f.id)
                ? { ...f, content: savedMap.get(f.id), isDirty: false }
                : f
            );
            writeWorkspaceBackup(workspace._id, nextList);
            return nextList;
          });

          setDirtyFileIds((prev) => prev.filter((id) => !savedMap.has(id)));
        }

        if (syncAfter) {
          await syncWorkspaceToContainer(workspace._id);
        }
      } catch (err) {
        setFileError(err?.message || 'Failed to save workspace files to backend.');
        throw err;
      } finally {
        setSaving(false);
      }
    },
    [workspace?._id, syncWorkspaceToContainer]
  );

  const handleRunCode = useCallback(async () => {
    if (!activeFile || !workspace?._id || running) return;
    setRunning(true);
    setFileError('');
    try {
      await handleSaveAll({ syncAfter: false, forceActive: true });
      await syncWorkspaceToContainer(workspace._id);
      setRunSignal({
        id: Date.now(),
        command: buildRunCommand(activeFile, workspace.runtime),
      });
    } catch (err) {
      setFileError(err.message || 'Could not prepare or run file in sandbox.');
    } finally {
      setRunning(false);
    }
  }, [activeFile, workspace?._id, workspace?.runtime, running, handleSaveAll, syncWorkspaceToContainer]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleSaveAll({ syncAfter: false, forceActive: true }).catch(() => {});
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleSaveAll]);

  const openCreateInput = useCallback((mode, targetFolder = '') => {
    const cleanFolder = String(targetFolder || '').replace(/^\/+|\/+$/g, '');
    setFileError('');
    setNewEntryPath(cleanFolder ? `${cleanFolder}/` : '');
    setCreateMode(mode);
    if (cleanFolder) {
      setSelectedFolderPath(cleanFolder);
      setCollapsedFolders((prev) => ({ ...prev, [cleanFolder]: false }));
    }
  }, []);

  const expandParentFolders = (targetPath) => {
    const parts = targetPath.split('/').filter(Boolean);
    if (parts.length <= 1) return;
    setCollapsedFolders((prev) => {
      const next = { ...prev };
      for (let i = 1; i < parts.length; i++) {
        next[parts.slice(0, i).join('/')] = false;
      }
      return next;
    });
  };

  const handleCreateEntry = async (e) => {
    e.preventDefault();
    const cleaned = newEntryPath.trim().replace(/^\/+|\/+$/g, '');
    if (!cleaned || !workspace?._id || !createMode) return;
    setFileError('');

    if (createMode === 'folder') {
      const existingFolder = filesRef.current.find(
        (f) => isFolderNode(f) && getFilePath(f) === cleaned
      );
      if (existingFolder) {
        setSelectedFolderPath(cleaned);
        setCollapsedFolders((prev) => ({ ...prev, [cleaned]: false }));
        expandParentFolders(cleaned);
        setNewEntryPath('');
        setCreateMode(null);
        return;
      }
      try {
        const res = await api.createFile(workspace._id, {
          path: cleaned,
          name: cleaned.split('/').pop(),
          nodeType: 'folder',
          type: 'folder',
          language: 'plaintext',
          content: '',
        });
        const created = res.file || res;
        const folderPath = getFilePath(created) || cleaned;
        setFiles((prev) => [
          ...prev,
          { ...created, id: created._id || created.id, nodeType: 'folder', path: folderPath },
        ]);
        setSelectedFolderPath(folderPath);
        setCollapsedFolders((prev) => ({ ...prev, [folderPath]: false }));
        expandParentFolders(folderPath);
        setNewEntryPath('');
        setCreateMode(null);
      } catch (err) {
        setFileError(err.message || 'Could not create folder.');
      }
      return;
    }

    const existing = filesRef.current.find(
      (f) => !isFolderNode(f) && getFilePath(f) === cleaned
    );
    if (existing) {
      handleOpenFile(existing.id);
      setNewEntryPath('');
      setCreateMode(null);
      return;
    }

    try {
      const res = await api.createFile(workspace._id, {
        path: cleaned,
        name: cleaned.split('/').pop(),
        nodeType: 'file',
        language: inferLanguage(cleaned),
        content: '',
      });
      const created = res.file || res;
      const createdPath = getFilePath(created);
      const normalized = { ...created, id: created._id || created.id, path: createdPath };
      setFiles((prev) => [...prev, normalized]);
      setOpenTabIds((prev) => [...prev, normalized.id]);
      setActiveFileId(normalized.id);
      expandParentFolders(createdPath);
      setNewEntryPath('');
      setCreateMode(null);
    } catch (err) {
      setFileError(err.message || 'Could not create file.');
    }
  };

  const startRename = (e, key, currentName) => {
    e.stopPropagation();
    setFileError('');
    setRenamingKey(key);
    setRenameValue(currentName);
  };

  const cancelRename = () => {
    setRenamingKey(null);
    setRenameValue('');
  };

  const commitRename = async ({ targetType, nodeId, oldPath, currentName }) => {
    const trimmed = renameValue.trim().replace(/\//g, '');
    cancelRename();
    if (!trimmed || trimmed === currentName) return;

    const parts = oldPath.split('/').filter(Boolean);
    const parentPrefix = parts.length > 1 ? `${parts.slice(0, -1).join('/')}/` : '';
    const nextPath = `${parentPrefix}${trimmed}`;
    setFileError('');

    try {
      if (nodeId) {
        await api.updateFile(nodeId, {
          name: trimmed,
          path: nextPath,
          ...(targetType === 'file' ? { language: inferLanguage(nextPath) } : {}),
        });
      }
      if (targetType === 'folder' && selectedFolderPath === oldPath) {
        setSelectedFolderPath(nextPath);
      }
      setFiles((prev) =>
        prev.map((item) => {
          const itemPath = getFilePath(item);
          if (targetType === 'file' && item.id === nodeId) {
            return { ...item, name: trimmed, path: nextPath, language: inferLanguage(nextPath) };
          }
          if (targetType === 'folder') {
            if (item._id === nodeId || itemPath === oldPath) {
              return { ...item, name: trimmed, path: nextPath };
            }
            if (itemPath.startsWith(`${oldPath}/`)) {
              const updatedChildPath = `${nextPath}${itemPath.slice(oldPath.length)}`;
              return {
                ...item,
                name: updatedChildPath.split('/').pop(),
                path: updatedChildPath,
                language: isFolderNode(item) ? item.language : inferLanguage(updatedChildPath),
              };
            }
          }
          return item;
        })
      );
    } catch (err) {
      setFileError(err.message || 'Could not rename item.');
    }
  };

  const handleDeleteFile = async (fileId) => {
    const fileCount = filesRef.current.filter((f) => !isFolderNode(f)).length;
    if (fileCount <= 1) return;
    await api.deleteFile(fileId);
    const nextFiles = filesRef.current.filter((f) => f.id !== fileId);
    const nextTabs = openTabIds.filter((id) => id !== fileId);
    setFiles(nextFiles);
    setOpenTabIds(nextTabs);
    setDirtyFileIds((prev) => prev.filter((id) => id !== fileId));
    if (activeFileId === fileId) {
      setActiveFileId(nextTabs[nextTabs.length - 1] || nextFiles[0]?.id || null);
    }
  };

  const renderTreeNode = (node, depth = 0) => {
    const paddingLeft = 12 + depth * 12;

    if (node.type === 'folder') {
      const isCollapsed = !!collapsedFolders[node.path];
      const isSelectedFolder = selectedFolderPath === node.path;
      const folderKey = `folder:${node.path}`;
      const isRenaming = renamingKey === folderKey;
      const folderDocId = node.node?._id || node.node?.id || null;

      return (
        <div key={folderKey}>
          <div
            onClick={() => {
              if (isRenaming) return;
              setSelectedFolderPath(node.path);
              setCollapsedFolders((prev) => ({ ...prev, [node.path]: !prev[node.path] }));
            }}
            style={{ paddingLeft }}
            className={`group w-full pr-2 py-1.5 flex items-center justify-between font-medium text-left cursor-pointer ${
              isSelectedFolder
                ? 'bg-slate-800/70 text-indigo-200'
                : 'text-slate-300 hover:bg-slate-800/60'
            }`}
          >
            <div className="flex items-center gap-1.5 min-w-0 flex-1">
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
              {isRenaming ? (
                <input
                  type="text"
                  value={renameValue}
                  autoFocus
                  onClick={(e) => e.stopPropagation()}
                  onChange={(e) => setRenameValue(e.target.value)}
                  onBlur={() =>
                    commitRename({
                      targetType: 'folder',
                      nodeId: folderDocId,
                      oldPath: node.path,
                      currentName: node.name,
                    })
                  }
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      commitRename({
                        targetType: 'folder',
                        nodeId: folderDocId,
                        oldPath: node.path,
                        currentName: node.name,
                      });
                    } else if (e.key === 'Escape') {
                      e.preventDefault();
                      cancelRename();
                    }
                  }}
                  className="w-full px-1.5 py-0.5 text-xs bg-slate-950 border border-indigo-500 rounded text-white focus:outline-none"
                />
              ) : (
                <span className="truncate">{node.name}</span>
              )}
            </div>

            {!isRenaming && (
              <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                <button
                  type="button"
                  title={`New file inside ${node.name}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    openCreateInput('file', node.path);
                  }}
                  className="p-0.5 text-slate-500 hover:text-emerald-300"
                >
                  <FilePlus2 className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  title={`New subfolder inside ${node.name}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    openCreateInput('folder', node.path);
                  }}
                  className="p-0.5 text-slate-500 hover:text-amber-300"
                >
                  <FolderPlus className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  title={`Rename ${node.name}`}
                  onClick={(e) => startRename(e, folderKey, node.name)}
                  className="p-0.5 text-slate-500 hover:text-indigo-300"
                >
                  <Pencil className="w-3 h-3" />
                </button>
              </div>
            )}
          </div>

          {!isCollapsed && node.items.map((child) => renderTreeNode(child, depth + 1))}
        </div>
      );
    }

    const file = node.file;
    const active = file.id === activeFileId;
    const isDirty = dirtyFileIds.includes(file.id);
    const fileKey = `file:${file.id}`;
    const isRenaming = renamingKey === fileKey;
    const fileCount = files.filter((f) => !isFolderNode(f)).length;

    return (
      <div
        key={file.id}
        style={{ paddingLeft }}
        onClick={() => !isRenaming && handleOpenFile(file.id)}
        className={`group pr-2 py-1.5 flex items-center justify-between cursor-pointer transition-colors ${
          active
            ? 'bg-indigo-600/20 text-indigo-200 font-medium'
            : 'text-slate-400 hover:bg-slate-800/50 hover:text-slate-200'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <FileCode2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          {isRenaming ? (
            <input
              type="text"
              value={renameValue}
              autoFocus
              onClick={(e) => e.stopPropagation()}
              onChange={(e) => setRenameValue(e.target.value)}
              onBlur={() =>
                commitRename({
                  targetType: 'file',
                  nodeId: file.id,
                  oldPath: getFilePath(file),
                  currentName: node.name,
                })
              }
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  commitRename({
                    targetType: 'file',
                    nodeId: file.id,
                    oldPath: getFilePath(file),
                    currentName: node.name,
                  });
                } else if (e.key === 'Escape') {
                  e.preventDefault();
                  cancelRename();
                }
              }}
              className="w-full px-1.5 py-0.5 text-xs bg-slate-950 border border-indigo-500 rounded text-white focus:outline-none"
            />
          ) : (
            <span className="truncate">{node.name}</span>
          )}
          {!isRenaming && isDirty && (
            <span
              title="Unsaved changes"
              className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0"
            />
          )}
        </div>

        {!isRenaming && (
          <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
            <button
              type="button"
              title={`Rename ${node.name}`}
              onClick={(e) => startRename(e, fileKey, node.name)}
              className="p-0.5 text-slate-500 hover:text-indigo-300"
            >
              <Pencil className="w-3 h-3" />
            </button>
            {fileCount > 1 && (
              <button
                type="button"
                title={`Delete ${file.path}`}
                onClick={(e) => {
                  e.stopPropagation();
                  handleDeleteFile(file.id);
                }}
                className="p-0.5 text-slate-500 hover:text-rose-400"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            )}
          </div>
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
            onChange={(e) => {
              const nextWsId = e.target.value;
              const liveText = editorRef.current?.getValue?.();
              const currentId = activeFileIdRef.current;
              if (workspace?._id && currentId && typeof liveText === 'string') {
                const flushedFiles = filesRef.current.map((f) =>
                  f.id === currentId ? { ...f, content: liveText } : f
                );
                writeWorkspaceBackup(workspace._id, flushedFiles);
              }
              navigate(`/ide/${nextWsId}`);
            }}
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
            onClick={() =>
              handleSaveAll({ syncAfter: false, forceActive: true }).catch(() => {})
            }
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
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  if (createMode === 'file') {
                    setCreateMode(null);
                    setNewEntryPath('');
                  } else {
                    openCreateInput('file', selectedFolderPath);
                  }
                }}
                title={selectedFolderPath ? `New File in ${selectedFolderPath}` : 'New File'}
                className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-white"
              >
                <FilePlus2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  if (createMode === 'folder') {
                    setCreateMode(null);
                    setNewEntryPath('');
                  } else {
                    openCreateInput('folder', selectedFolderPath);
                  }
                }}
                title={selectedFolderPath ? `New Folder in ${selectedFolderPath}` : 'New Folder'}
                className="p-0.5 sm:p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-indigo-300"
              >
                <FolderPlus className="w-4 h-4" />
              </button>
            </div>
          </div>

          {createMode && (
            <form
              onSubmit={handleCreateEntry}
              className="p-2 border-b border-slate-800 bg-slate-950 space-y-1.5"
            >
              <input
                type="text"
                value={newEntryPath}
                onChange={(e) => {
                  setNewEntryPath(e.target.value);
                  if (fileError) setFileError('');
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    setCreateMode(null);
                    setNewEntryPath('');
                  }
                }}
                placeholder={
                  createMode === 'folder'
                    ? 'e.g. src/functiondemo/helpers'
                    : 'e.g. src/functiondemo/add.cpp'
                }
                autoFocus
                className="w-full px-2 py-1 text-xs bg-slate-900 border border-slate-700 rounded text-white focus:outline-none focus:border-indigo-500"
              />
              {fileError && (
                <p className="text-[11px] text-rose-400 leading-tight">{fileError}</p>
              )}
            </form>
          )}

          {!createMode && fileError && (
            <div className="px-2.5 py-1.5 border-b border-slate-800 bg-rose-950/30">
              <p className="text-[11px] text-rose-400 leading-tight">{fileError}</p>
            </div>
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
                        Start Docker Desktop, then click{' '}
                        <span className="font-semibold text-amber-100">Reconnect Sandbox</span>{' '}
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
                        {sandboxStatus.message || 'Failed to connect to the sandbox WebSocket terminal.'}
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
                        syncBanner.type === 'error' ? 'text-rose-400' : 'text-amber-400'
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
                key={activeFile.id}
                height="100%"
                theme="vs-dark"
                path={activeFile.path}
                language={activeLanguage}
                defaultValue={activeFile.content}
                onChange={handleEditorChange}
                onMount={(editor, monaco) => {
                  editorRef.current = editor;
                  monacoRef.current = monaco;
                  setActiveEditorInstance(editor);
                  setActiveModelInstance(editor.getModel?.() || null);
                  setMonacoReady(true);

                  if (monaco && !pythonCompletionRegisteredRef.current) {
                    pythonCompletionRegisteredRef.current = true;
                    const pythonKeywords = [
                      'print',
                      'input',
                      'len',
                      'range',
                      'int',
                      'str',
                      'float',
                      'list',
                      'dict',
                      'set',
                      'def',
                      'return',
                      'if',
                      'elif',
                      'else',
                      'for',
                      'while',
                      'import',
                      'from',
                      'class',
                      'try',
                      'except',
                      'True',
                      'False',
                      'None',
                    ];

                    monaco.languages.registerCompletionItemProvider('python', {
                      provideCompletionItems: (model, position) => {
                        const word = model.getWordUntilPosition(position);
                        const range = {
                          startLineNumber: position.lineNumber,
                          endLineNumber: position.lineNumber,
                          startColumn: word.startColumn,
                          endColumn: word.endColumn,
                        };

                        const suggestions = pythonKeywords.map((kw) => {
                          const isFn =
                            kw === 'print' ||
                            kw === 'input' ||
                            kw === 'len' ||
                            kw === 'range';
                          return {
                            label: kw,
                            kind: isFn
                              ? monaco.languages.CompletionItemKind.Function
                              : monaco.languages.CompletionItemKind.Keyword,
                            insertText: isFn ? `${kw}($1)` : kw,
                            insertTextRules: isFn
                              ? monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet
                              : monaco.languages.CompletionItemInsertTextRule.None,
                            range,
                          };
                        });

                        return { suggestions };
                      },
                    });
                  }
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