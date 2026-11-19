import React from 'react';
import { NavLink, Link } from 'react-router-dom';
import { Terminal, FolderGit2, ShieldCheck, Sparkles } from 'lucide-react';

export default function Navbar() {
  const navClass = ({ isActive }) =>
    `flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium transition-colors ${
      isActive
        ? 'bg-indigo-600 text-white shadow-sm'
        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
    }`;

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
        <Link to="/" className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
            <Terminal className="h-5 w-5" />
          </div>
          <div>
            <span className="text-base font-bold tracking-tight text-slate-900">
              ForgeCloud IDE
            </span>
            <span className="ml-2 hidden rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700 sm:inline-block">
              SaaS Beta
            </span>
          </div>
        </Link>

        <nav className="flex items-center gap-1 sm:gap-2">
          <NavLink to="/" end className={navClass}>
            <Sparkles className="h-4 w-4" />
            <span>Overview</span>
          </NavLink>
          <NavLink to="/workspaces" className={navClass}>
            <FolderGit2 className="h-4 w-4" />
            <span>Workspaces</span>
          </NavLink>
          <NavLink to="/sandboxes" className={navClass}>
            <ShieldCheck className="h-4 w-4" />
            <span>Sandboxes</span>
          </NavLink>
        </nav>
      </div>
    </header>
  );
}