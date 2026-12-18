import React, { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { Upload, AlertCircle, Download, MapPin, ArrowLeft, FileJson, ShieldCheck, Image as ImageIcon } from 'lucide-react';
import { decryptImage, extractRecipientPublicKey, toBase64, type DecryptedCapture } from '../utils/crypto';
import { createImageFilename } from '../utils/capture';
import { getAllRequests } from '../utils/db';

interface RequestItem { id: string; publicKey: string; secretKey: string; createdAt: number; }
interface UnlockRouteState {
  matchedRequest: RequestItem;
  decrypted: DecryptedCapture;
  sourceFile: { name: string; sizeBytes: number; mimeType: string; lastModified: number };
  packageHeader: {
    format: 'CAPTURE3';
    recipientPublicKey: string;
    ephemeralPublicKey: string;
    nonce: string;
    ciphertextLengthBytes: number;
  };
}

const Unlock: React.FC = () => {
  const [requests, setRequests] = useState<RequestItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isDecrypting, setIsDecrypting] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const { requestId } = useParams<{ requestId: string }>();
  const normalizedRequestId = useMemo(() => {
    if (!requestId) return null;
    try { return decodeURIComponent(requestId); } catch { return requestId; }
  }, [requestId]);
  const routeState = location.state as UnlockRouteState | null;
  const matchedRequest = routeState?.matchedRequest ?? null;
  const decrypted = routeState?.decrypted ?? null;
  const metadata = decrypted?.metadata ?? null;
  const hasDetailState = Boolean(requestId && matchedRequest && metadata && (matchedRequest.id === requestId || matchedRequest.id === normalizedRequestId));
  const previewUrl = useMemo(
    () => hasDetailState && decrypted?.image ? URL.createObjectURL(decrypted.image) : null,
    [decrypted, hasDetailState]
  );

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
    setIsDecrypting(true);
    try {
      if (file.size < 104 || file.size > 100 * 1024 * 1024) throw new Error('The selected file is empty or exceeds the 100 MB limit.');
      const packagedData = new Uint8Array(await file.arrayBuffer());
      const recipientPublicKey = extractRecipientPublicKey(packagedData);
      if (!recipientPublicKey) throw new Error('This file format is not supported. Ask the sender to create a new capture.');
      const matching = requests.find((request) => request.publicKey === recipientPublicKey);
      if (!matching) throw new Error('No matching request key was found. Restore the original key backup in Settings and try again.');

      let offset = 8;
      const recipientKeyBytes = packagedData.slice(offset, offset + 32); offset += 32;
      const ephemeralPublicKey = packagedData.slice(offset, offset + 32); offset += 32;
      const nonce = packagedData.slice(offset, offset + 24); offset += 24;
      const view = new DataView(packagedData.buffer, packagedData.byteOffset, packagedData.byteLength);
      const ciphertextLengthBytes = view.getUint32(offset, false);

      const result = await decryptImage(packagedData, matching.secretKey);
      const nextState: UnlockRouteState = {
        matchedRequest: matching,
        decrypted: result,
        sourceFile: { name: file.name, sizeBytes: file.size, mimeType: file.type || 'application/octet-stream', lastModified: file.lastModified },
        packageHeader: {
          format: 'CAPTURE3',
          recipientPublicKey: toBase64(recipientKeyBytes),
          ephemeralPublicKey: toBase64(ephemeralPublicKey),
          nonce: toBase64(nonce),
          ciphertextLengthBytes,
        },
      };
      navigate(`/unlock/${encodeURIComponent(matching.id)}`, { state: nextState });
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

  const downloadReport = () => {
    if (!decrypted || !matchedRequest || !routeState) return;
    const report = {
      reportType: 'Capture unlocked-file details',
      reportGeneratedAt: new Date().toISOString(),
      requestName: matchedRequest.id,
      sourceFile: routeState.sourceFile,
      packageHeader: routeState.packageHeader,
      verification: {
        receiptSignatureVerified: decrypted.receiptVerified,
        imageHashVerified: decrypted.imageHashVerified,
        formatVersion: decrypted.formatVersion,
      },
      metadata: decrypted.metadata,
      serverReceipt: decrypted.serverReceipt,
    };
    const url = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `Capture_${matchedRequest.id.replace(/[^a-z0-9-_]+/gi, '_')}_details.json`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  if (requestId && !hasDetailState) {
    return (
      <main className="unlock-detail-page">
        <button className="btn btn-outline" onClick={() => navigate('/unlock')}><ArrowLeft size={17} /> Back to Unlock</button>
        <section className="unlock-detail-unavailable">
          <AlertCircle size={24} />
          <h1>Photo details unavailable</h1>
          <p>This named page was opened without its decrypted file data. Select the encrypted file again in this browser to load the photo and its full details.</p>
          <button className="btn btn-primary" onClick={() => navigate('/unlock')}>Select file again</button>
        </section>
      </main>
    );
  }

  if (hasDetailState && previewUrl && decrypted && metadata && matchedRequest && routeState) {
    const accuracy = metadata.location.accuracyMeters;
    const mapsUrl = `https://www.google.com/maps?q=${metadata.location.latitude},${metadata.location.longitude}`;
    const fileReport = {
      format: routeState.packageHeader.format,
      sourceFile: routeState.sourceFile,
      packageHeader: routeState.packageHeader,
      receiptSignatureVerified: decrypted.receiptVerified,
      imageHashVerified: decrypted.imageHashVerified,
      imageMimeType: metadata.image.mimeType,
      imageSizeBytes: metadata.image.sizeBytes,
      imageSha256: metadata.image.sha256,
    };

    return (
      <main className="unlock-detail-page">
        <div className="unlock-detail-topbar">
          <button className="btn btn-outline" onClick={() => navigate('/unlock')}><ArrowLeft size={17} /> Unlock another file</button>
          <span className="unlock-detail-format">CAPTURE3 · DETAILS</span>
        </div>
        <header className="unlock-detail-heading">
          <span className="section-kicker">REQUEST KEY</span>
          <h1>{matchedRequest.id}</h1>
          <p>Unlocked photo and complete capture details for this request.</p>
        </header>

        <section className="unlock-detail-photo-card">
          <div className="unlock-detail-photo-title">
            <span><ImageIcon size={17} /> Unlocked photo</span>
            <time dateTime={metadata.capturedAt}>{new Date(metadata.capturedAt).toLocaleString()}</time>
          </div>
          <div className="unlock-detail-media"><img src={previewUrl} alt={`Unlocked photo for ${matchedRequest.id}`} /></div>
          <div className="unlock-detail-actions">
            <button className="btn btn-primary" onClick={downloadImage}><Download size={17} /> Save photo</button>
            <button className="btn btn-outline" onClick={downloadReport}><FileJson size={17} /> Export full details</button>
          </div>
        </section>

        <section className="unlock-detail-gps-card">
          <div className="unlock-detail-gps-title">
            <span className="unlock-detail-gps-icon"><MapPin size={19} /></span>
            <div><strong>Capture location</strong><small>GPS-reported accuracy</small></div>
            <b>{Number.isFinite(accuracy) ? `±${Math.round(accuracy)} m` : 'Unavailable'}</b>
          </div>
          <p>{metadata.location.latitude}, {metadata.location.longitude}</p>
          <a className="unlock-map-link" href={mapsUrl} target="_blank" rel="noreferrer">Open location in Google Maps ↗</a>
        </section>

        <section className="unlock-detail-verification">
          <div><ShieldCheck size={18} /><strong>File integrity</strong></div>
          <p>Signed server receipt: <b>{decrypted.receiptVerified ? 'Verified' : 'Not verified'}</b></p>
          <p>Image hash: <b>{decrypted.imageHashVerified ? 'Verified' : 'Not verified'}</b></p>
          <p>Boot state in signed receipt: <b>{decrypted.serverReceipt.payload.verifiedBoot}</b> · Device locked: <b>{String(decrypted.serverReceipt.payload.deviceLocked)}</b></p>
          <p>Hardware attestation in signed receipt: <b>{String(decrypted.serverReceipt.payload.hardwareAttested)}</b></p>
        </section>

        <section className="unlock-technical-section">
          <div className="unlock-technical-heading">
            <h2>Technical details</h2>
            <p>All fields decoded from the encrypted file and its signed receipt.</p>
          </div>
          <details className="unlock-data-section" open>
            <summary>Capture metadata <span>All captured fields</span></summary>
            <pre>{JSON.stringify(metadata, null, 2)}</pre>
          </details>
          <details className="unlock-data-section" open>
            <summary>Signed server receipt <span>Signature and attestation data</span></summary>
            <pre>{JSON.stringify(decrypted.serverReceipt, null, 2)}</pre>
          </details>
          <details className="unlock-data-section" open>
            <summary>Encrypted package header <span>CAPTURE3 container information</span></summary>
            <pre>{JSON.stringify(fileReport, null, 2)}</pre>
          </details>
        </section>

        <p className="unlock-experimental-note">
          <strong>Experimental product — no guarantees.</strong> Browser-based checks can be bypassed, although doing so may not be easy and can require technical knowledge. Results depend on the recipient’s device and technical ability. Do not treat this photo as guaranteed proof.
        </p>
      </main>
    );
  }

  return (
    <div className="unlock-view">
      <section className="card unlock-select-card">
        <h2>Unlock a photo</h2>
        <p>Choose the encrypted file. Capture matches it to the named request key saved in this browser and decrypts it locally.</p>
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
