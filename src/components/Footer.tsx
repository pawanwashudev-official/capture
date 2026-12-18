import { ArrowUpRight, Mail } from 'lucide-react';

const Footer = () => (
  <footer className="site-footer">
    <div className="footer-content">
      <section className="footer-brand" aria-label="Capture product">
        <a className="neubofy-lockup" href="https://neubofy.in" target="_blank" rel="noopener noreferrer">
          <img src="https://neubofy.in/neubofylogo.webp" alt="" width="38" height="38" loading="lazy" />
          <span>NEUBOFY</span><ArrowUpRight size={14} aria-hidden="true" />
        </a>
        <p className="footer-product-name">Capture</p>
        <p className="footer-description">Private photo requests, made simple.</p>
        <a className="footer-source-link" href="https://github.com/pawanwashudev-official/capture" target="_blank" rel="noopener noreferrer">
          Open-source code <ArrowUpRight size={14} aria-hidden="true" />
        </a>
        <p className="footer-privacy-note">
          Photo bytes are encrypted on your device and are never uploaded. The receipt service receives only the ciphertext hash, hardware attestation and GPS data.
        </p>
      </section>

      <section className="footer-contact" aria-labelledby="footer-contact-title">
        <h2 id="footer-contact-title">Product support</h2>
        <a href="mailto:support@neubofy.in"><Mail size={16} aria-hidden="true" /> support@neubofy.in</a>
        <a href="https://neubofy.in" target="_blank" rel="noopener noreferrer">neubofy.in <ArrowUpRight size={13} aria-hidden="true" /></a>
        <div className="footer-social-links" aria-label="Neubofy social channels">
          <a href="https://instagram.com/neubofy" target="_blank" rel="noopener noreferrer" aria-label="Neubofy on Instagram" title="Instagram">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" /></svg>
          </a>
          <a href="https://facebook.com/neubofy" target="_blank" rel="noopener noreferrer" aria-label="Neubofy on Facebook" title="Facebook">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M13.4 21v-8.2h2.8l.4-3.2h-3.2V7.5c0-.9.3-1.5 1.6-1.5h1.7V3.1c-.3 0-1.4-.1-2.7-.1-2.7 0-4.5 1.6-4.5 4.6v2H6.7v3.2h2.8V21h3.9Z" /></svg>
          </a>
          <a href="https://twitter.com/neubofy" target="_blank" rel="noopener noreferrer" aria-label="Neubofy on X" title="X"><span className="x-social-mark">X</span></a>
        </div>
      </section>

      <section className="footer-profile" aria-label="Product founder">
        <div className="founder-card">
          <img className="founder-avatar" src="https://0.gravatar.com/avatar/f1b5ad3b6a5c5ff2617ea5477983f25a265036eee4f453f3c4806fb78c894494?s=256&d=initials" width="64" height="64" alt="Pawan Washudev" loading="lazy" />
          <strong>Pawan Washudev</strong>
          <span>Founder, Neubofy</span>
          <span>Patna, Bihar, India</span>
          <a href="https://gravatar.com/pawanwashudevofficial" target="_blank" rel="noopener noreferrer">Gravatar profile <ArrowUpRight size={13} aria-hidden="true" /></a>
        </div>
        <p className="developer-credit">A Neubofy product</p>
      </section>
    </div>
    <div className="footer-bottom">
      <span>© {new Date().getFullYear()} Neubofy™. All rights reserved.</span>
      <a href="https://neubofy.in" target="_blank" rel="noopener noreferrer">Built with Neubofy <ArrowUpRight size={13} aria-hidden="true" /></a>
    </div>
  </footer>
);

export default Footer;
