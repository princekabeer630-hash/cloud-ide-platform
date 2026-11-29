import React, { useEffect, useRef } from 'react';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import '@xterm/xterm/css/xterm.css';

const WS_BASE = import.meta.env.VITE_WS_URL || 'ws://localhost:4000/ws/terminal';

export function TerminalPane({ workspaceId, runtime = 'node', runSignal = null }) {
  const containerRef = useRef(null);
  const socketRef = useRef(null);
  const sendInputRef = useRef(null);
  const pendingRunCommandRef = useRef(null);

  useEffect(() => {
    if (!containerRef.current || !workspaceId) return;

    const hostEl = containerRef.current;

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

    // Handle Ctrl+V (Windows/Linux) and Cmd+V (macOS) cleanly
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

    // Fallback for right-click -> Paste or browsers restricting async clipboard reads
    const handleNativePaste = (event) => {
      const text = event.clipboardData?.getData('text/plain');
      if (text) {
        event.preventDefault();
        sendInput(text);
      }
    };
    hostEl.addEventListener('paste', handleNativePaste);

    socket.onopen = () => {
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
        } else if (payload.type === 'output') {
          term.write(payload.data);
        } else if (payload.type === 'exit') {
          term.writeln(`\r\n[Process exited with code ${payload.exitCode ?? 0}]\r\n`);
        } else if (payload.type === 'error') {
          term.writeln(`\r\n[Sandbox error: ${payload.message}]\r\n`);
        }
      } catch {
        term.write(event.data);
      }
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
      hostEl.removeEventListener('paste', handleNativePaste);
      resizeObserver.disconnect();
      onDataSub.dispose();
      if (socketRef.current === socket) {
        socketRef.current = null;
      }
      if (sendInputRef.current === sendInput) {
        sendInputRef.current = null;
      }
      socket.close();
      term.dispose();
    };
  }, [workspaceId, runtime]);

  // Execute run command sent from IdeWorkspacePage's Run button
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
    <div className="terminal-pane">
      <div className="terminal-header">Interactive Sandbox Terminal ({runtime})</div>
      <div ref={containerRef} className="terminal-canvas" style={{ height: '240px', width: '100%' }} />
    </div>
  );
}

export default TerminalPane;