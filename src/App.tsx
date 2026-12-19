import { useEffect } from 'react';
import { HashRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import Home from './views/Home';
import Requests from './views/Requests';
import Capture from './views/Capture';
import Unlock from './views/Unlock';
import SettingsView from './views/Settings';
import UseCases from './views/UseCases';
import About from './views/About';
import Contact from './views/Contact';
import Header from './components/Header';
import Footer from './components/Footer';
import './App.css';
import './product.css';

const pageMetadata: Record<string, { title: string; description: string }> = {
  '/': { title: 'New Photo Request — Capture by Neubofy', description: 'Create an encrypted private photo request link.' },
  '/requests': { title: 'My Requests — Capture by Neubofy', description: 'Manage your saved private photo request links.' },
  '/capture': { title: 'Submit Photo — Capture by Neubofy', description: 'Submit a photo through official Android Google Chrome.' },
  '/unlock': { title: 'Unlock Capture File — Capture by Neubofy', description: 'Automatically unlock CAPTURE3 files with their matching local request key.' },
  '/settings': { title: 'Settings — Capture by Neubofy', description: 'Manage local request keys and secure backups.' },
  '/use-cases': { title: 'Capture Use Cases — Real-World Live Photo Requests', description: 'Practical ways to request a fresh, encrypted live photo.' },
  '/about': { title: 'About Capture — Built by Pawan Washudev', description: 'How Capture works, why it was built and what it cannot guarantee.' },
  '/contact': { title: 'Contact Pawan Washudev & Neubofy — Capture', description: 'Book a meeting or contact Pawan Washudev and Neubofy.' },
};
function RouteMetadata() {
  const { pathname } = useLocation();
  useEffect(() => {
    let requestName = '';
    if (pathname.startsWith('/unlock/')) {
      try { requestName = decodeURIComponent(pathname.slice('/unlock/'.length)); } catch { requestName = ''; }
    }
    const page = requestName
      ? { title: `${requestName} — Capture by Neubofy`, description: `Unlocked photo and capture details for ${requestName}.` }
      : pageMetadata[pathname] ?? pageMetadata['/'];
    document.title = page.title;
    document.querySelector<HTMLMetaElement>('meta[name="description"]')?.setAttribute('content', page.description);
    document.querySelector<HTMLMetaElement>('meta[name="robots"]')?.setAttribute('content', ['/', '/use-cases', '/about', '/contact'].includes(pathname) ? 'index, follow, max-image-preview:large' : 'noindex, nofollow');
    document.querySelector<HTMLMetaElement>('meta[property="og:title"]')?.setAttribute('content', page.title);
    document.querySelector<HTMLMetaElement>('meta[property="og:description"]')?.setAttribute('content', page.description);
  }, [pathname]);
  return null;
}
function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return null;
}
function AppShell() {
  const { pathname } = useLocation();
  const isReceiverCapturePage = pathname.replace(/\/+$/, '') === '/capture';
  const isUnlockDetailPage = pathname.startsWith('/unlock/');
  const isStandalonePage = isReceiverCapturePage || isUnlockDetailPage;
  return (
    <div className={isUnlockDetailPage ? 'app-container unlock-detail-shell' : 'app-container'}>
      <ScrollToTop />
      <RouteMetadata />
      {!isStandalonePage && <Header />}
      <main className={isUnlockDetailPage ? 'main-content unlock-detail-main' : 'main-content'}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/requests" element={<Requests />} />
          <Route path="/capture" element={<Capture />} />
          <Route path="/unlock" element={<Unlock />} />
          <Route path="/unlock/:requestId" element={<Unlock />} />
          <Route path="/settings" element={<SettingsView />} />
          <Route path="/use-cases" element={<UseCases />} />
          <Route path="/about" element={<About />} />
          <Route path="/contact" element={<Contact />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      {!isStandalonePage && <Footer />}
    </div>
  );
}
function App() { return <Router><AppShell /></Router>; }
export default App;
