// src/components/FileTree.jsx
import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  FileCode,
  FilePlus,
  Folder,
  FolderOpen,
} from 'lucide-react';

export function FileTree({
  files = [],
  activeFileId,
  onSelectFile,
  onCreateFile,
}) {
  const [collapsedFolders, setCollapsedFolders] = useState({});
  const [isCreating, setIsCreating] = useState(false);
  const [newPath, setNewPath] = useState('');

  const toggleFolder = (folder) => {
    setCollapsedFolders((prev) => ({ ...prev, [folder]: !prev[folder] }));
  };

  const handleCreateSubmit = (e) => {
    e.preventDefault();
    const cleaned = newPath.trim().replace(/^\/+/, '');
    if (!cleaned) return;
    onCreateFile?.(cleaned);
    setNewPath('');
    setIsCreating(false);
  };

  const safeFiles = Array.isArray(files) ? files : [];
  const folders = Array.from(
    new Set(safeFiles.map((f) => f.folder).filter(Boolean))
  ).sort();
  const rootFiles = safeFiles.filter((f) => !f.folder);

  return (
    <aside className="w-64 shrink-0 bg-slate-900/75 backdrop-blur-sm text-slate-200 border-r border-slate-800/90 flex flex-col select-none">
      <div className="px-3.5 py-2.5 border-b border-slate-800/90 flex items-center justify-between bg-slate-900/90">
        <span className="text-[11px] font-semibold uppercase tracking-widest text-slate-400">
          Explorer
        </span>
        <button
          type="button"
          onClick={() => setIsCreating((v) => !v)}
          title="New File"
          className="p-1.5 rounded-lg bg-slate-800/70 hover:bg-indigo-600/25 border border-slate-700/70 hover:border-indigo-500/40 text-slate-300 hover:text-indigo-200 transition"
        >
          <FilePlus className="w-3.5 h-3.5" />
        </button>
      </div>

      {isCreating && (
        <form
          onSubmit={handleCreateSubmit}
          className="p-2.5 border-b border-slate-800/90 bg-slate-950/90"
        >
          <input
            type="text"
            value={newPath}
            onChange={(e) => setNewPath(e.target.value)}
            placeholder="e.g. src/main.cpp"
            autoFocus
            className="w-full px-2.5 py-1.5 text-xs bg-slate-900 border border-slate-700 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
          />
        </form>
      )}

      <div className="flex-1 overflow-y-auto py-2 px-1.5 text-sm space-y-0.5">
        {safeFiles.length === 0 && !isCreating && (
          <div className="px-3 py-8 text-center text-xs text-slate-500">
            No files yet. Click <span className="text-slate-300">+</span> to create one.
          </div>
        )}

        {folders.map((folder) => {
          const isClosed = !!collapsedFolders[folder];
          const folderFiles = safeFiles.filter((f) => f.folder === folder);
          return (
            <div key={folder} className="mb-1">
              <button
                type="button"
                onClick={() => toggleFolder(folder)}
                className="w-full px-2.5 py-1.5 rounded-lg flex items-center gap-1.5 text-slate-300 hover:bg-slate-800/60 text-left transition"
              >
                {isClosed ? (
                  <ChevronRight className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                )}
                {isClosed ? (
                  <Folder className="w-4 h-4 text-amber-400/90 shrink-0" />
                ) : (
                  <FolderOpen className="w-4 h-4 text-amber-400/90 shrink-0" />
                )}
                <span className="truncate font-medium text-xs">{folder}</span>
              </button>

              {!isClosed && (
                <div className="mt-0.5 space-y-0.5">
                  {folderFiles.map((file) => {
                    const fileId = file._id || file.id;
                    const isActive = activeFileId === fileId;
                    return (
                      <button
                        key={fileId}
                        type="button"
                        onClick={() => onSelectFile?.(fileId)}
                        className={`w-full pl-8 pr-2.5 py-1.5 rounded-lg flex items-center gap-2 text-xs text-left transition ${
                          isActive
                            ? 'bg-indigo-600/20 text-indigo-200 border border-indigo-500/30 font-medium'
                            : 'text-slate-400 hover:bg-slate-800/50 hover:text-slate-200 border border-transparent'
                        }`}
                      >
                        <FileCode
                          className={`w-3.5 h-3.5 shrink-0 ${
                            isActive ? 'text-indigo-400' : 'text-slate-500'
                          }`}
                        />
                        <span className="truncate">{file.name}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}

        {rootFiles.map((file) => {
          const fileId = file._id || file.id;
          const isActive = activeFileId === fileId;
          return (
            <button
              key={fileId}
              type="button"
              onClick={() => onSelectFile?.(fileId)}
              className={`w-full px-2.5 py-1.5 rounded-lg flex items-center gap-2 text-xs text-left transition ${
                isActive
                  ? 'bg-indigo-600/20 text-indigo-200 border border-indigo-500/30 font-medium'
                  : 'text-slate-400 hover:bg-slate-800/50 hover:text-slate-200 border border-transparent'
              }`}
            >
              <FileCode
                className={`w-3.5 h-3.5 shrink-0 ${
                  isActive ? 'text-indigo-400' : 'text-slate-500'
                }`}
              />
              <span className="truncate">{file.name}</span>
            </button>
          );
        })}
      </div>
    </aside>
  );
}

export default FileTree;