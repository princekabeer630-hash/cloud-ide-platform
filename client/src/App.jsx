import React from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import Navbar from './components/Navbar';
import HomePage from './pages/HomePage';
import WorkspacesPage from './pages/WorkspacesPage';
import IdeWorkspacePage from './pages/IdeWorkspacePage';
import SandboxesPage from './pages/SandboxesPage';

export default function App() {
  return (
    <BrowserRouter>
      <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
        <Navbar />
        <main className="flex-1 bg-slate-950">
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/workspaces" element={<WorkspacesPage />} />
            <Route path="/ide/:workspaceId" element={<IdeWorkspacePage />} />
            <Route path="/sandboxes" element={<SandboxesPage />} />
          </Routes>
        </main>
      </div>
    </BrowserRouter>
  );
}