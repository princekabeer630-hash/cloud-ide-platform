// server/src/index.js
import 'dotenv/config';
import http from 'http';
import express from 'express';
import cors from 'cors';
import { connectDB } from './config/db.js';
import templatesRouter from './routes/templates.js';
import workspacesRouter from './routes/workspaces.js';
import filesRouter from './routes/files.js';
import executeRouter from './routes/execute.js';
import { attachTerminalWebSocket } from './ws/terminalSocket.js';
import { attachLspWebSocket } from './ws/lspSocket.js';
import { attachYjsWebSocket } from './ws/yjsSocket.js';

const app = express();
const PORT = process.env.PORT || 4000;

app.use(cors());
app.use(express.json({ limit: '10mb' }));

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', service: 'forgecloud-server' });
});

app.use('/api/templates', templatesRouter);
app.use('/api/workspaces', workspacesRouter);
app.use('/api', filesRouter);
app.use('/api/execute', executeRouter);

// 404 fallback
app.use((req, res) => {
  res.status(404).json({ error: `Route not found: ${req.method} ${req.originalUrl}` });
});

// Centralized error handler
app.use((err, req, res, _next) => {
  console.error('[api] Error:', err);
  if (err.name === 'ValidationError') {
    return res.status(400).json({ error: err.message });
  }
  res.status(err.status || 500).json({
    error: err.message || 'Internal server error',
  });
});

async function start() {
  await connectDB();
  const server = http.createServer(app);
  attachTerminalWebSocket(server);
  attachLspWebSocket(server);
  attachYjsWebSocket(server);

  server.listen(PORT, () => {
    console.log(`[api] ForgeCloud API, PTY, LSP & Yjs WebSockets listening on http://localhost:${PORT}`);
  });
}

start().catch((err) => {
  console.error('[api] Startup failed:', err.message);
  process.exit(1);
});