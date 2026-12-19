import { useEffect, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { Home, Link2, Unlock, Settings, Menu, X } from 'lucide-react';
const navigation = [
  { to: '/', label: 'New Request', Icon: Home, end: true },
  { to: '/requests/', label: 'Requests', Icon: Link2, end: false },
  { to: '/unlock/', label: 'Unlock', Icon: Unlock, end: false },
  { to: '/settings/', label: 'Settings', Icon: Settings, end: false },
];
const Header = () => {
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();
  useEffect(() => { setMenuOpen(false); }, [location.pathname, location.search]);
  useEffect(() => {
    if (!menuOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') setMenuOpen(false); };
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [menuOpen]);
  const renderLinks = (onNavigate?: () => void) => navigation.map(({ to, label, Icon, end }) => (
    <NavLink key={to} to={to} end={end} onClick={onNavigate} className={({ isActive }) => 'nav-item' + (isActive ? ' is-active' : '')}>
      <Icon size={18} strokeWidth={2} aria-hidden="true" /><span>{label}</span>
    </NavLink>
  ));
  return (
    <header className="site-header"><div className="header-content">
      <NavLink to="/" className="brand-lockup" aria-label="Capture by Neubofy home">
        <img src="/favicon.svg" alt="" width="42" height="42" />
        <span className="brand-wordmark"><strong>CAPTURE</strong><small>BY NEUBOFY</small></span>
      </NavLink>
      <nav className="primary-nav desktop-primary-nav" aria-label="Main navigation">{renderLinks()}</nav>
      <button className="mobile-menu-button" type="button" aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
        aria-expanded={menuOpen} aria-controls="mobile-navigation" onClick={() => setMenuOpen(open => !open)}>
        {menuOpen ? <X size={22} aria-hidden="true" /> : <Menu size={22} aria-hidden="true" />}
      </button>
    </div>
    {menuOpen && <div className="mobile-menu-backdrop" role="presentation" onClick={() => setMenuOpen(false)}>
      <nav className="mobile-nav-drawer" id="mobile-navigation" aria-label="Mobile navigation" onClick={event => event.stopPropagation()}>
        <span className="mobile-nav-heading">MENU</span>{renderLinks(() => setMenuOpen(false))}<div className="mobile-nav-secondary"><NavLink to="/use-cases/" onClick={() => setMenuOpen(false)}>Use Cases</NavLink><NavLink to="/about/" onClick={() => setMenuOpen(false)}>About</NavLink><NavLink to="/contact/" onClick={() => setMenuOpen(false)}>Contact</NavLink></div>
      </nav>
    </div>}</header>
  );
};
export default Header;
