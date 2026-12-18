import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle, Camera, Download, LoaderCircle,
  ShieldCheck, SwitchCamera, Zap, ZapOff, Focus, Sun, Settings2, X
} from 'lucide-react';
import { buildCaptureMetadata, createCaptureFilename, requestCurrentLocation, assessCaptureEligibility, verifyOfficialAndroidChrome, createRequestConfirmationId, isKnownVirtualCameraLabel, LocationAccuracyError, type CaptureMetadata, type LocationMetadata } from '../utils/capture';
import { encryptCaptureDraft, assembleCapturePackage, verifyServerReceipt, type ServerReceipt } from '../utils/crypto';

type AspectRatio = 'Sensor' | '1:1' | '4:3' | '16:9' | '9:16';
type Stage = 'eligibility' | 'camera' | 'preview' | 'locked';
interface ChallengeData {
  challengeToken: string;
  challengeId: string;
  nonce: string;
  requestId: string;
  issuedAt: number;
  expiresAt: number;
  probeType: 'exposure' | 'zoom';
}
interface PixelEvidence {
  frameVariance: number;
  burstPassed: boolean;
  probeType: 'exposure' | 'zoom';
  probeResponded: boolean;
}
const toBase64Url = (bytes: Uint8Array): string =>
  btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join('')).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
const getGrayFrame = (video: HTMLVideoElement, canvas: HTMLCanvasElement): Uint8Array => {
  canvas.width = 32;
  canvas.height = 32;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
    throw new Error('The live camera did not provide a readable frame.');
  }
  context.drawImage(video, 0, 0, 32, 32);
  const rgba = context.getImageData(0, 0, 32, 32).data;
  const gray = new Uint8Array(32 * 32);
  for (let index = 0; index < gray.length; index++) {
    gray[index] = Math.round(rgba[index * 4] * 0.299 + rgba[index * 4 + 1] * 0.587 + rgba[index * 4 + 2] * 0.114);
  }
  return gray;
};
const meanPixelDifference = (a: Uint8Array, b: Uint8Array): number => {
  if (a.length !== b.length || !a.length) return 0;
  let difference = 0;
  for (let index = 0; index < a.length; index++) difference += Math.abs(a[index] - b[index]);
  return difference / a.length;
};
const waitForFrame = (milliseconds: number) => new Promise<void>((resolve) => window.setTimeout(resolve, milliseconds));

interface ApiErrorBody { error?: unknown }
interface DeviceDiagnosticItem {
  id: string; label: string; status: 'pass' | 'fail' | 'warn'; observed: string; detail: string; fix: string;
}
interface ServerDeviceCheck {
  compatible: boolean; status: 'compatible' | 'incompatible'; platform: string; browser: string;
  browserVersion: string | null; serverCheckedAt: string; summary: string; checks: DeviceDiagnosticItem[];
}
function readableApiError(value: unknown): string {
  if (typeof value === 'string' && value.trim()) return value;
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    for (const key of ['message', 'error', 'detail', 'reason', 'description']) {
      const nested = record[key];
      if (typeof nested === 'string' && nested.trim()) return nested;
    }
    try { return JSON.stringify(value); } catch { return 'The server returned an unreadable error object.'; }
  }
  return value == null ? '' : String(value);
}
async function readApiResponse<T extends ApiErrorBody>(response: Response): Promise<T> {
  const raw = await response.text();
  let parsed: T;
  try { parsed = (raw ? JSON.parse(raw) : {}) as T; }
  catch {
    const detail = raw.replace(/<[^>]*>/g, ' ').replace(/\\s+/g, ' ').trim().slice(0, 180);
    throw new Error(`Capture server returned a non-JSON response (HTTP ${response.status})${detail ? `: ${detail}` : ''}. The API function may be unavailable; share this HTTP status with the site owner.`);
  }
  if (!response.ok) throw new Error(readableApiError(parsed.error) || `Capture server request failed (HTTP ${response.status}).`);
  return parsed;
}
interface UserAgentDataForCheck {
  brands?: ReadonlyArray<{ brand: string; version: string }>;
  platform?: string;
  getHighEntropyValues?: (hints: string[]) => Promise<Record<string, unknown>>;
}
async function checkServerAndroidEnvironment(): Promise<ServerDeviceCheck> {
  const nav = navigator as Navigator & { userAgentData?: UserAgentDataForCheck };
  let fullVersionList: unknown[] = [];
  try {
    if (nav.userAgentData?.getHighEntropyValues) {
      const hints = await nav.userAgentData.getHighEntropyValues(['fullVersionList']);
      if (Array.isArray(hints.fullVersionList)) fullVersionList = hints.fullVersionList;
    }
  } catch { /* Optional high-entropy hints are diagnostic only. */ }
  const response = await fetch('/api/device-check', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ clientHints: {
      platform: nav.userAgentData?.platform ?? null,
      brands: nav.userAgentData?.brands ?? [],
      fullVersionList,
    } }),
    cache: 'no-store',
  });
  return readApiResponse<ServerDeviceCheck & ApiErrorBody>(response);
}

