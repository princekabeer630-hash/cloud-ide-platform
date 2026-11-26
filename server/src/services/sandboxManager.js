// server/src/services/sandboxManager.js
import { execFile } from 'child_process';
import pty from 'node-pty';

const RUNTIME_CONFIG = {
  node: { image: 'node:20-alpine', shell: 'sh' },
  python: { image: 'python:3.12-alpine', shell: 'sh' },
  cpp: { image: 'gcc:13', shell: 'bash' },
};

function isDockerAvailable() {
  return new Promise((resolve) => {
    execFile('docker', ['info'], { timeout: 8000 }, (err) => {
      resolve(!err);
    });
  });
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