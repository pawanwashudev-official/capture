import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Check, Copy, Link2, LockKeyhole, Plus, ShieldAlert } from 'lucide-react';
import { generateKeyPair } from '../utils/crypto';
import { createRequestConfirmationId } from '../utils/capture';
import { saveRequest, getRequest } from '../utils/db';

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
      inputSchema: Record<string, unknown>;
      execute: (input: { name: string }, options: { signal: AbortSignal }) => Promise<string>;
    },
    options?: { signal: AbortSignal }
  ) => void;
};

const Home: React.FC = () => {
  const [newName, setNewName] = useState('');
  const [showDisclaimer, setShowDisclaimer] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [createdLink, setCreatedLink] = useState<{ name: string; link: string; confirmationId: string } | null>(null);
  const [linkCopied, setLinkCopied] = useState(false);

  const getCaptureLink = (publicKey: string) => {
    const url = new URL('/capture/', window.location.origin);
    url.searchParams.set('k', publicKey);
    return url.toString();
  };

  const createStoredRequest = async (rawName: string) => {
    const name = typeof rawName === 'string' ? rawName.trim() : '';
    if (!name) throw new Error('A request name is required.');
    if (name.length > 80) throw new Error('Request names must be 80 characters or fewer.');
    if (await getRequest(name)) throw new Error('A request with this name already exists.');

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
    modelContext.registerTool({
      name: 'create_capture_request',
      description: 'Create a named Capture photo request in this browser and return its shareable link. This stores the private decryption key locally in this browser. The returned link contains only the public request key. Capture is restricted to official Android Chrome 130+ and requires a Google hardware attestation reporting deviceLocked=true and Verified Boot. Root status cannot be directly confirmed by a website, and attestation does not guarantee absence of every runtime exploit or injected camera feed.',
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
        const request = await createStoredRequest(name);
        return JSON.stringify({ name: request.id, link: getCaptureLink(request.publicKey) });
      },
    }, { signal: controller.signal });

    return () => controller.abort();
  }, []);

  const openCreateConfirmation = () => {
    if (newName.trim() && !isCreating) setShowDisclaimer(true);
  };

  const handleCreate = async () => {
    if (!newName.trim() || isCreating) return;
    setIsCreating(true);
    try {
      const request = await createStoredRequest(newName);
      const link = getCaptureLink(request.publicKey);
      const confirmationId = await createRequestConfirmationId(request.publicKey);
      setCreatedLink({ name: request.id, link, confirmationId });
      setLinkCopied(false);
      setNewName('');
      setShowDisclaimer(false);
      // Clipboard access may be blocked after the asynchronous key save; the
      // success dialog always keeps the link visible with a manual copy action.
      try {
        if (!navigator.clipboard?.writeText) throw new Error('Clipboard access unavailable.');
        await navigator.clipboard.writeText(link);
        setLinkCopied(true);
      } catch {
        setLinkCopied(false);
      }
    } catch (error) {
      window.alert(error instanceof Error ? error.message : 'The request could not be created. Please try again.');
    } finally {
      setIsCreating(false);
    }
  };

  const copyCreatedLink = async () => {
    if (!createdLink) return;
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard access unavailable.');
      await navigator.clipboard.writeText(createdLink.link);
      setLinkCopied(true);
    } catch {
      setLinkCopied(false);
      window.prompt('Copy this photo link:', createdLink.link);
    }
  };

  const copyConfirmationId = async () => {
    if (!createdLink) return;
    try {
      await navigator.clipboard.writeText(createdLink.confirmationId);
    } catch {
      window.prompt('Copy the request confirmation ID:', createdLink.confirmationId);
    }
  };

  return (
    <div className="home-view">
      <section className="home-hero" aria-labelledby="home-title">
        <div className="home-hero-copy">
          <p className="hero-eyebrow"><span className="eyebrow-mark" /> CAPTURE <span className="eyebrow-divider">/</span> BY NEUBOFY</p>
          <h1 id="home-title">Request a live photo.<br /><span>Not a gallery upload.</span></h1>
          <p className="hero-description">
            Create a request link and send it to someone who can take a live photo in official Android Chrome. They send you the locked .capture file over WhatsApp or email; only your browser can unlock and verify it, and no photo is uploaded to a server.
          </p>
          <div className="hero-facts">
            <span><LockKeyhole size={16} aria-hidden="true" /> Live camera only — no gallery uploads</span>
            <span><ShieldAlert size={16} aria-hidden="true" /> Zero server photo storage</span>
            <span><LockKeyhole size={16} aria-hidden="true" /> Private keys stay in this browser</span>
          </div>
          <nav className="home-info-links" aria-label="Learn about Capture"><Link to="/use-cases/">See real-world use cases</Link><span aria-hidden="true">·</span><Link to="/about/">How it works</Link></nav>
        </div>

        <aside className="creation-panel" aria-labelledby="create-request-title">
          <div className="creation-panel-top">
            <span className="creation-icon"><Link2 size={19} aria-hidden="true" /></span>
            <span className="creation-label">NEW REQUEST</span>
          </div>
          <h2 id="create-request-title">Create a photo link</h2>
          <p className="creation-intro">Give this request a name you will recognise.</p>
          <form className="request-form" onSubmit={(event) => { event.preventDefault(); openCreateConfirmation(); }}>
            <label htmlFor="recipient-name">REQUEST NAME</label>
            <input
              id="recipient-name"
              type="text"
              placeholder="e.g. Site inspection"
              value={newName}
              onChange={(event) => setNewName(event.target.value)}
              maxLength={80}
              autoComplete="off"
              required
            />
            <button className="btn btn-primary create-button" type="submit" disabled={!newName.trim() || isCreating}>
              <Plus size={17} aria-hidden="true" /> Create request link <ArrowRight size={17} aria-hidden="true" />
            </button>
          </form>
          <p className="creation-note"><LockKeyhole size={14} aria-hidden="true" /> Your private key is saved on this device.</p>
        </aside>
      </section>

      {showDisclaimer && (
        <div className="dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setShowDisclaimer(false); }}>
          <section className="disclaimer-dialog" role="dialog" aria-modal="true" aria-labelledby="capture-disclaimer-title" aria-describedby="capture-disclaimer-copy">
            <div className="dialog-topline">
              <span className="dialog-icon"><ShieldAlert size={21} aria-hidden="true" /></span>
              <button className="icon-button dialog-close" type="button" onClick={() => setShowDisclaimer(false)} aria-label="Close notice">×</button>
            </div>
            <span className="section-kicker">BEFORE YOU CONTINUE</span>
            <h2 id="capture-disclaimer-title">A note about capture details</h2>
            <p id="capture-disclaimer-copy">
              Capture requires official Google Chrome 130+ on Android and a hardware-backed Google Android Key Attestation reporting a locked bootloader and Verified Boot. Browser and camera checks are supplemental signals; no website can reliably detect every root method or runtime compromise.
            </p>
            <div className="dialog-actions">
              <button className="btn btn-secondary" type="button" onClick={() => setShowDisclaimer(false)} disabled={isCreating}>Go back</button>
              <button className="btn btn-primary" type="button" onClick={() => void handleCreate()} disabled={isCreating}>
                {isCreating ? 'Creating…' : 'I understand — create link'}
              </button>
            </div>
          </section>
        </div>
      )}

      {createdLink && (
        <div className="dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) { setCreatedLink(null); setLinkCopied(false); } }}>
          <section className="disclaimer-dialog capture-success-dialog" role="dialog" aria-modal="true" aria-labelledby="capture-link-title" aria-describedby="capture-link-instructions">
            <div className="dialog-topline">
              <span className="dialog-icon"><Check size={21} aria-hidden="true" /></span>
              <button className="icon-button dialog-close" type="button" onClick={() => { setCreatedLink(null); setLinkCopied(false); }} aria-label="Close link details">×</button>
            </div>
            <span className="section-kicker">REQUEST CREATED</span>
            <h2 id="capture-link-title">Your photo link is ready</h2>
            <p>“{createdLink.name}” is saved in this browser. {linkCopied ? 'The link has been copied.' : 'Copy the link below to share it.'}</p>
            <div className="capture-confirmation-id">
              <span>REQUEST CONFIRMATION ID</span>
              <code>{createdLink.confirmationId}</code>
              <button type="button" onClick={() => void copyConfirmationId()} aria-label="Copy confirmation ID"><Copy size={14} /> Copy ID</button>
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
              Send this link to the person taking the photo. They need an unrooted Android phone with a locked bootloader, verified stock firmware and the latest official Google Chrome 130+; desktop, iOS and other browsers are blocked. They take the photo and share the encrypted file with you.
            </p>
            <p className="capture-link-compatibility">Capture checks hardware-backed Verified Boot, while browser and camera pixel checks remain additional signals and cannot guarantee the absence of every runtime exploit.</p>
            <div className="dialog-actions">
              <button className="btn btn-primary" type="button" onClick={() => { setCreatedLink(null); setLinkCopied(false); }}>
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
