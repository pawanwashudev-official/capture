import { HashRouter as Router, Routes, Route } from 'react-router-dom';
import { ExternalLink, Camera, Mail } from 'lucide-react';
import Home from './views/Home';
import Capture from './views/Capture';
import Unlock from './views/Unlock';
import SettingsView from './views/Settings';
import Header from './components/Header';
import './App.css';

function App() {
  return (
    <Router>
      <div className="app-container">
        <Header />
        <main className="main-content">
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/capture" element={<Capture />} />
            <Route path="/unlock" element={<Unlock />} />
            <Route path="/settings" element={<SettingsView />} />
          </Routes>
        </main>

        <footer className="footer">
          <div className="footer-content">
            <div className="footer-brand">
              <h3>Capture</h3>
              <p>Experimental, browser-based photo capture and encrypted sharing.</p>
              <div className="footer-socials">
                <a href="https://github.com/pawanwashudev-official/capture" target="_blank" rel="noopener noreferrer" title="GitHub" aria-label="Capture on GitHub"><ExternalLink size={20} /></a>
                <a href="https://instagram.com/pawan_washudev" target="_blank" rel="noopener noreferrer" title="Instagram" aria-label="Instagram"><Camera size={20} /></a>
                <a href="mailto:pawanwashudev@neubofy.in" title="Email" aria-label="Email"><Mail size={20} /></a>
              </div>
            </div>

            <div className="footer-info">
              <div className="founder-card">
                <p className="founder-name">Pawan Washudev</p>
                <p className="founder-title">A Neubofy project</p>
                <a href="mailto:pawanwashudev@neubofy.in" className="support-link">Contact by email</a>
              </div>
            </div>
          </div>

          <div className="experimental-notice">
            <strong>Experimental project — use with care</strong>
            <p>Capture is an experimental browser-based tool. A browser or operating-system component, virtual camera, or other software may manipulate the camera feed. We make best-effort checks, but cannot guarantee that a photo came from a built-in camera, is original, or depicts a genuine scene. Do not rely on Capture as legal evidence or for high-stakes decisions.</p>
            <p className="platform-coming-soon">Native Android and iOS apps are planned and coming soon.</p>
          </div>

          <div className="footer-bottom">
            &copy; {new Date().getFullYear()} Capture. Experimental software; no guarantee of authenticity.
          </div>
        </footer>
      </div>
    </Router>
  );
}

export default App;
