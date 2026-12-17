import React, { useEffect, useState } from 'react';
import { ArrowRight, Check, Copy, Link2, LockKeyhole, Plus, ShieldAlert, Trash2 } from 'lucide-react';
import { generateKeyPair } from '../utils/crypto';
import { createRequestConfirmationId } from '../utils/capture';
import { saveRequest, getAllRequests, getRequest, deleteRequest } from '../utils/db';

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
  const [requests, setRequests] = useState<RequestItem[]>([]);
  const [newName, setNewName] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showDisclaimer, setShowDisclaimer] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [createdLink, setCreatedLink] = useState<{ name: string; link: string; confirmationId: string } | null>(null);
  const [linkCopied, setLinkCopied] = useState(false);

  const loadRequests = async () => {
    const data = await getAllRequests();
    setRequests(data.sort((a, b) => b.createdAt - a.createdAt));
  };

  useEffect(() => {
    loadRequests().catch(console.error);
  }, []);

  const getCaptureLink = (publicKey: string) =>
    window.location.origin + window.location.pathname + '#/capture?k=' + encodeURIComponent(publicKey);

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
    await loadRequests();
    return request;
  };

  useEffect(() => {
    const modelContext = (document as Document & { modelContext?: CaptureModelContext }).modelContext;
    if (!modelContext) return;

    const controller = new AbortController();
    modelContext.registerTool({
      name: 'create_capture_request',
      description: 'Create a named Capture photo request in this browser and return its shareable link. This stores the private decryption key locally in this browser. The returned link contains only the public request key. Tell the user that Capture’s available camera checks make casual spoofing harder, but a rooted device, modified browser or injected camera feed could still bypass them, so authenticity cannot be guaranteed.',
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

  const handleDelete = async (id: string) => {
    if (!window.confirm('Delete request "' + id + '"? Without a backup, its encrypted captures can no longer be unlocked.')) return;
    try {
      await deleteRequest(id);
      await loadRequests();
    } catch {
      window.alert('The request could not be deleted.');
    }
  };

  const copyToClipboard = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 2200);
    } catch {
      window.alert('Clipboard access is unavailable. Copy the link manually.');
    }
  };

  return (
    <div className="home-view">
      <section className="home-hero" aria-labelledby="home-title">
        <div className="home-hero-copy">
          <p className="hero-eyebrow"><span className="eyebrow-mark" /> CAPTURE <span className="eyebrow-divider">/</span> BY NEUBOFY</p>
          <h1 id="home-title">Request a photo.<br /><span>Receive it privately.</span></h1>
          <p className="hero-description">
            Share one link. The photo and available capture details are encrypted for your request key.
          </p>
          <div className="hero-facts">
            <span><LockKeyhole size={16} aria-hidden="true" /> Encrypted for your key</span>
            <span><ShieldAlert size={16} aria-hidden="true" /> Keys stay in this browser</span>
          </div>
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

      <section className="workspace-section" aria-labelledby="requests-title">
        <div className="section-heading-row">
          <div>
            <span className="section-kicker">YOUR WORKSPACE</span>
            <h2 id="requests-title">Your requests</h2>
            <p>Saved in this browser.</p>
          </div>
          <span className="request-count">{requests.length} {requests.length === 1 ? 'request' : 'requests'}</span>
        </div>

        {requests.length === 0 ? (
          <div className="empty-state">
            <span className="empty-state-icon"><Link2 size={22} aria-hidden="true" /></span>
            <strong>No requests yet</strong>
            <p>Create a link to get started.</p>
          </div>
        ) : (
          <div className="request-list">
            {requests.map((request) => (
              <article key={request.id} className="request-card">
                <div className="request-card-heading">
                  <div className="request-card-title">
                    <h3>{request.id}</h3>
                    <time dateTime={new Date(request.createdAt).toISOString()}>{new Date(request.createdAt).toLocaleString()}</time>
                  </div>
                  <button className="icon-button delete-button" type="button" onClick={() => void handleDelete(request.id)} aria-label={'Delete request ' + request.id} title="Delete request">
                    <Trash2 size={16} aria-hidden="true" />
                  </button>
                </div>
                <div className="request-link-row">
                  <code>{getCaptureLink(request.publicKey)}</code>
                  <button className="btn btn-copy" type="button" onClick={() => void copyToClipboard(getCaptureLink(request.publicKey), request.id)}>
                    {copiedId === request.id ? <><Check size={15} aria-hidden="true" /> Copied</> : <><Copy size={15} aria-hidden="true" /> Copy link</>}
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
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
              Capture uses browser and camera checks to flag unusual inputs. Links work only on Android Chrome 120+ and iPhone/iPad Safari 16+. Advanced Neubofy spoofing protection is coming soon.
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
              Send this link to the person taking the photo. They need Android Chrome 120+ or iPhone/iPad Safari 16+; desktop and other browsers are blocked. They take the photo and share the encrypted file with you.
            </p>
            <p className="capture-link-compatibility">Advanced Neubofy spoofing protection is coming soon. Current browser checks can flag unusual signals but cannot certify the camera source.</p>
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
