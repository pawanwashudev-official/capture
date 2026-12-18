import React, { useEffect, useState } from 'react';
import { Upload, AlertCircle, Download, MapPin, ArrowLeft } from 'lucide-react';
import { decryptImage, extractRecipientPublicKey, type DecryptedCapture } from '../utils/crypto';
import { createImageFilename } from '../utils/capture';
import { getAllRequests } from '../utils/db';

interface RequestItem { id: string; publicKey: string; secretKey: string; createdAt: number; }

const Unlock: React.FC = () => {
  const [requests, setRequests] = useState<RequestItem[]>([]);
  const [matchedRequest, setMatchedRequest] = useState<RequestItem | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [decrypted, setDecrypted] = useState<DecryptedCapture | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isDecrypting, setIsDecrypting] = useState(false);

  useEffect(() => {
    getAllRequests().then(setRequests).catch(() => setError('Could not load saved request keys.'));
  }, []);

  useEffect(() => {
    if (!previewUrl) return;
    return () => URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setError(null);
    setDecrypted(null);
    setMatchedRequest(null);
    setPreviewUrl(null);
    setIsDecrypting(true);
    try {
      if (file.size < 104 || file.size > 100 * 1024 * 1024) throw new Error('The selected file is empty or exceeds the 100 MB limit.');
      const packagedData = new Uint8Array(await file.arrayBuffer());
      const recipientPublicKey = extractRecipientPublicKey(packagedData);
      if (!recipientPublicKey) throw new Error('This file format is not supported. Ask the sender to create a new capture.');
      const matching = requests.find((request) => request.publicKey === recipientPublicKey);
      if (!matching) throw new Error('No matching request key was found. Restore the original key backup in Settings and try again.');
      const result = await decryptImage(packagedData, matching.secretKey);
      setMatchedRequest(matching);
      setDecrypted(result);
      setPreviewUrl(URL.createObjectURL(result.image));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not open this file.');
    } finally {
      setIsDecrypting(false);
      event.target.value = '';
    }
  };

  const downloadImage = () => {
    if (!previewUrl || !decrypted || !matchedRequest) return;
    const link = document.createElement('a');
    link.href = previewUrl;
    link.download = createImageFilename(decrypted.metadata, matchedRequest.id);
    link.click();
  };

  const metadata = decrypted?.metadata;
  const accuracy = metadata?.location.accuracyMeters;
  const mapsUrl = metadata
    ? `https://www.google.com/maps?q=${metadata.location.latitude},${metadata.location.longitude}`
    : null;

  if (previewUrl && decrypted && metadata && matchedRequest) {
    return (
      <main className="unlock-opened-page">
        <div className="unlock-opened-topbar">
          <button className="btn btn-outline" onClick={() => { setPreviewUrl(null); setDecrypted(null); setMatchedRequest(null); }}>
            <ArrowLeft size={17} /> Back
          </button>
          <span>Photo unlocked</span>
        </div>
        <section className="unlock-opened-content">
          <div className="unlock-opened-image-wrap">
            <img src={previewUrl} alt="Unlocked photo" />
          </div>
          <button className="btn btn-primary unlock-opened-download" onClick={downloadImage}>
            <Download size={18} /> Save photo
          </button>
          <section className="unlock-gps-card">
            <div className="unlock-gps-heading">
              <span className="unlock-gps-icon"><MapPin size={19} /></span>
              <div><strong>Capture location</strong><small>Reported GPS accuracy</small></div>
              <b>{Number.isFinite(accuracy) ? `±${Math.round(accuracy!)} m` : 'Unavailable'}</b>
            </div>
            {mapsUrl && <a className="unlock-map-link" href={mapsUrl} target="_blank" rel="noreferrer">Open location in Google Maps <span aria-hidden="true">↗</span></a>}
          </section>
          <p className="unlock-opened-time">Captured {new Date(metadata.capturedAt).toLocaleString()}</p>
          <p className="unlock-experimental-note">
            <strong>Experimental product — no guarantees.</strong> Browser-based checks can be bypassed, although doing so may not be easy and can require technical knowledge. Results depend on the recipient’s device and technical ability. Do not treat this photo as guaranteed proof.
          </p>
        </section>
      </main>
    );
  }

  return (
    <div className="unlock-view">
      <section className="card unlock-select-card">
        <h2>Unlock a photo</h2>
        <p>Choose the encrypted file. The matching request key is found on this device and the photo is decrypted locally.</p>
        <div className="unlock-dropzone" style={{ position: 'relative' }}>
          <input type="file" accept=".capture,application/octet-stream" onChange={handleFileChange}
            disabled={isDecrypting || requests.length === 0}
            style={{ position: 'absolute', inset: 0, opacity: 0, cursor: 'pointer', zIndex: 2 }} />
          <div className="unlock-upload-content">
            <span className="unlock-upload-icon"><Upload size={27} /></span>
            <strong>{isDecrypting ? 'Unlocking photo…' : 'Choose encrypted file'}</strong>
            <small>Tap to select a file</small>
          </div>
        </div>
        {requests.length === 0 && <p className="unlock-key-help">No request keys saved. Restore your backup in Settings first.</p>}
        {error && <div className="unlock-error" role="alert"><AlertCircle size={18} /><span>{error}</span></div>}
      </section>
    </div>
  );
};

export default Unlock;
