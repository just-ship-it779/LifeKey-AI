import React from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard, FileText, Upload, MessageSquare, Clock,
  Stethoscope, Shield, Settings, User, LogOut, ChevronLeft,
  ChevronRight, Heart,
} from 'lucide-react';
import clsx from 'clsx';
import { useApp } from '../context/AppContext';

interface NavItem {
  to: string;
  icon: React.ElementType;
  label: string;
  badge?: number;
}

const navItems: NavItem[] = [
  { to: '/dashboard', icon: LayoutDashboard, label: 'Dashboard' },
  { to: '/records', icon: FileText, label: 'Medical Records' },
  { to: '/upload', icon: Upload, label: 'Upload Document' },
  { to: '/assistant', icon: MessageSquare, label: 'AI Assistant' },
  { to: '/timeline', icon: Clock, label: 'Health Timeline' },
  { to: '/doctor-visit', icon: Stethoscope, label: 'Doctor Visit' },
  { to: '/emergency', icon: Shield, label: 'Emergency Profile' },
];

const bottomNavItems: NavItem[] = [
  { to: '/profile', icon: User, label: 'Profile' },
  { to: '/settings', icon: Settings, label: 'Settings' },
];

export default function Sidebar() {
  const { sidebarCollapsed, setSidebarCollapsed, profile, logout } = useApp();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  return (
    <aside
      className={clsx(
        'fixed left-0 top-0 h-screen bg-navy-700 flex flex-col z-30 sidebar-transition shadow-sidebar',
        sidebarCollapsed ? 'w-16' : 'w-60'
      )}
    >
      {/* Logo */}
      <div className={clsx(
        'flex items-center h-16 px-4 border-b border-navy-600 flex-shrink-0',
        sidebarCollapsed ? 'justify-center' : 'justify-between'
      )}>
        {!sidebarCollapsed && (
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 bg-teal-600 rounded-lg flex items-center justify-center flex-shrink-0">
              <Heart className="w-4 h-4 text-white" />
            </div>
            <div>
              <span className="font-bold text-white text-sm leading-tight block">LifeKey AI</span>
              <span className="text-navy-200 text-xs leading-tight block">Medical Assistant</span>
            </div>
          </div>
        )}
        {sidebarCollapsed && (
          <div className="w-8 h-8 bg-teal-600 rounded-lg flex items-center justify-center">
            <Heart className="w-4 h-4 text-white" />
          </div>
        )}
        <button
          onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
          className={clsx(
            'text-navy-300 hover:text-white hover:bg-navy-600 rounded-lg p-1 transition-colors',
            sidebarCollapsed && 'hidden'
          )}
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
      </div>

      {/* Collapse toggle when collapsed */}
      {sidebarCollapsed && (
        <button
          onClick={() => setSidebarCollapsed(false)}
          className="mx-auto mt-2 text-navy-300 hover:text-white hover:bg-navy-600 rounded-lg p-1 transition-colors"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      )}

      {/* Nav items */}
      <nav className="flex-1 overflow-y-auto py-4 px-2 space-y-0.5">
        {navItems.map((item) => (
          <SidebarLink key={item.to} item={item} collapsed={sidebarCollapsed} />
        ))}
      </nav>

      {/* Bottom section */}
      <div className="border-t border-navy-600 py-3 px-2 space-y-0.5">
        {bottomNavItems.map((item) => (
          <SidebarLink key={item.to} item={item} collapsed={sidebarCollapsed} />
        ))}

        {/* User + Logout */}
        <div className={clsx(
          'mt-2 pt-2 border-t border-navy-600 flex items-center gap-2',
          sidebarCollapsed ? 'justify-center px-1' : 'px-2'
        )}>
          <div className="w-7 h-7 bg-teal-600 rounded-full flex items-center justify-center flex-shrink-0">
            <span className="text-white text-xs font-bold">{profile.avatarInitials}</span>
          </div>
          {!sidebarCollapsed && (
            <div className="flex-1 min-w-0">
              <p className="text-white text-xs font-medium truncate">{profile.name}</p>
              <p className="text-navy-300 text-xs truncate">{profile.email}</p>
            </div>
          )}
          {!sidebarCollapsed && (
            <button
              onClick={handleLogout}
              className="text-navy-300 hover:text-red-400 transition-colors p-1 rounded"
              title="Sign out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </aside>
  );
}

function SidebarLink({ item, collapsed }: { item: NavItem; collapsed: boolean }) {
  return (
    <NavLink
      to={item.to}
      className={({ isActive }) =>
        clsx(
          'flex items-center gap-3 px-2 py-2 rounded-lg text-sm transition-colors duration-150 group relative',
          collapsed && 'justify-center',
          isActive
            ? 'bg-teal-600 text-white'
            : 'text-navy-200 hover:bg-navy-600 hover:text-white'
        )
      }
      title={collapsed ? item.label : undefined}
    >
      <item.icon className="w-4.5 h-4.5 w-5 h-5 flex-shrink-0" />
      {!collapsed && <span className="truncate">{item.label}</span>}
      {item.badge !== undefined && item.badge > 0 && (
        <span className="ml-auto bg-amber-500 text-white text-xs rounded-full w-4 h-4 flex items-center justify-center font-bold flex-shrink-0">
          {item.badge}
        </span>
      )}
    </NavLink>
  );
}
