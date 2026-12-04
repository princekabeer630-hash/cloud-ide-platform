// server/src/ws/lspSocket.js
import { WebSocketServer } from 'ws';
import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

const PYLSP_WIN_FALLBACK =
  'C:\\Users\\S\\AppData\\Roaming\\Python\\Python314\\Scripts\\pylsp.exe';

const LSP_SERVERS = {
  typescript: { cmd: 'typescript-language-server', args: ['--stdio'] },
  javascript: { cmd: 'typescript-language-server', args: ['--stdio'] },
  python: {
    cmd: fs.existsSync(PYLSP_WIN_FALLBACK) ? PYLSP_WIN_FALLBACK : 'pylsp',
    args: [],
  },
  cpp: { cmd: 'clangd', args: [] },
  c: { cmd: 'clangd', args: [] },
};

const VIRTUAL_ROOT_URI = 'file:///workspace';

function createUriMapper(workspaceRoot) {
  const resolvedRoot = path.resolve(workspaceRoot);
  const rootHref = pathToFileURL(resolvedRoot).href.replace(/\/+$/, '');

  function virtualUriToDiskUri(uri) {
    if (typeof uri !== 'string' || !uri.startsWith('file://')) return uri;
    if (uri === VIRTUAL_ROOT_URI || uri === `${VIRTUAL_ROOT_URI}/`) {
      return rootHref;
    }
    const prefix = `${VIRTUAL_ROOT_URI}/`;
    if (uri.startsWith(prefix)) {
      const relPath = decodeURIComponent(uri.slice(prefix.length))
        .replace(/\\/g, '/')
        .replace(/^\/+/, '');
      const diskPath = path.resolve(resolvedRoot, relPath);
      return pathToFileURL(diskPath).href;
    }
    return uri;
  }

  function diskUriToVirtualUri(uri) {
    if (typeof uri !== 'string' || !uri.startsWith('file://')) return uri;
    try {
      const diskPath = path.resolve(fileURLToPath(uri));
      const rel = path.relative(resolvedRoot, diskPath);
      if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) {
        return uri;
      }
      const normalizedRel = rel.split(path.sep).join('/');
      return `${VIRTUAL_ROOT_URI}/${encodeURI(normalizedRel)}`;
    } catch {
      return uri;
    }
  }

  function rewriteClientToServer(payload) {
    if (!payload || typeof payload !== 'object') return payload;
    const copy = Array.isArray(payload) ? [...payload] : { ...payload };

    if (copy.method === 'initialize' && copy.params && typeof copy.params === 'object') {
      copy.params = {
        ...copy.params,
        rootUri: rootHref,
      };
    }

    if (copy.params && typeof copy.params === 'object') {
      const nextParams = { ...copy.params };
      if (nextParams.textDocument?.uri) {
        nextParams.textDocument = {
          ...nextParams.textDocument,
          uri: virtualUriToDiskUri(nextParams.textDocument.uri),
        };
      }
      if (typeof nextParams.uri === 'string') {
        nextParams.uri = virtualUriToDiskUri(nextParams.uri);
      }
      copy.params = nextParams;
    }

    return copy;
  }

  function rewriteServerToClient(rawJsonText) {
    try {
      const msg = JSON.parse(rawJsonText);
      if (
        msg?.method === 'textDocument/publishDiagnostics' &&
        msg.params &&
        typeof msg.params.uri === 'string'
      ) {
        msg.params = {
          ...msg.params,
          uri: diskUriToVirtualUri(msg.params.uri),
        };
        return JSON.stringify(msg);
      }
      return rawJsonText;
    } catch {
      return rawJsonText;
    }
  }

  return { rewriteClientToServer, rewriteServerToClient };
}

