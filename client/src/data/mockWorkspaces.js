export const LANGUAGE_TEMPLATES = [
  {
    id: 'node-api',
    name: 'Node.js REST API',
    runtime: 'Node.js 20 LTS',
    image: 'node:20-alpine',
    cpu: '1 vCPU',
    memory: '512 MB',
    description: 'Express microservice template with health checks and JSON routing.',
  },
  {
    id: 'python-ml',
    name: 'Python Data & Scripts',
    runtime: 'Python 3.11',
    image: 'python:3.11-slim',
    cpu: '1 vCPU',
    memory: '1024 MB',
    description: 'Lightweight Python environment for scripts, APIs, and data processing.',
  },
  {
    id: 'cpp-systems',
    name: 'C++20 Systems Sandbox',
    runtime: 'GCC 13 / C++20',
    image: 'gcc:13',
    cpu: '2 vCPU',
    memory: '1024 MB',
    description: 'Compiled C++ workspace for algorithms and systems programming.',
  },
];

export const WORKSPACE_TEMPLATES = LANGUAGE_TEMPLATES;

export const INITIAL_WORKSPACES = [
  {
    id: 'ws-node-101',
    name: 'auth-gateway-service',
    templateId: 'node-api',
    runtime: 'Node.js 20 LTS',
    status: 'Running',
    cpu: '1 vCPU',
    memory: '512 MB',
    updatedAt: '2 hours ago',
    files: [
      {
        id: 'f-1',
        path: 'src/index.js',
        language: 'javascript',
        content: `const express = require('express');\nconst { verifyToken } = require('./middleware/auth');\n\nconst app = express();\napp.use(express.json());\n\napp.get('/health', (req, res) => {\n  res.json({ status: 'ok', sandbox: 'ws-node-101' });\n});\n\napp.get('/profile', verifyToken, (req, res) => {\n  res.json({ user: req.user });\n});\n\napp.listen(3000, () => console.log('Auth Gateway running on :3000'));\n`,
      },
      {
        id: 'f-2',
        path: 'src/middleware/auth.js',
        language: 'javascript',
        content: `function verifyToken(req, res, next) {\n  const header = req.headers.authorization;\n  if (!header) {\n    return res.status(401).json({ error: 'Missing Authorization header' });\n  }\n  req.user = { id: 'usr_42', role: 'developer' };\n  next();\n}\n\nmodule.exports = { verifyToken };\n`,
      },
      {
        id: 'f-3',
        path: 'package.json',
        language: 'json',
        content: `{\n  "name": "auth-gateway-service",\n  "version": "1.0.0",\n  "main": "src/index.js",\n  "scripts": {\n    "start": "node src/index.js"\n  },\n  "dependencies": {\n    "express": "^4.19.2"\n  }\n}\n`,
      },
      {
        id: 'f-4',
        path: 'README.md',
        language: 'markdown',
        content: `# Auth Gateway Service\n\nSandboxed Node.js workspace running inside an isolated container.\n`,
      },
    ],
  },
  {
    id: 'ws-py-202',
    name: 'log-analyzer-worker',
    templateId: 'python-ml',
    runtime: 'Python 3.11',
    status: 'Stopped',
    cpu: '1 vCPU',
    memory: '1024 MB',
    updatedAt: 'Yesterday',
    files: [
      {
        id: 'py-1',
        path: 'main.py',
        language: 'python',
        content: `import json\nfrom parser import summarize_events\n\nsample_logs = [\n    {"level": "INFO", "service": "sandbox-runner"},\n    {"level": "WARN", "service": "pty-bridge"},\n    {"level": "INFO", "service": "sandbox-runner"},\n]\n\nif __name__ == "__main__":\n    print(json.dumps(summarize_events(sample_logs), indent=2))\n`,
      },
      {
        id: 'py-2',
        path: 'parser.py',
        language: 'python',
        content: `from collections import Counter\n\ndef summarize_events(events):\n    counts = Counter(item["level"] for item in events)\n    return {"total": len(events), "by_level": dict(counts)}\n`,
      },
    ],
  },
];