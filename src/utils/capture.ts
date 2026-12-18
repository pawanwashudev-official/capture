export interface LocationMetadata {
  latitude: number;
  longitude: number;
  accuracyMeters: number;
  altitudeMeters: number | null;
  altitudeAccuracyMeters: number | null;
  headingDegrees: number | null;
  speedMetersPerSecond: number | null;
  acquiredAt: string;
}

export interface CaptureSessionMetadata {
  pageOpenedAt: string;
  pageToCaptureMs: number;
  cameraReadyToCaptureMs: number | null;
  cameraPermissionDurationMs: number;
  locationPermissionDurationMs: number;
  permissionAttempts: number;
  captureAttempts: number;
  retakeCount: number;
  cameraSwitchCount: number;
}

export const MAX_LOCATION_ACCURACY_METERS = 100;

export class LocationAccuracyError extends Error {
  readonly accuracyMeters: number;

  constructor(accuracyMeters: number) {
    super(`Precise location is required. Your phone returned ±${Math.round(accuracyMeters)} m. Turn on Precise location for this site, then try again.`);
    this.name = 'LocationAccuracyError';
    this.accuracyMeters = accuracyMeters;
  }
}

export interface CaptureMetadata {
  schemaVersion: 3;
  captureId: string;
  requestId: string;
  capturedAt: string;
  timezone: string;
  browser: {
    userAgent: string;
    vendor: string;
    platform: string;
    language: string;
    languages: string[];
    name: string;
    version: string | null;
    userAgentHints: Record<string, unknown>;
  };
  device: {
    model: string | null;
    platformVersion: string | null;
    architecture: string | null;
    hardwareConcurrency: number | null;
    deviceMemoryGb: number | null;
    maxTouchPoints: number;
    screen: {
      width: number;
      height: number;
      pixelRatio: number;
      colorDepth: number;
      orientationType: string | null;
      orientationAngle: number | null;
    };
  };
  camera: {
    label: string | null;
    deviceIdSha256: string | null;
    facingMode: string | null;
    width: number | null;
    height: number | null;
    frameRate: number | null;
    aspectRatio: number | null;
    torchAvailable: boolean;
    zoomRange: { min: number; max: number } | null;
    focusMode?: string | null;
    exposureMode?: string | null;
    exposureCompensation?: number | null;
  };
  location: LocationMetadata;
  pixelEvidence: { frameVariance: number; burstPassed: boolean; probeType: 'exposure' | 'zoom'; probeResponded: boolean };
  session?: CaptureSessionMetadata;
  image: {
    mimeType: string;
    width: number;
    height: number;
    sizeBytes: number;
    sha256: string;
  };
  limitations: string[];
  integrityChecks?: CaptureIntegrityChecks;
}

export interface CaptureIntegrityChecks {
  browserIdentityMatched: boolean;
  mobilePlatform: boolean;
  webdriverDetected: boolean;
  automationSignals: string[];
  cameraStreamLive: boolean;
  cameraFrameAdvanced: boolean;
  cameraLabelAvailable: boolean;
  cameraLabelFlagged: boolean;
  pageVisible: boolean;
  locationFresh: boolean;
  locationValid: boolean;
  pixelBurstPassed: boolean;
  pixelProbeResponded: boolean;
}

export interface CaptureEligibility {
  allowed: boolean;
  platform: 'Android' | 'Unsupported';
  browser: string;
  reason: string | null;
}

interface UserAgentDataLike {
  brands?: ReadonlyArray<{ brand: string; version: string }>;
  platform?: string;
  getHighEntropyValues?: (hints: string[]) => Promise<Record<string, unknown>>;
}

function parseMajorVersion(value: string | null): number | null {
  if (!value) return null;
  const match = value.match(/(\d+)/);
  return match ? Number(match[1]) : null;
}

/**
 * This is a compatibility allowlist, not device attestation.
 * User-agent strings can be spoofed and cannot prove physical camera provenance.
 */
