import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  Laptop,
  Link2,
  LockKeyhole,
  PackageCheck,
  Plus,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Truck,
  Unlock,
  Wrench,
  X,
} from 'lucide-react';
import { generateKeyPair } from '../utils/crypto';
import { createRequestConfirmationId } from '../utils/capture';
import { saveRequest, getRequest } from '../utils/db';
import { HOME_FAQS, HOME_HOW_TO_STEPS } from '../seo';

interface RequestItem {
  id: string;
  publicKey: string;
  secretKey: string;
  createdAt: number;
}

type CaptureModelContext = {
  registerTool: (
    tool: {
      name: string;
      description: string;
      annotations?: { readOnlyHint?: boolean };
      inputSchema: Record<string, unknown>;
      execute: (input: { name?: string }, options: { signal: AbortSignal }) => Promise<string>;
    },
    options?: { signal: AbortSignal }
  ) => void;
};

const comparisonRows = [
  {
    feature: 'Old gallery upload allowed?',
    regular: 'Yes — anyone can resend an old photo',
    capture: 'No — live camera capture only',
  },
  {
    feature: 'In-app crop or edit before sending?',
    regular: 'Yes — easy to alter or filter',
    capture: 'No — encrypted right after shutter',
  },
  {
    feature: 'Photo uploaded to our servers?',
    regular: 'Stored on chat/cloud servers',
    capture: 'Never — zero server photo storage',
  },
  {
    feature: 'Tamper-evident receipt & server time?',
    regular: 'No — file timestamps are easy to fake',
    capture: 'Yes — signed receipt & SHA-256 hash',
  },
  {
    feature: 'App install or account needed?',
    regular: 'Usually needs an app account',
    capture: 'No — works directly in the browser',
  },
];

const featuredUses = [
  {
    title: 'Second-hand buying',
    description: 'Check a used phone, laptop, bike or appliance before paying or travelling.',
    Icon: ShoppingBag,
  },
  {
    title: 'Rental & room checks',
    description: 'Ask a landlord or caretaker for a current look at a flat, PG or office.',
    Icon: Building2,
  },
  {
    title: 'Deliveries & parcels',
    description: 'See a box, seal or damaged item right at the point of handover.',
    Icon: PackageCheck,
  },
  {
    title: 'Vehicle condition',
    description: 'Request a fresh look at bodywork, odometer or a workshop repair.',
    Icon: Truck,
  },
  {
    title: 'Repairs & maintenance',
    description: 'Verify equipment before and after an AC, electrical or plumbing visit.',
    Icon: Wrench,
  },
  {
    title: 'Site & branch updates',
    description: 'Get a quick visual check from a team member or store without an app.',
    Icon: ShieldCheck,
  },
];

