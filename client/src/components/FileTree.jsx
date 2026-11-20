import React, { useState } from 'react';
import { ChevronDown, ChevronRight, FileCode, FilePlus, Folder, FolderOpen } from 'lucide-react';

export default function FileTree({ files, activeFileId, onSelectFile, onCreateFile }) {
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
    onCreateFile(cleaned);
    setNewPath('');
    setIsCreating(false);
  };

  const folders = Array.from(new Set(files.map((f) => f.folder).filter(Boolean))).sort();
  const rootFiles = files.filter((f) => !f.folder);

  return (
    <aside className="w-64 bg-slate-900 text-slate-200 border-r border-slate-800 flex flex-col select-none">
      <div className="px-3 py-2.5 border-b border-slate-800 flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
          Explorer
        </span>
        <button
          type="button"
          onClick={() => setIsCreating((v) => !v)}
          title="New File"
          className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-white transition"
        >
          <FilePlus className="w-4 h-4" />
        </button>
      </div>

      {isCreating && (
        <form onSubmit={handleCreateSubmit} className="p-2 border-b border-slate-800 bg-slate-950">
          <input
            type="text"
            value={newPath}
            onChange={(e) => setNewPath(e.target.value)}
            placeholder="e.g. src/utils.js"
            autoFocus
            className="w-full px-2 py-1 text-xs bg-slate-900 border border-slate-700 rounded text-white focus:outline-none focus:border-indigo-500"
          />
        </form>
      )}

      <div className="flex-1 overflow-y-auto py-2 text-sm">
        {folders.map((folder) => {
          const isClosed = !!collapsedFolders[folder];
          const folderFiles = files.filter((f) => f.folder === folder);
          return (
            <div key={folder} className="mb-1">
              <button
                type="button"
                onClick={() => toggleFolder(folder)}
                className="w-full px-3 py-1 flex items-center gap-1.5 text-slate-300 hover:bg-slate-800/70 text-left"
              >
                {isClosed ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                {isClosed ? (
                  <Folder className="w-4 h-4 text-amber-400 shrink-0" />
                ) : (
                  <FolderOpen className="w-4 h-4 text-amber-400 shrink-0" />
                )}
                <span className="truncate font-medium text-xs">{folder}</span>
              </button>

              {!isClosed && (
                <div className="mt-0.5">
                  {folderFiles.map((file) => (
                    <button
                      key={file.id}
                      type="button"
                      onClick={() => onSelectFile(file.id)}
                      className={`w-full pl-8 pr-3 py-1 flex items-center gap-2 text-xs text-left transition ${
                        activeFileId === file.id
                          ? 'bg-indigo-600/25 text-indigo-300 border-r-2 border-indigo-400'
                          : 'text-slate-400 hover:bg-slate-800/50 hover:text-slate-200'
                      }`}
                    >
                      <FileCode className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{file.name}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}

        {rootFiles.map((file) => (
          <button
            key={file.id}
            type="button"
            onClick={() => onSelectFile(file.id)}
            className={`w-full px-3 py-1 flex items-center gap-2 text-xs text-left transition ${
              activeFileId === file.id
                ? 'bg-indigo-600/25 text-indigo-300 border-r-2 border-indigo-400'
                : 'text-slate-400 hover:bg-slate-800/50 hover:text-slate-200'
            }`}
          >
            <FileCode className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{file.name}</span>
          </button>
        ))}
      </div>
    </aside>
  );
}