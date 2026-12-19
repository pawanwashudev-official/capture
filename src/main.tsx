import { StrictMode } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import { registerSW } from 'virtual:pwa-register';
registerSW({ immediate: true });
const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('The Capture application root element is missing.');
const app = <StrictMode><App /></StrictMode>;
if (rootElement.dataset.renderPath === window.location.pathname && window.location.search === '') {
  hydrateRoot(rootElement, app);
} else {
  createRoot(rootElement).render(app);
}
