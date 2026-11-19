import React, { useState } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import Navbar from './components/Navbar';
import HomePage from './pages/HomePage';
import WorkspacesPage from './pages/WorkspacesPage';
import IdeWorkspacePage from './pages/IdeWorkspacePage';
import SandboxesPage from './pages/SandboxesPage';
import { INITIAL_WORKSPACES } from './data/mockWorkspaces';

export default function App() {
  const [workspaces, setWorkspaces] = useState(INITIAL_WORKSPACES);

  const handleCreateWorkspace = (newWorkspace) => {
    setWorkspaces((prev) => [newWorkspace, ...prev]);
  };

  return (
    <BrowserRouter>
      <div className="min-h-screen bg-slate-50 text-slate-900">
        <Navbar />
        <main>
          <Routes>
            <Route path="/" element={<HomePage workspaces={workspaces} />} />
            <Route
              path="/workspaces"
              element={
                <WorkspacesPage
                  workspaces={workspaces}
                  onCreateWorkspace={handleCreateWorkspace}
                />
              }
            />
            <Route
              path="/ide/:workspaceId"
              element={<IdeWorkspacePage workspaces={workspaces} />}
            />
            <Route
              path="/sandboxes"
              element={<SandboxesPage workspaces={workspaces} />}
            />
          </Routes>
        </main>
      </div>
    </BrowserRouter>
  );
}