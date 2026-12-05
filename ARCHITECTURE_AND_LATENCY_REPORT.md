# Sandboxed Cloud IDE — Architecture, Security & Latency Report

## 1. System Architecture
- **Frontend (`client/`):** React + Vite + Monaco Editor (`@monaco-editor/react`), multi-tab workspace explorer (`IdeWorkspacePage`), `localStorage` backup layer, Yjs CRDT binding (`useYjsMonaco`), LSP client (`useLspClient`), terminal UI (`TerminalPane`), and client-side WebAssembly fallback (`wasmFallback.js`).
- **Backend (`server/`):** Node.js + Express + MongoDB (`Workspace`, `FileNode`, `EnvironmentTemplate`), workspace file sync, streaming script execution (`/api/execute/stream`), sandbox lifecycle management (`sandboxManager.js`), PTY WebSocket (`terminalSocket.js`), LSP WebSocket proxy (`lspSocket.js`), and Yjs WebSocket room sync (`yjsSocket.js`).
- **Reverse Proxy:** Nginx configuration (`nginx.conf`) handling HTTP routing, sticky/consistent routing for WebSocket sessions, and long-lived connection timeouts.

## 2. Sandbox Isolation & Resource Controls
- **Container Runtime:** Ephemeral Docker containers per session (`--rm`) for `node:20-alpine`, `python:3.12-alpine`, and `gcc:13`, with fallback to local PTY when Docker daemon is unavailable.
- **Resource Limits (`cgroups`):** Enforces `--memory`, `--memory-swap`, `--cpus`, and `--pids-limit` to mitigate memory exhaustion, CPU hogging, and fork bombs.
- **Filesystem & Privileges:** Applies `--cap-drop ALL`, `--security-opt no-new-privileges:true`, `--read-only` root filesystem, and size-bounded `tmpfs` mounts (`/tmp` with `noexec,nosuid` and `/workspace` with `nosuid`).
- **Network Isolation:** Defaults to `--network none` to prevent external egress or lateral network scanning from untrusted code.

## 3. Protocol & Execution Flow
- **Real-Time Collaboration:** Yjs (`Y.Doc` + `MonacoBinding`) synchronizes editor updates across connected peers over WebSockets, paired with debounced persistence and `localStorage` crash/switch recovery.
- **Language Intelligence (LSP):** Client sends JSON-RPC messages over `/api/lsp`; server frames `Content-Length` headers over `stdio` to language servers and translates `/workspace` URIs to disk paths and back.
- **Code Execution:** Supports interactive PTY terminal sessions, incremental streaming execution (`/api/execute/stream`), and offline/instant client-side WASM fallback.

## 4. Latency Benchmarks (Measurement Template)
Record your local/staging measurements below before final submission:

| Operation | Target / Expected | Measured (Local / Docker) | Notes |
| :--- | :--- | :--- | :--- |
| File Save + Backup (`localStorage` + API) | < 150 ms | `____ ms` | Includes UI state & DB update |
| Workspace / File Switch (with backup restore) | < 100 ms | `____ ms` | Prevents empty-state race overwrite |
| Quick Script Stream First Byte (`/api/execute/stream`) | < 500 ms | `____ ms` | Depends on runtime & cold start |
| LSP Completion / Diagnostics Roundtrip | < 250 ms | `____ ms` | Depends on language server warm-up |
| Sandbox Container Spawn + Cleanup | < 2000 ms | `____ ms` | Measured on Docker daemon |

## 5. Security & Operational Checklist
- [ ] Verify no `.env` files, API keys, or private tokens are tracked in Git.
- [ ] Confirm Docker daemon runs with `cgroups` v2 / resource limits active in target environment.
- [ ] Validate that untrusted code cannot access host filesystem outside `/workspace` or reach internal services.
- [ ] Push daily structured commits to GitHub per team protocol.