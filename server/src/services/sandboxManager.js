import { execFile } from 'child_process';
import path from 'path';
import { promisify } from 'util';
import pty from 'node-pty';

const execFileAsync = promisify(execFile);

const RUNTIME_CONFIG = {
  node: { image: 'node:20-alpine', shell: 'sh' },
  python: { image: 'python:3.12-alpine', shell: 'sh' },
  cpp: { image: 'gcc:13', shell: 'bash' },
};

// Track active container names by workspaceId (most recent first)
const activeContainersByWorkspace = new Map();

function normalizeWorkspaceKey(workspaceId) {
  return String(workspaceId || '').trim();
}

function registerActiveContainer(workspaceId, containerName) {
  const key = normalizeWorkspaceKey(workspaceId);
  if (!key || !containerName) return;

  const existing = activeContainersByWorkspace.get(key) || [];
  const next = [containerName, ...existing.filter((name) => name !== containerName)];
  activeContainersByWorkspace.set(key, next);
}

function unregisterActiveContainer(workspaceId, containerName) {
  const key = normalizeWorkspaceKey(workspaceId);
  if (!key || !containerName) return;

  const existing = activeContainersByWorkspace.get(key) || [];
  const next = existing.filter((name) => name !== containerName);
  if (next.length === 0) {
    activeContainersByWorkspace.delete(key);
  } else {
    activeContainersByWorkspace.set(key, next);
  }
}

export function getActiveContainerName(workspaceId) {
  const key = normalizeWorkspaceKey(workspaceId);
  if (!key) return null;
  const list = activeContainersByWorkspace.get(key);
  return list && list.length > 0 ? list[0] : null;
}

function sanitizeRelPath(filePath = '') {
  const normalized = String(filePath)
    .replace(/\\/g, '/')
    .replace(/^\/+/, '')
    .replace(/^workspace\//, '');
  const parts = normalized
    .split('/')
    .filter((part) => part && part !== '.' && part !== '..');
  return parts.join('/');
}

function isDockerAvailable() {
  return new Promise((resolve) => {
    execFile('docker', ['info'], { timeout: 8000 }, (err) => {
      resolve(!err);
    });
  });
}

async function isContainerRunning(containerName) {
  if (!containerName) return false;
  try {
    const { stdout } = await execFileAsync(
      'docker',
      ['inspect', '-f', '{{.State.Running}}', containerName],
      { timeout: 6000 }
    );
    return String(stdout).trim() === 'true';
  } catch {
    return false;
  }
}

export async function syncWorkspaceFiles(workspaceId, files = []) {
  const containerName = getActiveContainerName(workspaceId);
  if (!containerName) {
    return {
      synced: false,
      reason: 'no-active-container',
      syncedCount: 0,
    };
  }

  const running = await isContainerRunning(containerName);
  if (!running) {
    unregisterActiveContainer(workspaceId, containerName);
    return {
      synced: false,
      reason: 'container-not-running',
      syncedCount: 0,
    };
  }

  const fileList = Array.isArray(files) ? files : [];
  const commands = ['set -e', 'mkdir -p /workspace'];
  let syncedCount = 0;

  for (const file of fileList) {
    const isFolder =
      file?.type === 'folder' ||
      file?.nodeType === 'folder' ||
      file?.isFolder === true;

    if (isFolder) {
      const folderRel = sanitizeRelPath(file?.path || file?.name);
      if (folderRel) {
        commands.push(`mkdir -p "/workspace/${folderRel}"`);
      }
      continue;
    }

    const relPath = sanitizeRelPath(file?.path || file?.name);
    if (!relPath) continue;

    const dirName = path.posix.dirname(relPath);
    const content = typeof file?.content === 'string' ? file.content : '';
    const b64 = Buffer.from(content, 'utf8').toString('base64');

    if (dirName && dirName !== '.') {
      commands.push(`mkdir -p "/workspace/${dirName}"`);
    }
    commands.push(`printf '%s' '${b64}' | base64 -d > "/workspace/${relPath}"`);
    syncedCount += 1;
  }

  await execFileAsync(
    'docker',
    ['exec', '-i', containerName, 'sh', '-lc', commands.join('\n')],
    { timeout: 15000 }
  );

  return {
    synced: true,
    containerName,
    workspaceDir: '/workspace',
    syncedCount,
  };
}

export async function createSandboxPty({
  workspaceId,
  runtime = 'node',
  cols = 80,
  rows = 24,
}) {
  const normalizedRuntime = String(runtime).toLowerCase();
  const cfg = RUNTIME_CONFIG[normalizedRuntime] || RUNTIME_CONFIG.node;
  const dockerReady = await isDockerAvailable();

  const safeWsTag =
    String(workspaceId || 'ws')
      .replace(/[^a-zA-Z0-9_-]/g, '')
      .slice(-8) || 'ws';
  const containerName = `forge-sb-${safeWsTag}-${Date.now().toString(36)}`;

  let ptyProcess;
  const mode = dockerReady ? 'docker' : 'local-pty';

  if (dockerReady) {
    registerActiveContainer(workspaceId, containerName);

    // Ephemeral container with strict cgroups/memory/CPU/PID and privilege restrictions
    const dockerArgs = [
      'run',
      '--rm',
      '-it',
      '--name',
      containerName,
      '--memory=512m',
      '--memory-swap=512m',
      '--cpus=1.0',
      '--pids-limit=128',
      '--security-opt=no-new-privileges',
      '--cap-drop=ALL',
      '--network=bridge',
      cfg.image,
      cfg.shell,
    ];

    ptyProcess = pty.spawn('docker', dockerArgs, {
      name: 'xterm-256color',
      cols,
      rows,
      cwd: process.cwd(),
      env: process.env,
    });

    ptyProcess.onExit(() => {
      unregisterActiveContainer(workspaceId, containerName);
    });
  } else {
    // Local fallback PTY when Docker daemon is not running
    const localShell = process.platform === 'win32' ? 'cmd.exe' : 'bash';
    ptyProcess = pty.spawn(localShell, [], {
      name: 'xterm-256color',
      cols,
      rows,
      cwd: process.cwd(),
      env: process.env,
    });
  }

  function cleanup() {
    unregisterActiveContainer(workspaceId, containerName);
    try {
      ptyProcess.kill();
    } catch {
      // Ignore already-exited PTY process
    }
    if (dockerReady) {
      execFile('docker', ['rm', '-f', containerName], () => {});
    }
  }

  return { ptyProcess, mode, containerName, cleanup };
}

export { RUNTIME_CONFIG };