// src/components/CodeEditorPane.jsx
import React from 'react';
import { FileCode2, Save } from 'lucide-react';

export function CodeEditorPane({
  file,
  onChangeContent,
  onSaveFile,
  saving = false,
}) {
  if (!file) {
    return (
      <section className="editor-pane empty">
        <div className="editor-empty-card">
          <div className="w-10 h-10 rounded-xl bg-indigo-500/10 border border-indigo-500/25 flex items-center justify-center mx-auto mb-3 text-indigo-400">
            <FileCode2 className="w-5 h-5" />
          </div>
          <p className="text-sm font-medium text-slate-200">No file selected</p>
          <p className="text-xs text-slate-400 mt-1">
            Select or create a file from the Explorer to start editing.
          </p>
        </div>
      </section>
    );
  }

  function handleKeyDown(e) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      if (!saving && file.isDirty) {
        onSaveFile?.(file);
      }
    }
  }

  return (
    <section className="editor-pane">
      <div className="editor-toolbar">
        <div className="editor-meta">
          <FileCode2 className="w-4 h-4 text-indigo-400 shrink-0" />
          <span className="editor-file-path">{file.path || file.name}</span>
          <span
            className={`editor-status-pill ${
              file.isDirty ? 'dirty' : 'saved'
            }`}
          >
            {file.isDirty ? 'Unsaved' : 'Saved'}
          </span>
        </div>

        <button
          type="button"
          className="editor-save-btn"
          onClick={() => onSaveFile?.(file)}
          disabled={saving || !file.isDirty}
          title="Save file (Ctrl+S)"
        >
          <Save className="w-3.5 h-3.5" />
          {saving ? 'Saving...' : 'Save'}
        </button>
      </div>

      <textarea
        className="code-textarea"
        value={file.content ?? ''}
        onChange={(e) => onChangeContent?.(file._id || file.id, e.target.value)}
        onKeyDown={handleKeyDown}
        spellCheck={false}
      />
    </section>
  );
}

export default CodeEditorPane;