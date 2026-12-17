import React, { useEffect, useState } from 'react';
import { Upload, Image as ImageIcon, AlertCircle, Download, MapPin, ShieldCheck, FileJson, Info } from 'lucide-react';
import { decryptImage, type DecryptedCapture } from '../utils/crypto';
import { createImageFilename } from '../utils/capture';
import { getAllRequests } from '../utils/db';

interface RequestItem {
  id: string;
  publicKey: string;
  secretKey: string;
  createdAt: number;
}

const Unlock: React.FC = () => {
  const [requests, setRequests] = useState<RequestItem[]>([]);
  const [selectedRequestId, setSelectedRequestId] = useState('');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [decrypted, setDecrypted] = useState<DecryptedCapture | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isDecrypting, setIsDecrypting] = useState(false);

  useEffect(() => {
    getAllRequests()
      .then((data) => {
        setRequests(data);
        if (data.length > 0) setSelectedRequestId(data[0].id);
      })
      .catch(() => setError('Could not load saved request keys.'));
  }, []);

  useEffect(() => () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setError(null);
    setDecrypted(null);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);

    const selectedRequest = requests.find((request) => request.id === selectedRequestId);
    if (!selectedRequest) {
      setError('Select the request that was used to create this capture file.');
      return;
    }

    setIsDecrypting(true);
    try {
      const buffer = await file.arrayBuffer();
      const result = await decryptImage(new Uint8Array(buffer), selectedRequest.secretKey);
      setDecrypted(result);
      setPreviewUrl(URL.createObjectURL(result.image));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not decrypt this file. Check the selected request key.');
    } finally {
      setIsDecrypting(false);
      event.target.value = '';
    }
  };

  const downloadImage = () => {
    if (!previewUrl || !decrypted) return;
    const link = document.createElement('a');
    link.href = previewUrl;
    link.download = createImageFilename(decrypted.metadata, selectedRequestId);
    link.click();
  };

  const downloadReport = () => {
    if (!decrypted?.metadata) return;
    const report = {
      reportType: 'Capture metadata report',
      reportGeneratedAt: new Date().toISOString(),
      packageFormatVersion: decrypted.formatVersion,
      metadataIntegrity: decrypted.metadataIntegrity,
      metadata: decrypted.metadata,
    };
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const stamp = new Date(decrypted.metadata.capturedAt).toISOString().replace(/[:.]/g, '-');
    link.download = `Capture_metadata_${stamp}_${decrypted.metadata.captureId.slice(0, 8)}.json`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const metadata = decrypted?.metadata;
  const mapsUrl = metadata
    ? `https://www.google.com/maps?q=${metadata.location.latitude},${metadata.location.longitude}`
    : null;

  return (
    <div className="unlock-view">
      <div className="card">
        <h2>Decrypt a Capture file</h2>
        <p style={{ color: 'var(--text-light)', marginBottom: '1.5rem' }}>
          Select the request key and open the encrypted <b>.capture</b> file. Newer files include an encrypted capture report.
        </p>

        {requests.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '1rem' }}>
            <p>You haven't created any requests on this browser yet. Restore your request-key backup or create the request on this device.</p>
            <button className="btn btn-primary" onClick={() => { window.location.hash = '#/'; }}>Go to requests</button>
          </div>
        ) : (
          <>
            <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 600 }}>1. Select request</label>
            <select
              value={selectedRequestId}
              onChange={(event) => setSelectedRequestId(event.target.value)}
              style={{ width: '100%', padding: '0.75rem', borderRadius: '8px', border: '1px solid var(--border)', marginBottom: '1.5rem' }}
            >
              {requests.map((request) => <option key={request.id} value={request.id}>{request.id}</option>)}
            </select>

            <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 600 }}>2. Choose .capture file</label>
            <div className="unlock-dropzone" style={{ position: 'relative' }}>
              <input
                type="file"
                accept=".capture,application/octet-stream"
                onChange={handleFileChange}
                disabled={isDecrypting}
                style={{ position: 'absolute', inset: 0, opacity: 0, cursor: 'pointer', zIndex: 2 }}
              />
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.75rem' }}>
                <div style={{ background: 'var(--primary-light)', padding: '1rem', borderRadius: '50%', color: 'var(--primary)' }}>
                  <Upload size={32} />
                </div>
                <div>
                  <h4 style={{ margin: '0 0 0.25rem 0' }}>{isDecrypting ? 'Decrypting and checking integrity…' : 'Choose encrypted file'}</h4>
                  <p style={{ margin: 0, fontSize: '0.85rem' }}>The image and metadata remain encrypted until decrypted here.</p>
                </div>
              </div>
            </div>
          </>
        )}
      </div>

      {error && (
        <div className="card" role="alert" style={{ background: '#fef2f2', border: '1px solid #fee2e2', color: '#991b1b', display: 'flex', gap: '0.75rem' }}>
          <AlertCircle size={20} />
          <p style={{ margin: 0, color: 'inherit' }}>{error}</p>
        </div>
      )}

      {previewUrl && decrypted && (
        <div className="card" style={{ padding: '1rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', marginBottom: '1rem' }}>
            <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '1.1rem' }}>
              <ImageIcon size={19} color="var(--primary)" />
              Decrypted photo
            </h3>
            <button className="btn btn-primary" style={{ width: 'auto', padding: '0.6rem 1rem', fontSize: '0.85rem' }} onClick={downloadImage}>
              <Download size={17} /> Download JPG
            </button>
          </div>
          <img src={previewUrl} alt="Decrypted capture" style={{ height: 'auto', width: '100%', display: 'block', borderRadius: 10, marginBottom: '1rem' }} />

          <div style={{ border: '1px solid var(--border)', borderRadius: 12, padding: '1rem', marginBottom: '1rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 700 }}>
              <ShieldCheck size={20} color="var(--success)" />
              {decrypted.metadataIntegrity === 'verified' ? 'Encrypted file and image hash verified' :
                decrypted.metadataIntegrity === 'legacy' ? 'Legacy encrypted file decrypted' : 'Integrity check unavailable'}
            </div>
            <p style={{ margin: '0.5rem 0 0', fontSize: '0.85rem' }}>
              {decrypted.metadataIntegrity === 'verified'
                ? 'The encrypted package authenticated and the image SHA-256 matches its report. This confirms the file was not changed after encryption; browser checks add context but cannot prove the original camera source.'
                : decrypted.metadataIntegrity === 'legacy'
                  ? 'This older file contains no embedded capture report. Its encrypted image was decrypted successfully.'
                  : 'The package did not provide a verifiable capture report.'}
            </p>
          </div>

          {metadata ? (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', marginBottom: '0.75rem' }}>
                <h3 style={{ margin: 0 }}>Capture report</h3>
                <button className="btn btn-outline" style={{ width: 'auto', padding: '0.55rem 0.75rem', fontSize: '0.8rem' }} onClick={downloadReport}>
                  <FileJson size={16} /> JSON report
                </button>
              </div>
              <p style={{ margin: '0 0 0.9rem', fontSize: '0.82rem', color: '#9a3412', background: '#fff7ed', border: '1px solid #fed7aa', borderRadius: 8, padding: '0.7rem' }}>
                The downloaded JSON report is unencrypted and contains precise location and device details. Share it only with people you trust.
              </p>

              <div style={{ display: 'grid', gap: '0.75rem' }}>
                <section className="card" style={{ margin: 0, boxShadow: 'none' }}>
                  <strong>Capture</strong>
                  <p style={{ margin: '0.45rem 0 0', fontSize: '0.88rem' }}>Time: {new Date(metadata.capturedAt).toLocaleString()}</p>
                  <p style={{ margin: '0.25rem 0 0', fontSize: '0.88rem' }}>Timezone: {metadata.timezone}</p>
                  <p style={{ margin: '0.25rem 0 0', fontSize: '0.88rem', overflowWrap: 'anywhere' }}>Capture ID: {metadata.captureId}</p>
                  <p style={{ margin: '0.25rem 0 0', fontSize: '0.88rem' }}>Request ID: {metadata.requestId}</p>
                </section>

                <section className="card" style={{ margin: 0, boxShadow: 'none' }}>
                  <strong>Device and browser</strong>
                  <p style={{ margin: '0.45rem 0 0', fontSize: '0.88rem' }}>Model: {metadata.device.model ?? 'Not exposed by browser'}</p>
                  <p style={{ margin: '0.25rem 0 0', fontSize: '0.88rem' }}>Platform: {metadata.browser.platform} {metadata.device.platformVersion ?? ''}</p>
                  <p style={{ margin: '0.25rem 0 0', fontSize: '0.88rem' }}>Architecture: {metadata.device.architecture ?? 'Not exposed'}</p>
                  <p style={{ margin: '0.25rem 0 0', fontSize: '0.88rem' }}>Browser: {metadata.browser.name} {metadata.browser.version ?? ''} · Vendor: {metadata.browser.vendor}</p>
                  <p style={{ margin: '0.25rem 0 0', fontSize: '0.88rem' }}>Language: {metadata.browser.language} · Other languages: {metadata.browser.languages.join(', ') || 'Unavailable'}</p>
                  <p style={{ margin: '0.25rem 0 0', fontSize: '0.88rem' }}>Screen: {metadata.device.screen.width} × {metadata.device.screen.height} · DPR {metadata.device.screen.pixelRatio} · {metadata.device.screen.colorDepth}-bit</p>
                  <p style={{ margin: '0.25rem 0 0', fontSize: '0.88rem' }}>Orientation: {metadata.device.screen.orientationType ?? 'Unavailable'} ({metadata.device.screen.orientationAngle ?? 'N/A'}°)</p>
                  <p style={{ margin: '0.25rem 0 0', fontSize: '0.88rem' }}>CPU threads: {metadata.device.hardwareConcurrency ?? 'Unavailable'} · Memory: {metadata.device.deviceMemoryGb ? `${metadata.device.deviceMemoryGb} GB` : 'Unavailable'}</p>
                  <p style={{ margin: '0.45rem 0 0', fontSize: '0.78rem', overflowWrap: 'anywhere' }}>User agent: {metadata.browser.userAgent}</p>
                </section>

                <section className="card" style={{ margin: 0, boxShadow: 'none' }}>
                  <strong>Camera</strong>
                  <p style={{ margin: '0.45rem 0 0', fontSize: '0.88rem' }}>Name: {metadata.camera.label ?? 'Not exposed by browser'}</p>
                  <p style={{ margin: '0.25rem 0 0', fontSize: '0.88rem' }}>Facing mode: {metadata.camera.facingMode ?? 'Not exposed'}</p>
                  <p style={{ margin: '0.25rem 0 0', fontSize: '0.88rem' }}>Resolution: {metadata.camera.width ?? metadata.image.width} × {metadata.camera.height ?? metadata.image.height}</p>
                  <p style={{ margin: '0.25rem 0 0', fontSize: '0.88rem' }}>Frame rate: {metadata.camera.frameRate ? `${metadata.camera.frameRate} FPS` : 'Unavailable'}</p>
                  <p style={{ margin: '0.25rem 0 0', fontSize: '0.88rem', overflowWrap: 'anywhere' }}>Camera ID hash: {metadata.camera.deviceIdSha256 ?? 'Unavailable'}</p>
                  <p style={{ margin: '0.25rem 0 0', fontSize: '0.88rem' }}>Torch support: {metadata.camera.torchAvailable ? 'Reported available' : 'Not reported'}</p>
                  <p style={{ margin: '0.25rem 0 0', fontSize: '0.88rem' }}>Zoom range: {metadata.camera.zoomRange ? `${metadata.camera.zoomRange.min}–${metadata.camera.zoomRange.max}` : 'Unavailable'}</p>
                  <p style={{ margin: '0.25rem 0 0', fontSize: '0.88rem' }}>Focus mode: {metadata.camera.focusMode ?? 'Not exposed'}</p>
                  <p style={{ margin: '0.25rem 0 0', fontSize: '0.88rem' }}>Exposure: {metadata.camera.exposureMode ?? 'Not exposed'} · Compensation: {metadata.camera.exposureCompensation ?? 'N/A'}</p>
                </section>

                {metadata.session && (
                  <section className="card" style={{ margin: 0, boxShadow: 'none' }}>
                    <strong>Capture session and timing</strong>
                    <p style={{ margin: '0.45rem 0 0', fontSize: '0.88rem' }}>Receiver page opened: {new Date(metadata.session.pageOpenedAt).toLocaleString()}</p>
                    <p style={{ margin: '0.25rem 0 0', fontSize: '0.88rem' }}>Page opened to photo: {(metadata.session.pageToCaptureMs / 1000).toFixed(1)} seconds</p>
                    <p style={{ margin: '0.25rem 0 0', fontSize: '0.88rem' }}>Camera ready to photo: {metadata.session.cameraReadyToCaptureMs === null ? 'Unavailable' : (metadata.session.cameraReadyToCaptureMs / 1000).toFixed(1) + ' seconds'}</p>
                    <p style={{ margin: '0.25rem 0 0', fontSize: '0.88rem' }}>Camera permission wait: {(metadata.session.cameraPermissionDurationMs / 1000).toFixed(1)} seconds · Location permission wait: {(metadata.session.locationPermissionDurationMs / 1000).toFixed(1)} seconds</p>
                    <p style={{ margin: '0.25rem 0 0', fontSize: '0.88rem' }}>Permission attempts: {metadata.session.permissionAttempts} · Photo attempts: {metadata.session.captureAttempts} · Retakes: {metadata.session.retakeCount} · Camera switches: {metadata.session.cameraSwitchCount}</p>
                  </section>
                )}
                {metadata.integrityChecks && (
                  <section className="card" style={{ margin: 0, boxShadow: 'none' }}>
                    <strong>Capture checks</strong>
                    <p style={{ margin: '0.45rem 0 0', fontSize: '0.88rem' }}>Supported browser: {metadata.integrityChecks.browserIdentityMatched ? 'Passed' : 'Not verified'}</p>
                    <p style={{ margin: '0.25rem 0 0', fontSize: '0.88rem' }}>Mobile device: {metadata.integrityChecks.mobilePlatform ? 'Passed' : 'Not verified'}</p>
                    <p style={{ margin: '0.25rem 0 0', fontSize: '0.88rem' }}>Live camera and advancing frames: {metadata.integrityChecks.cameraStreamLive && metadata.integrityChecks.cameraFrameAdvanced ? 'Passed' : 'Not verified'}</p>
                    <p style={{ margin: '0.25rem 0 0', fontSize: '0.88rem' }}>Page visible and location fresh: {metadata.integrityChecks.pageVisible && metadata.integrityChecks.locationFresh ? 'Passed' : 'Not verified'}</p>
                    <p style={{ margin: '0.25rem 0 0', fontSize: '0.88rem' }}>Known virtual-camera label: {metadata.integrityChecks.cameraLabelFlagged ? 'Flagged' : 'Not flagged'} · WebDriver: {metadata.integrityChecks.webdriverDetected ? 'Detected' : 'Not detected'}</p>
                    {metadata.integrityChecks.automationSignals.length > 0 && (
                      <p style={{ margin: '0.25rem 0 0', fontSize: '0.88rem' }}>Unusual browser markers: {metadata.integrityChecks.automationSignals.join(', ')}</p>
                    )}
                    <p style={{ margin: '0.45rem 0 0', fontSize: '0.78rem' }}>These checks are browser-reported signals, not device attestation. An altered device or injected feed may evade them.</p>
                  </section>
                )}

                <section className="card" style={{ margin: 0, boxShadow: 'none' }}>
                  <strong>Location</strong>
                  <p style={{ margin: '0.45rem 0 0', fontSize: '0.88rem' }}>Latitude: {metadata.location.latitude}</p>
                  <p style={{ margin: '0.25rem 0 0', fontSize: '0.88rem' }}>Longitude: {metadata.location.longitude}</p>
                  <p style={{ margin: '0.25rem 0 0', fontSize: '0.88rem' }}>Reported accuracy: ±{metadata.location.accuracyMeters} m</p>
                  <p style={{ margin: '0.25rem 0 0', fontSize: '0.88rem' }}>Location timestamp: {new Date(metadata.location.acquiredAt).toLocaleString()}</p>
                  <p style={{ margin: '0.25rem 0 0', fontSize: '0.88rem' }}>Altitude: {metadata.location.altitudeMeters ?? 'Unavailable'} m · Altitude accuracy: {metadata.location.altitudeAccuracyMeters ?? 'Unavailable'}</p>
                  <p style={{ margin: '0.25rem 0 0', fontSize: '0.88rem' }}>Heading: {metadata.location.headingDegrees ?? 'Unavailable'} · Speed: {metadata.location.speedMetersPerSecond ?? 'Unavailable'}</p>
                  {mapsUrl && <a href={mapsUrl} target="_blank" rel="noreferrer" style={{ display: 'inline-flex', gap: '0.4rem', marginTop: '0.65rem', color: 'var(--primary)', fontWeight: 600 }}><MapPin size={16} /> Open coordinates in maps</a>}
                </section>

                <section className="card" style={{ margin: 0, boxShadow: 'none' }}>
                  <strong>Image and integrity</strong>
                  <p style={{ margin: '0.45rem 0 0', fontSize: '0.88rem' }}>Format: {metadata.image.mimeType}</p>
                  <p style={{ margin: '0.25rem 0 0', fontSize: '0.88rem' }}>Dimensions: {metadata.image.width} × {metadata.image.height}</p>
                  <p style={{ margin: '0.25rem 0 0', fontSize: '0.88rem' }}>Size: {(metadata.image.sizeBytes / 1024).toFixed(1)} KB</p>
                  <p style={{ margin: '0.25rem 0 0', fontSize: '0.78rem', overflowWrap: 'anywhere' }}>SHA-256: {metadata.image.sha256}</p>
                  <details style={{ marginTop: '0.6rem' }}>
                    <summary style={{ cursor: 'pointer', fontWeight: 600 }}>Advanced browser data</summary>
                    <pre style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', fontSize: '0.75rem', padding: '0.6rem', background: 'var(--bg)', borderRadius: 8 }}>{JSON.stringify(metadata.browser.userAgentHints, null, 2)}</pre>
                  </details>
                </section>

                <section className="card" style={{ margin: 0, boxShadow: 'none', background: '#fff7ed', borderColor: '#fed7aa' }}>
                  <strong style={{ display: 'flex', gap: '0.45rem', alignItems: 'center', color: '#9a3412' }}><Info size={17} /> Known limitations</strong>
                  {metadata.limitations.map((item) => <p key={item} style={{ color: '#9a3412', margin: '0.5rem 0 0', fontSize: '0.83rem' }}>{item}</p>)}
                </section>
              </div>
            </>
          ) : (
            <div style={{ border: '1px solid var(--border)', borderRadius: 12, padding: '1rem' }}>
              <strong>Capture report unavailable</strong>
              <p style={{ margin: '0.5rem 0 0', fontSize: '0.88rem' }}>This is a legacy file created before metadata reports were added.</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default Unlock;
