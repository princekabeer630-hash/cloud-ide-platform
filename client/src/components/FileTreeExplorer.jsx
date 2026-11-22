import { useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  FileCode2,
  FilePlus2,
  Folder,
  FolderOpen,
  Trash2,
} from 'lucide-react';
import { buildFileTree } from '../data/defaultWorkspaceFiles';

export default function FileTreeExplorer({
  files,
  activeFilePath,
  dirtyPaths,
  onSelectFile,
  onCreateFile,
  onDeleteFile,
}) {
  const [expandedFolders, setExpandedFolders] = useState({
    src: true,
    'src/utils': true,
  });
  const [isCreating, setIsCreating] = useState(false);
  const [newPath, setNewPath] = useState('');

  const tree = buildFileTree(files);

  const toggleFolder = (folderPath) => {
    setExpandedFolders((prev) => ({
      ...prev,
      [folderPath]: !prev[folderPath],
    }));
  };

  const handleCreateSubmit = (e) => {
    e.preventDefault();
    const cleaned = newPath.trim().replace(/^\/+/, '');
    if (!cleaned) return;
    onCreateFile(cleaned);
    setNewPath('');
    setIsCreating(false);

    // Auto-expand parent folders for the newly created file
    const parts = cleaned.split('/');
    if (parts.length > 1) {
      setExpandedFolders((prev) => {
        const next = { ...prev };
        for (let i = 1; i < parts.length; i++) {
          next[parts.slice(0, i).join('/')] = true;
        }
        return next;
      });
    }
  };

  const renderNode = (node, depth = 0) => {
    const paddingLeft = 12 + depth * 14;

    if (node.type === 'folder') {
      const isOpen = !!expandedFolders[node.path];
      return (
        <div key={node.path}>
          <button
            type="button"
            onClick={() => toggleFolder(node.path)}
            style={{ paddingLeft }}
            className="flex w-full items-center gap-1.5 py-1.5 pr-2 text-left text-xs font-medium text-slate-300 hover:bg-slate-800/70"
          >
            {isOpen ? (
              <ChevronDown className="h-3.5 w-3.5 text-slate-400 shrink-0" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5 text-slate-400 shrink-0" />
            )}
            {isOpen ? (
              <FolderOpen className="h-3.5 w-3.5 text-amber-400 shrink-0" />
            ) : (
              <Folder className="h-3.5 w-3.5 text-amber-400 shrink-0" />
            )}
            <span className="truncate">{node.name}</span>
          </button>
          {isOpen && node.items.map((child) => renderNode(child, depth + 1))}
        </div>
      );
    }

    const isActive = node.path === activeFilePath;
    const isDirty = dirtyPaths.has(node.path);

    return (
      <div
        key={node.path}
        style={{ paddingLeft }}
        className={`group flex items-center justify-between py-1.5 pr-2 text-xs cursor-pointer ${
          isActive
            ? 'bg-blue-600/20 text-blue-300 border-r-2 border-blue-500'
            : 'text-slate-300 hover:bg-slate-800/70'
        }`}
        onClick={() => onSelectFile(node.path)}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <FileCode2 className="h-3.5 w-3.5 text-sky-400 shrink-0" />
          <span className="truncate">{node.name}</span>
          {isDirty && (
            <span
              title="Unsaved changes"
              className="h-1.5 w-1.5 rounded-full bg-amber-400 shrink-0"
            />
          )}
        </div>

        {Object.keys(files).length > 1 && (
          <button
            type="button"
            title={`Delete ${node.name}`}
            onClick={(e) => {
              e.stopPropagation();
              onDeleteFile(node.path);
            }}
            className="opacity-0 group-hover:opacity-100 text-slate-400 hover:text-rose-400 p-0.5 transition-opacity"
          >
            <Trash2 className="h-3 w-3" />
          </button>
        )}
      </div>
    );
  };

  return (
    <aside className="w-64 shrink-0 border-r border-slate-800 bg-slate-900/90 flex flex-col select-none">
      <div className="flex items-center justify-between px-3 py-2.5 border-b border-slate-800">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          Explorer
        </span>
        <button
          type="button"
          onClick={() => setIsCreating((v) => !v)}
          title="New File (e.g. src/Component.jsx)"
          className="inline-flex items-center gap-1 rounded px-1.5 py-1 text-xs text-slate-300 hover:bg-slate-800 hover:text-white"
        >
          <FilePlus2 className="h-3.5 w-3.5 text-blue-400" />
          <span>New</span>
        </button>
      </div>

      {isCreating && (
        <form
          onSubmit={handleCreateSubmit}
          className="p-2 border-b border-slate-800 bg-slate-950/60"
        >
          <input
            type="text"
            autoFocus
            value={newPath}
            onChange={(e) => setNewPath(e.target.value)}
            placeholder="src/components/Button.jsx"
            className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-slate-100 placeholder-slate-500 focus:border-blue-500 focus:outline-none"
          />
          <div className="mt-1.5 flex justify-end gap-1.5">
            <button
              type="button"
              onClick={() => {
                setIsCreating(false);
                setNewPath('');
              }}
              className="rounded px-2 py-0.5 text-[11px] text-slate-400 hover:text-slate-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded bg-blue-600 px-2 py-0.5 text-[11px] font-medium text-white hover:bg-blue-500"
            >
              Create
            </button>
          </div>
        </form>
      )}

      <div className="flex-1 overflow-y-auto py-1">
        {tree.map((node) => renderNode(node, 0))}
      </div>
    </aside>
  );
}