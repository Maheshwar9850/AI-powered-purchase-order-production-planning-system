import { Bell, Search, Menu, ChevronDown } from 'lucide-react';

export default function Navbar({ onToggleSidebar }) {
  return (
    <header className="navbar">
      {/* Left: Hamburger + Search */}
      <div className="navbar-left">
        <button
          className="navbar-hamburger"
          onClick={onToggleSidebar}
          aria-label="Toggle sidebar"
        >
          <Menu style={{ width: 20, height: 20 }} />
        </button>

        <div className="navbar-search">
          <Search />
          <input
            type="text"
            placeholder="Search purchase orders, materials, plans..."
          />
          <span className="navbar-search-kbd">Ctrl K</span>
        </div>
      </div>

      {/* Right: Notifications + Profile */}
      <div className="navbar-right">
        <button className="navbar-icon-btn" aria-label="Notifications">
          <Bell style={{ width: 20, height: 20 }} />
          <span className="navbar-notification-count">4</span>
        </button>

        <div className="navbar-profile">
          <div className="navbar-avatar">OP</div>
          <div className="navbar-profile-info">
            <span className="navbar-profile-name">Operations Manager</span>
            <ChevronDown
              className="navbar-profile-dropdown"
              style={{ width: 16, height: 16 }}
            />
          </div>
        </div>
      </div>
    </header>
  );
}