function createLspFramer(onMessage) {
  let buffer = Buffer.alloc(0);

  return function pushChunk(chunk) {
    buffer = Buffer.concat([buffer, Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)]);

    while (true) {
      const headerEnd = buffer.indexOf('\r\n\r\n');
      if (headerEnd === -1) break;

      const headerText = buffer.subarray(0, headerEnd).toString('utf8');
      const match = /Content-Length:\s*(\d+)/i.exec(headerText);
      if (!match) {
        buffer = buffer.subarray(headerEnd + 4);
        continue;
      }

      const contentLength = Number(match[1]);
      const bodyStart = headerEnd + 4;
      const bodyEnd = bodyStart + contentLength;
      if (buffer.length < bodyEnd) break;

      const jsonText = buffer.subarray(bodyStart, bodyEnd).toString('utf8');
      buffer = buffer.subarray(bodyEnd);
      onMessage(jsonText);
    }
  };
}

function encodeLspMessage(jsonPayload) {
  const body = typeof jsonPayload === 'string' ? jsonPayload : JSON.stringify(jsonPayload);
  const byteLength = Buffer.byteLength(body, 'utf8');
  return Buffer.from(`Content-Length: ${byteLength}\r\n\r\n${body}`, 'utf8');
}

export function attachLspWebSocket(server) {
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (req, socket, head) => {
    const parsedUrl = new URL(req.url || '', `http://${req.headers.host || 'localhost'}`);
    if (parsedUrl.pathname !== '/api/lsp') return;

    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit('connection', ws, req, parsedUrl);
    });
  });

  wss.on('connection', (ws, _req, parsedUrl) => {
    const language = String(parsedUrl.searchParams.get('language') || '').toLowerCase();
    const workspaceId = parsedUrl.searchParams.get('workspaceId') || 'default';
    const spec = LSP_SERVERS[language];

    if (!spec) {
      ws.close(1008, `Unsupported LSP language: ${language}`);
      return;
    }

    const workspaceRoot = path.resolve(
      process.env.WORKSPACE_ROOT_DIR || path.join(process.cwd(), 'workspaces'),
      workspaceId
    );
    fs.mkdirSync(workspaceRoot, { recursive: true });

    const { rewriteClientToServer, rewriteServerToClient } = createUriMapper(workspaceRoot);

    let exited = false;

    const child = spawn(spec.cmd, spec.args, {
      cwd: workspaceRoot,
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true,
    });

    child.stdin.on('error', () => {});
    child.stderr.on('error', () => {});

    child.stderr.on('data', (chunk) => {
      console.error(`[lsp:${language}:stderr]`, chunk.toString('utf8').trimEnd());
    });

    child.on('error', (err) => {
      console.error(`[lsp:${language}:spawn-error]`, err.message);
      if (ws.readyState === ws.OPEN) {
        ws.close(1011, `Failed to start ${spec.cmd}: ${err.message}`);
      }
    });

    const pushStdout = createLspFramer((jsonMessage) => {
      if (ws.readyState === ws.OPEN) {
        ws.send(rewriteServerToClient(jsonMessage));
      }
    });

    child.stdout.on('data', pushStdout);

    ws.on('message', (rawData) => {
      const text = Buffer.isBuffer(rawData) ? rawData.toString('utf8') : String(rawData);
      try {
        const parsed = JSON.parse(text);
        const rewritten = rewriteClientToServer(parsed);
        if (!exited && child.stdin.writable) {
          child.stdin.write(encodeLspMessage(rewritten));
        }
      } catch {
        if (!exited && child.stdin.writable) {
          child.stdin.write(encodeLspMessage(text));
        }
      }
    });

    const cleanup = () => {
      if (!exited && !child.killed) {
        try {
          child.kill('SIGTERM');
        } catch {
          // Ignore already exited child
        }
      }
    };

    ws.on('close', cleanup);
    ws.on('error', cleanup);

    child.on('exit', (code, signal) => {
      exited = true;
      console.log(`[lsp:${language}:exit]`, { workspaceId, code, signal });
      if (ws.readyState === ws.OPEN) {
        ws.close(1011, `Language server exited (${code ?? signal})`);
      }
    });
  });
}