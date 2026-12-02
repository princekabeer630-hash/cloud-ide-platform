// server/src/ws/terminalSocket.js
import { WebSocketServer } from 'ws';
import { createSandboxPty } from '../services/sandboxManager.js';

function clampDimension(val, min, max, fallback) {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.floor(num)));
}

export function attachTerminalWebSocket(server) {
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (req, socket, head) => {
    const parsedUrl = new URL(req.url || '', `http://${req.headers.host || 'localhost:4000'}`);
    if (parsedUrl.pathname !== '/ws/terminal') return;

    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit('connection', ws, req, parsedUrl);
    });
  });

  wss.on('connection', async (ws, req, parsedUrl) => {
    const url = parsedUrl || new URL(req.url, `http://${req.headers.host || 'localhost:4000'}`);
    const workspaceId = url.searchParams.get('workspaceId') || 'default-ws';
    const runtime = url.searchParams.get('runtime') || 'node';
    const cols = clampDimension(url.searchParams.get('cols'), 20, 300, 80);
    const rows = clampDimension(url.searchParams.get('rows'), 5, 120, 24);

    let closed = false;
    let session = null;
    let onDataDisposable = null;
    let onExitDisposable = null;

    ws.on('error', (err) => {
      console.error('[ws/terminal] Socket error:', err.message);
    });

    ws.on('close', () => {
      closed = true;
      onDataDisposable?.dispose();
      onExitDisposable?.dispose();
      session?.cleanup();
    });

    try {
      session = await createSandboxPty({ workspaceId, runtime, cols, rows });
    } catch (err) {
      if (!closed && ws.readyState === ws.OPEN) {
        ws.send(JSON.stringify({ type: 'error', message: err.message }));
        ws.close();
      }
      return;
    }

    if (closed) {
      session.cleanup();
      return;
    }

    if (ws.readyState === ws.OPEN) {
      ws.send(
        JSON.stringify({
          type: 'ready',
          mode: session.mode,
          containerName: session.containerName,
        })
      );
    }

    onDataDisposable = session.ptyProcess.onData((data) => {
      if (!closed && ws.readyState === ws.OPEN) {
        ws.send(JSON.stringify({ type: 'output', data }));
      }
    });

    onExitDisposable = session.ptyProcess.onExit(({ exitCode, signal }) => {
      if (!closed && ws.readyState === ws.OPEN) {
        ws.send(JSON.stringify({ type: 'exit', exitCode, signal }));
      }
    });

    ws.on('message', (raw) => {
      if (!session) return;
      try {
        const msg = JSON.parse(raw.toString());
        if (msg.type === 'input' && typeof msg.data === 'string') {
          session.ptyProcess.write(msg.data);
        } else if (msg.type === 'resize') {
          const nextCols = clampDimension(msg.cols, 20, 300, session.ptyProcess.cols);
          const nextRows = clampDimension(msg.rows, 5, 120, session.ptyProcess.rows);
          session.ptyProcess.resize(nextCols, nextRows);
        }
      } catch {
        session.ptyProcess.write(raw.toString());
      }
    });
  });

  return wss;
}