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
        <section className="unlock-result-card">
          <div className="unlock-result-heading">
            <div>
              <span className="capture-eligibility-kicker">FILE OPENED</span>
              <h2>Capture verification</h2>
              <p>Review the photo and the checks included in its encrypted package.</p>
            </div>
            <span className={`unlock-integrity-pill ${decrypted.metadataIntegrity === 'verified' ? 'is-verified' : 'is-limited'}`}>
              <ShieldCheck size={16} /> {decrypted.metadataIntegrity === 'verified' ? 'Verified' : 'Limited'}
            </span>
          </div>

          <div className="unlock-photo-panel">
            <img src={previewUrl} alt="Decrypted capture" />
            <button className="btn btn-primary unlock-download-button" onClick={downloadImage}>
              <Download size={17} /> Download photo
            </button>
          </div>

          <div className={`unlock-verification-card ${decrypted.metadataIntegrity === 'verified' ? 'is-verified' : 'is-limited'}`}>
            <div className="unlock-verification-icon"><ShieldCheck size={21} /></div>
            <div>
              <strong>{decrypted.metadataIntegrity === 'verified' ? 'File integrity confirmed' :
                decrypted.metadataIntegrity === 'legacy' ? 'Older capture file opened' : 'Verification details unavailable'}</strong>
              <p>{decrypted.metadataIntegrity === 'verified'
                ? 'The encrypted package authenticated successfully and the photo hash matches its report. This confirms the file has not changed since encryption; it does not prove the original camera source.'
                : decrypted.metadataIntegrity === 'legacy'
                  ? 'The photo decrypted successfully, but this older file does not contain an embedded capture report.'
                  : 'The photo was opened, but this package does not provide a complete integrity report.'}</p>
            </div>
          </div>

          {metadata ? (
            <>
              <div className="unlock-quick-facts">
                <div><span>CAPTURED</span><strong>{new Date(metadata.capturedAt).toLocaleString()}</strong></div>
                <div><span>PHOTO</span><strong>{metadata.image.width} × {metadata.image.height}</strong></div>
                <div><span>LOCATION ACCURACY</span><strong>±{Math.round(metadata.location.accuracyMeters)} m</strong></div>
                <div><span>REPORT CHECKS</span><strong>{metadata.integrityChecks ? [
                  metadata.integrityChecks.browserIdentityMatched, metadata.integrityChecks.mobilePlatform,
                  metadata.integrityChecks.cameraStreamLive, metadata.integrityChecks.cameraFrameAdvanced,
                  metadata.integrityChecks.pageVisible, metadata.integrityChecks.locationFresh,
                  metadata.integrityChecks.locationValid, !metadata.integrityChecks.webdriverDetected,
                  !metadata.integrityChecks.cameraLabelFlagged,
                ].filter(Boolean).length + ' / 9 passed' : 'Not available'}</strong></div>
              </div>

              <div className="unlock-report-actions">
                <div><strong>Capture report</strong><p>Technical details are available if you need to inspect them.</p></div>
                <button className="btn btn-outline" onClick={downloadReport}><FileJson size={16} /> Export JSON</button>
              </div>
              <p className="unlock-report-warning">The JSON report is unencrypted and includes exact location and device details. Share it only with trusted people.</p>

              <details className="unlock-advanced">
                <summary><span>Advanced details</span><small>Device, camera, location and verification data</small></summary>
                <div className="unlock-advanced-content">
                  <section>
                    <h3>Capture</h3>
                    <dl>
                      <div><dt>Capture time</dt><dd>{new Date(metadata.capturedAt).toLocaleString()}</dd></div>
                      <div><dt>Timezone</dt><dd>{metadata.timezone}</dd></div>
                      <div><dt>Capture ID</dt><dd>{metadata.captureId}</dd></div>
                      <div><dt>Request ID</dt><dd>{metadata.requestId}</dd></div>
                    </dl>
                  </section>
                  <section>
                    <h3>Device and browser</h3>
                    <dl>
                      <div><dt>Model</dt><dd>{metadata.device.model ?? 'Not exposed by browser'}</dd></div>
                      <div><dt>Platform</dt><dd>{metadata.browser.platform} {metadata.device.platformVersion ?? ''}</dd></div>
                      <div><dt>Architecture</dt><dd>{metadata.device.architecture ?? 'Not exposed'}</dd></div>
                      <div><dt>Browser</dt><dd>{metadata.browser.name} {metadata.browser.version ?? ''} · {metadata.browser.vendor}</dd></div>
                      <div><dt>Language</dt><dd>{metadata.browser.language} · {metadata.browser.languages.join(', ') || 'Unavailable'}</dd></div>
                      <div><dt>Screen</dt><dd>{metadata.device.screen.width} × {metadata.device.screen.height} · DPR {metadata.device.screen.pixelRatio} · {metadata.device.screen.colorDepth}-bit</dd></div>
                      <div><dt>Orientation</dt><dd>{metadata.device.screen.orientationType ?? 'Unavailable'} ({metadata.device.screen.orientationAngle ?? 'N/A'}°)</dd></div>
                      <div><dt>CPU / memory</dt><dd>{metadata.device.hardwareConcurrency ?? 'Unavailable'} threads · {metadata.device.deviceMemoryGb ? metadata.device.deviceMemoryGb + ' GB' : 'Unavailable'}</dd></div>
                      <div><dt>User agent</dt><dd>{metadata.browser.userAgent}</dd></div>
                    </dl>
                    <details className="unlock-raw-details"><summary>Browser capability data</summary><pre>{JSON.stringify(metadata.browser.userAgentHints, null, 2)}</pre></details>
                  </section>
                  <section>
                    <h3>Camera</h3>
                    <dl>
                      <div><dt>Camera</dt><dd>{metadata.camera.label ?? 'Not exposed by browser'}</dd></div>
                      <div><dt>Facing mode</dt><dd>{metadata.camera.facingMode ?? 'Not exposed'}</dd></div>
                      <div><dt>Resolution</dt><dd>{metadata.camera.width ?? metadata.image.width} × {metadata.camera.height ?? metadata.image.height}</dd></div>
                      <div><dt>Frame rate</dt><dd>{metadata.camera.frameRate ? metadata.camera.frameRate + ' FPS' : 'Unavailable'}</dd></div>
                      <div><dt>Camera ID hash</dt><dd>{metadata.camera.deviceIdSha256 ?? 'Unavailable'}</dd></div>
                      <div><dt>Torch / zoom</dt><dd>{metadata.camera.torchAvailable ? 'Torch available' : 'Torch not reported'} · {metadata.camera.zoomRange ? metadata.camera.zoomRange.min + '–' + metadata.camera.zoomRange.max + '× zoom' : 'Zoom unavailable'}</dd></div>
                      <div><dt>Focus / exposure</dt><dd>{metadata.camera.focusMode ?? 'Not exposed'} · {metadata.camera.exposureMode ?? 'Not exposed'} · {metadata.camera.exposureCompensation ?? 'N/A'}</dd></div>
                    </dl>
                  </section>
                  <section>
                    <h3>Location</h3>
                    <dl>
                      <div><dt>Latitude</dt><dd>{metadata.location.latitude}</dd></div>
                      <div><dt>Longitude</dt><dd>{metadata.location.longitude}</dd></div>
                      <div><dt>Reported accuracy</dt><dd>±{metadata.location.accuracyMeters} m</dd></div>
                      <div><dt>Location time</dt><dd>{new Date(metadata.location.acquiredAt).toLocaleString()}</dd></div>
                      <div><dt>Altitude</dt><dd>{metadata.location.altitudeMeters ?? 'Unavailable'} m · accuracy {metadata.location.altitudeAccuracyMeters ?? 'Unavailable'}</dd></div>
                      <div><dt>Movement</dt><dd>Heading {metadata.location.headingDegrees ?? 'Unavailable'} · speed {metadata.location.speedMetersPerSecond ?? 'Unavailable'} m/s</dd></div>
                    </dl>
                    {mapsUrl && <a className="unlock-map-link" href={mapsUrl} target="_blank" rel="noreferrer"><MapPin size={15} /> Open coordinates in maps</a>}
                  </section>
                  {metadata.session && (
                    <section>
                      <h3>Capture session</h3>
                      <dl>
                        <div><dt>Receiver page opened</dt><dd>{new Date(metadata.session.pageOpenedAt).toLocaleString()}</dd></div>
                        <div><dt>Page to photo</dt><dd>{(metadata.session.pageToCaptureMs / 1000).toFixed(1)} seconds</dd></div>
                        <div><dt>Camera ready to photo</dt><dd>{metadata.session.cameraReadyToCaptureMs === null ? 'Unavailable' : (metadata.session.cameraReadyToCaptureMs / 1000).toFixed(1) + ' seconds'}</dd></div>
                        <div><dt>Permission wait</dt><dd>Camera {(metadata.session.cameraPermissionDurationMs / 1000).toFixed(1)} s · Location {(metadata.session.locationPermissionDurationMs / 1000).toFixed(1)} s</dd></div>
                        <div><dt>Attempts</dt><dd>{metadata.session.permissionAttempts} permission · {metadata.session.captureAttempts} photo · {metadata.session.retakeCount} retake · {metadata.session.cameraSwitchCount} lens switch</dd></div>
                      </dl>
                    </section>
                  )}
                  {metadata.integrityChecks && (
                    <section>
                      <h3>Verification checks</h3>
                      <dl>
                        <div><dt>Supported browser</dt><dd>{metadata.integrityChecks.browserIdentityMatched ? 'Passed' : 'Not verified'}</dd></div>
                        <div><dt>Mobile device</dt><dd>{metadata.integrityChecks.mobilePlatform ? 'Passed' : 'Not verified'}</dd></div>
                        <div><dt>Live camera and advancing frames</dt><dd>{metadata.integrityChecks.cameraStreamLive && metadata.integrityChecks.cameraFrameAdvanced ? 'Passed' : 'Not verified'}</dd></div>
                        <div><dt>Page visible and location fresh</dt><dd>{metadata.integrityChecks.pageVisible && metadata.integrityChecks.locationFresh ? 'Passed' : 'Not verified'}</dd></div>
                        <div><dt>Virtual camera / WebDriver</dt><dd>{metadata.integrityChecks.cameraLabelFlagged ? 'Flagged' : 'Not flagged'} · {metadata.integrityChecks.webdriverDetected ? 'Detected' : 'Not detected'}</dd></div>
                        <div><dt>Automation signals</dt><dd>{metadata.integrityChecks.automationSignals.join(', ') || 'None reported'}</dd></div>
                      </dl>
                      <p className="unlock-caveat">These are browser-reported signals, not device attestation. An altered device or injected feed may evade them.</p>
                    </section>
                  )}
                  <section>
                    <h3>Image and integrity</h3>
                    <dl>
                      <div><dt>Format</dt><dd>{metadata.image.mimeType}</dd></div>
                      <div><dt>Dimensions</dt><dd>{metadata.image.width} × {metadata.image.height}</dd></div>
                      <div><dt>Image size</dt><dd>{(metadata.image.sizeBytes / 1024).toFixed(1)} KB</dd></div>
                      <div><dt>SHA-256</dt><dd>{metadata.image.sha256}</dd></div>
                    </dl>
                  </section>
                  <section className="unlock-limitations">
                    <h3>Known limitations</h3>
                    {metadata.limitations.map((item) => <p key={item}>{item}</p>)}
                  </section>
                </div>
              </details>
            </>
          ) : (
            <div className="unlock-legacy-note">
              <strong>Capture report unavailable</strong>
              <p>This older file was created before embedded capture reports were added.</p>
            </div>
          )}
        </section>
      )})}
    </div>
  );
};

export default Unlock;