export function assessCaptureEligibility(): CaptureEligibility {
  const ua = navigator.userAgent;
  const nav = navigator as Navigator & { userAgentData?: UserAgentDataLike };
  const isAndroid = /Android/i.test(ua) || /Android/i.test(nav.userAgentData?.platform ?? '');
  const brands = nav.userAgentData?.brands ?? [];
  const chrome = brands.find((item) => item.brand === 'Google Chrome');
  const forbidden = brands.some((item) => /Brave|Edge|Opera|Samsung|Vivaldi|DuckDuckGo|Firefox/i.test(item.brand));
  const chromeMajor = parseMajorVersion(chrome?.version ?? null);
  const browserName = chrome ? 'Google Chrome' : (navigator.vendor || 'Unknown browser');
  if (!window.isSecureContext) return { allowed: false, platform: 'Unsupported', browser: browserName, reason: 'HTTPS is required for camera, location and WebAuthn security APIs.' };
  if (!isAndroid) {
    const os = /iPhone|iPad|iPod/i.test(ua) ? 'iOS' : /Windows/i.test(ua) ? 'Windows' : /Macintosh|Mac OS/i.test(ua) ? 'macOS' : /Linux/i.test(ua) ? 'Linux' : 'an unrecognized operating system';
    return { allowed: false, platform: 'Unsupported', browser: browserName, reason: `Detected ${os}. Capture requires an Android phone; iOS, desktop operating systems and tablets are not supported.` };
  }
  if (navigator.webdriver) return { allowed: false, platform: 'Android', browser: browserName, reason: 'Browser automation is detected. Open the link directly in the official Chrome app.' };
  if ('brave' in navigator || forbidden) return { allowed: false, platform: 'Android', browser: browserName, reason: 'A non-standard or privacy-modified Chromium browser was detected. Only official Google Chrome is accepted.' };
  if (!chrome || chromeMajor === null || chromeMajor < 130) {
    return { allowed: false, platform: 'Android', browser: browserName, reason: `Detected ${chrome ? `Chrome ${chrome.version}` : 'a browser without the official Google Chrome brand'}. Update Google Chrome to version 130 or newer from Google Play.` };
  }
  if (!nav.userAgentData?.getHighEntropyValues) return { allowed: false, platform: 'Android', browser: browserName, reason: 'This browser does not expose the required high-entropy Client Hints. Update official Chrome and open the page directly.' };
  if (navigator.maxTouchPoints < 1 || !window.matchMedia('(pointer: coarse) and (hover: none)').matches) {
    return { allowed: false, platform: 'Android', browser: browserName, reason: 'A touch-first Android phone is required. Desktop mode, remote desktops and devices without a coarse touch pointer are not accepted.' };
  }
  const cameraMethod = navigator.mediaDevices?.getUserMedia;
  if (!cameraMethod || !Function.prototype.toString.call(cameraMethod).includes('[native code]')) {
    return { allowed: false, platform: 'Android', browser: browserName, reason: 'The native camera API is unavailable or appears to be replaced. Disable camera-modifying extensions or apps and reopen official Chrome.' };
  }
  if (!navigator.geolocation || !crypto?.subtle) return { allowed: false, platform: 'Android', browser: browserName, reason: 'This browser is missing precise location or Web Crypto support.' };
  return { allowed: true, platform: 'Android', browser: 'Google Chrome', reason: null };
}

export async function verifyOfficialAndroidChrome(): Promise<{ allowed: boolean; reason: string; chromeVersion: string | null; platformVersion: string | null; model: string | null }> {
  const initial = assessCaptureEligibility();
  if (!initial.allowed) return { allowed: false, reason: initial.reason ?? 'Unsupported Android browser.', chromeVersion: null, platformVersion: null, model: null };
  const nav = navigator as Navigator & { userAgentData?: UserAgentDataLike };
  try {
    const hints = await nav.userAgentData!.getHighEntropyValues!(['model', 'platformVersion', 'fullVersionList']);
    const fullList = Array.isArray(hints.fullVersionList) ? hints.fullVersionList as Array<{brand?: string; version?: string}> : [];
    const chrome = fullList.find((item) => item.brand === 'Google Chrome');
    const chromeMajor = parseMajorVersion(chrome?.version ?? null);
    const platform = typeof hints.platform === 'string' ? hints.platform : nav.userAgentData?.platform;
    const platformVersion = typeof hints.platformVersion === 'string' ? hints.platformVersion : '';
    if (platform !== 'Android') return { allowed: false, reason: `Browser Client Hints report ${platform || 'an unknown operating system'}, not Android. Capture is Android-only.`, chromeVersion: chrome?.version ?? null, platformVersion: platformVersion || null, model: typeof hints.model === 'string' ? hints.model : null };
    if (!chrome || chromeMajor === null || chromeMajor < 130) return { allowed: false, reason: `Official Google Chrome 130+ could not be confirmed. Reported version: ${chrome?.version ?? 'not provided'}. Update Chrome from Google Play.`, chromeVersion: chrome?.version ?? null, platformVersion: platformVersion || null, model: typeof hints.model === 'string' ? hints.model : null };
    if (!platformVersion) return { allowed: false, reason: 'Android platform version was not exposed by Chrome. Update Chrome and Google Play system components, then retry.', chromeVersion: chrome.version ?? null, platformVersion: null, model: typeof hints.model === 'string' ? hints.model : null };
    return { allowed: true, reason: 'Official Android Chrome environment checks passed.', chromeVersion: chrome.version ?? null, platformVersion, model: typeof hints.model === 'string' ? hints.model : null };
  } catch {
    return { allowed: false, reason: 'Chrome could not provide full browser and Android version details. Update official Chrome and retry.', chromeVersion: null, platformVersion: null, model: null };
  }
}

