// DashboardLayout.tsx — Reusable admin sidebar + topbar shell
import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { Menu, Search, Bell, Settings, LogOut, type LucideIcon } from 'lucide-react';
import './DashboardLayout.css';

export interface SidebarItem {
  key: string;
  label: string;
  icon: LucideIcon;
  badge?: number | string;
}

interface DashboardLayoutProps {
  sidebarItems: SidebarItem[];
  activeKey: string;
  onNavChange: (key: string) => void;
  brandLabel?: string;
  brandSub?: string;
  /** Overrides the default context logout (admin portal: clear session + go to /login). */
  onLogout?: () => void;
  children: React.ReactNode;
}

export default function DashboardLayout({
  sidebarItems,
  activeKey,
  onNavChange,
  brandLabel = 'SOA JAAGO',
  brandSub = 'ADMIN PORTAL',
  onLogout,
  children,
}: DashboardLayoutProps) {
  const { currentUser, sidebarCollapsed, toggleSidebar, logout } = useApp();
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="dashboard-layout">
      {/* SIDEBAR */}
      <aside className={`dashboard-sidebar${sidebarCollapsed ? ' collapsed' : ''}${mobileOpen ? ' mobile-open' : ''}`}>
        <div className="sidebar-brand">
          <img src="/images/jaago-logo.png" alt="JAAGO" className="sidebar-brand-img" />
          <div className="sidebar-brand-text">
            <span>{brandLabel}</span>
            <span>{brandSub}</span>
          </div>
        </div>

        <div className="sidebar-label">Navigation</div>

        <nav className="sidebar-nav">
          {sidebarItems.map(item => {
            const Icon = item.icon;
            return (
              <button
                key={item.key}
                className={`sidebar-item${activeKey === item.key ? ' active' : ''}`}
                onClick={() => { onNavChange(item.key); setMobileOpen(false); }}
              >
                <span className="sidebar-item-icon"><Icon size={18} /></span>
                <span>{item.label}</span>
                {item.badge != null && (
                  <span className="sidebar-badge">{item.badge}</span>
                )}
              </button>
            );
          })}
        </nav>

        {/* User */}
        {currentUser && (
          <div className="sidebar-user">
            <img className="sidebar-user-avatar" src={currentUser.avatar} alt={currentUser.name} />
            <div className="sidebar-user-info">
              <span>{currentUser.name}</span>
              <span>{currentUser.title || currentUser.role}</span>
            </div>
          </div>
        )}
      </aside>

      {/* CONTENT */}
      <div className="dashboard-content">
        <header className="dashboard-topbar">
          <div className="topbar-left">
            <button className="topbar-toggle" onClick={() => { toggleSidebar(); setMobileOpen(v => !v); }}>
              <Menu size={18} />
            </button>
            <div className="topbar-search">
              <Search size={15} color="#94a3b8" />
              <input placeholder="Search anything…" />
            </div>
          </div>
          <div className="topbar-right">
            <button className="topbar-icon-btn">
              <Bell size={17} />
              <span className="topbar-dot" />
            </button>
            <button className="topbar-icon-btn">
              <Settings size={17} />
            </button>
            <button className="topbar-icon-btn" onClick={onLogout ?? logout} title="Logout">
              <LogOut size={17} />
            </button>
            {currentUser && (
              <div className="topbar-user">
                <img src={currentUser.avatar} alt={currentUser.name} />
                <span className="topbar-user-name">{currentUser.name}</span>
              </div>
            )}
          </div>
        </header>

        <div className="dashboard-page">
          {children}
        </div>
      </div>
    </div>
  );
}
