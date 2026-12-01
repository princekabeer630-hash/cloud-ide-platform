import { spawn } from 'child_process';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import crypto from 'crypto';

const RUNTIME_CONFIG = {
  node: {
    image: 'node:20-alpine',
    filename: 'script.js',
    localCmd: (filePath) => ['node', [filePath]],
    dockerCmd: () => ['sh', ['-c', 'node /sandbox/script.js']],
  },
  python: {
    image: 'python:3.12-alpine',
    filename: 'script.py',
    localCmd: (filePath) => ['python3', [filePath]],
    dockerCmd: () => ['sh', ['-c', 'python3 -u /sandbox/script.py']],
  },
  cpp: {
    image: 'gcc:13',
    filename: 'script.cpp',
    localCmd: (filePath, outPath) => [
      'sh',
      ['-c', `g++ -std=c++20 -O2 "${filePath}" -o "${outPath}" && "${outPath}"`],
    ],
    dockerCmd: () => [
      'sh',
      ['-c', 'g++ -std=c++20 -O2 /sandbox/script.cpp -o /tmp/program && /tmp/program'],
    ],
  },
};

const MAX_CODE_BYTES = Number(process.env.EXEC_MAX_CODE_BYTES || 64 * 1024); // 64 KB
const MAX_OUTPUT_BYTES = Number(process.env.EXEC_MAX_OUTPUT_BYTES || 256 * 1024); // 256 KB
const DEFAULT_TIMEOUT_MS = Number(process.env.EXEC_TIMEOUT_MS || 8000); // 8s

function clampTimeout(ms) {
  const parsed = Number(ms);
  if (!Number.isFinite(parsed) || parsed <= 0) return DEFAULT_TIMEOUT_MS;
  return Math.min(Math.max(parsed, 1000), 30000);
}

async function isDockerAvailable() {
  return new Promise((resolve) => {
    const check = spawn('docker', ['info'], { stdio: 'ignore', windowsHide: true });
    check.on('error', () => resolve(false));
    check.on('close', (code) => resolve(code === 0));
  });
}

function killProcessTree(child) {
  if (!child || child.killed) return;
  try {
    if (process.platform === 'win32' && child.pid) {
      const killer = spawn('taskkill', ['/PID', String(child.pid), '/T', '/F'], {
        stdio: 'ignore',
        windowsHide: true,
      });
      killer.on('error', () => {});
      return;
    }
    child.kill('SIGKILL');
  } catch {
    // Ignore already-exited child errors
  }
}

function forceRemoveContainer(containerName) {
  if (!containerName) return;
  const rm = spawn('docker', ['rm', '-f', containerName], {
    stdio: 'ignore',
    windowsHide: true,
  });
  rm.on('error', () => {});
}

