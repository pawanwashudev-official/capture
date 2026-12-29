import { ArrowUpRight, Mail } from 'lucide-react';
import { Link } from 'react-router-dom';
import { FacebookIcon, GitHubIcon, InstagramIcon, TelegramIcon, XIcon } from './SocialIcons';

const Footer = () => (
  <footer className="site-footer">
    <div className="footer-content">
      <section className="footer-brand" aria-label="Capture product">
        <a className="neubofy-lockup" href="https://neubofy.in" target="_blank" rel="noopener noreferrer">
          <img src="https://neubofy.in/neubofylogo.webp" alt="" width="36" height="36" loading="lazy" />
          <span>NEUBOFY</span>
          <ArrowUpRight size={14} aria-hidden="true" />
        </a>
        <p className="footer-product-name">Capture</p>
        <p className="footer-description">
          Free, open-source live photo requests. No app install, no account, and zero photo uploads to Capture servers.
        </p>
        <a className="footer-source-link" href="https://github.com/pawanwashudev-official/capture" target="_blank" rel="noopener noreferrer">
          Open-source code <ArrowUpRight size={14} aria-hidden="true" />
        </a>
        <nav className="footer-page-links" aria-label="Capture pages and references">
          <Link to="/use-cases/">Use Cases</Link>
          <Link to="/about/">How It Works &amp; Limits</Link>
          <Link to="/unlock/">Unlock a .capture File</Link>
          <Link to="/contact/">Contact &amp; Security</Link>
          <a href="/sitemap.xml">Sitemap</a>
          <a href="/llms.txt">AI Summary (llms.txt)</a>
        </nav>
      </section>

      <section className="footer-contact" aria-labelledby="footer-contact-title">
        <h2 id="footer-contact-title">Contact &amp; booking</h2>
        <Link to="/contact/">
          All contact details <ArrowUpRight size={13} aria-hidden="true" />
        </Link>
        <a href="mailto:support@neubofy.in">
          <Mail size={16} aria-hidden="true" /> support@neubofy.in
        </a>
        <a href="https://booking.neubofy.in" target="_blank" rel="noopener noreferrer">
          Book a meeting <ArrowUpRight size={13} aria-hidden="true" />
        </a>
        <a href="https://neubofy.in" target="_blank" rel="noopener noreferrer">
          neubofy.in <ArrowUpRight size={13} aria-hidden="true" />
        </a>
        <div className="footer-social-links" aria-label="Neubofy social channels">
          <a href="https://github.com/neubofy" target="_blank" rel="noopener noreferrer" aria-label="Neubofy on GitHub"><GitHubIcon size={18} /></a>
          <a href="https://instagram.com/neubofy" target="_blank" rel="noopener noreferrer" aria-label="Neubofy on Instagram"><InstagramIcon size={18} /></a>
          <a href="https://x.com/neubofy" target="_blank" rel="noopener noreferrer" aria-label="Neubofy on X"><XIcon size={16} /></a>
          <a href="https://facebook.com/neubofy" target="_blank" rel="noopener noreferrer" aria-label="Neubofy on Facebook"><FacebookIcon size={18} /></a>
          <a href="https://t.me/neubofy" target="_blank" rel="noopener noreferrer" aria-label="Neubofy on Telegram"><TelegramIcon size={18} /></a>
        </div>
      </section>

      <section className="footer-profile" aria-label="Developer">
        <div className="founder-card">
          <img
            className="founder-avatar"
            src="https://0.gravatar.com/avatar/f1b5ad3b6a5c5ff2617ea5477983f25a265036eee4f453f3c4806fb78c894494?s=116&d=initials"
            width="58"
            height="58"
            alt="Pawan Washudev"
            loading="lazy"
          />
          <strong>Pawan Washudev</strong>
          <span>Developer, Neubofy</span>
          <a href="https://github.com/pawanwashudev-official" target="_blank" rel="noopener noreferrer">
            GitHub profile <ArrowUpRight size={13} aria-hidden="true" />
          </a>
          <a href="https://gravatar.com/pawanwashudevofficial" target="_blank" rel="noopener noreferrer">
            Gravatar profile <ArrowUpRight size={13} aria-hidden="true" />
          </a>
        </div>
        <p className="developer-credit">A free, privacy-first Neubofy product</p>
      </section>
    </div>

    <div className="footer-bottom">
      <span>© {new Date().getFullYear()} Neubofy™. All rights reserved.</span>
      <a href="https://neubofy.in" target="_blank" rel="noopener noreferrer">
        Built by Neubofy <ArrowUpRight size={13} aria-hidden="true" />
      </a>
    </div>
  </footer>
);

export default Footer;