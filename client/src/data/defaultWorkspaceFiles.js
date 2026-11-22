export function detectLanguageFromPath(filePath = '') {
  const ext = filePath.split('.').pop()?.toLowerCase();
  const map = {
    js: 'javascript',
    jsx: 'javascript',
    ts: 'typescript',
    tsx: 'typescript',
    py: 'python',
    json: 'json',
    css: 'css',
    html: 'html',
    md: 'markdown',
    sh: 'shell',
    yml: 'yaml',
    yaml: 'yaml',
  };
  return map[ext] || 'plaintext';
}

export const defaultWorkspaceFiles = {
  'src/App.jsx': {
    path: 'src/App.jsx',
    name: 'App.jsx',
    language: 'javascript',
    content: `import { useState } from 'react';
import './styles.css';

export default function App() {
  const [count, setCount] = useState(0);

  return (
    <main className="app">
      <h1>ForgeCloud Sandbox</h1>
      <p>Instant cloud workspace ready for execution.</p>
      <button onClick={() => setCount((c) => c + 1)}>
        Runs: {count}
      </button>
    </main>
  );
}
`,
  },
  'src/styles.css': {
    path: 'src/styles.css',
    name: 'styles.css',
    language: 'css',
    content: `body {
  margin: 0;
  font-family: Inter, system-ui, sans-serif;
  background: #0f172a;
  color: #e2e8f0;
}

.app {
  padding: 2rem;
}

button {
  background: #3b82f6;
  color: #fff;
  border: none;
  padding: 0.5rem 1rem;
  border-radius: 0.375rem;
  cursor: pointer;
}
`,
  },
  'src/utils/api.js': {
    path: 'src/utils/api.js',
    name: 'api.js',
    language: 'javascript',
    content: `export async function pingSandbox(endpoint = '/api/health') {
  const res = await fetch(endpoint);
  if (!res.ok) throw new Error('Sandbox unreachable');
  return res.json();
}
`,
  },
  'package.json': {
    path: 'package.json',
    name: 'package.json',
    language: 'json',
    content: `{
  "name": "forgecloud-sandbox-app",
  "version": "0.1.0",
  "private": true,
  "scripts": {
    "dev": "vite",
    "build": "vite build"
  }
}
`,
  },
  'README.md': {
    path: 'README.md',
    name: 'README.md',
    language: 'markdown',
    content: `# ForgeCloud Workspace

Edit files in the explorer on the left and switch between open tabs above Monaco Editor.
`,
  },
};

/**
 * Converts a flat `{ [path]: fileObj }` map into a sorted nested tree
 * (folders first, then files alphabetically) for the sidebar explorer.
 */
export function buildFileTree(filesMap = {}) {
  const root = { name: 'root', path: '', type: 'folder', children: {} };

  Object.values(filesMap).forEach((file) => {
    const parts = file.path.split('/').filter(Boolean);
    let current = root;

    parts.forEach((part, index) => {
      const isFile = index === parts.length - 1;
      const currentPath = parts.slice(0, index + 1).join('/');

      if (!current.children[part]) {
        current.children[part] = isFile
          ? {
              type: 'file',
              name: part,
              path: currentPath,
              file,
            }
          : {
              type: 'folder',
              name: part,
              path: currentPath,
              children: {},
            };
      }
      if (!isFile) {
        current = current.children[part];
      }
    });
  });

  const sortNodes = (childrenObj) =>
    Object.values(childrenObj)
      .sort((a, b) => {
        if (a.type !== b.type) return a.type === 'folder' ? -1 : 1;
        return a.name.localeCompare(b.name);
      })
      .map((node) =>
        node.type === 'folder'
          ? { ...node, items: sortNodes(node.children) }
          : node
      );

  return sortNodes(root.children);
}