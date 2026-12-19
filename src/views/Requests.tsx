import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Copy, Link2, Trash2 } from 'lucide-react';
import { getAllRequests, deleteRequest } from '../utils/db';

interface RequestItem { id: string; publicKey: string; secretKey: string; createdAt: number; }

const Requests: React.FC = () => {
  const [requests, setRequests] = useState<RequestItem[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadRequests = async () => {
    const data = await getAllRequests();
    setRequests(data.sort((a, b) => b.createdAt - a.createdAt));
  };
  useEffect(() => { loadRequests().catch(() => setError('Saved requests could not be loaded.')); }, []);

  const getCaptureLink = (publicKey: string) => {
    const url = new URL('/capture/', window.location.origin);
    url.searchParams.set('k', publicKey);
    return url.toString();
  };

  const copyToClipboard = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 2200);
    } catch { window.alert('Clipboard access is unavailable. Copy the link manually.'); }
  };
  const handleDelete = async (id: string) => {
    if (!window.confirm('Delete request "' + id + '"? Without a backup, its encrypted captures can no longer be unlocked.')) return;
    try { await deleteRequest(id); await loadRequests(); }
    catch { setError('The request could not be deleted.'); }
  };

  return (
    <div className="requests-view">
      <div className="section-heading-row">
        <div><span className="section-kicker">YOUR WORKSPACE</span><h1>My Requests</h1><p>Manage your saved photo request links.</p></div>
        <span className="request-count">{requests.length} {requests.length === 1 ? 'request' : 'requests'}</span>
      </div>
      {error && <p role="alert" className="requests-error">{error}</p>}
      {requests.length === 0 ? (
        <div className="empty-state">
          <span className="empty-state-icon"><Link2 size={22} aria-hidden="true" /></span>
          <strong>No requests yet</strong><p>Create a new photo request to get started.</p>
          <Link className="btn btn-primary" to="/">Create request</Link>
        </div>
      ) : (
        <div className="request-list">
          {requests.map((request) => (
            <article key={request.id} className="request-card">
              <div className="request-card-heading">
                <div className="request-card-title"><h2>{request.id}</h2><time dateTime={new Date(request.createdAt).toISOString()}>{new Date(request.createdAt).toLocaleString()}</time></div>
                <button className="icon-button delete-button" type="button" onClick={() => void handleDelete(request.id)} aria-label={'Delete request ' + request.id} title="Delete request"><Trash2 size={16} aria-hidden="true" /></button>
              </div>
              <div className="request-link-panel">
                <span className="request-link-label">PRIVATE PHOTO LINK</span>
                <div className="request-link-row">
                  <code>{getCaptureLink(request.publicKey)}</code>
                  <button className="btn btn-copy" type="button" onClick={() => void copyToClipboard(getCaptureLink(request.publicKey), request.id)}>
                    {copiedId === request.id ? <><Check size={15} aria-hidden="true" /> Copied</> : <><Copy size={15} aria-hidden="true" /> Copy link</>}
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
};
export default Requests;
