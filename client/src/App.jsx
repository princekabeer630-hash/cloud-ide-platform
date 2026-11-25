// src/App.jsx
import { useCallback, useState } from 'react';
import { api } from './services/api';
import { WorkspaceBar } from './components/WorkspaceBar';
import { FileTree } from './components/FileTree';
import { CodeEditorPane } from './components/CodeEditorPane';

const LEGACY_STORAGE_KEYS = [
  'forgecloud_workspaces',
  'forgecloud_files',
  'forgecloud_active_workspace',
];

export default function App() {
  const [workspaces, setWorkspaces] = useState([]);
  const [activeWorkspace, setActiveWorkspace] = useState(null);
  const [files, setFiles] = useState([]);
  const [activeFileId, setActiveFileId] = useState(null);
  const [saving, setSaving] = useState(false);

  const loadWorkspaceDetails = useCallback(async (workspaceId) => {
    const { workspace, files: wsFiles = [] } = await api.getWorkspace(workspaceId);
    setActiveWorkspace(workspace);
    setFiles(wsFiles);

    const nextActiveId =
      workspace.activeFileId && wsFiles.some((f) => f._id === workspace.activeFileId)
        ? workspace.activeFileId
        : wsFiles[0]?._id || null;

    setActiveFileId(nextActiveId);

    // Clean up old localStorage keys now that backend persistence is active
    LEGACY_STORAGE_KEYS.forEach((key) => localStorage.removeItem(key));
  }, []);

  async function handleWorkspaceCreated(created) {
    const createdFiles = created.files || [];
    setActiveWorkspace(created.workspace);
    setFiles(createdFiles);
    setActiveFileId(createdFiles[0]?._id || null);
    LEGACY_STORAGE_KEYS.forEach((key) => localStorage.removeItem(key));
  }

  async function handleSelectFile(fileId) {
    setActiveFileId(fileId);
    if (activeWorkspace?._id) {
      await api.updateWorkspace(activeWorkspace._id, { activeFileId: fileId }).catch(() => {});
    }
  }

  function handleChangeContent(fileId, content) {
    setFiles((prev) =>
      prev.map((f) => (f._id === fileId ? { ...f, content, isDirty: true } : f))
    );
  }

  async function handleSaveFile(file) {
    setSaving(true);
    try {
      const { file: updated } = await api.updateFile(file._id, {
        content: file.content,
        isDirty: false,
      });
      setFiles((prev) => prev.map((f) => (f._id === file._id ? updated : f)));
    } finally {
      setSaving(false);
    }
  }

  async function handleCreateFile(newFilePayload) {
    if (!activeWorkspace?._id) return;
    const { file: created } = await api.createFile(activeWorkspace._id, newFilePayload);
    setFiles((prev) => [...prev, created]);
    setActiveFileId(created._id);
  }

  async function handleDeleteFile(fileId) {
    await api.deleteFile(fileId);
    setFiles((prev) => {
      const remaining = prev.filter((f) => f._id !== fileId);
      if (activeFileId === fileId) {
        setActiveFileId(remaining[0]?._id || null);
      }
      return remaining;
    });
  }

  const activeFile = files.find((f) => f._id === activeFileId) || null;

  return (
    <div className="ide-shell">
      <WorkspaceBar
        workspaces={workspaces}
        setWorkspaces={setWorkspaces}
        activeWorkspace={activeWorkspace}
        onSelectWorkspace={loadWorkspaceDetails}
        onWorkspaceCreated={handleWorkspaceCreated}
      />

      <div className="ide-main">
        <FileTree
          files={files}
          activeFileId={activeFileId}
          onSelectFile={handleSelectFile}
          onCreateFile={handleCreateFile}
          onDeleteFile={handleDeleteFile}
        />

        <CodeEditorPane
          file={activeFile}
          onChangeContent={handleChangeContent}
          onSaveFile={handleSaveFile}
          saving={saving}
        />
      </div>
    </div>
  );
}