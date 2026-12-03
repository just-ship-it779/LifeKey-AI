import React, { type ReactNode } from 'react';
import clsx from 'clsx';
import Sidebar from './Sidebar';
import { useApp } from '../context/AppContext';

export default function AppLayout({ children }: { children: ReactNode }) {
  const { sidebarCollapsed } = useApp();

  return (
    <div className="min-h-screen bg-slate-50 flex">
      <Sidebar />
      <main
        className={clsx(
          'flex-1 min-h-screen transition-all duration-200',
          sidebarCollapsed ? 'ml-16' : 'ml-60'
        )}
      >
        <div className="max-w-7xl mx-auto px-6 py-6">
          {children}
        </div>
      </main>
    </div>
  );
}
