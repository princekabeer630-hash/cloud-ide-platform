// src/components/CodeEditorPane.jsx
export function CodeEditorPane({
  file,
  onChangeContent,
  onSaveFile,
  saving,
}) {
  if (!file) {
    return (
      <section className="editor-pane empty">
        <p>Select or create a file to start editing.</p>
      </section>
    );
  }

  function handleKeyDown(e) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      onSaveFile(file);
    }
  }

  return (
    <section className="editor-pane">
      <div className="editor-toolbar">
        <span className="editor-file-path">
          {file.path} {file.isDirty ? '(unsaved)' : '(saved)'}
        </span>
        <button
          type="button"
          onClick={() => onSaveFile(file)}
          disabled={saving || !file.isDirty}
        >
          {saving ? 'Saving...' : 'Save'}
        </button>
      </div>

      <textarea
        className="code-textarea"
        value={file.content ?? ''}
        onChange={(e) => onChangeContent(file._id, e.target.value)}
        onKeyDown={handleKeyDown}
        spellCheck={false}
      />
    </section>
  );
}