const Home: React.FC = () => {
  const [newName, setNewName] = useState('');
  const [formError, setFormError] = useState('');
  const [showDisclaimer, setShowDisclaimer] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [createdLink, setCreatedLink] = useState<{ name: string; link: string; confirmationId: string } | null>(null);
  const [linkCopied, setLinkCopied] = useState(false);
  const [idCopied, setIdCopied] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');

  const nameInputRef = useRef<HTMLInputElement>(null);
  const disclaimerCloseRef = useRef<HTMLButtonElement>(null);
  const successCloseRef = useRef<HTMLButtonElement>(null);

  const getCaptureLink = (publicKey: string) => {
    const url = new URL('/capture/', window.location.origin);
    url.searchParams.set('k', publicKey);
    return url.toString();
  };

  const createStoredRequest = async (rawName: string) => {
    const name = typeof rawName === 'string' ? rawName.trim() : '';
    if (!name) throw new Error('Please enter a short name for this request.');
    if (name.length > 80) throw new Error('Request names must be 80 characters or fewer.');
    if (await getRequest(name)) {
      throw new Error(`A request named "${name}" already exists in this browser. Choose a different name or view it in Requests.`);
    }

    const keys = generateKeyPair();
    const request: RequestItem = {
      id: name,
      publicKey: keys.publicKey,
      secretKey: keys.secretKey,
      createdAt: Date.now(),
    };
    await saveRequest(request);
    return request;
  };

  useEffect(() => {
    const modelContext = (document as Document & { modelContext?: CaptureModelContext }).modelContext;
    if (!modelContext) return;

    const controller = new AbortController();
    modelContext.registerTool(
      {
        name: 'get_capture_overview',
        description:
          'Explain what Capture by Neubofy does, how the 3-step live photo request flow works, supported device requirements, privacy guarantees and honest limitations.',
        annotations: { readOnlyHint: true },
        inputSchema: { type: 'object', properties: {}, additionalProperties: false },
        execute: async () =>
          JSON.stringify({
            name: 'Capture by Neubofy',
            url: window.location.origin,
            summary:
              'Request a fresh live-camera photo via link. Encrypted locally into a CAPTURE3 .capture file. Photo bytes are never uploaded to Capture servers.',
            steps: HOME_HOW_TO_STEPS,
            requirements: {
              requester: 'Any modern desktop or mobile browser (no account required).',
              photographer:
                'Android phone with official Google Chrome 130+, locked bootloader / Verified Boot hardware attestation, and precise GPS (<= 100 m).',
            },
            limitations:
              'A website cannot stop someone from pointing a real camera at another screen or combining mock GPS with a VPN. Intended for high-trust everyday checks, not courtroom forensics.',
            faqs: HOME_FAQS,
          }),
      },
      { signal: controller.signal }
    );

    modelContext.registerTool(
      {
        name: 'create_capture_request',
        description:
          'Create a named Capture photo request in this browser and return its shareable link. This stores the private decryption key locally in this browser. The returned link contains only the public request key. Capture is restricted to official Android Chrome 130+ and requires Google hardware attestation reporting deviceLocked=true and Verified Boot.',
        inputSchema: {
          type: 'object',
          properties: {
            name: { type: 'string', description: 'A short name for this photo request.', minLength: 1, maxLength: 80 },
          },
          required: ['name'],
          additionalProperties: false,
        },
        execute: async ({ name }, { signal }) => {
          if (signal.aborted) throw new DOMException('Request cancelled.', 'AbortError');
          const request = await createStoredRequest(name ?? '');
          return JSON.stringify({ name: request.id, link: getCaptureLink(request.publicKey) });
        },
      },
      { signal: controller.signal }
    );

    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (showDisclaimer) {
      disclaimerCloseRef.current?.focus();
    } else if (createdLink) {
      successCloseRef.current?.focus();
    }
  }, [showDisclaimer, createdLink]);

  useEffect(() => {
    if (!showDisclaimer && !createdLink) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (showDisclaimer && !isCreating) setShowDisclaimer(false);
        if (createdLink) {
          setCreatedLink(null);
          setLinkCopied(false);
          setIdCopied(false);
          nameInputRef.current?.focus();
        }
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [showDisclaimer, createdLink, isCreating]);

  const openCreateConfirmation = () => {
    setFormError('');
    if (!newName.trim()) {
      setFormError('Please enter a short name for this request.');
      nameInputRef.current?.focus();
      return;
    }
    if (!isCreating) setShowDisclaimer(true);
  };

  const handleCreate = async () => {
    if (!newName.trim() || isCreating) return;
    setIsCreating(true);
    setFormError('');
    setStatusMessage('');
    try {
      const request = await createStoredRequest(newName);
      const link = getCaptureLink(request.publicKey);
      const confirmationId = await createRequestConfirmationId(request.publicKey);
      setCreatedLink({ name: request.id, link, confirmationId });
      setLinkCopied(false);
      setIdCopied(false);
      setNewName('');
      setShowDisclaimer(false);
      try {
        if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable.');
        await navigator.clipboard.writeText(link);
        setLinkCopied(true);
        setStatusMessage('Request created and link copied to clipboard.');
      } catch {
        setLinkCopied(false);
        setStatusMessage('Request created. Copy the link below to share it.');
      }
    } catch (error) {
      setShowDisclaimer(false);
      setFormError(error instanceof Error ? error.message : 'The request could not be created. Please try again.');
      nameInputRef.current?.focus();
    } finally {
      setIsCreating(false);
    }
  };

  const copyCreatedLink = async () => {
    if (!createdLink) return;
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable.');
      await navigator.clipboard.writeText(createdLink.link);
      setLinkCopied(true);
      setStatusMessage('Photo request link copied to clipboard.');
    } catch {
      setLinkCopied(false);
      setStatusMessage('Select the link field below and copy it manually.');
    }
  };

  const copyConfirmationId = async () => {
    if (!createdLink) return;
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable.');
      await navigator.clipboard.writeText(createdLink.confirmationId);
      setIdCopied(true);
      setStatusMessage('Request confirmation ID copied to clipboard.');
    } catch {
      setIdCopied(false);
      setStatusMessage('Select the confirmation ID and copy it manually.');
    }
  };

  const scrollToCreateForm = () => {
    nameInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    nameInputRef.current?.focus({ preventScroll: true });
  };

  return (
    <div className="home-view revamp-home">
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {statusMessage}
      </div>

      {/* 1. HERO + CREATE REQUEST PANEL */}
      <section className="home-hero revamp-hero" aria-labelledby="home-title">
        <div className="home-hero-copy">
          <p className="hero-eyebrow">
            <span className="eyebrow-mark" aria-hidden="true" />
            <span>FREE &amp; OPEN SOURCE</span>
            <span className="eyebrow-divider" aria-hidden="true">·</span>
            <span>NO ACCOUNT OR APP</span>
          </p>
          <h1 id="home-title">
            Request a fresh live photo.{' '}
            <span>Not a gallery upload.</span>
          </h1>
          <p className="hero-description">
            Send a link to see an item, room or parcel <strong>right now</strong>. The recipient captures in Android Chrome and returns a locked <code>.capture</code> file only your browser can verify and open.
          </p>

          <ul className="revamp-hero-points" aria-label="Key benefits">
            <li>
              <CheckCircle2 size={16} aria-hidden="true" />
              <span>Blocks old gallery photos &amp; in-app editing</span>
            </li>
            <li>
              <CheckCircle2 size={16} aria-hidden="true" />
              <span>Zero photo uploads to Capture servers</span>
            </li>
            <li>
              <CheckCircle2 size={16} aria-hidden="true" />
              <span>Private unlock key stays only in this browser</span>
            </li>
          </ul>

          <div className="revamp-hero-links">
            <a className="revamp-text-cta" href="#how-it-works">
              See how it works <ArrowRight size={15} aria-hidden="true" />
            </a>
            <Link className="revamp-secondary-cta" to="/unlock/">
              <Unlock size={15} aria-hidden="true" /> Unlock a .capture file
            </Link>
          </div>
        </div>

        <aside className="creation-panel revamp-create-panel" aria-labelledby="create-request-title">
          <div className="creation-panel-top">
            <span className="creation-icon">
              <Link2 size={19} aria-hidden="true" />
            </span>
            <span className="creation-label">START IN SECONDS</span>
          </div>
          <h2 id="create-request-title">Create a photo request link</h2>
          <p className="creation-intro">
            Name what you want to see so you can recognise it when the locked file comes back.
          </p>

          <form
            className="request-form"
            onSubmit={(event) => {
              event.preventDefault();
              openCreateConfirmation();
            }}
            noValidate
          >
            <div className="revamp-label-row">
              <label htmlFor="recipient-name">REQUEST NAME</label>
              <span className="revamp-char-count" aria-live="polite">
                {newName.length}/80
              </span>
            </div>
            <input
              ref={nameInputRef}
              id="recipient-name"
              type="text"
              placeholder="e.g. Used laptop check"
              value={newName}
              onChange={(event) => {
                setNewName(event.target.value);
                if (formError) setFormError('');
              }}
              maxLength={80}
              autoComplete="off"
              aria-describedby={formError ? 'request-name-error request-privacy-note' : 'request-privacy-note'}
              aria-invalid={Boolean(formError)}
              required
            />
            {formError && (
              <p id="request-name-error" className="revamp-form-error" role="alert">
                {formError}
              </p>
            )}
            <button
              className="btn btn-primary create-button"
              type="submit"
              disabled={!newName.trim() || isCreating}
            >
              <Plus size={17} aria-hidden="true" />
              <span>{isCreating ? 'Creating…' : 'Create request link'}</span>
              <ArrowRight size={17} aria-hidden="true" />
            </button>
          </form>

          <p id="request-privacy-note" className="creation-note">
            <LockKeyhole size={15} aria-hidden="true" />
            <span>Your private unlock key stays on this device. Back it up anytime in <Link to="/settings/" className="revamp-inline-link">Settings</Link>.</span>
          </p>
        </aside>
      </section>

      {/* 2. HOW IT WORKS IN 3 SIMPLE STEPS */}
      <section id="how-it-works" className="revamp-section" aria-labelledby="how-it-works-title">
        <div className="revamp-section-header">
          <span className="section-kicker">HOW IT WORKS</span>
          <h2 id="how-it-works-title">Three simple steps. Zero confusion.</h2>
          <p>Capture works like a tamper-evident envelope for a single photo.</p>
        </div>

        <ol className="revamp-steps-grid">
          {HOME_HOW_TO_STEPS.map((step, index) => (
            <li className="revamp-step-card" key={step.name}>
              <span className="revamp-step-num" aria-hidden="true">
                0{index + 1}
              </span>
              <h3>{step.name}</h3>
              <p>{step.text}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* 3. QUICK COMPARISON TABLE */}
      <section className="revamp-section" aria-labelledby="comparison-title">
        <div className="revamp-section-header">
          <span className="section-kicker">WHY NOT JUST WHATSAPP?</span>
          <h2 id="comparison-title">Regular chat photo vs. Capture file</h2>
          <p>See exactly what changes when you ask for a Capture link instead of a normal picture.</p>
        </div>

        <div className="revamp-table-wrap">
          <table className="revamp-compare-table">
            <thead>
              <tr>
                <th scope="col">Check</th>
                <th scope="col">Normal chat photo</th>
                <th scope="col" className="is-highlight">Capture (.capture) file</th>
              </tr>
            </thead>
            <tbody>
              {comparisonRows.map((row) => (
                <tr key={row.feature}>
                  <th scope="row">{row.feature}</th>
                  <td data-label="Normal chat photo">{row.regular}</td>
                  <td className="is-highlight" data-label="Capture (.capture) file">
                    <Check size={15} aria-hidden="true" />
                    <span>{row.capture}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* 4. WHO NEEDS WHAT (DEVICE REQUIREMENTS) */}
      <section className="revamp-section" aria-labelledby="requirements-title">
        <div className="revamp-section-header">
          <span className="section-kicker">BEFORE YOU SHARE A LINK</span>
          <h2 id="requirements-title">Who needs what?</h2>
          <p>Avoid surprises by knowing the device rules for each person upfront.</p>
        </div>

        <div className="revamp-two-col">
          <div className="revamp-info-card">
            <div className="revamp-card-icon">
              <Laptop size={21} aria-hidden="true" />
            </div>
            <h3>You (Requester &amp; Unlocker)</h3>
            <ul className="revamp-bullet-list">
              <li>Works in <strong>any modern browser</strong> on phone, tablet or computer.</li>
              <li>No account or app installation required.</li>
              <li>Keep this same browser to unlock files (or export a backup in Settings).</li>
            </ul>
          </div>

          <div className="revamp-info-card is-accent">
            <div className="revamp-card-icon">
              <Smartphone size={21} aria-hidden="true" />
            </div>
            <h3>The person taking the photo</h3>
            <ul className="revamp-bullet-list">
              <li><strong>Android phone</strong> with official <strong>Google Chrome 130 or newer</strong>.</li>
              <li>Locked bootloader &amp; Verified Boot (stock, unrooted firmware).</li>
              <li>Precise GPS enabled (reported accuracy of 100 metres or better).</li>
              <li>Desktop, iPhone/iPad, emulators and in-app browsers are blocked.</li>
            </ul>
          </div>
        </div>
      </section>

      {/* 5. EVERYDAY USE CASES PREVIEW */}
      <section className="revamp-section" aria-labelledby="use-cases-preview-title">
        <div className="revamp-section-header revamp-header-split">
          <div>
            <span className="section-kicker">WHERE IT HELPS</span>
            <h2 id="use-cases-preview-title">Built for everyday checks</h2>
            <p>One simple workflow for buying, renting, deliveries, repairs and remote updates.</p>
          </div>
          <Link className="revamp-outline-link" to="/use-cases/">
            View all 14 use cases <ArrowRight size={15} aria-hidden="true" />
          </Link>
        </div>

        <div className="revamp-uses-grid">
          {featuredUses.map(({ title, description, Icon }) => (
            <article className="revamp-use-card" key={title}>
              <span className="revamp-use-icon" aria-hidden="true">
                <Icon size={19} strokeWidth={1.9} />
              </span>
              <h3>{title}</h3>
              <p>{description}</p>
            </article>
          ))}
        </div>
      </section>

      {/* 6. HONEST LIMITS CALLOUT */}
      <section className="revamp-limits-band" aria-labelledby="limits-title">
        <div className="revamp-limits-icon" aria-hidden="true">
          <ShieldAlert size={22} />
        </div>
        <div className="revamp-limits-copy">
          <span className="section-kicker">TRANSPARENCY FIRST</span>
          <h2 id="limits-title">What a website cannot guarantee</h2>
          <p>
            Capture verifies hardware-backed boot state and blocks gallery uploads, editing and known virtual cameras—but no website can stop someone from pointing a real camera at another screen or printed image. Use Capture for high-trust everyday checks, not courtroom forensics.
          </p>
        </div>
        <Link className="revamp-outline-link" to="/about/">
          Read technical details <ArrowRight size={15} aria-hidden="true" />
        </Link>
      </section>

      {/* 7. FAQ (SYNCED 1:1 WITH FAQPage JSON-LD) */}
      <section className="revamp-section" aria-labelledby="faq-title">
        <div className="revamp-section-header">
          <span className="section-kicker">COMMON QUESTIONS</span>
          <h2 id="faq-title">Frequently asked questions</h2>
          <p>Straight answers about privacy, .capture files, browser support and verification.</p>
        </div>

        <div className="revamp-faq-list">
          {HOME_FAQS.map((item) => (
            <details className="revamp-faq-item" key={item.question}>
              <summary>{item.question}</summary>
              <p>{item.answer}</p>
            </details>
          ))}
        </div>
      </section>

      {/* 8. FINAL CTA */}
      <section className="revamp-final-cta" aria-labelledby="final-cta-title">
        <div>
          <h2 id="final-cta-title">Ready to request a fresh photo?</h2>
          <p>Create a free request link in seconds, or open a .capture file you already received.</p>
        </div>
        <div className="revamp-final-cta-actions">
          <button type="button" className="btn btn-primary" onClick={scrollToCreateForm}>
            Create request link <ArrowRight size={16} aria-hidden="true" />
          </button>
          <Link to="/unlock/" className="btn revamp-btn-dark-outline">
            <Unlock size={16} aria-hidden="true" /> Unlock a file
          </Link>
        </div>
      </section>

      {/* CONFIRMATION DIALOG */}
      {showDisclaimer && (
        <div
          className="dialog-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !isCreating) setShowDisclaimer(false);
          }}
        >
          <section
            className="disclaimer-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="capture-disclaimer-title"
            aria-describedby="capture-disclaimer-copy"
          >
            <div className="dialog-topline">
              <span className="dialog-icon">
                <ShieldAlert size={21} aria-hidden="true" />
              </span>
              <button
                ref={disclaimerCloseRef}
                className="icon-button dialog-close"
                type="button"
                onClick={() => setShowDisclaimer(false)}
                aria-label="Close notice"
                disabled={isCreating}
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>
            <span className="section-kicker">BEFORE YOU CONTINUE</span>
            <h2 id="capture-disclaimer-title">A quick note on device requirements</h2>
            <p id="capture-disclaimer-copy">
              The person taking the photo must open your link in official Google Chrome 130+ on a supported Android phone with a locked bootloader, Verified Boot and precise GPS. Browser and camera checks are supplemental signals; no website can reliably detect every root method or physical spoof.
            </p>
            <div className="dialog-actions">
              <button className="btn btn-secondary" type="button" onClick={() => setShowDisclaimer(false)} disabled={isCreating}>
                Go back
              </button>
              <button className="btn btn-primary" type="button" onClick={() => void handleCreate()} disabled={isCreating}>
                {isCreating ? 'Creating…' : 'I understand — create link'}
              </button>
            </div>
          </section>
        </div>
      )}

      {/* SUCCESS DIALOG */}
      {createdLink && (
        <div
          className="dialog-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setCreatedLink(null);
              setLinkCopied(false);
              setIdCopied(false);
              nameInputRef.current?.focus();
            }
          }}
        >
          <section
            className="disclaimer-dialog capture-success-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="capture-link-title"
            aria-describedby="capture-link-instructions"
          >
            <div className="dialog-topline">
              <span className="dialog-icon">
                <Check size={21} aria-hidden="true" />
              </span>
              <button
                ref={successCloseRef}
                className="icon-button dialog-close"
                type="button"
                onClick={() => {
                  setCreatedLink(null);
                  setLinkCopied(false);
                  setIdCopied(false);
                  nameInputRef.current?.focus();
                }}
                aria-label="Close link details"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>
            <span className="section-kicker">REQUEST CREATED</span>
            <h2 id="capture-link-title">Your photo link is ready</h2>
            <p>
              “{createdLink.name}” is saved in this browser. {linkCopied ? 'The link has been copied to your clipboard.' : 'Copy the link below to share it.'}
            </p>

            <div className="capture-confirmation-id">
              <span>REQUEST CONFIRMATION ID</span>
              <code>{createdLink.confirmationId}</code>
              <button type="button" onClick={() => void copyConfirmationId()} aria-label="Copy confirmation ID">
                {idCopied ? <><Check size={14} aria-hidden="true" /> Copied</> : <><Copy size={14} aria-hidden="true" /> Copy ID</>}
              </button>
            </div>

            <div className="request-link-row capture-created-link-row">
              <input
                className="capture-created-link"
                type="text"
                aria-label="Created photo request link"
                value={createdLink.link}
                readOnly
                onFocus={(event) => event.currentTarget.select()}
              />
              <button className="btn btn-copy" type="button" onClick={() => void copyCreatedLink()}>
                {linkCopied ? <><Check size={15} aria-hidden="true" /> Copied</> : <><Copy size={15} aria-hidden="true" /> Copy link</>}
              </button>
            </div>

            <p id="capture-link-instructions" className="capture-link-instructions">
              Send this link over WhatsApp, email or SMS. The recipient captures a live photo in Android Chrome 130+ and sends back the locked <code>.capture</code> file. Open <strong>Unlock</strong> in this same browser to verify and view it.
            </p>

            <div className="dialog-actions">
              <button
                className="btn btn-primary"
                type="button"
                onClick={() => {
                  setCreatedLink(null);
                  setLinkCopied(false);
                  setIdCopied(false);
                  nameInputRef.current?.focus();
                }}
              >
                Done
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
};

export default Home;
