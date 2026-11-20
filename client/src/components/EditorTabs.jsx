import React from 'react';
import { FileCode2, X } from 'lucide-react';

export default function EditorTabs({
  openFiles,
  activeFileId,
  dirtyFileIds,
  onSelectTab,
  onCloseTab,
}) {
  if (openFiles.length === 0) {
    return (
      <div className="h-10 bg-slate-900 border-b border-slate-800 px-4 flex items-center text-xs text-slate-400">
        No open files — select a file from the explorer
      </div>
    );
  }

  return (
    <div className="h-10 bg-slate-900 border-b border-slate-800 flex items-center overflow-x-auto select-none">
      {openFiles.map((file) => {
        const isActive = file.id === activeFileId;
        const isDirty = dirtyFileIds.includes(file.id);
        const fileName = file.path.split('/').pop();

        return (
          <div
            key={file.id}
            onClick={() => onSelectTab(file.id)}
            title={file.path}
            className={`group h-full flex items-center gap-2 px-3.5 text-xs font-medium border-r border-slate-800 cursor-pointer transition-colors shrink-0 ${
              isActive
                ? 'bg-slate-950 text-white border-t-2 border-t-indigo-500'
                : 'bg-slate-900 text-slate-400 hover:bg-slate-800/70 hover:text-slate-200'
            }`}
          >
            <FileCode2 className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
            <span>{fileName}</span>

            {isDirty && (
              <span
                className="w-2 h-2 rounded-full bg-amber-400 shrink-0"
                title="Unsaved changes"
              />
            )}

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onCloseTab(file.id);
              }}
              aria-label={`Close ${fileName}`}
              className="ml-1 p-0.5 rounded hover:bg-slate-700 text-slate-400 hover:text-white opacity-70 group-hover:opacity-100"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}