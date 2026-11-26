import React, { useEffect, useRef } from 'react';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import '@xterm/xterm/css/xterm.css';

const WS_BASE = import.meta.env.VITE_WS_URL || 'ws://localhost:4000/ws/terminal';

export function TerminalPane({ workspaceId, runtime = 'node' }) {
  const containerRef = useRef(null);

  useEffect(() => {
    if (!containerRef.current || !workspaceId) return;

    const term = new Terminal({
      cursorBlink: true,
      fontSize: 13,
      fontFamily: 'JetBrains Mono, Consolas, monospace',
      scrollback: 5000,
    });
    const fitAddon = new FitAddon();
    term.loadAddon(fitAddon);
    term.open(containerRef.current);
    fitAddon.fit();

    const params = new URLSearchParams({
      workspaceId: String(workspaceId),
      runtime: String(runtime),
      cols: String(term.cols),
      rows: String(term.rows),
    });

    const socket = new WebSocket(`${WS_BASE}?${params.toString()}`);

    socket.onopen = () => {
      socket.send(JSON.stringify({ type: 'resize', cols: term.cols, rows: term.rows }));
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
      if (socket.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({ type: 'input', data }));
      }
    });

    const resizeObserver = new ResizeObserver(() => {
      fitAddon.fit();
      if (socket.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({ type: 'resize', cols: term.cols, rows: term.rows }));
      }
    });
    resizeObserver.observe(containerRef.current);

    return () => {
      resizeObserver.disconnect();
      onDataSub.dispose();
      socket.close();
      term.dispose();
    };
  }, [workspaceId, runtime]);

  return (
    <div className="terminal-pane">
      <div className="terminal-header">Interactive Sandbox Terminal ({runtime})</div>
      <div ref={containerRef} className="terminal-canvas" style={{ height: '240px', width: '100%' }} />
    </div>
  );
}

export default TerminalPane;