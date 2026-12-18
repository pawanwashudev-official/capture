import { useEffect, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { Home, Link2, Unlock, Settings, Menu, X, Download } from 'lucide-react';

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

const navigation = [
  { to: '/', label: 'New Request', Icon: Home, end: true },
  { to: '/requests', label: 'Requests', Icon: Link2, end: false },
  { to: '/unlock', label: 'Unlock', Icon: Unlock, end: false },
  { to: '/settings', label: 'Settings', Icon: Settings, end: false },
];

const Header = () => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(null);
  const [installStatus, setInstallStatus] = useState('');
  const [isInstalled, setIsInstalled] = useState(false);
  const location = useLocation();

  useEffect(() => { setMenuOpen(false); }, [location.pathname, location.search]);

  useEffect(() => {
    setIsInstalled(window.matchMedia('(display-mode: standalone)').matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true);
    const onBeforeInstall = (event: Event) => { event.preventDefault(); setInstallPrompt(event as InstallPromptEvent); setInstallStatus(''); };
    const onInstalled = () => { setIsInstalled(true); setInstallPrompt(null); setInstallStatus('Capture has been installed on this device.'); };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => { window.removeEventListener('beforeinstallprompt', onBeforeInstall); window.removeEventListener('appinstalled', onInstalled); };
  }, []);

  const handleInstall = async () => {
    if (isInstalled) return;
    if (!installPrompt) { setInstallStatus('Open the browser menu and choose “Install app” or “Add to Home screen”.'); return; }
    try {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      setInstallPrompt(null);
      setInstallStatus(choice.outcome === 'accepted' ? 'Installation accepted. Follow the browser prompt to finish.' : 'Installation was dismissed. You can install later from the browser menu.');
    } catch {
      setInstallPrompt(null);
      setInstallStatus('Chrome could not open the install prompt. Use the browser menu and choose “Install app”.');
    }
  };

  useEffect(() => {
    if (!menuOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [menuOpen]);

  const renderLinks = (onNavigate?: () => void) => navigation.map(({ to, label, Icon, end }) => (
    <NavLink key={to} to={to} end={end} onClick={onNavigate}
      className={({ isActive }) => 'nav-item' + (isActive ? ' is-active' : '')}>
      <Icon size={18} strokeWidth={2} aria-hidden="true" />
      <span>{label}</span>
    </NavLink>
  ));

  return (
    <header className="site-header">
      <div className="header-content">
        <NavLink to="/" className="brand-lockup" aria-label="Capture by Neubofy home">
          <img src="/favicon.svg" alt="" width="42" height="42" />
          <span className="brand-wordmark"><strong>CAPTURE</strong><small>BY NEUBOFY</small></span>
        </NavLink>
        <nav className="primary-nav desktop-primary-nav" aria-label="Main navigation">{renderLinks()}</nav>
        {!isInstalled && <button className="install-app-button" type="button" onClick={() => void handleInstall()}><Download size={16} aria-hidden="true" /><span>Install app</span></button>}
        {isInstalled && <span className="install-app-installed" role="status">Installed</span>}
        <button className="mobile-menu-button" type="button" aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={menuOpen} aria-controls="mobile-navigation" onClick={() => setMenuOpen((open) => !open)}>
          {menuOpen ? <X size={22} aria-hidden="true" /> : <Menu size={22} aria-hidden="true" />}
        </button>
      </div>
      {installStatus && <p className="install-app-status" role="status" aria-live="polite">{installStatus}</p>}
      {menuOpen && (
        <div className="mobile-menu-backdrop" role="presentation" onClick={() => setMenuOpen(false)}>
          <nav className="mobile-nav-drawer" id="mobile-navigation" aria-label="Mobile navigation"
            onClick={(event) => event.stopPropagation()}>
            <span className="mobile-nav-heading">MENU</span>
            {renderLinks(() => setMenuOpen(false))}
          </nav>
        </div>
      )}
    </header>
  );
};
export default Header;
