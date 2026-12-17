import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle, Camera, CheckCircle2, Download, Info,
  LoaderCircle, MapPin, ShieldAlert, ShieldCheck, Share2, Smartphone, Zap, ZapOff
} from 'lucide-react';
import { buildCaptureMetadata, createCaptureFilename, requestCurrentLocation, assessCaptureEligibility, type CaptureEligibility, type CaptureMetadata, type LocationMetadata } from '../utils/capture';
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

  const [eligibility] = useState<CaptureEligibility>(() => assessCaptureEligibility());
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

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
  };

  useEffect(() => () => {
    stopCamera();
    if (previewUrl) URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  const startCamera = async (currentLocation: LocationMetadata, providedStream?: MediaStream) => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const mediaDevices = navigator.mediaDevices;
      if (!mediaDevices?.getUserMedia) throw new Error('Camera access is unavailable in this browser.');

      // Exact rear-facing request: do not silently fall back to a front camera.
      const mediaStream = providedStream ?? await mediaDevices.getUserMedia({
        video: {
          facingMode: { exact: 'environment' },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
        audio: false,
      });

      // Retain immediately so every failure path can stop the acquired camera stream.
      streamRef.current = mediaStream;
      const track = mediaStream.getVideoTracks()[0];
      if (!track) {
        mediaStream.getTracks().forEach((item) => item.stop());
        throw new Error('No camera track was provided by the browser.');
      }

      const settings = track.getSettings() as MediaTrackSettings & { zoom?: number };
      if (settings.facingMode !== 'environment') {
        mediaStream.getTracks().forEach((item) => item.stop());
        throw new Error('The browser did not confirm a rear-facing camera. This device cannot pass the current capture checks.');
      }

      const label = track.label || '';
      const suspiciousSource = /(virtual|external|usb camera|obs|manycam|droidcam|snap camera|xsplit|iriun|ivcam)/i.test(label);
      if (suspiciousSource) {
        mediaStream.getTracks().forEach((item) => item.stop());
        throw new Error('The selected camera is identified as a virtual camera. Capture is blocked.');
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
      setLocation(currentLocation);
      setStage('camera');
      if (!label) setNotice('Your browser does not expose a camera name. The available camera settings will still be recorded.');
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
    if (!eligibility.allowed) {
      setError(eligibility.reason ?? 'This device or browser is not supported.');
      return;
    }

    setBusy(true);
    setError(null);
    try {
      // Start the camera request directly from this user action (important on Safari).
      // Then request a fresh location. If either step fails, no stream is retained.
      const cameraStream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { exact: 'environment' },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
        audio: false,
      });
      try {
        const currentLocation = await requestCurrentLocation();
        await startCamera(currentLocation, cameraStream);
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
    const video = videoRef.current;
    const canvas = canvasRef.current;
    const track = streamRef.current?.getVideoTracks()[0];
    if (!video || !canvas || !track || !location || video.paused || video.ended || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
      setError('A live camera frame is not available. Please restart the camera.');
      return;
    }

    const targetRatio = getTargetRatio();
    const sourceWidth = video.videoWidth;
    const sourceHeight = video.videoHeight;
    if (!sourceWidth || !sourceHeight) {
      setError('The camera has not produced a valid frame yet.');
      return;
    }

    let drawWidth = sourceWidth;
    let drawHeight = sourceHeight;
    if (sourceWidth / sourceHeight > targetRatio) drawWidth = sourceHeight * targetRatio;
    else drawHeight = sourceWidth / targetRatio;

    canvas.width = Math.round(drawWidth);
    canvas.height = Math.round(drawHeight);
    const context = canvas.getContext('2d');
    if (!context) {
      setError('Image processing is unavailable in this browser.');
      return;
    }

    const sourceX = (sourceWidth - drawWidth) / 2;
    const sourceY = (sourceHeight - drawHeight) / 2;
    context.drawImage(video, sourceX, sourceY, drawWidth, drawHeight, 0, 0, canvas.width, canvas.height);
    setShowFlash(true);
    window.setTimeout(() => setShowFlash(false), 250);

    setBusy(true);
    try {
      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob((value) => value ? resolve(value) : reject(new Error('Could not create the captured image.')), 'image/jpeg', 0.96);
      });
      const captureMetadata = await buildCaptureMetadata(
        blob,
        { width: canvas.width, height: canvas.height },
        track,
        location,
        publicKey ?? ''
      );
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
    await startCamera(location);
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
        <section className="card">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', marginBottom: '0.75rem' }}>
            <ShieldCheck color="var(--primary)" size={28} />
            <h2 style={{ margin: 0 }}>Before you capture</h2>
          </div>
          <p>This experimental browser capture asks for camera and precise location access. The image and capture report are encrypted together for the requester.</p>

          <div className="card" style={{ boxShadow: 'none', background: 'var(--bg)', marginBottom: '1rem' }}>
            <div style={{ display: 'flex', gap: '0.65rem', alignItems: 'center', marginBottom: '0.5rem' }}>
              <Smartphone size={19} />
              <strong>{eligibility.platform} · {eligibility.browser}</strong>
              <span style={{ marginLeft: 'auto', color: eligibility.allowed ? 'var(--success)' : '#dc2626' }}>
                {eligibility.allowed ? <CheckCircle2 size={20} /> : <AlertCircle size={20} />}
              </span>
            </div>
            <p style={{ margin: 0, fontSize: '0.85rem' }}>
              {eligibility.allowed ? 'This device and browser meet the current compatibility checks.' : eligibility.reason}
            </p>
          </div>

          <div style={{ display: 'grid', gap: '0.85rem', marginBottom: '1.25rem' }}>
            <div style={{ display: 'flex', gap: '0.7rem' }}>
              <MapPin color="var(--primary)" size={20} />
              <div><strong>Location access</strong><p style={{ margin: 0, fontSize: '0.85rem' }}>Device location (which may use GPS, Wi-Fi or network signals), reported accuracy and location time will be included. Location is not proof of physical presence.</p></div>
            </div>
            <div style={{ display: 'flex', gap: '0.7rem' }}>
              <Camera color="var(--primary)" size={20} />
              <div><strong>Rear camera access</strong><p style={{ margin: 0, fontSize: '0.85rem' }}>Capture requests the rear-facing camera and blocks identifiable virtual-camera labels where detected.</p></div>
            </div>
            <div style={{ display: 'flex', gap: '0.7rem' }}>
              <Info color="var(--primary)" size={20} />
              <div><strong>Device and browser details</strong><p style={{ margin: 0, fontSize: '0.85rem' }}>Only details exposed by your browser are included. Some device and camera identifiers may be unavailable.</p></div>
            </div>
          </div>

          <div style={{ background: '#fff7ed', color: '#9a3412', border: '1px solid #fed7aa', borderRadius: '12px', padding: '1rem', marginBottom: '1.25rem' }}>
            <strong style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}><ShieldAlert size={18} /> Experimental browser capture</strong>
            <p style={{ color: 'inherit', margin: '0.45rem 0 0', fontSize: '0.85rem' }}>A virtual camera, modified browser, operating-system component or injected video feed may still manipulate camera input. Capture cannot guarantee that a built-in physical camera was used or that the scene is genuine.</p>
          </div>

          <button className="btn btn-primary" onClick={handleConsentAndPermissions} disabled={!eligibility.allowed || busy}>
            {busy ? <><LoaderCircle className="spin" size={18} /> Checking permissions…</> : 'Grant location and camera access'}
          </button>
          <button className="btn btn-outline" style={{ marginTop: '0.65rem' }} onClick={() => navigate('/')}>Cancel</button>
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
                <span style={{ color: "#fff", fontSize: 10, fontWeight: 800, letterSpacing: "0.08em" }}>EXPERIMENTAL</span>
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
                  <span style={{ width: 54, color: '#fff', textAlign: 'center', fontSize: 11 }}>REAR</span>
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
          <p>The image and its metadata report are encrypted together. The file name is unique to this capture.</p>
          <div style={{ background: 'var(--bg)', padding: '1rem', borderRadius: 12, marginBottom: '1rem', overflowWrap: 'anywhere' }}>
            <strong>{createCaptureFilename(metadata)}</strong>
            <p style={{ margin: '0.5rem 0 0', fontSize: '0.85rem' }}>{(encryptedData.length / 1024).toFixed(1)} KB · Capture ID {metadata.captureId}</p>
          </div>
          <div style={{ display: 'flex', gap: '0.75rem' }}>
            <button className="btn btn-primary" onClick={handleShare}><Share2 size={18} /> Share</button>
            <button className="btn btn-outline" onClick={handleDownload}><Download size={18} /> Save file</button>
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

      <canvas ref={canvasRef} style={{ display: 'none' }} />
    </div>
  );
};

export default Capture;
