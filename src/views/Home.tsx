import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Camera,
  Check,
  Copy,
  Link2,
  LockKeyhole,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Unlock,
} from 'lucide-react';
import { generateKeyPair } from '../utils/crypto';
import { saveRequest, getAllRequests, deleteRequest } from '../utils/db';
import { useNavigate } from 'react-router-dom';

interface RequestItem {
  id: string;
  publicKey: string;
  secretKey: string;
  createdAt: number;
}

const Home: React.FC = () => {
  const navigate = useNavigate();
  const [requests, setRequests] = useState<RequestItem[]>([]);
  const [newName, setNewName] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showDisclaimer, setShowDisclaimer] = useState(false);
  const [isCreating, setIsCreating] = useState(false);

  const loadRequests = async () => {
    const data = await getAllRequests();
    setRequests(data.sort((a, b) => b.createdAt - a.createdAt));
  };

  useEffect(() => {
    loadRequests().catch(console.error);
  }, []);

  const getCaptureLink = (publicKey: string) => {
    const baseUrl = window.location.origin + window.location.pathname;
    return `${baseUrl}#/capture?k=${encodeURIComponent(publicKey)}`;
  };

  const openCreateConfirmation = () => {
    if (newName.trim() && !isCreating) setShowDisclaimer(true);
  };

  const handleCreate = async () => {
    const requestName = newName.trim();
    if (!requestName || isCreating) return;

    setIsCreating(true);
    try {
      const keys = generateKeyPair();
      const newRequest: RequestItem = {
        id: requestName,
        publicKey: keys.publicKey,
        secretKey: keys.secretKey,
        createdAt: Date.now(),
      };

      await saveRequest(newRequest);
      setNewName('');
      setShowDisclaimer(false);
      await loadRequests();
    } catch (error) {
      console.error(error);
      window.alert('The request could not be created. Please try again.');
    } finally {
      setIsCreating(false);
    }
  };

  const handleDelete = async (id: string) => {
    const confirmed = window.confirm(
      `Delete request "${id}"? Without a backup, its encrypted captures can no longer be unlocked.`
    );
    if (!confirmed) return;

    try {
      await deleteRequest(id);
      await loadRequests();
    } catch (error) {
      console.error(error);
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
          <p className="hero-eyebrow">
            <span className="eyebrow-mark" />
            A NEUBOFY PRODUCT
            <span className="eyebrow-divider">/</span>
            PRIVATE PHOTO REQUESTS
          </p>

          <h1 id="home-title">
            Get the photo.
            <br />
            <span>Keep it private.</span>
          </h1>

          <p className="hero-description">
            Create a private request link. The recipient sends a photo and its
            available capture details in a file encrypted for your request key.
          </p>

          <div className="hero-assurances" aria-label="Product features">
            <div className="assurance-item">
              <span className="assurance-icon"><LockKeyhole size={17} /></span>
              <span><strong>Encrypted for you</strong><small>Only your matching key can unlock the file.</small></span>
            </div>
            <div className="assurance-item">
              <span className="assurance-icon"><Camera size={17} /></span>
              <span><strong>Mobile camera flow</strong><small>Designed for supported Android and iPhone browsers.</small></span>
            </div>
            <div className="assurance-item">
              <span className="assurance-icon"><ShieldCheck size={17} /></span>
              <span><strong>Your keys stay local</strong><small>Request keys are stored in this browser.</small></span>
            </div>
          </div>
        </div>

        <aside className="creation-panel" aria-labelledby="create-request-title">
          <div className="creation-panel-top">
            <span className="creation-icon"><Link2 size={20} /></span>
            <span className="creation-label">NEW REQUEST</span>
          </div>
          <h2 id="create-request-title">Create a photo link</h2>
          <p className="creation-intro">Name the request so it is easy to recognise when the file comes back.</p>

          <form
            className="request-form"
            onSubmit={(event) => {
              event.preventDefault();
              openCreateConfirmation();
            }}
          >
            <label htmlFor="recipient-name">REQUEST NAME</label>
            <input
              id="recipient-name"
              type="text"
              placeholder="e.g. Site inspection — 17 Dec"
              value={newName}
              onChange={(event) => setNewName(event.target.value)}
              maxLength={80}
              autoComplete="off"
              required
            />
            <button className="btn btn-primary create-button" type="submit" disabled={!newName.trim() || isCreating}>
              <Plus size={18} />
              Create request link
              <ArrowRight size={17} />
            </button>
          </form>

          <div className="creation-note">
            <LockKeyhole size={15} />
            <span>A unique request key is created and saved in this browser.</span>
          </div>
        </aside>
      </section>

      <section className="workflow-strip" aria-label="How Capture works">
        <div className="workflow-heading">
          <span>THREE SIMPLE STEPS</span>
          <strong>From request to encrypted file</strong>
        </div>
        <div className="workflow-steps">
          <div className="workflow-step">
            <span className="step-number">01</span>
            <span><strong>Create a link</strong><small>Make a request and share the link.</small></span>
          </div>
          <div className="workflow-step">
            <span className="step-number">02</span>
            <span><strong>Receive the file</strong><small>The recipient captures and encrypts a photo.</small></span>
          </div>
          <div className="workflow-step">
            <span className="step-number">03</span>
            <span><strong>Unlock privately</strong><small>Open the .capture file with your request key.</small></span>
          </div>
        </div>
      </section>

      <section className="history-section workspace-section" aria-labelledby="requests-title">
        <div className="section-heading-row">
          <div>
            <span className="section-kicker">YOUR WORKSPACE</span>
            <h2 id="requests-title">Your requests</h2>
            <p>Links you have created in this browser.</p>
          </div>
          <span className="request-count">{requests.length} {requests.length === 1 ? 'request' : 'requests'}</span>
        </div>

        {requests.length === 0 ? (
          <div className="empty-state">
            <span className="empty-state-icon"><Link2 size={23} /></span>
            <strong>No requests yet</strong>
            <p>Your new photo requests will appear here.</p>
          </div>
        ) : (
          <div className="request-list">
            {requests.map((request) => (
              <article key={request.id} className="request-card">
                <div className="request-card-heading">
                  <div className="request-card-title">
                    <h3>{request.id}</h3>
                    <time dateTime={new Date(request.createdAt).toISOString()}>
                      {new Date(request.createdAt).toLocaleString()}
                    </time>
                  </div>
                  <button
                    className="icon-button delete-button"
                    type="button"
                    onClick={() => void handleDelete(request.id)}
                    aria-label={`Delete request ${request.id}`}
                    title="Delete request"
                  >
                    <Trash2 size={17} />
                  </button>
                </div>

                <div className="request-link-panel">
                  <span className="request-link-label">PRIVATE REQUEST LINK</span>
                  <div className="request-link-row">
                    <code>{getCaptureLink(request.publicKey)}</code>
                    <button
                      className="btn btn-copy"
                      type="button"
                      onClick={() => void copyToClipboard(getCaptureLink(request.publicKey), request.id)}
                    >
                      {copiedId === request.id ? <><Check size={15} /> Copied</> : <><Copy size={15} /> Copy link</>}
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="product-story" aria-labelledby="product-story-title">
        <div className="product-story-heading">
          <span className="section-kicker">CAPTURE BY NEUBOFY</span>
          <h2 id="product-story-title">A straightforward way to request a photo.</h2>
          <p>
            Capture gives you a private link to share with someone who needs to send
            you a photo. The resulting file contains the image and the details their
            browser makes available, encrypted together for your request key.
          </p>
        </div>

        <div className="product-feature-grid">
          <article className="product-feature">
            <span className="product-feature-icon"><LockKeyhole size={19} /></span>
            <h3>Encrypted sharing</h3>
            <p>The photo and available report are encrypted for the matching requester key.</p>
          </article>
          <article className="product-feature">
            <span className="product-feature-icon"><Camera size={19} /></span>
            <h3>Capture details</h3>
            <p>Review the camera, device, image and location information the browser exposes.</p>
          </article>
          <article className="product-feature">
            <span className="product-feature-icon"><Unlock size={19} /></span>
            <h3>Local decryption</h3>
            <p>Unlock the file in your browser using the private key saved with the request.</p>
          </article>
        </div>

        <div className="faq-section">
          <h3>Frequently asked questions</h3>
          <div className="faq-grid">
            <details>
              <summary>Which devices can submit a photo?</summary>
              <p>The current capture flow supports Android devices using Google Chrome and iPhone or iPad devices using Safari.</p>
            </details>
            <details>
              <summary>Does Capture prove that a photo is genuine?</summary>
              <p>No. Browser APIs cannot prove which physical camera produced the image or verify that a scene is genuine. Device and location details may also be unavailable or inaccurate.</p>
            </details>
            <details>
              <summary>Where are my request keys stored?</summary>
              <p>Request keys are stored locally in the browser that created the request. Export a backup before clearing browser data or changing devices.</p>
            </details>
            <details>
              <summary>Can the recipient unlock the photo?</summary>
              <p>The recipient gets the public request link, not the private decryption key. The requester uses the matching local key to unlock the returned file.</p>
            </details>
          </div>
        </div>
      </section>

      {showDisclaimer && (
        <div className="dialog-backdrop" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setShowDisclaimer(false);
        }}>
          <section
            className="disclaimer-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="capture-disclaimer-title"
            aria-describedby="capture-disclaimer-copy"
          >
            <div className="dialog-topline">
              <span className="dialog-icon"><ShieldAlert size={22} /></span>
              <button className="icon-button dialog-close" type="button" onClick={() => setShowDisclaimer(false)} aria-label="Close notice">×</button>
            </div>
            <span className="section-kicker">BEFORE YOU CONTINUE</span>
            <h2 id="capture-disclaimer-title">A quick note about capture</h2>
            <p id="capture-disclaimer-copy">
              A browser cannot verify the physical camera or prove that a scene is genuine.
              Device and location details may be unavailable or inaccurate. Do not use
              Capture as certified evidence or for high-stakes decisions.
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
    </div>
  );
};

export default Home;
