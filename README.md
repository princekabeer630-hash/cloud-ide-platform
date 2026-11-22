# ForgeCloud IDE

A multi-page SaaS Cloud IDE platform built with **React**, **Vite**, **Tailwind CSS**, **Lucide Icons**, and **Monaco Editor**, featuring persistent workspace management, multi-file editing, and sandbox runtime policies.

## Key Features

- **Dark SaaS Overview (`/`)**: High-contrast dashboard highlighting browser-based editing, isolated sandboxes, persistent storage, and active workspaces.
- **Workspace Management (`/workspaces`)**: Create workspaces from runtime templates (`Node.js REST API`, `Python Data & Scripts`, `C++20 Systems Sandbox`), filter by status or search query, toggle `Running`/`Stopped` state, delete workspaces, and view activity logs with `localStorage` persistence.
- **Multi-File IDE Studio (`/ide/:workspaceId`)**: Collapsible folder/file tree explorer, new file creation, multi-tab switching with unsaved ("dirty") indicators, `Ctrl+S` / button saving to `localStorage`, template reset, and simulated sandbox console output.
- **Container Sandboxes (`/sandboxes`)**: Configure kernel isolation and idle auto-suspend policies, inspect runtime container specs, and run health probes.

## Tech Stack

- **Frontend**: React, Vite, React Router DOM
- **Styling & Icons**: Tailwind CSS, PostCSS, Lucide React
- **Code Editor**: `@monaco-editor/react`
- **State Persistence**: Browser `localStorage`

## Getting Started

```bash
cd client
npm install
npm run dev