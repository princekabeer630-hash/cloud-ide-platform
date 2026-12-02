// client/src/components/TerminalPane.jsx
import React, { useEffect, useRef, useState } from 'react';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import { RotateCcw } from 'lucide-react';
import '@xterm/xterm/css/xterm.css';

const WS_BASE = import.meta.env.VITE_WS_URL || 'ws://localhost:4000/ws/terminal';

export function TerminalPane({
  workspaceId,
  runtime = 'node',
  runSignal = null,
  onStatusChange = null,
}) {
  const containerRef = useRef(null);
  const socketRef = useRef(null);
  const sendInputRef = useRef(null);
  const pendingRunCommandRef = useRef(null);
  const onStatusChangeRef = useRef(onStatusChange);
  const [sessionKey, setSessionKey] = useState(0);
  const [isReconnecting, setIsReconnecting] = useState(false);

  useEffect(() => {
    onStatusChangeRef.current = onStatusChange;
  }, [onStatusChange]);

  const handleReconnect = () => {
    pendingRunCommandRef.current = null;
    setIsReconnecting(true);
    onStatusChangeRef.current?.({
      mode: 'connecting',
      connected: false,
      message: '',
    });
    setSessionKey((prev) => prev + 1);
  };

  useEffect(() => {
    if (!containerRef.current || !workspaceId) return;

    const hostEl = containerRef.current;
    let disposed = false;

    onStatusChangeRef.current?.({
      mode: 'connecting',
      connected: false,
      message: '',
    });

    const term = new Terminal({
      cursorBlink: true,
      fontSize: 13,
      fontFamily: 'JetBrains Mono, Consolas, monospace',
      scrollback: 5000,
    });
    const fitAddon = new FitAddon();
    term.loadAddon(fitAddon);
    term.open(hostEl);
    fitAddon.fit();

    const params = new URLSearchParams({
      workspaceId: String(workspaceId),
      runtime: String(runtime),
      cols: String(term.cols),
      rows: String(term.rows),
    });

    const socket = new WebSocket(`${WS_BASE}?${params.toString()}`);
    socketRef.current = socket;

    const sendInput = (data) => {
      if (data && socket.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({ type: 'input', data }));
      }
    };
    sendInputRef.current = sendInput;

    term.attachCustomKeyEventHandler((event) => {
      const isPasteShortcut =
        event.type === 'keydown' &&
        (event.ctrlKey || event.metaKey) &&
        !event.altKey &&
        event.key.toLowerCase() === 'v';

      if (!isPasteShortcut) {
        return true;
      }

      event.preventDefault();
      event.stopPropagation();

      if (navigator.clipboard?.readText) {
        navigator.clipboard
          .readText()
          .then((text) => {
            if (text) {
              sendInput(text);
            }
          })
          .catch(() => {
            // Fall back to native paste event if clipboard permission is denied
          });
      }

      return false;
    });

    const handleNativePaste = (event) => {
      const text = event.clipboardData?.getData('text/plain');
      if (text) {
        event.preventDefault();
        sendInput(text);
      }
    };
    hostEl.addEventListener('paste', handleNativePaste);

    socket.onopen = () => {
      if (disposed) {
        socket.close(1000, 'Terminal disposed');
        return;
      }
      setIsReconnecting(false);
      socket.send(JSON.stringify({ type: 'resize', cols: term.cols, rows: term.rows }));
      if (pendingRunCommandRef.current) {
        const queuedCmd = pendingRunCommandRef.current;
        pendingRunCommandRef.current = null;
        sendInput(queuedCmd);
      }
    };

    socket.onmessage = (event) => {
      try {
        const payload = JSON.parse(event.data);
        if (payload.type === 'ready') {
          term.writeln(`\r\n[Connected sandbox mode: ${payload.mode}]\r\n`);
          onStatusChangeRef.current?.({
            mode: payload.mode,
            connected: true,
            message: '',
          });
        } else if (payload.type === 'output') {
          term.write(payload.data);
        } else if (payload.type === 'exit') {
          term.writeln(`\r\n[Process exited with code ${payload.exitCode ?? 0}]\r\n`);
        } else if (payload.type === 'error') {
          term.writeln(`\r\n[Sandbox error: ${payload.message}]\r\n`);
          onStatusChangeRef.current?.({
            mode: 'error',
            connected: false,
            message: payload.message || 'Sandbox error occurred.',
          });
        }
      } catch {
        term.write(event.data);
      }
    };

    socket.onerror = () => {
      setIsReconnecting(false);
      onStatusChangeRef.current?.({
        mode: 'error',
        connected: false,
        message: 'WebSocket connection error while communicating with sandbox terminal.',
      });
    };

    socket.onclose = () => {
      setIsReconnecting(false);
      onStatusChangeRef.current?.((prev) => ({
        ...(prev || { mode: 'connecting', message: '' }),
        connected: false,
      }));
    };

    const onDataSub = term.onData((data) => {
      sendInput(data);
    });

    const resizeObserver = new ResizeObserver(() => {
      fitAddon.fit();
      if (socket.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({ type: 'resize', cols: term.cols, rows: term.rows }));
      }
    });
    resizeObserver.observe(hostEl);

    return () => {
      disposed = true;
      hostEl.removeEventListener('paste', handleNativePaste);
      resizeObserver.disconnect();
      onDataSub.dispose();
      if (socketRef.current === socket) {
        socketRef.current = null;
      }
      if (sendInputRef.current === sendInput) {
        sendInputRef.current = null;
      }
      if (socket.readyState === WebSocket.OPEN) {
        socket.close(1000, 'Terminal closed');
      }
      term.dispose();
    };
  }, [workspaceId, runtime, sessionKey]);

  useEffect(() => {
    if (!runSignal?.command) return;
    const sock = socketRef.current;
    if (sock && sock.readyState === WebSocket.OPEN && sendInputRef.current) {
      sendInputRef.current(runSignal.command);
    } else {
      pendingRunCommandRef.current = runSignal.command;
    }
  }, [runSignal]);

  return (
    <div className="terminal-pane flex flex-col h-full">
      <div className="terminal-header flex items-center justify-between px-3 py-1.5 bg-slate-900 border-b border-slate-800 text-xs text-slate-300">
        <span>Interactive Sandbox Terminal ({runtime})</span>
        <button
          type="button"
          onClick={handleReconnect}
          disabled={isReconnecting}
          title="Restart sandbox PTY session"
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-200 border border-slate-700 transition-colors"
        >
          <RotateCcw className={`w-3 h-3 ${isReconnecting ? 'animate-spin' : ''}`} />
          {isReconnecting ? 'Reconnecting...' : 'Reconnect Sandbox'}
        </button>
      </div>
      <div ref={containerRef} className="terminal-canvas flex-1 min-h-0 w-full" />
    </div>
  );
}

export default TerminalPane;