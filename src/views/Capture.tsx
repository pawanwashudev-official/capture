import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle, Camera, Download, LoaderCircle,
  ShieldCheck, Share2, SwitchCamera, Zap, ZapOff
} from 'lucide-react';
import { buildCaptureMetadata, createCaptureFilename, requestCurrentLocation, assessCaptureEligibility, isKnownVirtualCameraLabel, type CaptureMetadata, type LocationMetadata } from '../utils/capture';
import { encryptCapturePackage } from '../utils/crypto';

type AspectRatio = 'Sensor' | '1:1' | '4:3' | '16:9' | '9:16';
type Stage = 'eligibility' | 'camera' | 'preview' | 'locked';

const Capture: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const publicKey = searchParams.get('k');

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const eligibility = assessCaptureEligibility();
  const [stage, setStage] = useState<Stage>('eligibility');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [location, setLocation] = useState<LocationMetadata | null>(null);
  const [metadata, setMetadata] = useState<CaptureMetadata | null>(null);
  const [capturedBlob, setCapturedBlob] = useState<Blob | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [encryptedData, setEncryptedData] = useState<Uint8Array | null>(null);
  const [ratio, setRatio] = useState<AspectRatio>('Sensor');
  const [sensorRatio, setSensorRatio] = useState(3 / 4);
  const [isPortrait, setIsPortrait] = useState(true);
  const [hasTorch, setHasTorch] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [zoomRange, setZoomRange] = useState<{ min: number; max: number } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [showFlash, setShowFlash] = useState(false);
  const [cameraFacing, setCameraFacing] = useState<'environment' | 'user'>('environment');

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
  };

  useEffect(() => () => {
    stopCamera();
    if (previewUrl) URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  const startCamera = async (
    currentLocation: LocationMetadata,
    providedStream?: MediaStream,
    requestedFacing: 'environment' | 'user' = 'environment'
  ) => {
    setBusy(true);
    setError(null);
    setNotice(null);
    stopCamera();
    try {
      const mediaDevices = navigator.mediaDevices;
      if (!mediaDevices?.getUserMedia) throw new Error('Camera access is unavailable in this browser.');

      const mediaStream = providedStream ?? await mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: requestedFacing },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
        audio: false,
      });

      streamRef.current = mediaStream;
      const track = mediaStream.getVideoTracks()[0];
      if (!track) {
        mediaStream.getTracks().forEach((item) => item.stop());
        throw new Error('No camera track was provided by the browser.');
      }

      const settings = track.getSettings() as MediaTrackSettings & { zoom?: number };
      const label = track.label || '';
      if (isKnownVirtualCameraLabel(label)) {
        mediaStream.getTracks().forEach((item) => item.stop());
        throw new Error('A known virtual-camera source was detected. Choose a built-in phone camera to continue.');
      }

      if (!videoRef.current) throw new Error('Camera preview could not be initialized.');
      videoRef.current.srcObject = mediaStream;
      await videoRef.current.play();
      if (videoRef.current.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
        await new Promise<void>((resolve, reject) => {
          const timeout = window.setTimeout(() => reject(new Error('Camera did not produce a video frame in time.')), 12000);
          videoRef.current?.addEventListener('loadeddata', () => {
            window.clearTimeout(timeout);
            resolve();
          }, { once: true });
        });
      }

      const capabilities = track.getCapabilities() as MediaTrackCapabilities & {
        torch?: boolean;
        zoom?: { min: number; max: number };
      };
      setHasTorch(Boolean(capabilities.torch));
      setZoomRange(capabilities.zoom ? { min: capabilities.zoom.min, max: capabilities.zoom.max } : null);
      setZoom(settings.zoom ?? capabilities.zoom?.min ?? 1);
      setCameraFacing(settings.facingMode === 'user' || settings.facingMode === 'environment'
        ? settings.facingMode
        : requestedFacing);
      setLocation(currentLocation);
      setStage('camera');
      if (!settings.facingMode) {
        setNotice('Your browser does not expose which camera lens is active; this will be noted in the report.');
      } else if (!label) {
        setNotice('Your browser does not expose a camera name. Available camera settings will still be recorded.');
      }
    } catch (err) {
      stopCamera();
      setError(err instanceof Error ? err.message : 'Unable to start the camera.');
    } finally {
      setBusy(false);
    }
  };

  const handleConsentAndPermissions = async () => {
    if (!publicKey) {
      setError('This capture link is invalid or incomplete.');
      return;
    }
    const currentEligibility = assessCaptureEligibility();
    if (!currentEligibility.allowed) {
      setError(currentEligibility.reason ?? 'This device or browser is not supported.');
      return;
    }

    setBusy(true);
    setError(null);
    try {
      // Start the camera request directly from this user action (important on Safari).
      // Then request a fresh location. If either step fails, no stream is retained.
      const cameraStream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
        audio: false,
      });
      try {
        const currentLocation = await requestCurrentLocation();
        await startCamera(currentLocation, cameraStream, 'environment');
      } catch (permissionError) {
        cameraStream.getTracks().forEach((track) => track.stop());
        throw permissionError;
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Required permissions were not granted.');
      setBusy(false);
    }
  };

  const handleLoadedMetadata = () => {
    const video = videoRef.current;
    if (!video) return;
    const portrait = video.videoHeight > video.videoWidth;
    setIsPortrait(portrait);
    setSensorRatio(video.videoWidth / video.videoHeight);
  };

  const getTargetRatio = () => {
    if (ratio === '1:1') return 1;
    if (ratio === '4:3') return isPortrait ? 3 / 4 : 4 / 3;
    if (ratio === '9:16') return 9 / 16;
    if (ratio === '16:9') return 16 / 9;
    return sensorRatio;
  };

  const captureFrame = async () => {
    if (busy) return;
    const video = videoRef.current;
    const canvas = canvasRef.current;
    const stream = streamRef.current;
    const track = stream?.getVideoTracks()[0];
    if (!video || !canvas || !stream || !track || !location ||
        !stream.active || track.readyState !== 'live' || !track.enabled || track.muted ||
        video.srcObject !== stream || video.paused || video.ended ||
        video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA ||
        document.visibilityState !== 'visible') {
      setError('A visible, live camera stream is required. Please restart the camera and try again.');
      return;
    }

    const currentEligibility = assessCaptureEligibility();
    if (!currentEligibility.allowed) {
      setError(currentEligibility.reason ?? 'The browser or device no longer passes the required checks.');
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const initialVideoTime = video.currentTime;
      await new Promise<void>((resolve) => window.setTimeout(resolve, 180));
      const cameraFrameAdvanced = video.currentTime > initialVideoTime + 0.01 &&
        video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA &&
        track.readyState === 'live' && !track.muted;
      if (!cameraFrameAdvanced) throw new Error('The camera feed did not advance. Restart the camera before taking a photo.');

      let currentLocation = location;
      const locationAge = Date.now() - new Date(location.acquiredAt).getTime();
      if (!Number.isFinite(locationAge) || locationAge > 120000 || locationAge < -5000) {
        currentLocation = await requestCurrentLocation();
        setLocation(currentLocation);
      }

      const targetRatio = getTargetRatio();
      const sourceWidth = video.videoWidth;
      const sourceHeight = video.videoHeight;
      if (!sourceWidth || !sourceHeight || sourceWidth > 20000 || sourceHeight > 20000) {
        throw new Error('The camera returned invalid image dimensions.');
      }

      let drawWidth = sourceWidth;
      let drawHeight = sourceHeight;
      if (sourceWidth / sourceHeight > targetRatio) drawWidth = sourceHeight * targetRatio;
      else drawHeight = sourceWidth / targetRatio;

      canvas.width = Math.round(drawWidth);
      canvas.height = Math.round(drawHeight);
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Image processing is unavailable in this browser.');

      context.filter = 'none';
      context.globalAlpha = 1;
      const sourceX = (sourceWidth - drawWidth) / 2;
      const sourceY = (sourceHeight - drawHeight) / 2;
      context.drawImage(video, sourceX, sourceY, drawWidth, drawHeight, 0, 0, canvas.width, canvas.height);
      setShowFlash(true);
      window.setTimeout(() => setShowFlash(false), 250);

      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob((value) => value ? resolve(value) : reject(new Error('Could not create the captured image.')), 'image/jpeg', 0.96);
      });
      const captureMetadata = await buildCaptureMetadata(
        blob,
        { width: canvas.width, height: canvas.height },
        track,
        currentLocation,
        publicKey ?? '',
        cameraFrameAdvanced
      );
      const checks = captureMetadata.integrityChecks;
      if (!checks || !checks.browserIdentityMatched || !checks.mobilePlatform ||
          checks.webdriverDetected || !checks.cameraStreamLive || !checks.cameraFrameAdvanced ||
          checks.cameraLabelFlagged || !checks.pageVisible || !checks.locationFresh || !checks.locationValid) {
        throw new Error('One or more capture checks did not pass. Reopen the link in supported mobile Chrome or Safari and try again.');
      }

      setCapturedBlob(blob);
      setMetadata(captureMetadata);
      setPreviewUrl(URL.createObjectURL(blob));
      stopCamera();
      setStage('preview');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Capture could not be prepared.');
    } finally {
      setBusy(false);
    }
  };

  const handleRetake = async () => {
    if (!location) return;
    setCapturedBlob(null);
    setMetadata(null);
    setEncryptedData(null);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
    await startCamera(location, undefined, cameraFacing);
  };

  const handleSwitchCamera = async () => {
    if (!location || busy) return;
    const nextFacing = cameraFacing === 'environment' ? 'user' : 'environment';
    await startCamera(location, undefined, nextFacing);
  };

  const handleLock = async () => {
    if (!capturedBlob || !metadata || !publicKey) return;
    setBusy(true);
    setError(null);
    try {
      const packaged = await encryptCapturePackage(capturedBlob, metadata, publicKey);
      setEncryptedData(packaged);
      setStage('locked');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Encryption failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleDownload = () => {
    if (!encryptedData || !metadata) return;
    const packageBuffer = new Uint8Array(encryptedData).buffer as ArrayBuffer;
    const blob = new Blob([packageBuffer], { type: 'application/octet-stream' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = createCaptureFilename(metadata);
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleShare = async () => {
    if (!encryptedData || !metadata) return;
    const packageBuffer = new Uint8Array(encryptedData).buffer as ArrayBuffer;
    const file = new File([packageBuffer], createCaptureFilename(metadata), { type: 'application/octet-stream' });
    try {
      if (navigator.canShare?.({ files: [file] }) && navigator.share) {
        await navigator.share({ files: [file], title: 'Capture file', text: 'Encrypted Capture file with its capture report.' });
      } else {
        handleDownload();
      }
    } catch (err) {
      if (err instanceof Error && err.name !== 'AbortError') handleDownload();
    }
  };

  const handleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track || !hasTorch) return;
    try {
      await track.applyConstraints({ advanced: [{ torch: !torchOn } as MediaTrackConstraintSet] });
      setTorchOn((value) => !value);
    } catch {
      setNotice('Torch control is not available on this camera.');
    }
  };

  const handleZoom = async (value: number) => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track || !zoomRange) return;
    try {
      await track.applyConstraints({ advanced: [{ zoom: value } as MediaTrackConstraintSet] });
      setZoom(value);
    } catch {
      setNotice('Zoom control is not available on this camera.');
    }
  };

  const displayTime = metadata ? new Date(metadata.capturedAt).toLocaleString() : '';

  if (!publicKey) {
    return (
      <div className="card">
        <AlertCircle color="#dc2626" size={40} />
        <h2>Invalid capture link</h2>
        <p>This link does not contain a valid capture request key.</p>
        <button className="btn btn-outline" onClick={() => navigate('/')}>Return home</button>
      </div>
    );
  }

  return (
    <div className="capture-view">
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        onLoadedMetadata={handleLoadedMetadata}
        className="capture-video"
        style={{
          position: 'fixed', inset: 0, width: '100%', height: '100%',
          objectFit: ratio === 'Sensor' ? 'contain' : 'cover',
          background: '#000', zIndex: 1999,
          display: stage === 'camera' ? 'block' : 'none'
        }}
      />

      {stage === 'eligibility' && (
        <section className="card capture-eligibility-card">
          {!eligibility.allowed ? (
            <div className="capture-unsupported">
              <span className="capture-eligibility-icon"><Camera size={23} aria-hidden="true" /></span>
              <h2>Device or browser not compatible</h2>
              <p>Open this link on Android Chrome 120+ or iPhone/iPad Safari 16+. Desktop, in-app and other browsers are not supported.</p>
            </div>
          ) : (
            <>
              <span className="capture-eligibility-kicker">CAPTURE REQUEST</span>
              <h2>Take a photo now</h2>
              <p className="capture-consent-copy">
                Allow camera and location access. Take a live photo, review it, then share the encrypted file with the requester.
              </p>
              <p className="capture-consent-note">
                Android Chrome 120+ or iPhone/iPad Safari 16+ only. Desktop, in-app and other Chromium browsers are blocked. Use either camera and supported zoom/torch controls; Capture adds no filters. Advanced Neubofy spoofing protection is coming soon.
              </p>
              <button className="btn btn-primary capture-permission-button" onClick={handleConsentAndPermissions} disabled={busy}>
                {busy ? <><LoaderCircle className="spin" size={18} /> Requesting access…</> : 'Allow camera & location'}
              </button>
              <button className="btn btn-outline capture-cancel-button" onClick={() => navigate('/')}>Cancel</button>
            </>
          )}
        </section>
      )}

      {stage === 'camera' && (
        <div className="capture-view-camera" style={{ position: 'fixed', inset: 0, zIndex: 2000, background: 'transparent' }}>
          <div className={`camera-flash ${showFlash ? 'active' : ''}`} />
          <div className="camera-preview-area" style={{ height: '100dvh', background: 'transparent' }}>
            <div className="camera-overlay">
              <div className="camera-top-bar">
                <button className="btn btn-outline" style={{ width: 44, padding: 0 }} onClick={() => { stopCamera(); navigate('/'); }} aria-label="Exit capture">×</button>
                <div className="ratio-selector">
                  {(['Sensor', '1:1', '4:3', isPortrait ? '9:16' : '16:9'] as AspectRatio[]).map((value) => (
                    <button key={value} className={`ratio-option ${ratio === value ? 'active' : ''}`} onClick={() => setRatio(value)}>{value}</button>
                  ))}
                </div>
                <span style={{ color: "#fff", fontSize: 10, fontWeight: 800, letterSpacing: "0.08em" }}>CAPTURE</span>
              </div>
              {notice && <div style={{ margin: '0.5rem', padding: '0.6rem', background: '#fffbeb', color: '#92400e', borderRadius: 8, fontSize: 12 }}>{notice}</div>}
              <div className="camera-bottom-bar">
                {zoomRange && zoomRange.max > zoomRange.min && (
                  <div className="zoom-slider-container">
                    <input type="range" min={zoomRange.min} max={zoomRange.max} step="0.1" value={zoom} onChange={(event) => void handleZoom(Number(event.target.value))} />
                    <span style={{ color: '#fff' }}>{zoom.toFixed(1)}x</span>
                  </div>
                )}
                <div style={{ display: 'flex', width: '100%', maxWidth: 340, justifyContent: 'space-between', alignItems: 'center' }}>
                  <button className="btn" style={{ width: 54, background: 'rgba(255,255,255,.2)', color: '#fff', visibility: hasTorch ? 'visible' : 'hidden' }} onClick={() => void handleTorch()}>
                    {torchOn ? <Zap size={22} /> : <ZapOff size={22} />}
                  </button>
                  <button className="shutter-btn" onClick={() => void captureFrame()} disabled={busy} aria-label="Take photo">
                    {busy ? <LoaderCircle className="spin" /> : <span className="shutter-inner" />}
                  </button>
                  <button
                    className="camera-switch-btn"
                    type="button"
                    onClick={() => void handleSwitchCamera()}
                    disabled={busy}
                    aria-label={cameraFacing === 'environment' ? 'Switch to front camera' : 'Switch to rear camera'}
                    title={cameraFacing === 'environment' ? 'Switch to front camera' : 'Switch to rear camera'}
                  >
                    <SwitchCamera size={21} aria-hidden="true" />
                    <span>{cameraFacing === 'environment' ? 'Front' : 'Rear'}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
            </div>
      )}

      {stage === 'preview' && capturedBlob && previewUrl && metadata && (
        <section className="card">
          <h2>Review capture</h2>
          <p>Review the image and its collected report before encrypting them together.</p>
          <img src={previewUrl} alt="Captured preview" style={{ display: 'block', width: '100%', borderRadius: 12, marginBottom: '1rem' }} />
          <div style={{ background: 'var(--bg)', padding: '1rem', borderRadius: 12, marginBottom: '1rem' }}>
            <strong>{displayTime}</strong>
            <p style={{ margin: '0.35rem 0', fontSize: '0.85rem' }}>{metadata.camera.label || 'Camera name unavailable'} · {metadata.image.width} × {metadata.image.height}</p>
            <p style={{ margin: 0, fontSize: '0.85rem' }}>Location accuracy: ±{Math.round(metadata.location.accuracyMeters)} m</p>
          </div>
          {metadata.integrityChecks && (
            <div className="capture-check-summary" role="status">
              <strong>Capture checks recorded</strong>
              <span>{[
                metadata.integrityChecks.browserIdentityMatched,
                metadata.integrityChecks.mobilePlatform,
                metadata.integrityChecks.cameraStreamLive,
                metadata.integrityChecks.cameraFrameAdvanced,
                metadata.integrityChecks.pageVisible,
                metadata.integrityChecks.locationFresh,
                metadata.integrityChecks.locationValid,
                !metadata.integrityChecks.webdriverDetected,
                !metadata.integrityChecks.cameraLabelFlagged,
              ].filter(Boolean).length} of 9 checks passed</span>
              {metadata.integrityChecks.automationSignals.length > 0 && (
                <small>Unusual browser markers: {metadata.integrityChecks.automationSignals.join(', ')}</small>
              )}
              <small>These checks add review context; they cannot prove a physical camera or unmodified device.</small>
            </div>
          )}
          <div style={{ display: 'flex', gap: '0.75rem' }}>
            <button className="btn btn-outline" onClick={() => void handleRetake()} disabled={busy}>Retake</button>
            <button className="btn btn-primary" onClick={() => void handleLock()} disabled={busy}>
              {busy ? 'Encrypting…' : 'Encrypt image and report'}
            </button>
          </div>
        </section>
      )}

      {stage === 'locked' && encryptedData && metadata && (
        <section className="card">
          <ShieldCheck size={36} color="var(--success)" />
          <h2>Encrypted capture ready</h2>
          <p>Your photo and capture details are encrypted. Download the file or share it with the requester.</p>
          <div style={{ background: 'var(--bg)', padding: '1rem', borderRadius: 12, marginBottom: '1rem', overflowWrap: 'anywhere' }}>
            <strong>{createCaptureFilename(metadata)}</strong>
            <p style={{ margin: '0.5rem 0 0', fontSize: '0.85rem' }}>{(encryptedData.length / 1024).toFixed(1)} KB · Capture ID {metadata.captureId}</p>
          </div>
          <div style={{ display: 'flex', gap: '0.75rem' }}>
            <button className="btn btn-primary" onClick={handleShare}><Share2 size={18} /> Share file</button>
            <button className="btn btn-outline" onClick={handleDownload}><Download size={18} /> Download file</button>
          </div>
        </section>
      )}

      {error && (
        <div className="card" role="alert" style={{ border: '1px solid #fecaca', color: '#991b1b', background: '#fef2f2' }}>
          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', fontWeight: 700 }}><AlertCircle size={19} /> Capture unavailable</div>
          <p style={{ color: 'inherit', margin: '0.5rem 0 0' }}>{error}</p>
          {stage === 'camera' && <button className="btn btn-outline" style={{ marginTop: '0.75rem' }} onClick={() => { stopCamera(); setStage('eligibility'); }}>Back to checks</button>}
        </div>
      )}

      {stage !== 'camera' && (
        <footer className="capture-privacy-footer">
          <p>
            <a href="https://github.com/pawanwashudev-official/capture" target="_blank" rel="noopener noreferrer">Open source · Inspect the code</a>.
            Photo processing and encryption happen on your device; Neubofy does not receive or store your captures.
          </p>
          <p>Take a photo, then download or share the encrypted file.</p>
        </footer>
      )}

      <canvas ref={canvasRef} style={{ display: 'none' }} />
    </div>
  );
};

export default Capture;
