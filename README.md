# ForgeCloud IDE — Distributed Cloud IDE & Sandboxed Code Execution Platform

A browser-based Cloud IDE and sandboxed code execution platform built as **Project 2** for the Zaalima Development internship program. Designed with a clean multi-page SaaS frontend and modular architecture so contributors and reviewers can navigate features clearly.

## Multi-Page SaaS Structure

- **Overview (`/`)**: Platform introduction, core sandboxing pillars, and quick navigation.
- **Workspaces (`/workspaces`)**: Create workspaces from language runtime templates (Node.js, Python, C++) and inspect resource allocations.
- **IDE Workspace (`/ide/:workspaceId`)**: Dedicated workspace view with file explorer, editor area, and terminal pane (wired progressively across sprints).
- **Sandboxes (`/sandboxes`)**: Container resource quotas and isolation policies (`cgroups`, Linux namespaces, `seccomp`, and network boundaries).

## Planned Architecture & Stack

- **Frontend**: React, Vite, React Router, Tailwind CSS, Lucide Icons (Monaco Editor, `xterm.js`, and WebSockets planned in upcoming stages)
- **Backend & Sandboxing (Upcoming Weeks)**: Node.js / Express, Docker Engine API, `node-pty`, Language Server Protocol (LSP) proxying, and reverse proxy (`Nginx` / `Traefik`)

## Getting Started (Frontend — Day 1)

```bash
cd client
npm install
npm run dev