import { ArrowUpRight, Facebook, Instagram, Mail } from 'lucide-react';

const Footer = () => (
  <footer className="site-footer">
    <div className="footer-content">
      <section className="footer-brand" aria-label="Capture product">
        <a className="neubofy-lockup" href="https://neubofy.in" target="_blank" rel="noopener noreferrer">
          <img src="https://neubofy.in/neubofylogo.webp" alt="Neubofy" width="38" height="38" loading="lazy" />
          <span>NEUBOFY</span>
          <ArrowUpRight size={14} aria-hidden="true" />
        </a>
        <p className="footer-product-name">Capture</p>
        <p className="footer-description">Private photo requests and encrypted capture sharing.</p>
        <a className="footer-source-link" href="https://github.com/pawanwashudev-official/capture" target="_blank" rel="noopener noreferrer">
          Product details <ArrowUpRight size={14} aria-hidden="true" />
        </a>
      </section>

      <section className="footer-contact">
        <h2>Neubofy</h2>
        <a href="https://neubofy.in" target="_blank" rel="noopener noreferrer">neubofy.in <ArrowUpRight size={13} /></a>
        <a href="mailto:contact@neubofy.in"><Mail size={16} /> contact@neubofy.in</a>
        <div className="footer-social-links" aria-label="Neubofy social channels">
          <a href="https://instagram.com/neubofy" target="_blank" rel="noopener noreferrer" aria-label="Neubofy on Instagram" title="Instagram"><Instagram size={18} /></a>
          <a href="https://facebook.com/neubofy" target="_blank" rel="noopener noreferrer" aria-label="Neubofy on Facebook" title="Facebook"><Facebook size={18} /></a>
          <a href="https://twitter.com/neubofy" target="_blank" rel="noopener noreferrer" aria-label="Neubofy on X" title="X / Twitter"><span className="x-social-mark">X</span></a>
        </div>
      </section>

      <section className="footer-profile" aria-label="Product developer profile">
        <div className="founder-card">
          <iframe
            className="gravatar-profile-card"
            src="https://gravatar.com/pawanwashudevofficial.card"
            title="Pawan Washudev — Gravatar profile"
            width="415"
            height="228"
            loading="lazy"
            referrerPolicy="no-referrer"
          />
          <a className="gravatar-profile-link" href="https://gravatar.com/pawanwashudevofficial" target="_blank" rel="noopener noreferrer">
            View Gravatar profile <ArrowUpRight size={13} />
          </a>
        </div>
        <p className="developer-credit">A Neubofy product · Developed by Pawan Washudev</p>
      </section>
    </div>
    <div className="footer-bottom">
      <span>© {new Date().getFullYear()} Neubofy™. All rights reserved.</span>
      <a href="https://neubofy.in" target="_blank" rel="noopener noreferrer">Built with Neubofy <ArrowUpRight size={13} /></a>
    </div>
  </footer>
);

export default Footer;
