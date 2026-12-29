import React, { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { Upload, AlertCircle, Download, MapPin, ArrowLeft, ShieldCheck, Image as ImageIcon, FileText, ChevronDown } from 'lucide-react';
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


interface DetailField { label: string; value: unknown; mono?: boolean; }

const formatDetailValue = (value: unknown): string => {
  if (value === null || value === undefined || value === '') return 'Not provided';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (Array.isArray(value)) return value.length ? value.map(formatDetailValue).join(', ') : 'None';
  if (typeof value === 'object') {
    return Object.entries(value as Record<string, unknown>)
      .map(([key, item]) => {
        const readableKey = key.replace(/([A-Z])/g, ' $1').replace(/^./, (letter) => letter.toUpperCase());
        return `${readableKey}: ${formatDetailValue(item)}`;
      })
      .join(' · ') || 'Not provided';
  }
  return String(value);
};

const formatDetailDate = (value?: string | null): string => {
  if (!value) return 'Not provided';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
};

const formatDetailBytes = (value?: number | null): string => {
  if (value === null || value === undefined || !Number.isFinite(value)) return 'Not provided';
  if (value < 1024) return `${value} B`;
  const units = ['KB', 'MB', 'GB'];
  let size = value / 1024;
  let unit = units[0];
  for (let index = 1; size >= 1024 && index < units.length; index += 1) {
    size /= 1024;
    unit = units[index];
  }
  return `${size.toFixed(size >= 10 ? 1 : 2)} ${unit}`;
};

const DetailGroup: React.FC<{ title: string; fields: DetailField[] }> = ({ title, fields }) => (
  <section className="unlock-detail-info-group">
    <h3>{title}</h3>
    <dl>
      {fields.map((field) => (
        <div key={field.label}>
          <dt>{field.label}</dt>
          <dd>{field.mono ? <code>{formatDetailValue(field.value)}</code> : formatDetailValue(field.value)}</dd>
        </div>
      ))}
    </dl>
  </section>
);

const Unlock: React.FC = () => {
  const [requests, setRequests] = useState<RequestItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isDecrypting, setIsDecrypting] = useState(false);
  const [additionalInfoOpen, setAdditionalInfoOpen] = useState(false);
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

        <section className="unlock-additional-info-card">
          <div className="unlock-additional-info-header">
            <button
              className="unlock-additional-info-toggle"
              type="button"
              aria-expanded={additionalInfoOpen}
              onClick={() => setAdditionalInfoOpen((open) => !open)}
            >
              <span className="unlock-additional-info-icon"><FileText size={18} /></span>
              <span className="unlock-additional-info-copy">
                <strong>Additional information</strong>
                <small>Capture, device, camera, location and verification details</small>
              </span>
              <ChevronDown className={additionalInfoOpen ? 'is-expanded' : ''} size={19} />
            </button>
            {additionalInfoOpen && (
              <button
                className="unlock-additional-info-download"
                type="button"
                onClick={downloadReport}
                aria-label="Download all capture details"
                title="Download all capture details"
              >
                <Download size={18} />
              </button>
            )}
          </div>

          <div className="unlock-additional-info-content" hidden={!additionalInfoOpen}>
            <div className="unlock-additional-info-grid">
              <DetailGroup title="Capture" fields={[
                { label: 'Captured at', value: formatDetailDate(metadata.capturedAt) },
                { label: 'Time zone', value: metadata.timezone },
                { label: 'Capture ID', value: metadata.captureId, mono: true },
                { label: 'Request ID', value: metadata.requestId, mono: true },
                { label: 'Metadata version', value: metadata.schemaVersion },
              ]} />
              <DetailGroup title="Image file" fields={[
                { label: 'Format', value: metadata.image.mimeType },
                { label: 'Dimensions', value: `${metadata.image.width} × ${metadata.image.height} px` },
                { label: 'File size', value: formatDetailBytes(metadata.image.sizeBytes) },
                { label: 'SHA-256 checksum', value: metadata.image.sha256, mono: true },
              ]} />
              <DetailGroup title="Location data" fields={[
                { label: 'Latitude', value: metadata.location.latitude, mono: true },
                { label: 'Longitude', value: metadata.location.longitude, mono: true },
                { label: 'Reported accuracy', value: Number.isFinite(metadata.location.accuracyMeters) ? `±${metadata.location.accuracyMeters} m` : null },
                { label: 'Altitude', value: metadata.location.altitudeMeters === null ? null : `${metadata.location.altitudeMeters} m` },
                { label: 'Altitude accuracy', value: metadata.location.altitudeAccuracyMeters === null ? null : `±${metadata.location.altitudeAccuracyMeters} m` },
                { label: 'Heading', value: metadata.location.headingDegrees === null ? null : `${metadata.location.headingDegrees}°` },
                { label: 'Speed', value: metadata.location.speedMetersPerSecond === null ? null : `${metadata.location.speedMetersPerSecond} m/s` },
                { label: 'Location acquired', value: formatDetailDate(metadata.location.acquiredAt) },
              ]} />
              <DetailGroup title="Device" fields={[
                { label: 'Model', value: metadata.device.model },
                { label: 'Platform version', value: metadata.device.platformVersion },
                { label: 'Architecture', value: metadata.device.architecture },
                { label: 'CPU cores', value: metadata.device.hardwareConcurrency },
                { label: 'Device memory', value: metadata.device.deviceMemoryGb === null ? null : `${metadata.device.deviceMemoryGb} GB` },
                { label: 'Touch points', value: metadata.device.maxTouchPoints },
                { label: 'Screen size', value: `${metadata.device.screen.width} × ${metadata.device.screen.height} px` },
                { label: 'Pixel ratio', value: metadata.device.screen.pixelRatio },
                { label: 'Color depth', value: `${metadata.device.screen.colorDepth}-bit` },
                { label: 'Orientation', value: metadata.device.screen.orientationType },
                { label: 'Orientation angle', value: metadata.device.screen.orientationAngle === null ? null : `${metadata.device.screen.orientationAngle}°` },
              ]} />
              <DetailGroup title="Browser" fields={[
                { label: 'Browser', value: [metadata.browser.name, metadata.browser.version].filter(Boolean).join(' ') },
                { label: 'Vendor', value: metadata.browser.vendor },
                { label: 'Platform', value: metadata.browser.platform },
                { label: 'Language', value: metadata.browser.language },
                { label: 'Available languages', value: metadata.browser.languages },
                { label: 'User agent', value: metadata.browser.userAgent, mono: true },
                { label: 'Browser hints', value: metadata.browser.userAgentHints },
              ]} />
              <DetailGroup title="Camera" fields={[
                { label: 'Camera label', value: metadata.camera.label },
                { label: 'Facing mode', value: metadata.camera.facingMode },
                { label: 'Resolution', value: metadata.camera.width && metadata.camera.height ? `${metadata.camera.width} × ${metadata.camera.height} px` : null },
                { label: 'Frame rate', value: metadata.camera.frameRate === null ? null : `${metadata.camera.frameRate} fps` },
                { label: 'Aspect ratio', value: metadata.camera.aspectRatio },
                { label: 'Torch available', value: metadata.camera.torchAvailable },
                { label: 'Zoom range', value: metadata.camera.zoomRange },
                { label: 'Focus mode', value: metadata.camera.focusMode },
                { label: 'Exposure mode', value: metadata.camera.exposureMode },
                { label: 'Exposure compensation', value: metadata.camera.exposureCompensation },
                { label: 'Camera ID checksum', value: metadata.camera.deviceIdSha256, mono: true },
              ]} />
              <DetailGroup title="Capture signals" fields={[
                { label: 'Frame variance', value: metadata.pixelEvidence.frameVariance },
                { label: 'Pixel burst check', value: metadata.pixelEvidence.burstPassed },
                { label: 'Probe type', value: metadata.pixelEvidence.probeType },
                { label: 'Probe responded', value: metadata.pixelEvidence.probeResponded },
                { label: 'Browser identity matched', value: metadata.integrityChecks?.browserIdentityMatched },
                { label: 'Mobile platform detected', value: metadata.integrityChecks?.mobilePlatform },
                { label: 'Automation detected', value: metadata.integrityChecks?.webdriverDetected },
                { label: 'Automation signals', value: metadata.integrityChecks?.automationSignals },
                { label: 'Camera stream live', value: metadata.integrityChecks?.cameraStreamLive },
                { label: 'Camera frame advanced', value: metadata.integrityChecks?.cameraFrameAdvanced },
                { label: 'Camera label available', value: metadata.integrityChecks?.cameraLabelAvailable },
                { label: 'Camera label flagged', value: metadata.integrityChecks?.cameraLabelFlagged },
                { label: 'Page visible', value: metadata.integrityChecks?.pageVisible },
                { label: 'Location signals', value: metadata.integrityChecks ? `${metadata.integrityChecks.locationFresh ? 'Fresh' : 'Not fresh'} · ${metadata.integrityChecks.locationValid ? 'Valid' : 'Invalid'}` : null },
                { label: 'Integrity pixel burst', value: metadata.integrityChecks?.pixelBurstPassed },
                { label: 'Integrity pixel probe', value: metadata.integrityChecks?.pixelProbeResponded },
              ]} />
              <DetailGroup title="Verification" fields={[
                { label: 'Signed receipt', value: decrypted.receiptVerified ? 'Verified' : 'Not verified' },
                { label: 'Image checksum', value: decrypted.imageHashVerified ? 'Verified' : 'Not verified' },
                { label: 'File format', value: `CAPTURE${decrypted.formatVersion}` },
                { label: 'Verified boot claim', value: decrypted.serverReceipt.payload.verifiedBoot },
                { label: 'Device locked claim', value: decrypted.serverReceipt.payload.deviceLocked },
                { label: 'Hardware attestation claim', value: decrypted.serverReceipt.payload.hardwareAttested },
              ]} />
              {metadata.session && (
                <DetailGroup title="Capture session" fields={[
                  { label: 'Page opened', value: formatDetailDate(metadata.session.pageOpenedAt) },
                  { label: 'Page-to-capture time', value: `${metadata.session.pageToCaptureMs} ms` },
                  { label: 'Camera ready-to-capture', value: metadata.session.cameraReadyToCaptureMs === null ? null : `${metadata.session.cameraReadyToCaptureMs} ms` },
                  { label: 'Camera permission duration', value: `${metadata.session.cameraPermissionDurationMs} ms` },
                  { label: 'Location permission duration', value: `${metadata.session.locationPermissionDurationMs} ms` },
                  { label: 'Permission attempts', value: metadata.session.permissionAttempts },
                  { label: 'Capture attempts', value: metadata.session.captureAttempts },
                  { label: 'Retakes', value: metadata.session.retakeCount },
                  { label: 'Camera switches', value: metadata.session.cameraSwitchCount },
                ]} />
              )}
              <DetailGroup title="Signed server receipt" fields={[
                { label: 'Challenge ID', value: decrypted.serverReceipt.payload.challengeId, mono: true },
                { label: 'Receipt nonce', value: decrypted.serverReceipt.payload.nonce, mono: true },
                { label: 'Request ID', value: decrypted.serverReceipt.payload.requestId, mono: true },
                { label: 'Ciphertext SHA-256', value: decrypted.serverReceipt.payload.ciphertextSha256, mono: true },
                { label: 'Server captured at', value: formatDetailDate(decrypted.serverReceipt.payload.serverCapturedAt) },
                { label: 'Client IP', value: decrypted.serverReceipt.payload.clientIp },
                { label: 'IP city', value: decrypted.serverReceipt.payload.ipCity },
                { label: 'IP region', value: decrypted.serverReceipt.payload.ipRegion },
                { label: 'IP country', value: decrypted.serverReceipt.payload.ipCountry },
                { label: 'IP geolocation distance', value: decrypted.serverReceipt.payload.ipGeoDistanceKm === null || decrypted.serverReceipt.payload.ipGeoDistanceKm === undefined ? null : `${decrypted.serverReceipt.payload.ipGeoDistanceKm} km` },
                { label: 'Browser headers matched', value: decrypted.serverReceipt.payload.browserHeadersMatched },
                { label: 'Receipt signature', value: decrypted.serverReceipt.signature, mono: true },
              ]} />
              <DetailGroup title="Encrypted file" fields={[
                { label: 'Container format', value: routeState.packageHeader.format },
                { label: 'Selected file name', value: routeState.sourceFile.name, mono: true },
                { label: 'Original file size', value: formatDetailBytes(routeState.sourceFile.sizeBytes) },
                { label: 'Original MIME type', value: routeState.sourceFile.mimeType },
                { label: 'Last modified', value: routeState.sourceFile.lastModified ? formatDetailDate(new Date(routeState.sourceFile.lastModified).toISOString()) : 'Not provided' },
                { label: 'Recipient public key', value: routeState.packageHeader.recipientPublicKey, mono: true },
                { label: 'Ephemeral public key', value: routeState.packageHeader.ephemeralPublicKey, mono: true },
                { label: 'Package nonce', value: routeState.packageHeader.nonce, mono: true },
                { label: 'Ciphertext size', value: formatDetailBytes(routeState.packageHeader.ciphertextLengthBytes) },
              ]} />
            </div>
            {metadata.limitations.length > 0 && (
              <section className="unlock-detail-info-group unlock-detail-info-limitations">
                <h3>Important limitations</h3>
                <ul>{metadata.limitations.map((limitation, index) => <li key={index}>{limitation}</li>)}</ul>
              </section>
            )}
          </div>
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
        {requests.length === 0 && (
          <p className="unlock-key-help">
            No request keys saved in this browser. <Link to="/settings/" className="revamp-inline-link">Restore your backup in Settings</Link> or <Link to="/" className="revamp-inline-link">create a new request</Link>.
          </p>
        )}
        {error && <div className="unlock-error" role="alert"><AlertCircle size={18} /><span>{error}</span></div>}
      </section>
    </div>
  );
};

export default Unlock;
