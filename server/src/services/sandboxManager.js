import { execFile } from 'child_process';
import path from 'path';
import { promisify } from 'util';
import pty from 'node-pty';

const execFileAsync = promisify(execFile);

const RUNTIME_CONFIG = {
  node: {
    image: 'node:20-alpine',
    shell: 'sh',
    limits: { memoryMb: 512, cpus: 1.0, pidsLimit: 128 },
  },
  python: {
    image: 'python:3.12-alpine',
    shell: 'sh',
    limits: { memoryMb: 512, cpus: 1.0, pidsLimit: 128 },
  },
  cpp: {
    image: 'gcc:13',
    shell: 'bash',
    limits: { memoryMb: 512, cpus: 1.0, pidsLimit: 128 },
  },
};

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

export function listTrackedContainers() {
  const result = {};
  for (const [wsId, names] of activeContainersByWorkspace.entries()) {
    result[wsId] = [...names];
  }
  return result;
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

export async function inspectContainer(containerName) {
  if (!containerName) return null;
  try {
    const { stdout } = await execFileAsync(
      'docker',
      ['inspect', containerName],
      { timeout: 6000 }
    );
    const parsed = JSON.parse(stdout);
    return Array.isArray(parsed) ? parsed[0] || null : null;
  } catch {
    return null;
  }
}

async function isContainerRunning(containerName) {
  const info = await inspectContainer(containerName);
  return Boolean(info?.State?.Running);
}

export async function stopAndRemoveContainer(workspaceId, containerName) {
  if (workspaceId && containerName) {
    unregisterActiveContainer(workspaceId, containerName);
  }
  if (!containerName) return;
  try {
    await execFileAsync('docker', ['rm', '-f', containerName], { timeout: 8000 });
  } catch {
    // Container may already be removed via --rm
  }
}

export function buildDockerRunArgs({
  workspaceId,
  containerName,
  cfg,
  networkMode = process.env.SANDBOX_NETWORK_MODE || 'none',
  seccompProfile = process.env.SANDBOX_SECCOMP_PROFILE || 'default',
  readOnlyRootfs = process.env.SANDBOX_READ_ONLY_ROOTFS !== 'false',
}) {
  const limits = cfg.limits || { memoryMb: 512, cpus: 1.0, pidsLimit: 128 };
  const memArg = `${limits.memoryMb}m`;

  const args = [
    'run',
    '--rm',
    '-it',
    '--name',
    containerName,
    '--label',
    'forgecloud.managed=true',
    '--label',
    `forgecloud.workspaceId=${normalizeWorkspaceKey(workspaceId) || 'default'}`,
    '--memory',
    memArg,
    '--memory-swap',
    memArg,
    '--cpus',
    String(limits.cpus),
    '--pids-limit',
    String(limits.pidsLimit),
    '--security-opt',
    'no-new-privileges:true',
    '--cap-drop',
    'ALL',
    '--network',
    networkMode,
    '--tmpfs',
    '/tmp:rw,noexec,nosuid,size=64m',
    '--tmpfs',
    '/workspace:rw,exec,nosuid,size=128m',
    '-w',
    '/workspace',
  ];

  if (seccompProfile && seccompProfile !== 'default') {
    args.push('--security-opt', `seccomp=${seccompProfile}`);
  }

  if (readOnlyRootfs) {
    args.push('--read-only');
  }

  args.push(cfg.image, cfg.shell);
  return args;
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

  const script = `${commands.join('\n')}\n`;

  await new Promise((resolve, reject) => {
    const child = execFile(
      'docker',
      ['exec', '-i', containerName, 'sh', '-s'],
      { timeout: 15000 },
      (err, stdout, stderr) => {
        if (err) {
          err.stderr = stderr;
          reject(err);
        } else {
          resolve({ stdout, stderr });
        }
      }
    );

    child.stdin.on('error', (err) => {
      reject(err);
    });
    child.stdin.end(script, 'utf8');
  });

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

    const dockerArgs = buildDockerRunArgs({
      workspaceId,
      containerName,
      cfg,
    });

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
      stopAndRemoveContainer(workspaceId, containerName).catch(() => {});
    }
  }

  return { ptyProcess, mode, containerName, cleanup };
}

export { RUNTIME_CONFIG };