import React, { useEffect, useState } from 'react';
import { Upload, AlertCircle, Download, MapPin, ShieldCheck, FileJson, ShieldAlert } from 'lucide-react';
import { decryptImage, extractRecipientPublicKey, type DecryptedCapture } from '../utils/crypto';
import { createImageFilename, createRequestConfirmationId } from '../utils/capture';
import { getAllRequests } from '../utils/db';

interface RequestItem { id: string; publicKey: string; secretKey: string; createdAt: number; }
type VerificationTier = 'Hardware & Server Verified' | 'Signals Flagged' | 'Legacy / Unattested';

const Unlock: React.FC = () => {
  const [requests, setRequests] = useState<RequestItem[]>([]);
  const [matchedRequest, setMatchedRequest] = useState<RequestItem | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [decrypted, setDecrypted] = useState<DecryptedCapture | null>(null);
  const [tier, setTier] = useState<VerificationTier | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isDecrypting, setIsDecrypting] = useState(false);

  useEffect(() => {
    getAllRequests().then(setRequests).catch(() => setError('Could not load locally saved request keys.'));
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
    setTier(null);
    setPreviewUrl(null);
    setIsDecrypting(true);
    try {
      if (file.size < 104 || file.size > 100 * 1024 * 1024) throw new Error('The selected file is empty or exceeds the 100 MB file limit.');
      const packagedData = new Uint8Array(await file.arrayBuffer());
      const recipientPublicKey = extractRecipientPublicKey(packagedData);
      if (!recipientPublicKey) {
        setTier('Legacy / Unattested');
        throw new Error('Legacy or unsupported file format. CAPTURE1 and CAPTURE2 files are no longer accepted. Ask the sender to create a new CAPTURE3 file with hardware attestation.');
      }
      const matching = requests.find((request) => request.publicKey === recipientPublicKey);
      if (!matching) {
        throw new Error('No matching local request key was found for this CAPTURE3 file. Restore the original request-key backup on this browser, then select the file again.');
      }
      const result = await decryptImage(packagedData, matching.secretKey);
      const requestIdMatches = result.metadata.requestId === await createRequestConfirmationId(matching.publicKey);
      const locationPassed = Number.isFinite(result.metadata.location.accuracyMeters) &&
        result.metadata.location.accuracyMeters > 0 && result.metadata.location.accuracyMeters <= 100;
      const receipt = result.serverReceipt.payload;
      const hardwarePassed = receipt.hardwareAttested === true && receipt.deviceLocked === true &&
        receipt.verifiedBoot === 'Verified' && receipt.browserHeadersMatched === true;
      const checks = result.metadata.integrityChecks;
      const integrityPassed = Boolean(checks &&
        checks.browserIdentityMatched && checks.mobilePlatform &&
        !checks.webdriverDetected && checks.automationSignals.length === 0 &&
        checks.cameraStreamLive && checks.cameraFrameAdvanced &&
        !checks.cameraLabelFlagged && checks.pageVisible &&
        checks.locationFresh && checks.locationValid);
      const pixelsPassed = Boolean(result.metadata.pixelEvidence?.burstPassed &&
        result.metadata.pixelEvidence?.probeResponded &&
        checks?.pixelBurstPassed && checks?.pixelProbeResponded);
      const allPassed = result.receiptVerified && result.imageHashVerified &&
        requestIdMatches && locationPassed && hardwarePassed && integrityPassed && pixelsPassed;
      setTier(allPassed ? 'Hardware & Server Verified' : 'Signals Flagged');
      setMatchedRequest(matching);
      setDecrypted(result);
      setPreviewUrl(URL.createObjectURL(result.image));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not open this CAPTURE3 file.');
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
    if (!decrypted || !tier) return;
    const report = {
      reportType: 'CAPTURE3 hardware and server verification report',
      reportGeneratedAt: new Date().toISOString(),
      packageFormatVersion: 3,
      verificationTier: tier,
      matchedRequestName: matchedRequest?.id ?? null,
      serverReceipt: decrypted.serverReceipt,
      metadata: decrypted.metadata,
    };
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const stamp = new Date(decrypted.metadata.capturedAt).toISOString().replace(/[:.]/g, '-');
    link.download = `Capture_verification_${stamp}.json`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const metadata = decrypted?.metadata;
  const receipt = decrypted?.serverReceipt.payload;
  const checks = metadata?.integrityChecks;
  const pixelEvidence = metadata?.pixelEvidence;
  const mapsUrl = metadata
    ? `https://www.google.com/maps?q=${metadata.location.latitude},${metadata.location.longitude}`
    : null;

  return (
    <div className="unlock-view">
      <div className="card">
        <h2>Unlock a Capture file</h2>
        <p style={{ color: 'var(--text-light)', marginBottom: '1.5rem' }}>
          Choose a CAPTURE3 file. Capture automatically finds the matching request key stored in this browser. Photos are decrypted locally.
        </p>
        <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 650 }}>Choose encrypted CAPTURE3 file</label>
        <div className="unlock-dropzone" style={{ position: 'relative' }}>
          <input type="file" accept=".capture,application/octet-stream" onChange={handleFileChange}
            disabled={isDecrypting || requests.length === 0}
            style={{ position: 'absolute', inset: 0, opacity: 0, cursor: 'pointer', zIndex: 2 }} />
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.75rem' }}>
            <div style={{ background: 'var(--primary-light)', padding: '1rem', borderRadius: '50%', color: 'var(--primary)' }}>
              <Upload size={32} />
            </div>
            <div>
              <h4 style={{ margin: '0 0 0.25rem' }}>{isDecrypting ? 'Decrypting and verifying…' : 'Choose encrypted file'}</h4>
              <p style={{ margin: 0, fontSize: '.85rem' }}>Automatic request-key lookup · Ed25519 receipt verification</p>
            </div>
          </div>
        </div>
        {requests.length === 0 && <p className="unlock-key-help">No request keys are saved in this browser. Restore your request-key backup in Settings before unlocking.</p>}
        {requests.length > 0 && <p className="unlock-key-help">{requests.length} local request {requests.length === 1 ? 'key is' : 'keys are'} available for automatic matching.</p>}
      </div>

      {error && (
        <div className="card unlock-error" role="alert">
          <AlertCircle size={20} /><p>{error}</p>
          {tier === 'Legacy / Unattested' && <strong className="unlock-tier-legacy">Legacy / Unattested</strong>}
        </div>
      )}

      {previewUrl && decrypted && metadata && tier && (
        <section className="unlock-result-card">
          <div className="unlock-result-heading">
            <div><span className="capture-eligibility-kicker">CAPTURE3 FILE OPENED</span><h2>Verification result</h2>
              <p>Request key matched automatically: <strong>{matchedRequest?.id}</strong></p></div>
            <span className={`unlock-integrity-pill ${tier === 'Hardware & Server Verified' ? 'is-verified' : 'is-limited'}`}>
              {tier === 'Hardware & Server Verified' ? <ShieldCheck size={16} /> : <ShieldAlert size={16} />} {tier}
            </span>
          </div>
          <div className="unlock-photo-panel">
            <img src={previewUrl} alt="Decrypted capture" />
            <button className="btn btn-primary unlock-download-button" onClick={downloadImage}><Download size={17} /> Download photo</button>
          </div>
          <div className={`unlock-verification-card ${tier === 'Hardware & Server Verified' ? 'is-verified' : 'is-limited'}`}>
            <div className="unlock-verification-icon">{tier === 'Hardware & Server Verified' ? <ShieldCheck size={21} /> : <ShieldAlert size={21} />}</div>
            <div>
              <strong>{tier}</strong>
              <p>{tier === 'Hardware & Server Verified'
                ? 'The server receipt signature and ciphertext hash match. The attestation chain is rooted in Google, the device reports a locked bootloader and Verified Boot, and the available capture signals passed.'
                : 'The encrypted photo opened and the server receipt is cryptographically valid, but one or more request, GPS, pixel or browser signals did not pass. Review Advanced Details before relying on this file.'}</p>
            </div>
          </div>
          <div className="unlock-quick-facts">
            <div><span>CAPTURED</span><strong>{new Date(metadata.capturedAt).toLocaleString()}</strong></div>
            <div><span>MATCHED REQUEST</span><strong>{matchedRequest?.id ?? 'Not matched'}</strong></div>
            <div><span>GPS ACCURACY</span><strong>±{Math.round(metadata.location.accuracyMeters)} m</strong></div>
            <div><span>IP GEO DISTANCE</span><strong>{receipt?.ipGeoDistanceKm.toFixed(2) ?? '—'} km</strong></div>
          </div>
          <div className="unlock-report-actions">
            <div><strong>Verification report</strong><p>Export the signed receipt and capture signals as JSON.</p></div>
            <button className="btn btn-outline" onClick={downloadReport}><FileJson size={16} /> Export JSON</button>
          </div>
          <p className="unlock-report-warning">The exported report is unencrypted and contains exact GPS coordinates and device details. Share it only with trusted people.</p>
          <details className="unlock-advanced" open={tier !== 'Hardware & Server Verified'}>
            <summary><span>Advanced details</span><small>Server attestation, location, camera and pixel tests</small></summary>
            <div className="unlock-advanced-content">
              <section>
                <h3>Server receipt</h3>
                <dl>
                  <div><dt>Signature</dt><dd>Ed25519 · {decrypted.receiptVerified ? 'Valid' : 'Invalid'}</dd></div>
                  <div><dt>Ciphertext SHA-256</dt><dd>{receipt?.ciphertextSha256}</dd></div>
                  <div><dt>Server captured at</dt><dd>{receipt?.serverCapturedAt ? new Date(receipt.serverCapturedAt).toLocaleString() : 'Unavailable'}</dd></div>
                  <div><dt>Hardware attested</dt><dd>{receipt?.hardwareAttested ? 'Yes' : 'No'}</dd></div>
                  <div><dt>Bootloader locked</dt><dd>{receipt?.deviceLocked ? 'Yes' : 'No'}</dd></div>
                  <div><dt>Verified Boot</dt><dd>{receipt?.verifiedBoot ?? 'Unknown'}</dd></div>
                  <div><dt>Browser headers matched</dt><dd>{receipt?.browserHeadersMatched ? 'Yes' : 'No'}</dd></div>
                  <div><dt>IP to GPS distance</dt><dd>{receipt?.ipGeoDistanceKm.toFixed(2) ?? '—'} km</dd></div>
                  <div><dt>Request confirmation ID</dt><dd>{receipt?.requestId}</dd></div>
                  <div><dt>Metadata request ID</dt><dd>{metadata.requestId} · {metadata.requestId === receipt?.requestId ? 'Matches receipt' : 'DOES NOT MATCH RECEIPT'}</dd></div>
                </dl>
              </section>
              <section>
                <h3>Pixel and camera checks</h3>
                <dl>
                  <div><dt>Four-frame burst</dt><dd>{pixelEvidence?.burstPassed && checks?.pixelBurstPassed ? 'Passed' : 'Flagged / unavailable'}</dd></div>
                  <div><dt>Mean pixel variance</dt><dd>{pixelEvidence?.frameVariance.toFixed(3) ?? 'Unavailable'}</dd></div>
                  <div><dt>Server-selected probe</dt><dd>{pixelEvidence?.probeType ?? 'Unavailable'}</dd></div>
                  <div><dt>Probe pixel response</dt><dd>{pixelEvidence?.probeResponded && checks?.pixelProbeResponded ? 'Passed' : 'Flagged / unavailable'}</dd></div>
                  <div><dt>Live camera stream</dt><dd>{checks?.cameraStreamLive ? 'Passed' : 'Flagged'}</dd></div>
                  <div><dt>Advancing camera frames</dt><dd>{checks?.cameraFrameAdvanced ? 'Passed' : 'Flagged'}</dd></div>
                  <div><dt>Virtual camera label</dt><dd>{checks?.cameraLabelFlagged ? 'Flagged' : 'Not flagged'}</dd></div>
                </dl>
              </section>
              <section>
                <h3>Browser and device</h3>
                <dl>
                  <div><dt>Browser</dt><dd>{metadata.browser.name} {metadata.browser.version ?? ''}</dd></div>
                  <div><dt>Platform</dt><dd>{metadata.browser.platform} · {metadata.device.platformVersion ?? 'version not exposed'}</dd></div>
                  <div><dt>Model</dt><dd>{metadata.device.model ?? 'Not exposed'}</dd></div>
                  <div><dt>Browser identity</dt><dd>{checks?.browserIdentityMatched ? 'Passed' : 'Flagged'}</dd></div>
                  <div><dt>Mobile platform</dt><dd>{checks?.mobilePlatform ? 'Passed' : 'Flagged'}</dd></div>
                  <div><dt>WebDriver</dt><dd>{checks?.webdriverDetected ? 'Detected' : 'Not detected'}</dd></div>
                  <div><dt>Automation markers</dt><dd>{checks?.automationSignals.join(', ') || 'None reported'}</dd></div>
                </dl>
              </section>
              <section>
                <h3>Location</h3>
                <dl>
                  <div><dt>Latitude / longitude</dt><dd>{metadata.location.latitude}, {metadata.location.longitude}</dd></div>
                  <div><dt>GPS accuracy</dt><dd>±{metadata.location.accuracyMeters} m · {metadata.location.accuracyMeters <= 100 ? 'Within limit' : 'Exceeds 100 m'}</dd></div>
                  <div><dt>Location time</dt><dd>{new Date(metadata.location.acquiredAt).toLocaleString()}</dd></div>
                  <div><dt>Fresh location</dt><dd>{checks?.locationFresh ? 'Passed' : 'Flagged'}</dd></div>
                  <div><dt>Valid location</dt><dd>{checks?.locationValid ? 'Passed' : 'Flagged'}</dd></div>
                </dl>
                {mapsUrl && <a className="unlock-map-link" href={mapsUrl} target="_blank" rel="noreferrer"><MapPin size={15} /> Open coordinates in maps</a>}
              </section>
              <section>
                <h3>Image integrity</h3>
                <dl>
                  <div><dt>Encrypted package</dt><dd>CAPTURE3</dd></div>
                  <div><dt>Server receipt and ciphertext hash</dt><dd>{decrypted.receiptVerified ? 'Verified' : 'Failed'}</dd></div>
                  <div><dt>Decrypted image SHA-256</dt><dd>{metadata.image.sha256}</dd></div>
                  <div><dt>Image size</dt><dd>{(metadata.image.sizeBytes / 1024).toFixed(1)} KB</dd></div>
                  <div><dt>Dimensions</dt><dd>{metadata.image.width} × {metadata.image.height}</dd></div>
                </dl>
              </section>
            </div>
          </details>
        </section>
      )}
    </div>
  );
};
export default Unlock;
