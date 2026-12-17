import { useEffect } from 'react';
import { HashRouter as Router, Routes, Route, useLocation } from 'react-router-dom';
import Home from './views/Home';
import Capture from './views/Capture';
import Unlock from './views/Unlock';
import SettingsView from './views/Settings';
import Header from './components/Header';
import Footer from './components/Footer';
import './App.css';

const pageMetadata: Record<string, { title: string; description: string }> = {
  '/': {
    title: 'Capture — Encrypted Photo Requests by Neubofy',
    description: 'Create a private photo request, share a link, and receive a photo with its capture report encrypted for you. Capture by Neubofy.',
  },
  '/capture': {
    title: 'Submit Photo — Capture by Neubofy',
    description: 'Submit a photo through a supported mobile browser using a private Capture request link.',
  },
  '/unlock': {
    title: 'Unlock Capture File — Capture by Neubofy',
    description: 'Decrypt a Capture file locally with the matching request key and review its capture report.',
  },
  '/settings': {
    title: 'Settings — Capture by Neubofy',
    description: 'Manage locally stored Capture request keys and encrypted-file backups.',
  },
};

function RouteMetadata() {
  const { pathname } = useLocation();

  useEffect(() => {
    const page = pageMetadata[pathname] ?? pageMetadata['/'];
    const isPublicLandingPage = pathname === '/';

    document.title = page.title;
    document.querySelector<HTMLMetaElement>('meta[name="description"]')?.setAttribute('content', page.description);
    document.querySelector<HTMLMetaElement>('meta[name="robots"]')?.setAttribute(
      'content',
      isPublicLandingPage ? 'index, follow, max-image-preview:large' : 'noindex, nofollow'
    );
    document.querySelector<HTMLMetaElement>('meta[property="og:title"]')?.setAttribute('content', page.title);
    document.querySelector<HTMLMetaElement>('meta[property="og:description"]')?.setAttribute('content', page.description);
  }, [pathname]);

  return null;
}

function AppShell() {
  const { pathname } = useLocation();

  return (
    <div className="app-container">
      <RouteMetadata />
      <Header />
      <main className="main-content">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/capture" element={<Capture />} />
          <Route path="/unlock" element={<Unlock />} />
          <Route path="/settings" element={<SettingsView />} />
        </Routes>
      </main>
      {pathname !== '/capture' && <Footer />}
    </div>
  );
}

function App() {
  return (
    <Router>
      <AppShell />
    </Router>
  );
}

export default App;