const Capture: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const publicKey = searchParams.get('k');

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const challengeRef = useRef<ChallengeData | null>(null);
  const pageOpenedAtRef = useRef(new Date().toISOString());
  const pageOpenedMonotonicRef = useRef<number | null>(null);
  const cameraReadyAtRef = useRef<number | null>(null);
  const cameraPermissionDurationMsRef = useRef(0);
  const locationPermissionDurationMsRef = useRef(0);
  const permissionAttemptsRef = useRef(0);
  const captureAttemptsRef = useRef(0);
  const retakeCountRef = useRef(0);
  const cameraSwitchCountRef = useRef(0);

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
  const [permissionProgress, setPermissionProgress] = useState('');
  const [preciseLocationAccuracy, setPreciseLocationAccuracy] = useState<number | null>(null);
  const [showCameraSettings, setShowCameraSettings] = useState(false);
  const [exposureRange, setExposureRange] = useState<{ min: number; max: number; step: number } | null>(null);
  const [exposureCompensation, setExposureCompensation] = useState(0);
  const [focusModes, setFocusModes] = useState<string[]>([]);
  const [focusMode, setFocusMode] = useState('continuous');
  const [mirrorSelfie, setMirrorSelfie] = useState(true);
  const [environmentDetails, setEnvironmentDetails] = useState<{ chromeVersion: string | null; platformVersion: string | null; model: string | null }>({ chromeVersion: null, platformVersion: null, model: null });
  const [serverDeviceCheck, setServerDeviceCheck] = useState<{ status: 'checking' | 'passed' | 'failed'; message: string; checks: DeviceDiagnosticItem[] }>({ status: 'checking', message: 'Checking Android and Chrome with the server…', checks: [] });

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
  };

  useEffect(() => {
    pageOpenedMonotonicRef.current = performance.now();
  }, []);
  useEffect(() => {
    let cancelled = false;
    if (!publicKey) { setServerDeviceCheck({ status: 'failed', message: 'This request link is missing its public key.', checks: [] }); return; }
    setServerDeviceCheck({ status: 'checking', message: 'Checking Android and Chrome with the server…', checks: [] });
    void checkServerAndroidEnvironment().then((result) => {
      if (cancelled) return;
      setServerDeviceCheck({ status: result.compatible ? 'passed' : 'failed', message: result.summary, checks: result.checks });
    }).catch((checkError: unknown) => {
      if (cancelled) return;
      setServerDeviceCheck({ status: 'failed', message: checkError instanceof Error ? checkError.message : readableApiError(checkError) || 'The server-side Android check failed.', checks: [] });
    });
    return () => { cancelled = true; };
  }, [publicKey]);
  useEffect(() => () => stopCamera(), []);
  useEffect(() => {
    if (!previewUrl) return;
    return () => URL.revokeObjectURL(previewUrl);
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

      const settings = track.getSettings() as MediaTrackSettings & {
        zoom?: number;
        exposureCompensation?: number;
        focusMode?: string;
      };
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
        exposureCompensation?: { min: number; max: number; step?: number };
        focusMode?: string[];
      };
      setHasTorch(Boolean(capabilities.torch));
      setTorchOn(false);
      setZoomRange(capabilities.zoom ? { min: capabilities.zoom.min, max: capabilities.zoom.max } : null);
      setZoom(settings.zoom ?? capabilities.zoom?.min ?? 1);
      setExposureRange(capabilities.exposureCompensation
        ? { min: capabilities.exposureCompensation.min, max: capabilities.exposureCompensation.max, step: capabilities.exposureCompensation.step || 0.1 }
        : null);
      setExposureCompensation(settings.exposureCompensation ?? 0);
      setFocusModes(Array.from(capabilities.focusMode ?? []));
      setFocusMode(settings.focusMode ?? (capabilities.focusMode?.[0] ?? 'continuous'));
      setCameraFacing(settings.facingMode === 'user' || settings.facingMode === 'environment'
        ? settings.facingMode
        : requestedFacing);
      setLocation(currentLocation);
      cameraReadyAtRef.current = performance.now();
      setStage('camera');

    } catch (err) {
      stopCamera();
      setError(err instanceof Error ? err.message : 'Unable to start the camera.');
    } finally {
      setBusy(false);
    }
  };

  const requestCameraStream = (facing: 'environment' | 'user'): Promise<MediaStream> =>
    new Promise((resolve, reject) => {
      let completed = false;
      const timeout = window.setTimeout(() => {
        completed = true;
        reject(new Error('Camera permission is still pending. Check the camera prompt, then try again.'));
      }, 30000);
      navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: facing },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
        audio: false,
      }).then((stream) => {
        if (completed) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        completed = true;
        window.clearTimeout(timeout);
        resolve(stream);
      }).catch((permissionError: unknown) => {
        if (completed) return;
        completed = true;
        window.clearTimeout(timeout);
        reject(permissionError);
      });
    });

  const fetchChallenge = async (): Promise<ChallengeData> => {
    if (!publicKey) throw new Error('The photo request link does not contain a public key.');
    const requestId = await createRequestConfirmationId(publicKey);
    const response = await fetch('/api/challenge', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ requestId }),
      cache: 'no-store',
    });
    const result = await readApiResponse<Partial<ChallengeData> & ApiErrorBody>(response);
    if (!result.challengeToken || !result.challengeId || !result.nonce || !result.expiresAt ||
        result.requestId !== requestId || (result.probeType !== 'exposure' && result.probeType !== 'zoom')) {
      throw new Error('The capture server returned an invalid or incomplete security challenge.');
    }
    const challenge = result as ChallengeData;
    challengeRef.current = challenge;
    return challenge;
  };

  const verifyPixelBurstAndProbe = async (track: MediaStreamTrack, probeType: 'exposure' | 'zoom'): Promise<PixelEvidence> => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) throw new Error('Camera pixel verification is unavailable.');
    const frames: Uint8Array[] = [];
    for (let index = 0; index < 4; index++) {
      if (document.visibilityState !== 'visible' || track.readyState !== 'live' || !track.enabled || track.muted) {
        throw new Error('The live camera stopped during the four-frame security check.');
      }
      frames.push(getGrayFrame(video, canvas));
      if (index < 3) await waitForFrame(400);
    }
    const frameDeltas = frames.slice(1).map((frame, index) => meanPixelDifference(frames[index], frame));
    const frameVariance = frameDeltas.reduce((sum, value) => sum + value, 0) / frameDeltas.length;
    if (!Number.isFinite(frameVariance) || frameVariance < 0.5) {
      throw new Error('The four-frame camera burst was static or identical. Point the phone at a live scene and retake the photo.');
    }

    const baseline = getGrayFrame(video, canvas);
    const settings = track.getSettings() as MediaTrackSettings & { exposureCompensation?: number; zoom?: number };
    const capabilities = track.getCapabilities() as MediaTrackCapabilities & {
      exposureCompensation?: { min: number; max: number; step?: number };
      zoom?: { min: number; max: number };
    };
    let change: MediaTrackConstraintSet;
    let restore: MediaTrackConstraintSet;
    if (probeType === 'exposure') {
      const range = capabilities.exposureCompensation;
      if (!range || range.max <= range.min) throw new Error('This camera cannot perform the server-selected exposure hardware probe. Use another supported Android phone.');
      const current = settings.exposureCompensation ?? 0;
      const step = Math.max(range.step ?? 0.5, 0.5);
      const target = current + step <= range.max ? current + step : current - step;
      if (target < range.min || target > range.max || target === current) throw new Error('The camera exposure probe has no usable adjustment range.');
      change = { exposureCompensation: target } as MediaTrackConstraintSet;
      restore = { exposureCompensation: current } as MediaTrackConstraintSet;
    } else {
      const range = capabilities.zoom;
      if (!range || range.max <= range.min) throw new Error('This camera cannot perform the server-selected zoom hardware probe. Use another supported Android phone.');
      const current = settings.zoom ?? range.min;
      const step = Math.max((range.max - range.min) * 0.1, 0.1);
      const target = current + step <= range.max ? current + step : current - step;
      if (target < range.min || target > range.max || target === current) throw new Error('The camera zoom probe has no usable adjustment range.');
      change = { zoom: target } as MediaTrackConstraintSet;
      restore = { zoom: current } as MediaTrackConstraintSet;
    }

    let probeResponded: boolean;
    let restoreFailed = false;
    try {
      await track.applyConstraints({ advanced: [change] });
      await waitForFrame(450);
      const changedFrame = getGrayFrame(video, canvas);
      probeResponded = meanPixelDifference(baseline, changedFrame) >= 0.5;
    } catch {
      throw new Error('The phone camera did not accept the server-selected pixel probe. Hardware capture checks cannot be completed.');
    } finally {
      try { await track.applyConstraints({ advanced: [restore] }); } catch { restoreFailed = true; }
    }
    if (restoreFailed) throw new Error('The camera could not restore its settings after the hardware probe. Restart the camera and try again.');
    if (!probeResponded) throw new Error('The camera pixels did not respond to the server-selected hardware probe. Capture is blocked.');
    return { frameVariance, burstPassed: true, probeType, probeResponded };
  };

  const handleConsentAndPermissions = async () => {
    if (!publicKey) {
      setError('This photo link is incomplete. Ask the requester to send a new link.');
      return;
    }
    const currentEligibility = assessCaptureEligibility();
    if (!currentEligibility.allowed) {
      setError(currentEligibility.reason ?? 'This phone or browser is not supported.');
      return;
    }

    setBusy(true);
    setError(null);
    setPermissionProgress('Checking official Android Chrome and hardware readiness…');
    setPreciseLocationAccuracy(null);
    permissionAttemptsRef.current += 1;
    let cameraStream: MediaStream | null = null;
    try {
      const environment = await verifyOfficialAndroidChrome();
      setEnvironmentDetails({
        chromeVersion: environment.chromeVersion,
        platformVersion: environment.platformVersion,
        model: environment.model,
      });
      if (!environment.allowed) throw new Error(environment.reason);
      setPermissionProgress('Verifying Android with the server before requesting permissions…');
      const serverResult = await checkServerAndroidEnvironment();
      setServerDeviceCheck({ status: serverResult.compatible ? 'passed' : 'failed', message: serverResult.summary, checks: serverResult.checks });
      if (!serverResult.compatible) throw new Error(serverResult.summary);
      setPermissionProgress('Waiting for camera permission…');
      const cameraStarted = performance.now();
      try {
        cameraStream = await requestCameraStream('environment');
      } finally {
        cameraPermissionDurationMsRef.current += performance.now() - cameraStarted;
      }

      setPermissionProgress('Checking precise location…');
      const locationStarted = performance.now();
      let currentLocation: LocationMetadata;
      try {
        currentLocation = await requestCurrentLocation((accuracy) => {
          setPreciseLocationAccuracy(accuracy);
          setPermissionProgress(`Waiting for precise GPS… ±${Math.round(accuracy)} m`);
        });
      } finally {
        locationPermissionDurationMsRef.current += performance.now() - locationStarted;
      }
      setPreciseLocationAccuracy(currentLocation.accuracyMeters);
      setPermissionProgress('Requesting a signed security challenge…');
      await fetchChallenge();
      setPermissionProgress('Starting camera…');
      await startCamera(currentLocation, cameraStream, 'environment');
      cameraStream = null;
      setPermissionProgress('');
    } catch (err) {
      cameraStream?.getTracks().forEach((track) => track.stop());
      setPermissionProgress('');
      if (err instanceof LocationAccuracyError) {
        setPreciseLocationAccuracy(err.accuracyMeters);
      }
      setError(err instanceof Error ? err.message : 'Could not prepare the camera and location. Please try again.');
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
    captureAttemptsRef.current += 1;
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
      const challenge = challengeRef.current;
      if (!challenge || challenge.expiresAt <= Date.now()) {
        throw new Error('The 120-second security challenge expired. Return to the start and prepare capture again.');
      }
      const evidence = await verifyPixelBurstAndProbe(track, challenge.probeType);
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
      context.setTransform(1, 0, 0, 1, 0, 0);
      if (cameraFacing === 'user' && mirrorSelfie) {
        context.translate(canvas.width, 0);
        context.scale(-1, 1);
      }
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
        cameraFrameAdvanced,
        {
          pageOpenedAt: pageOpenedAtRef.current,
          pageToCaptureMs: Math.round(performance.now() - (pageOpenedMonotonicRef.current ?? performance.now())),
          cameraReadyToCaptureMs: cameraReadyAtRef.current === null
            ? null
            : Math.round(performance.now() - cameraReadyAtRef.current),
          cameraPermissionDurationMs: Math.round(cameraPermissionDurationMsRef.current),
          locationPermissionDurationMs: Math.round(locationPermissionDurationMsRef.current),
          permissionAttempts: permissionAttemptsRef.current,
          captureAttempts: captureAttemptsRef.current,
          retakeCount: retakeCountRef.current,
          cameraSwitchCount: cameraSwitchCountRef.current,
        },
        evidence
      );
      const checks = captureMetadata.integrityChecks;
      if (!checks || !checks.browserIdentityMatched || !checks.mobilePlatform ||
          checks.webdriverDetected || !checks.cameraStreamLive || !checks.cameraFrameAdvanced ||
          checks.cameraLabelFlagged || !checks.pageVisible || !checks.locationFresh || !checks.locationValid ||
          !checks.pixelBurstPassed || !checks.pixelProbeResponded) {
        throw new Error('One or more capture checks did not pass. Reopen the link in official Android Google Chrome 130+ and try again.');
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
    if (!location || busy) return;
    retakeCountRef.current += 1;
    setCapturedBlob(null);
    setMetadata(null);
    setEncryptedData(null);
    setPreviewUrl(null);
    setBusy(true);
    setError(null);
    try {
      await fetchChallenge();
      await startCamera(location, undefined, cameraFacing);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'A fresh capture challenge could not be obtained.');
      setBusy(false);
    }
  };

  const handleSwitchCamera = async () => {
    if (!location || busy) return;
    const nextFacing = cameraFacing === 'environment' ? 'user' : 'environment';
    cameraSwitchCountRef.current += 1;
    await startCamera(location, undefined, nextFacing);
  };

  const handleLock = async () => {
    if (!capturedBlob || !metadata || !publicKey) return;
    setBusy(true);
    setError(null);
    try {
      const challenge = challengeRef.current;
      if (!challenge || challenge.expiresAt <= Date.now()) {
        throw new Error('The 120-second security challenge expired before signing. Retake the photo to obtain a fresh challenge.');
      }
      if (metadata.location.accuracyMeters > 100) throw new Error('Precise GPS accuracy must be 100 metres or better.');
      const draft = await encryptCaptureDraft(capturedBlob, metadata, publicKey);
      const challengeBytes = new Uint8Array(await crypto.subtle.digest(
        'SHA-256',
        new TextEncoder().encode(draft.ciphertextSha256 + challenge.nonce + challenge.requestId)
      ));
      if (!navigator.credentials?.create) throw new Error('This Android Chrome version does not support WebAuthn platform attestation.');
      const credential = await navigator.credentials.create({
        publicKey: {
          challenge: challengeBytes.buffer as ArrayBuffer,
          rp: { id: 'capture.neubofy.in', name: 'Capture by Neubofy' },
          user: {
            id: crypto.getRandomValues(new Uint8Array(32)).buffer as ArrayBuffer,
            name: 'capture-' + challenge.requestId + '@capture.neubofy.in',
            displayName: 'Capture device verification',
          },
          pubKeyCredParams: [
            { type: 'public-key', alg: -7 },
            { type: 'public-key', alg: -257 },
          ],
          timeout: Math.max(1, challenge.expiresAt - Date.now()),
          attestation: 'direct',
          attestationFormats: ['android-key'],
          authenticatorSelection: {
            authenticatorAttachment: 'platform',
            residentKey: 'discouraged',
            userVerification: 'required',
          },
        } as PublicKeyCredentialCreationOptions,
      });
      if (!(credential instanceof PublicKeyCredential) || !(credential.response instanceof AuthenticatorAttestationResponse)) {
        throw new Error('Android Chrome did not return a platform Android Key Attestation. This device cannot complete hardware verification.');
      }
      const response = credential.response;
      const receiptResponse = await fetch('/api/sign-receipt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        cache: 'no-store',
        body: JSON.stringify({
          requestId: challenge.requestId,
          ciphertextSha256: draft.ciphertextSha256,
          challengeToken: challenge.challengeToken,
          attestationObject: toBase64Url(new Uint8Array(response.attestationObject)),
          clientDataJSON: toBase64Url(new Uint8Array(response.clientDataJSON)),
          location: {
            latitude: metadata.location.latitude,
            longitude: metadata.location.longitude,
            accuracyMeters: metadata.location.accuracyMeters,
          },
        }),
      });
      const result = await readApiResponse<{ serverReceipt?: ServerReceipt } & ApiErrorBody>(receiptResponse);
      if (!result.serverReceipt) throw new Error('The server response did not contain a hardware-verified receipt.');
      if (!(await verifyServerReceipt(result.serverReceipt, draft.ciphertextSha256))) {
        throw new Error('The server receipt signature could not be verified locally. Do not send this file.');
      }
      const packaged = assembleCapturePackage(draft, result.serverReceipt);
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

  const handleExposure = async (value: number) => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track || !exposureRange) return;
    try {
      await track.applyConstraints({ advanced: [{ exposureCompensation: value } as MediaTrackConstraintSet] });
      setExposureCompensation(value);
    } catch {
      setNotice('Exposure adjustment is not available on this camera.');
    }
  };

  const handleFocusMode = async (value: string) => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track || !focusModes.includes(value)) return;
    try {
      await track.applyConstraints({ advanced: [{ focusMode: value } as MediaTrackConstraintSet] });
      setFocusMode(value);
    } catch {
      setNotice('Focus mode is not available on this camera.');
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
          transform: cameraFacing === 'user' && mirrorSelfie ? 'scaleX(-1)' : 'none',
          display: stage === 'camera' ? 'block' : 'none'
        }}
      />

      {stage === 'eligibility' && (
        <section className="card capture-eligibility-card">
          <div className={`capture-server-device-check is-${serverDeviceCheck.status}`} role="status" aria-live="polite">
            <span>SERVER-SIDE DEVICE CHECK</span>
            <strong>{serverDeviceCheck.status === 'checking' ? 'Checking device…' : serverDeviceCheck.status === 'passed' ? 'Android browser check passed' : 'Android browser check failed'}</strong>
            <small>{serverDeviceCheck.message}</small>
            <small>Browser Client Hints identify the browser environment; they do not prove hardware integrity. Android Key Attestation, locked bootloader and Verified Boot are checked separately during final signing.</small>
          </div>
          {serverDeviceCheck.checks.length > 0 && (
            <div className="capture-device-check-list" aria-label="Detailed device check results">
              {serverDeviceCheck.checks.map((check) => (
                <article key={check.id} className={`capture-device-check-item is-${check.status}`}>
                  <div className="capture-device-check-heading"><strong>{check.label}</strong><span>{check.status === 'pass' ? 'PASS' : check.status === 'fail' ? 'FAILED' : 'INFO'}</span></div>
                  <small className="capture-device-check-observed">Observed: {check.observed}</small>
                  <p>{check.detail}</p>
                  <small className="capture-device-check-fix">What to do: {check.fix}</small>
                </article>
              ))}
            </div>
          )}
          {!eligibility.allowed ? (
            <div className="capture-unsupported">
              <span className="capture-eligibility-icon"><Camera size={23} aria-hidden="true" /></span>
              <h2>Device or browser not compatible</h2>
              <p>Capture accepts only an unrooted Android phone with a locked bootloader, verified stock firmware and the latest official Google Chrome 130 or newer. iPhone/iPad, desktop operating systems, emulators and other browsers are not supported.</p>
              <p className="capture-unsupported-reason"><strong>Detected issue:</strong> {eligibility.reason || 'This browser or device does not meet the required Android security checks.'}</p>
              <div className="capture-support-requirements">
              <strong>Required security checks</strong>
              <ul>
                <li>Official Google Chrome 130+ with Android Client Hints</li>
                <li>Android device with a locked bootloader and Verified Boot state</li>
                <li>Hardware-backed Android Key Attestation (TEE or StrongBox)</li>
                <li>Native live camera, responsive exposure/zoom probe and precise GPS within 100 metres</li>
              </ul>
              <p>Root status cannot be reliably read by a web page. The server verifies Google hardware attestation, including the locked-bootloader and Verified Boot claims; this cannot guarantee that every runtime exploit or compromise is absent.</p>
            </div>
            {environmentDetails.chromeVersion && <p>Detected Chrome {environmentDetails.chromeVersion} · Android {environmentDetails.platformVersion || 'version unavailable'} · {environmentDetails.model || 'model unavailable'}</p>}
            {error && <p className="capture-unsupported-reason" role="alert"><strong>Latest check:</strong> {error}</p>}
            </div>
          ) : (
            <>
              <span className="capture-eligibility-kicker">PHOTO REQUEST</span>
              <h2>Ready to take your photo?</h2>
              <p className="capture-consent-copy">
                Use your Android phone camera to take the requested photo. The photo is encrypted locally; a server receipt is issued only after hardware attestation and location checks pass.
              </p>
              <div className="capture-steps" aria-label="Capture steps">
                <div className="capture-step"><b>01</b><span><strong>Allow camera</strong><small>Open the live camera preview.</small></span></div>
                <div className="capture-step"><b>02</b><span><strong>Allow precise location</strong><small>Choose Precise, not Approximate. Accuracy must be within 100 metres.</small></span></div>
                <div className="capture-step"><b>03</b><span><strong>Take and review</strong><small>Switch lenses, adjust available camera controls, then review.</small></span></div>
                <div className="capture-step"><b>04</b><span><strong>Encrypt and send</strong><small>Save the encrypted .capture file and send it to the requester.</small></span></div>
              </div>
              {preciseLocationAccuracy !== null && (
                <p className="capture-location-status">Precise location ready · ±{Math.round(preciseLocationAccuracy)} m</p>
              )}
              {permissionProgress && <p className="capture-permission-progress"><LoaderCircle className="spin" size={16} /> {permissionProgress}</p>}
              <button className="btn btn-primary capture-permission-button" onClick={handleConsentAndPermissions} disabled={busy}>
                {busy ? <><LoaderCircle className="spin" size={18} /> {permissionProgress || 'Checking access…'}</> : 'Allow camera & precise location'}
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
                <button className="camera-utility-button" onClick={() => { stopCamera(); navigate('/'); }} aria-label="Exit capture">×</button>
                <span className="camera-live-label"><span /> LIVE CAMERA</span>
                <button className="camera-utility-button camera-settings-trigger" onClick={() => setShowCameraSettings(true)} aria-label="Camera settings">
                  <Settings2 size={19} /><span>Settings</span>
                </button>
              </div>
              {notice && <div className="camera-notice">{notice}</div>}
              {showCameraSettings && (
                <div className="camera-settings-backdrop" role="presentation" onClick={() => setShowCameraSettings(false)}>
                  <section className="camera-settings-panel" role="dialog" aria-modal="true" aria-labelledby="camera-settings-title" onClick={(event) => event.stopPropagation()}>
                    <div className="camera-settings-heading">
                      <div><span>CAMERA OPTIONS</span><h3 id="camera-settings-title">Adjust your view</h3></div>
                      <button className="camera-settings-close" onClick={() => setShowCameraSettings(false)} aria-label="Close camera settings"><X size={19} /></button>
                    </div>
                    {cameraFacing === 'user' && (
                      <div className="camera-setting-group camera-mirror-setting">
                        <label htmlFor="camera-mirror-selfie"><span>Mirror selfie</span><strong>{mirrorSelfie ? 'On' : 'Off'}</strong></label>
                        <label className="camera-mirror-toggle" htmlFor="camera-mirror-selfie">
                          <input id="camera-mirror-selfie" type="checkbox" checked={mirrorSelfie} onChange={(event) => setMirrorSelfie(event.target.checked)} />
                          <span>Save selfies as they appear in the mirror</span>
                        </label>
                      </div>
                    )}
                    <div className="camera-setting-group">
                      <label>Photo framing</label>
                      <div className="ratio-selector camera-ratio-selector">
                        {(['Sensor', '1:1', '4:3', isPortrait ? '9:16' : '16:9'] as AspectRatio[]).map((value) => (
                          <button key={value} className={`ratio-option ${ratio === value ? 'active' : ''}`} onClick={() => setRatio(value)}>{value}</button>
                        ))}
                      </div>
                    </div>
                    {zoomRange && zoomRange.max > zoomRange.min && (
                      <div className="camera-setting-group">
                        <label htmlFor="camera-zoom"><span><Focus size={15} /> Zoom</span><strong>{zoom.toFixed(1)}×</strong></label>
                        <input id="camera-zoom" aria-label="Camera zoom" type="range" min={zoomRange.min} max={zoomRange.max} step="0.1" value={zoom} onChange={(event) => void handleZoom(Number(event.target.value))} />
                      </div>
                    )}
                    {exposureRange && exposureRange.max > exposureRange.min && (
                      <div className="camera-setting-group">
                        <label htmlFor="camera-exposure"><span><Sun size={15} /> Exposure</span><strong>{exposureCompensation.toFixed(1)}</strong></label>
                        <input id="camera-exposure" aria-label="Exposure compensation" type="range" min={exposureRange.min} max={exposureRange.max} step={exposureRange.step} value={exposureCompensation} onChange={(event) => void handleExposure(Number(event.target.value))} />
                      </div>
                    )}
                    {focusModes.length > 1 && (
                      <div className="camera-setting-group">
                        <label htmlFor="camera-focus">Focus mode</label>
                        <select id="camera-focus" value={focusMode} onChange={(event) => void handleFocusMode(event.target.value)}>
                          {focusModes.map((mode) => <option key={mode} value={mode}>{mode}</option>)}
                        </select>
                      </div>
                    )}
                    {!zoomRange && !exposureRange && focusModes.length <= 1 && (
                      <p className="camera-settings-empty">This camera does not expose additional manual controls. You can still switch lenses and take a photo.</p>
                    )}
                    <button className="btn btn-primary camera-settings-done" onClick={() => setShowCameraSettings(false)}>Done</button>
                  </section>
                </div>
              )}
              <div className="camera-bottom-bar">
                <div className="camera-capture-controls">
                  {hasTorch ? (
                    <button className={`camera-feature-btn ${torchOn ? 'is-active' : ''}`} type="button" onClick={() => void handleTorch()} aria-label={torchOn ? 'Turn torch off' : 'Turn torch on'}>
                      {torchOn ? <Zap size={20} /> : <ZapOff size={20} />}
                      <span>{torchOn ? 'Torch on' : 'Torch'}</span>
                    </button>
                  ) : <span className="camera-control-placeholder" />}
                  <button className="shutter-btn" onClick={() => void captureFrame()} disabled={busy} aria-label="Take photo">
                    {busy ? <LoaderCircle className="spin" /> : <span className="shutter-inner" />}
                  </button>
                  <button className="camera-switch-btn" type="button" onClick={() => void handleSwitchCamera()} disabled={busy}
                    aria-label={cameraFacing === 'environment' ? 'Switch to front camera' : 'Switch to rear camera'}
                    title={cameraFacing === 'environment' ? 'Switch to front camera' : 'Switch to rear camera'}>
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
          <span className="capture-eligibility-kicker">PHOTO CAPTURED</span>
          <h2>Review your photo</h2>
          <p>Check your photo and capture details before creating the encrypted file.</p>
          <img src={previewUrl} alt="Captured preview" style={{ display: 'block', width: '100%', borderRadius: 12, marginBottom: '1rem' }} />
          <div style={{ background: 'var(--bg)', padding: '1rem', borderRadius: 12, marginBottom: '1rem' }}>
            <strong>{displayTime}</strong>
            <p style={{ margin: '0.35rem 0', fontSize: '0.85rem' }}>{metadata.camera.label || 'Camera name unavailable'} · {metadata.image.width} × {metadata.image.height}</p>
            <p style={{ margin: 0, fontSize: '0.85rem' }}>Location accuracy: ±{Math.round(metadata.location.accuracyMeters)} m</p>
          </div>
          {metadata.integrityChecks && (
            <div className="capture-check-summary" role="status">
              <strong>Capture checks complete</strong>
              <span>{[
                metadata.integrityChecks.browserIdentityMatched,
                metadata.integrityChecks.mobilePlatform,
                metadata.integrityChecks.cameraStreamLive,
                metadata.integrityChecks.cameraFrameAdvanced,
                metadata.integrityChecks.pixelBurstPassed,
                metadata.integrityChecks.pixelProbeResponded,
                metadata.integrityChecks.pageVisible,
                metadata.integrityChecks.locationFresh,
                metadata.integrityChecks.locationValid,
                !metadata.integrityChecks.webdriverDetected,
                !metadata.integrityChecks.cameraLabelFlagged,
              ].filter(Boolean).length} of 11 checks passed</span>
              {metadata.integrityChecks.automationSignals.length > 0 && (
                <small>Unusual browser markers: {metadata.integrityChecks.automationSignals.join(', ')}</small>
              )}
              <small>Browser-reported camera and location checks are encrypted with the photo; the signed server receipt separately binds the ciphertext hash to Android hardware attestation.</small>
            </div>
          )}
          <p className="capture-pixel-evidence">Pixel burst passed · Mean frame variance {metadata.pixelEvidence.frameVariance.toFixed(2)} · {metadata.pixelEvidence.probeType} probe {metadata.pixelEvidence.probeResponded ? 'responded' : 'did not respond'}</p>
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
          <span className="capture-eligibility-kicker">READY TO SEND</span>
          <h2>Encrypted file is ready</h2>
          <p>Your encrypted package is ready. Save the file and send it to the person who requested the photo.</p>
          <div className="capture-package-summary">
            <div className="capture-package-status"><ShieldCheck size={19} /><span>Encrypted on this device</span><strong>Ready</strong></div>
            <div className="capture-package-grid">
              <div><span>PHOTO</span><strong>{metadata.image.width} × {metadata.image.height}</strong></div>
              <div><span>PHOTO SIZE</span><strong>{(metadata.image.sizeBytes / 1024).toFixed(1)} KB</strong></div>
              <div><span>CAPTURED</span><strong>{new Date(metadata.capturedAt).toLocaleString()}</strong></div>
              <div><span>LOCATION ACCURACY</span><strong>±{Math.round(metadata.location.accuracyMeters)} m</strong></div>
              <div><span>VERIFICATION</span><strong>{metadata.integrityChecks ? [metadata.integrityChecks.browserIdentityMatched, metadata.integrityChecks.mobilePlatform, metadata.integrityChecks.cameraStreamLive, metadata.integrityChecks.cameraFrameAdvanced, metadata.integrityChecks.pixelBurstPassed, metadata.integrityChecks.pixelProbeResponded, metadata.integrityChecks.pageVisible, metadata.integrityChecks.locationFresh, metadata.integrityChecks.locationValid, !metadata.integrityChecks.webdriverDetected, !metadata.integrityChecks.cameraLabelFlagged].filter(Boolean).length + ' of 11 checks passed' : 'Capture report included'}</strong></div>
              <div><span>PIXEL PROBE</span><strong>{metadata.pixelEvidence.probeType} · responded</strong></div>
              <div><span>PACKAGE</span><strong>{(encryptedData.length / 1024).toFixed(1)} KB · CAPTURE3</strong></div>
            </div>
            <p className="capture-package-note">The image bytes never leave this device in plaintext. The server receives only a ciphertext hash, attestation and GPS for signing the receipt; the signed receipt and encrypted report are packaged together.</p>
          </div>
          <div className="capture-file-ready">
            <strong>{createCaptureFilename(metadata)}</strong>
            <span>{(encryptedData.length / 1024).toFixed(1)} KB encrypted</span>
          </div>
          <div className="capture-final-actions">
            <button className="btn btn-primary" onClick={handleDownload}><Download size={18} /> Save encrypted file</button>
          </div>
        </section>
      )}

      {error && (
        <div className="card" role="alert" style={{ border: '1px solid #fecaca', color: '#991b1b', background: '#fef2f2' }}>
          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', fontWeight: 700 }}><AlertCircle size={19} /> Capture unavailable</div>
          <p style={{ color: 'inherit', margin: '0.5rem 0 0' }}>{error}</p>
          {stage === 'eligibility' && preciseLocationAccuracy !== null && preciseLocationAccuracy > 100 && (
            <p className="capture-precision-help">Approximate location is not accepted. Turn on <strong>Precise location</strong> for Google Chrome in your Android settings, then retry. Move outdoors or near a window if GPS accuracy remains low.</p>
          )}
          {stage === 'eligibility' && (
            <button className="btn btn-outline" style={{ marginTop: '0.75rem' }} onClick={() => void handleConsentAndPermissions()} disabled={busy}>
              {preciseLocationAccuracy !== null ? 'Try precise location again' : 'Try permissions again'}
            </button>
          )}
          {stage === 'camera' && <button className="btn btn-outline" style={{ marginTop: '0.75rem' }} onClick={() => { stopCamera(); setStage('eligibility'); }}>Back to checks</button>}
        </div>
      )}

      {stage !== 'camera' && (
        <footer className="capture-privacy-footer">
          <p>
            <a href="https://github.com/pawanwashudev-official/capture" target="_blank" rel="noopener noreferrer">Open source · Inspect the code</a>.
            Photo bytes are encrypted on this device and are never uploaded. The receipt API receives a ciphertext hash, WebAuthn attestation and GPS data, but not the photo or its ciphertext.
          </p>
          <p>Only locked, Verified Boot Android phones with official Chrome and hardware-backed attestation can complete capture.</p>
        </footer>
      )}

      <canvas ref={canvasRef} style={{ display: 'none' }} />
    </div>
  );
};

export default Capture;