export async function runScriptStream(
  { runtime, code, stdin = '', timeoutMs },
  { onEvent, signal }
) {
  const normalizedRuntime = String(runtime || '').toLowerCase();
  const config = RUNTIME_CONFIG[normalizedRuntime];

  if (!config) {
    throw new Error(
      `Unsupported runtime "${runtime}". Expected one of: node, python, cpp.`
    );
  }

  if (typeof code !== 'string' || code.trim().length === 0) {
    throw new Error('Source code is required and must be a non-empty string.');
  }

  const codeBytes = Buffer.byteLength(code, 'utf8');
  if (codeBytes > MAX_CODE_BYTES) {
    throw new Error(
      `Source code size (${codeBytes} bytes) exceeds limit (${MAX_CODE_BYTES} bytes).`
    );
  }

  const effectiveTimeout = clampTimeout(timeoutMs);
  const jobId = crypto.randomBytes(6).toString('hex');
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), `exec-${jobId}-`));
  const scriptPath = path.join(tempDir, config.filename);
  const compiledBinPath = path.join(tempDir, 'program.out');
  const containerName = `forge-exec-${jobId}`;

  await fs.writeFile(scriptPath, code, 'utf8');

  const dockerReady = await isDockerAvailable();
  const mode = dockerReady ? 'docker' : 'local-fallback';

  onEvent({
    type: 'status',
    mode,
    runtime: normalizedRuntime,
    timeoutMs: effectiveTimeout,
  });

  let command;
  let args;

  if (dockerReady) {
    const [cmd, cmdArgs] = config.dockerCmd();
    command = 'docker';
    args = [
      'run',
      '--rm',
      '--name',
      containerName,
      '--network=none',
      '--memory=256m',
      '--memory-swap=256m',
      '--cpus=0.5',
      '--pids-limit=64',
      '--security-opt=no-new-privileges',
      '-v',
      `${tempDir}:/sandbox:ro`,
      '-w',
      '/sandbox',
      ...(typeof stdin === 'string' && stdin.length > 0 ? ['-i'] : []),
      config.image,
      cmd,
      ...cmdArgs,
    ];
  } else {
    const [cmd, cmdArgs] = config.localCmd(scriptPath, compiledBinPath);
    command = cmd;
    args = cmdArgs;
  }

  return new Promise((resolve) => {
    const child = spawn(command, args, {
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true,
    });

    child.stdin.on('error', () => {});
    child.stdout.on('error', () => {});
    child.stderr.on('error', () => {});

    let totalOutputBytes = 0;
    let outputTruncated = false;
    let timedOut = false;
    let settled = false;

    const finish = (payload) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (signal && onAbort) {
        signal.removeEventListener('abort', onAbort);
      }
      if (dockerReady) {
        forceRemoveContainer(containerName);
      }
      fs.rm(tempDir, { recursive: true, force: true }).catch(() => {});
      onEvent({ type: 'exit', ...payload });
      resolve(payload);
    };

    const emitChunk = (stream, chunk) => {
      if (outputTruncated || settled) return;
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk));
      const remaining = MAX_OUTPUT_BYTES - totalOutputBytes;

      if (remaining <= 0) {
        outputTruncated = true;
        onEvent({
          type: 'truncated',
          message: `Output exceeded ${MAX_OUTPUT_BYTES} byte limit; remaining logs truncated.`,
        });
        killProcessTree(child);
        return;
      }

      if (buf.length > remaining) {
        totalOutputBytes += remaining;
        onEvent({
          type: 'log',
          stream,
          data: buf.subarray(0, remaining).toString('utf8'),
        });
        outputTruncated = true;
        onEvent({
          type: 'truncated',
          message: `Output exceeded ${MAX_OUTPUT_BYTES} byte limit; remaining logs truncated.`,
        });
        killProcessTree(child);
        return;
      }

      totalOutputBytes += buf.length;
      onEvent({
        type: 'log',
        stream,
        data: buf.toString('utf8'),
      });
    };

    const timer = setTimeout(() => {
      timedOut = true;
      onEvent({
        type: 'timeout',
        message: `Execution exceeded ${effectiveTimeout}ms timeout and was terminated.`,
      });
      killProcessTree(child);
    }, effectiveTimeout);

    const onAbort = () => {
      onEvent({
        type: 'aborted',
        message: 'Execution cancelled by client disconnect.',
      });
      killProcessTree(child);
    };

    if (signal) {
      if (signal.aborted) {
        onAbort();
      } else {
        signal.addEventListener('abort', onAbort, { once: true });
      }
    }

    child.stdout.on('data', (chunk) => emitChunk('stdout', chunk));
    child.stderr.on('data', (chunk) => emitChunk('stderr', chunk));

    child.on('error', (err) => {
      finish({
        exitCode: 1,
        timedOut,
        outputTruncated,
        error: err.message,
      });
    });

    child.on('close', (code) => {
      finish({
        exitCode: typeof code === 'number' ? code : timedOut ? 124 : 1,
        timedOut,
        outputTruncated,
      });
    });

    if (typeof stdin === 'string' && stdin.length > 0) {
      child.stdin.write(stdin);
    }
    child.stdin.end();
  });
}