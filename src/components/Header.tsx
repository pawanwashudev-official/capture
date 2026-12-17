import { NavLink } from 'react-router-dom';
import { Home, Unlock, Settings } from 'lucide-react';

const navigation = [
  { to: '/', label: 'Home', Icon: Home, end: true },
  { to: '/unlock', label: 'Unlock file', Icon: Unlock, end: false },
  { to: '/settings', label: 'Settings', Icon: Settings, end: false },
];

const Header = () => (
  <header className="site-header">
    <div className="header-content">
      <NavLink to="/" className="brand-lockup" aria-label="Capture by Neubofy home">
        <img src="/favicon.svg" alt="" width="42" height="42" />
        <span className="brand-wordmark">
          <strong>CAPTURE</strong>
          <small>BY NEUBOFY</small>
        </span>
      </NavLink>
      <nav className="primary-nav" aria-label="Main navigation">
        {navigation.map(({ to, label, Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            aria-label={label}
            className={({ isActive }) => `nav-item${isActive ? ' is-active' : ''}`}
          >
            <Icon size={17} strokeWidth={2} aria-hidden="true" />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  </header>
);

export default Header;