export async function createRequestConfirmationId(publicKey: string): Promise<string> {
  return (await sha256Hex(publicKey)).slice(0, 20);
}

export function isKnownVirtualCameraLabel(label: string): boolean {
  return /(virtual camera|obs virtual|manycam|droidcam|snap camera|xsplit|iriun|ivcam|fakecam|screen capture camera|usb camera|uvc|hdmi|capture card|external camera|cam link)/i.test(label);
}

export function collectCaptureIntegrityChecks(
  track: MediaStreamTrack,
  location: LocationMetadata,
  cameraFrameAdvanced: boolean,
  pixelBurstPassed: boolean,
  pixelProbeResponded: boolean
): CaptureIntegrityChecks {
  const eligibility = assessCaptureEligibility();
  const injectedWindow = window as unknown as Record<string, unknown>;
  const injectedDocument = document as unknown as Record<string, unknown>;
  const automationSignals: string[] = [];
  if ('__playwright' in injectedWindow || 'playwright' in injectedWindow) automationSignals.push('Playwright marker');
  if ('__puppeteer' in injectedWindow || 'puppeteer' in injectedWindow) automationSignals.push('Puppeteer marker');
  if ('Cypress' in injectedWindow) automationSignals.push('Cypress marker');
  if ('__selenium_unwrapped' in injectedWindow || '$cdc_asdjflasutopfhvcZLmcfl_' in injectedDocument) automationSignals.push('Browser automation marker');

  const locationAgeMs = Date.now() - new Date(location.acquiredAt).getTime();
  const locationValid = Number.isFinite(location.latitude) &&
    Number.isFinite(location.longitude) &&
    location.latitude >= -90 && location.latitude <= 90 &&
    location.longitude >= -180 && location.longitude <= 180 &&
    Number.isFinite(location.accuracyMeters) && location.accuracyMeters > 0 && location.accuracyMeters <= MAX_LOCATION_ACCURACY_METERS;

  return {
    browserIdentityMatched: eligibility.allowed,
    mobilePlatform: eligibility.platform === 'Android',
    webdriverDetected: Boolean(navigator.webdriver),
    automationSignals,
    cameraStreamLive: track.readyState === 'live' && track.enabled && !track.muted,
    cameraFrameAdvanced,
    cameraLabelAvailable: Boolean(track.label),
    cameraLabelFlagged: isKnownVirtualCameraLabel(track.label || ''),
    pageVisible: document.visibilityState === 'visible',
    locationFresh: Number.isFinite(locationAgeMs) && locationAgeMs >= -5000 && locationAgeMs <= 120000,
    locationValid,
    pixelBurstPassed,
    pixelProbeResponded,
  };
}

