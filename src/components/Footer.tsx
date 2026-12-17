import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Mail } from 'lucide-react';

const GRAVATAR_WIDTH = 415;
const GRAVATAR_HEIGHT = 228;

const Footer = () => {
  const profileFrameRef = useRef<HTMLDivElement>(null);
  const [profileScale, setProfileScale] = useState(1);

  useEffect(() => {
    const frame = profileFrameRef.current;
    if (!frame) return;

    const updateScale = () => {
      const availableWidth = frame.getBoundingClientRect().width;
      setProfileScale(Math.max(0.68, Math.min(1, availableWidth / GRAVATAR_WIDTH)));
    };

    updateScale();
    const observer = new ResizeObserver(updateScale);
    observer.observe(frame);

    return () => observer.disconnect();
  }, []);

  return (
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
          <h2>Product support</h2>
          <a href="https://neubofy.in" target="_blank" rel="noopener noreferrer">
            neubofy.in <ArrowUpRight size={13} />
          </a>
          <a href="mailto:support@nebofy.in">
            <Mail size={16} aria-hidden="true" />
            support@nebofy.in
          </a>
          <div className="footer-social-links" aria-label="Neubofy social channels">
            <a href="https://instagram.com/neubofy" target="_blank" rel="noopener noreferrer" aria-label="Neubofy on Instagram" title="Instagram">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <rect x="3" y="3" width="18" height="18" rx="5" />
                <circle cx="12" cy="12" r="4" />
                <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
              </svg>
            </a>
            <a href="https://facebook.com/neubofy" target="_blank" rel="noopener noreferrer" aria-label="Neubofy on Facebook" title="Facebook">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true">
                <path d="M13.4 21v-8.2h2.8l.4-3.2h-3.2V7.5c0-.9.3-1.5 1.6-1.5h1.7V3.1c-.3 0-1.4-.1-2.7-.1-2.7 0-4.5 1.6-4.5 4.6v2H6.7v3.2h2.8V21h3.9Z" />
              </svg>
            </a>
            <a href="https://twitter.com/neubofy" target="_blank" rel="noopener noreferrer" aria-label="Neubofy on X" title="X">
              <span className="x-social-mark">X</span>
            </a>
          </div>
        </section>

        <section className="footer-profile" aria-label="Product developer profile">
          <div className="gravatar-frame" ref={profileFrameRef} style={{ height: `${GRAVATAR_HEIGHT * profileScale}px` }}>
            <iframe
              className="gravatar-profile-card"
              src="https://gravatar.com/pawanwashudevofficial.card"
              title="Pawan Washudev — Gravatar profile"
              width={GRAVATAR_WIDTH}
              height={GRAVATAR_HEIGHT}
              loading="lazy"
              referrerPolicy="no-referrer"
              scrolling="no"
              style={{
                width: `${GRAVATAR_WIDTH}px`,
                height: `${GRAVATAR_HEIGHT}px`,
                transform: `scale(${profileScale})`,
                transformOrigin: 'top left',
              }}
            />
          </div>
          <p className="developer-credit">A Neubofy product · Developed by Pawan Washudev</p>
        </section>
      </div>

      <div className="footer-bottom">
        <span>© {new Date().getFullYear()} Neubofy™. All rights reserved.</span>
        <a href="https://neubofy.in" target="_blank" rel="noopener noreferrer">
          Built with Neubofy <ArrowUpRight size={13} />
        </a>
      </div>
    </footer>
  );
};

export default Footer;
