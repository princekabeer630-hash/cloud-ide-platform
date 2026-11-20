export const WORKSPACE_TEMPLATES = [
  {
    id: 'ws-node-api',
    name: 'express-microservice',
    runtime: 'Node.js 20 LTS',
    cpu: '1 vCPU',
    memory: '1 GB RAM',
    status: 'Running',
    files: [
      {
        id: 'file-index',
        path: 'src/index.js',
        name: 'index.js',
        folder: 'src',
        language: 'javascript',
        content: `import express from 'express';\nimport { healthRouter } from './routes/health.js';\n\nconst app = express();\napp.use(express.json());\napp.use('/health', healthRouter);\n\napp.listen(3000, () => {\n  console.log('Sandbox API listening on port 3000');\n});\n`
      },
      {
        id: 'file-health',
        path: 'src/routes/health.js',
        name: 'health.js',
        folder: 'src/routes',
        language: 'javascript',
        content: `import { Router } from 'express';\n\nexport const healthRouter = Router();\n\nhealthRouter.get('/', (req, res) => {\n  res.json({ status: 'ok', uptime: process.uptime() });\n});\n`
      },
      {
        id: 'file-pkg',
        path: 'package.json',
        name: 'package.json',
        folder: '',
        language: 'json',
        content: `{\n  "name": "express-microservice",\n  "version": "1.0.0",\n  "type": "module",\n  "scripts": {\n    "start": "node src/index.js"\n  }\n}\n`
      },
      {
        id: 'file-readme',
        path: 'README.md',
        name: 'README.md',
        folder: '',
        language: 'markdown',
        content: `# Express Microservice Sandbox\n\nRun \`npm start\` in the integrated terminal to boot the server.\n`
      }
    ]
  },
  {
    id: 'ws-python-ml',
    name: 'fastapi-inference',
    runtime: 'Python 3.11',
    cpu: '2 vCPU',
    memory: '2 GB RAM',
    status: 'Stopped',
    files: [
      {
        id: 'file-main-py',
        path: 'app/main.py',
        name: 'main.py',
        folder: 'app',
        language: 'python',
        content: `from fastapi import FastAPI\n\napp = FastAPI(title="ForgeCloud Inference Sandbox")\n\n@app.get("/")\ndef read_root():\n    return {"sandbox": "python-3.11", "ready": True}\n`
      },
      {
        id: 'file-req',
        path: 'requirements.txt',
        name: 'requirements.txt',
        folder: '',
        language: 'plaintext',
        content: `fastapi==0.115.0\nuvicorn==0.32.0\n`
      }
    ]
  }
];