export function requestCurrentLocation(
  onAccuracyUpdate?: (accuracyMeters: number) => void
): Promise<LocationMetadata> {
  return new Promise((resolve, reject) => {
    const LOCATION_WAIT_MS = 60000;
    let watchId: number | null = null;
    let timeoutId: number | null = null;
    let settled = false;
    let bestPosition: GeolocationPosition | null = null;

    const cleanup = () => {
      if (watchId !== null) navigator.geolocation.clearWatch(watchId);
      if (timeoutId !== null) window.clearTimeout(timeoutId);
    };

    const finish = (callback: () => void) => {
      if (settled) return;
      settled = true;
      cleanup();
      callback();
    };

    const toMetadata = (position: GeolocationPosition): LocationMetadata => {
      const { coords, timestamp } = position;
      return {
        latitude: coords.latitude,
        longitude: coords.longitude,
        accuracyMeters: coords.accuracy,
        altitudeMeters: coords.altitude,
        altitudeAccuracyMeters: coords.altitudeAccuracy,
        headingDegrees: coords.heading,
        speedMetersPerSecond: coords.speed,
        acquiredAt: new Date(timestamp).toISOString(),
      };
    };

    timeoutId = window.setTimeout(() => {
      finish(() => {
        if (bestPosition) {
          reject(new LocationAccuracyError(bestPosition.coords.accuracy));
        } else {
          reject(new Error('Your phone could not determine its location. Check location services, move outdoors or near a window, and try again.'));
        }
      });
    }, LOCATION_WAIT_MS);

    try {
      watchId = navigator.geolocation.watchPosition(
        (position) => {
          if (settled) return;
          const accuracy = position.coords.accuracy;
          if (!Number.isFinite(accuracy) || accuracy <= 0) return;

          if (!bestPosition || accuracy < bestPosition.coords.accuracy) {
            bestPosition = position;
            onAccuracyUpdate?.(accuracy);
          }

          if (accuracy <= MAX_LOCATION_ACCURACY_METERS) {
            finish(() => resolve(toMetadata(position)));
          }
        },
        (error) => {
          if (settled || error.code !== error.PERMISSION_DENIED) return;
          const messages: Record<number, string> = {
            1: 'Location permission was denied. Allow location access for this site and enable Precise location in your phone settings.',
            2: 'Your phone could not determine its location yet. Move outdoors or near a window and try again.',
            3: 'Location is taking longer than expected. Keep the page open while your phone searches for GPS.',
          };
          finish(() => reject(new Error(messages[error.code] ?? 'Unable to obtain device location.')));
        },
        { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 }
      );
    } catch {
      finish(() => reject(new Error('This browser could not start location tracking. Check its location permissions and try again.')));
    }
  });
}

