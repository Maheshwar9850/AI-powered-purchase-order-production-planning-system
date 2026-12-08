import { useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  ShoppingCart,
  Warehouse,
  Factory,
  FileText,
  CheckCircle,
  Clock,
  Hexagon,
  Bot,
  ChevronRight,
} from 'lucide-react';

const navItems = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/purchase-orders', label: 'Purchase Orders', icon: ShoppingCart },
  { to: '/inventory', label: 'Inventory', icon: Warehouse },
  { to: '/production-plans', label: 'Production Plans', icon: Factory },
  { to: '/purchase-requests', label: 'Purchase Requests', icon: FileText },
  { to: '/approvals', label: 'Approvals', icon: CheckCircle },
  { to: '/timeline', label: 'Timeline', icon: Clock },
];

export default function Sidebar({ isOpen, onClose }) {
  const location = useLocation();

  return (
    <>
      {/* Mobile overlay */}
      {isOpen && (
        <div className="sidebar-overlay visible" onClick={onClose} />
      )}

      <aside className={`sidebar ${isOpen ? 'open' : ''}`}>
        {/* Logo */}
        <div className="sidebar-logo">
          <div className="sidebar-logo-icon">
            <Hexagon />
          </div>
          <div className="sidebar-logo-text">
            <h1>MFG Copilot</h1>
            <p>Manufacturing Operations</p>
          </div>
        </div>

        {/* Navigation */}
        <nav className="sidebar-nav">
          {navItems.map(({ to, label, icon: Icon }) => {
            const isActive =
              location.pathname === to ||
              (to !== '/dashboard' && location.pathname.startsWith(to));
            return (
              <NavLink
                key={to}
                to={to}
                onClick={onClose}
                className={`sidebar-nav-item ${isActive ? 'active' : ''}`}
              >
                <Icon />
                <span>{label}</span>
              </NavLink>
            );
          })}
        </nav>

        {/* Bottom AI Assistant */}
        <div className="sidebar-bottom">
          <div className="sidebar-ai-item">
            <div className="left">
              <Bot style={{ width: 20, height: 20 }} />
              <span>AI Assistant</span>
            </div>
            <ChevronRight style={{ width: 16, height: 16 }} />
          </div>
        </div>
      </aside>
    </>
  );
}
