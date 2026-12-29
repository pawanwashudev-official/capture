import { useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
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
import { getCanonicalUrl, getPageMetadata, getPageStructuredData } from './seo';
import './App.css';
import './product.css';
import './revamp.css';
function RouteMetadata() {
  const { pathname } = useLocation();
  useEffect(() => {
    const page = getPageMetadata(pathname);
    const canonical = getCanonicalUrl(pathname);
    document.title = page.title;
    document.querySelector<HTMLMetaElement>('meta[name="description"]')?.setAttribute('content', page.description);
    document.querySelector<HTMLMetaElement>('meta[name="robots"]')?.setAttribute('content', 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1');
    document.querySelector<HTMLMetaElement>('meta[property="og:title"]')?.setAttribute('content', page.title);
    document.querySelector<HTMLMetaElement>('meta[property="og:description"]')?.setAttribute('content', page.description);
    document.querySelector<HTMLMetaElement>('meta[property="og:url"]')?.setAttribute('content', canonical);
    document.querySelector<HTMLMetaElement>('meta[name="twitter:title"]')?.setAttribute('content', page.title);
    document.querySelector<HTMLMetaElement>('meta[name="twitter:description"]')?.setAttribute('content', page.description);
    document.querySelector<HTMLLinkElement>('link[rel="canonical"]')?.setAttribute('href', canonical);
    const pageSchema = document.querySelector<HTMLScriptElement>('#page-structured-data');
    if (pageSchema) pageSchema.textContent = JSON.stringify(getPageStructuredData(pathname));
  }, [pathname]);
  return null;
}
function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return null;
}
export function AppShell() {
  const { pathname } = useLocation();
  const normalizedPath = pathname.replace(/\/+$/, '');
  const isReceiverCapturePage = normalizedPath === '/capture';
  const isUnlockDetailPage = normalizedPath.startsWith('/unlock/');
  const isStandalonePage = isReceiverCapturePage || isUnlockDetailPage;
  return (
    <div className={isUnlockDetailPage ? 'app-container unlock-detail-shell' : 'app-container'}>
      <ScrollToTop />
      <RouteMetadata />
      {!isStandalonePage && <Header />}
      <main id="main-content" tabIndex={-1} className={isUnlockDetailPage ? 'main-content unlock-detail-main' : 'main-content'}>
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