async function sha256Hex(data: ArrayBuffer | Uint8Array | string): Promise<string> {
  const bytes = typeof data === 'string'
    ? new TextEncoder().encode(data)
    : data instanceof Uint8Array ? data : new Uint8Array(data);
  const digest = await crypto.subtle.digest('SHA-256', bytes as BufferSource);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export async function buildCaptureMetadata(
  image: Blob,
  dimensions: { width: number; height: number },
  track: MediaStreamTrack,
  location: LocationMetadata,
  publicKey: string,
  cameraFrameAdvanced = true,
  session?: CaptureSessionMetadata,
  pixelEvidence?: { frameVariance: number; burstPassed: boolean; probeType: 'exposure' | 'zoom'; probeResponded: boolean }
): Promise<CaptureMetadata> {
  const nav = navigator as Navigator & { userAgentData?: UserAgentDataLike; deviceMemory?: number };
  const uaData = nav.userAgentData;
  let hints: Record<string, unknown> = {};
  if (uaData?.getHighEntropyValues) {
    try {
      hints = await uaData.getHighEntropyValues(['architecture', 'model', 'platformVersion', 'uaFullVersion', 'fullVersionList']) as Record<string, unknown>;
    } catch {
      // High-entropy hints are optional and browser-controlled.
    }
  }

  const settings = track.getSettings();
  const capabilities = track.getCapabilities() as MediaTrackCapabilities & {
    torch?: boolean;
    zoom?: { min: number; max: number };
  };
  const imageBytes = await image.arrayBuffer();
  const publicKeyFingerprint = await sha256Hex(publicKey);

  const brands = uaData?.brands ?? [];
  const fallbackChrome = /Chrome\/(\d+)/i.exec(navigator.userAgent);
  const fallbackBrowser = fallbackChrome
    ? { name: 'Chrome', version: fallbackChrome[1] }
    : { name: 'Browser', version: null };
  const browserName = brands.find((item) => !/Not.?A.?Brand/i.test(item.brand))?.brand ?? fallbackBrowser.name;
  const browserVersion = brands.find((item) => item.brand === browserName)?.version ?? fallbackBrowser.version;

  return {
    schemaVersion: 3,
    captureId: crypto.randomUUID(),
    requestId: publicKeyFingerprint.slice(0, 20),
    capturedAt: new Date().toISOString(),
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Unknown',
    browser: {
      userAgent: navigator.userAgent,
      vendor: navigator.vendor || 'Unknown',
      platform: navigator.platform || 'Unknown',
      language: navigator.language || 'Unknown',
      languages: Array.from(navigator.languages ?? []),
      name: browserName,
      version: browserVersion,
      userAgentHints: hints,
    },
    device: {
      model: typeof hints.model === 'string' && hints.model ? hints.model : null,
      platformVersion: typeof hints.platformVersion === 'string' ? hints.platformVersion : null,
      architecture: typeof hints.architecture === 'string' ? hints.architecture : null,
      hardwareConcurrency: navigator.hardwareConcurrency || null,
      deviceMemoryGb: nav.deviceMemory ?? null,
      maxTouchPoints: navigator.maxTouchPoints,
      screen: {
        width: screen.width,
        height: screen.height,
        pixelRatio: window.devicePixelRatio || 1,
        colorDepth: screen.colorDepth,
        orientationType: screen.orientation?.type ?? null,
        orientationAngle: screen.orientation?.angle ?? null,
      },
    },
    camera: {
      label: track.label || null,
      deviceIdSha256: settings.deviceId ? await sha256Hex(settings.deviceId) : null,
      facingMode: settings.facingMode ?? null,
      width: settings.width ?? dimensions.width,
      height: settings.height ?? dimensions.height,
      frameRate: settings.frameRate ?? null,
      aspectRatio: settings.aspectRatio ?? dimensions.width / dimensions.height,
      torchAvailable: Boolean(capabilities.torch),
      zoomRange: capabilities.zoom ? { min: capabilities.zoom.min, max: capabilities.zoom.max } : null,
      focusMode: (settings as MediaTrackSettings & { focusMode?: string }).focusMode ?? null,
      exposureMode: (settings as MediaTrackSettings & { exposureMode?: string }).exposureMode ?? null,
      exposureCompensation: (settings as MediaTrackSettings & { exposureCompensation?: number }).exposureCompensation ?? null,
    },
    location,
    pixelEvidence: pixelEvidence ?? { frameVariance: 0, burstPassed: false, probeType: 'zoom', probeResponded: false },
    session,
    integrityChecks: collectCaptureIntegrityChecks(track, location, cameraFrameAdvanced, pixelEvidence?.burstPassed ?? false, pixelEvidence?.probeResponded ?? false),
    image: {
      mimeType: image.type || 'image/jpeg',
      width: dimensions.width,
      height: dimensions.height,
      sizeBytes: image.size,
      sha256: await sha256Hex(imageBytes),
    },
    limitations: [
      'Google Android Key Attestation verifies the attested key hardware security level, deviceLocked state and Verified Boot claim at attestation time; it is not a guarantee against every runtime exploit.',
      'Browser, native camera, pixel variance and camera-control responses are client-side signals. They can be manipulated by a compromised operating system or browser.',
      'GPS and Vercel IP geolocation are approximate location signals and do not prove the phone was physically at the reported coordinates.',
      'Device model and camera labels are included only when the browser exposes them.',
    ],
  };
}

export function createCaptureFilename(metadata: CaptureMetadata): string {
  const date = new Date(metadata.capturedAt);
  const stamp = [
    date.getUTCFullYear(),
    String(date.getUTCMonth() + 1).padStart(2, '0'),
    String(date.getUTCDate()).padStart(2, '0'),
    '_',
    String(date.getUTCHours()).padStart(2, '0'),
    String(date.getUTCMinutes()).padStart(2, '0'),
    String(date.getUTCSeconds()).padStart(2, '0'),
  ].join('');
  return `Capture_${stamp}_${metadata.captureId.slice(0, 8)}.capture`;
}

export function createImageFilename(metadata: CaptureMetadata | null, requestName: string): string {
  if (!metadata) {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    return `Capture_${requestName.replace(/[^a-z0-9_-]/gi, '_')}_${stamp}.jpg`;
  }
  const date = new Date(metadata.capturedAt);
  const stamp = date.toISOString().replace(/[:.]/g, '-');
  return `Capture_${stamp}_${metadata.captureId.slice(0, 8)}.jpg`;
}
