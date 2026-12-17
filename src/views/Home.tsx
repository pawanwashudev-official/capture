import React, { useEffect, useState } from 'react';
import { Plus, Link as LinkIcon, Trash2, Copy, Check, Unlock, ShieldAlert } from 'lucide-react';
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

  const openCreateConfirmation = () => {
    if (newName.trim()) setShowDisclaimer(true);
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
      alert('The request could not be created. Please try again.');
    } finally {
      setIsCreating(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm(`Delete request "${id}"? Without a backup, its encrypted captures can no longer be unlocked.`)) return;
    try {
      await deleteRequest(id);
      await loadRequests();
    } catch (error) {
      console.error(error);
      alert('The request could not be deleted.');
    }
  };

  const getCaptureLink = (publicKey: string) => {
    const baseUrl = window.location.origin + window.location.pathname;
    return `${baseUrl}#/capture?k=${encodeURIComponent(publicKey)}`;
  };

  const copyToClipboard = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 2000);
    } catch {
      alert('Clipboard access is unavailable. Copy the link manually.');
    }
  };

  return (
    <div className="home-view">
      <section className="home-hero">
        <span className="page-kicker"><span className="kicker-dot" /> NEUBOFY · SECURE CAPTURE</span>
        <h1>Photo requests.<br /><span>Delivered privately.</span></h1>
        <p>Create a private request link, share it with a recipient, and receive a photo with its capture report encrypted for you.</p>
      </section>

      <section className="card create-card">
        <div className="section-heading">
          <div className="section-icon"><LinkIcon size={21} /></div>
          <div>
            <h2>Create a photo request</h2>
            <p>Give this request a name so you can find it later.</p>
          </div>
        </div>

        <form className="request-form" onSubmit={(event) => { event.preventDefault(); openCreateConfirmation(); }}>
          <label htmlFor="recipient-name">REQUEST NAME</label>
          <div className="request-form-row">
            <input
              id="recipient-name"
              type="text"
              placeholder="e.g. Rahul Kumar"
              value={newName}
              onChange={(event) => setNewName(event.target.value)}
              maxLength={80}
              autoComplete="off"
              required
            />
            <button className="btn btn-primary create-button" type="submit" disabled={!newName.trim()}>
              <Plus size={18} /> Create link
            </button>
          </div>
          <p className="form-footnote">A private request key is generated and stored in this browser.</p>
        </form>
      </section>

      <button className="unlock-card" type="button" onClick={() => navigate('/unlock')}>
        <span className="unlock-icon"><Unlock size={22} /></span>
        <span className="unlock-copy">
          <strong>Unlock a capture</strong>
          <small>Open an encrypted .capture file and review its report.</small>
        </span>
        <span className="unlock-arrow">↗</span>
      </button>

      <section className="history-section">
        <div className="history-heading">
          <div><span className="section-overline">YOUR WORKSPACE</span><h2>Recent requests</h2></div>
          <span className="history-count">{requests.length} {requests.length === 1 ? 'request' : 'requests'}</span>
        </div>

        {requests.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state-icon"><LinkIcon size={24} /></div>
            <strong>No requests yet</strong>
            <p>Your created photo requests will appear here.</p>
          </div>
        ) : (
          <div className="request-list">
            {requests.map((req) => (
              <article key={req.id} className="request-card">
                <div className="request-card-heading">
                  <div>
                    <h3>{req.id}</h3>
                    <span>{new Date(req.createdAt).toLocaleString()}</span>
                  </div>
                  <button className="icon-button delete-button" type="button" onClick={() => void handleDelete(req.id)} aria-label={`Delete request ${req.id}`} title="Delete request">
                    <Trash2 size={17} />
                  </button>
                </div>
                <div className="request-link-panel">
                  <span className="request-link-label"><LinkIcon size={13} /> PRIVATE REQUEST LINK</span>
                  <div className="request-link-row">
                    <code>{getCaptureLink(req.publicKey)}</code>
                    <button className="btn btn-copy" type="button" onClick={() => void copyToClipboard(getCaptureLink(req.publicKey), req.id)}>
                      {copiedId === req.id ? <><Check size={15} /> Copied</> : <><Copy size={15} /> Copy</>}
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="seo-content" aria-labelledby="about-capture-title">
        <span className="section-overline">ABOUT THE PRODUCT</span>
        <h2 id="about-capture-title">Encrypted photo requests by Neubofy</h2>
        <p>Capture lets a requester create a private link for a photo. The recipient opens it in a supported mobile browser, grants camera and location permissions, and submits an encrypted capture file. The requester uses the matching private key to decrypt the photo and its report in the browser.</p>
        <div className="feature-grid">
          <article><strong>Private by design</strong><p>The photo and available capture details are encrypted together for the requester.</p></article>
          <article><strong>Local key storage</strong><p>Request keys stay in the browser that created them. Export a backup and store it securely.</p></article>
          <article><strong>Capture report</strong><p>Review available device, camera, timestamp, image and location metadata after decryption.</p></article>
        </div>
        <h3>Frequently asked questions</h3>
        <div className="answer-list">
          <article><h4>What is Capture?</h4><p>Capture is a Neubofy product for creating private photo-request links and receiving encrypted photos with a capture report.</p></article>
          <article><h4>Which devices can submit a photo?</h4><p>The current capture flow supports Android devices using Google Chrome and iPhone or iPad devices using Safari. Other browsers and desktop capture are not currently supported.</p></article>
          <article><h4>Does the report prove that a photo is genuine?</h4><p>No. Browser camera and location APIs cannot prove the physical camera used, the scene shown, or the truth of device-reported metadata. Capture is not a certified evidence or identity-verification system.</p></article>
        </div>
      </section>

      {showDisclaimer && (
        <div className="dialog-backdrop">
          <section className="disclaimer-dialog" role="dialog" aria-modal="true" aria-labelledby="capture-disclaimer-title">
            <div className="dialog-topline">
              <span className="dialog-icon"><ShieldAlert size={22} /></span>
              <button className="icon-button dialog-close" type="button" onClick={() => setShowDisclaimer(false)} aria-label="Close notice">×</button>
            </div>
            <span className="section-overline">PLEASE REVIEW</span>
            <h2 id="capture-disclaimer-title">Before you create this link</h2>
            <p>Browsers cannot verify the physical camera or prove that a scene is genuine. Device and location details may be inaccurate or spoofed.</p>
            <p>Use Capture for routine photo collection—not legal evidence, identity checks or other high-stakes decisions. Recipients will be asked for camera and location access.</p>
            <div className="dialog-actions">
              <button className="btn btn-outline" type="button" onClick={() => setShowDisclaimer(false)} disabled={isCreating}>Cancel</button>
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
