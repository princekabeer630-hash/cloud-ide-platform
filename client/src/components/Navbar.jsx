// src/components/Navbar.jsx
import React from 'react';
import { NavLink, Link } from 'react-router-dom';
import { Boxes, Code2, FolderGit2, Layers, Sparkles } from 'lucide-react';

const navItems = [
  { to: '/', label: 'Overview', icon: Layers, end: true },
  { to: '/workspaces', label: 'Workspaces', icon: FolderGit2 },
  { to: '/ide', label: 'IDE Studio', icon: Code2 },
  { to: '/sandboxes', label: 'Sandboxes', icon: Boxes },
];

export default function Navbar() {
  return (
    <header className="sticky top-0 z-30 h-16 border-b border-slate-800/80 bg-slate-950/85 backdrop-blur-md">
      <div className="mx-auto flex h-full max-w-7xl items-center justify-between px-4 sm:px-6">
        <Link to="/" className="flex items-center gap-2.5 group">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 via-violet-500 to-cyan-400 text-white shadow-glow">
            <Sparkles className="h-4 w-4" />
          </div>
          <div className="leading-tight">
            <span className="block text-sm font-bold tracking-tight text-white group-hover:text-indigo-300 transition-colors">
              ForgeCloud IDE
            </span>
            <span className="block text-[11px] font-medium text-slate-400">
              Distributed Sandboxes
            </span>
          </div>
        </Link>

        <nav className="flex items-center gap-1 sm:gap-2">
          {navItems.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs sm:text-sm font-medium transition-all ${
                  isActive
                    ? 'bg-indigo-500/15 text-indigo-300 border border-indigo-500/30 shadow-sm'
                    : 'text-slate-400 hover:bg-slate-800/70 hover:text-slate-100 border border-transparent'
                }`
              }
            >
              <Icon className="h-4 w-4" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="hidden md:flex items-center gap-2 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-300">
          <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
          <span>Cluster Ready</span>
        </div>
      </div>
    </header>
  );
}