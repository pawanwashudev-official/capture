import { useEffect, useRef, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { Home, Link2, Unlock, Settings, Menu, X, HelpCircle, Sparkles } from 'lucide-react';

const primaryNavigation = [
  { to: '/', label: 'New Request', Icon: Home, end: true },
  { to: '/requests/', label: 'Requests', Icon: Link2, end: false },
  { to: '/unlock/', label: 'Unlock', Icon: Unlock, end: false },
  { to: '/use-cases/', label: 'Use Cases', Icon: Sparkles, end: false },
  { to: '/about/', label: 'How It Works', Icon: HelpCircle, end: false },
  { to: '/settings/', label: 'Settings', Icon: Settings, end: false },
];

const Header = () => {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const location = useLocation();

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (!menuOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
        menuButtonRef.current?.focus();
      }
    };
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [menuOpen]);

  const renderLinks = (onNavigate?: () => void) =>
    primaryNavigation.map(({ to, label, Icon, end }) => (
      <NavLink
        key={to}
        to={to}
        end={end}
        onClick={onNavigate}
        className={({ isActive }) => 'nav-item' + (isActive ? ' is-active' : '')}
      >
        <Icon size={17} strokeWidth={2} aria-hidden="true" />
        <span>{label}</span>
      </NavLink>
    ));

  return (
    <>
      <a className="skip-link" href="#main-content">
        Skip to main content
      </a>
      <header className="site-header">
        <div className="header-content">
          <NavLink to="/" className="brand-lockup" aria-label="Capture by Neubofy home">
            <img src="/favicon.svg" alt="" width="40" height="40" />
            <span className="brand-wordmark">
              <strong>CAPTURE</strong>
              <small>BY NEUBOFY</small>
            </span>
          </NavLink>

          <nav className="primary-nav desktop-primary-nav" aria-label="Main navigation">
            {renderLinks()}
          </nav>

          <button
            ref={menuButtonRef}
            className="mobile-menu-button"
            type="button"
            aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={menuOpen}
            aria-controls="mobile-navigation"
            onClick={() => setMenuOpen((open) => !open)}
          >
            {menuOpen ? <X size={22} aria-hidden="true" /> : <Menu size={22} aria-hidden="true" />}
          </button>
        </div>

        {menuOpen && (
          <div className="mobile-menu-backdrop" role="presentation" onClick={() => setMenuOpen(false)}>
            <nav
              className="mobile-nav-drawer"
              id="mobile-navigation"
              aria-label="Mobile navigation"
              onClick={(event) => event.stopPropagation()}
            >
              <span className="mobile-nav-heading">NAVIGATION</span>
              {renderLinks(() => setMenuOpen(false))}
              <div className="mobile-nav-secondary">
                <NavLink to="/contact/" onClick={() => setMenuOpen(false)}>
                  Contact &amp; Support
                </NavLink>
              </div>
            </nav>
          </div>
        )}
      </header>
    </>
  );
};

export default Header;
