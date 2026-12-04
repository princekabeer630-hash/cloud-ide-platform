// src/services/api.js
const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:4000/api';

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export const api = {
  // Templates
  getTemplates: (runtime) =>
    request(runtime ? `/templates?runtime=${encodeURIComponent(runtime)}` : '/templates'),

  // Workspaces
  getWorkspaces: () => request('/workspaces'),
  getWorkspace: (id) => request(`/workspaces/${id}`),
  createWorkspace: ({ name, templateSlug, runtime }) =>
    request('/workspaces', {
      method: 'POST',
      body: JSON.stringify({ name, templateSlug, runtime }),
    }),
  updateWorkspace: (id, payload) =>
    request(`/workspaces/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  deleteWorkspace: (id) =>
    request(`/workspaces/${id}`, {
      method: 'DELETE',
    }),

  // File & Folder Nodes
  getFiles: (workspaceId) => request(`/workspaces/${workspaceId}/files`),
  createFile: (workspaceId, fileData) =>
    request(`/workspaces/${workspaceId}/files`, {
      method: 'POST',
      body: JSON.stringify({ ...fileData, nodeType: 'file' }),
    }),
  createFolder: (workspaceId, folderData) =>
    request(`/workspaces/${workspaceId}/files`, {
      method: 'POST',
      body: JSON.stringify({ ...folderData, nodeType: 'folder', content: '' }),
    }),
  updateFile: (fileId, updates) =>
    request(`/files/${fileId}`, {
      method: 'PATCH',
      body: JSON.stringify(updates),
    }),
  renameFile: (fileId, name) =>
    request(`/files/${fileId}`, {
      method: 'PATCH',
      body: JSON.stringify({ name }),
    }),
  deleteFile: (fileId) =>
    request(`/files/${fileId}`, {
      method: 'DELETE',
    }),
};