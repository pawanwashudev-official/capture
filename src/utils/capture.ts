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
  schemaVersion: 2;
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
}

export interface CaptureEligibility {
  allowed: boolean;
  platform: 'Android' | 'iOS' | 'Unsupported';
  browser: string;
  reason: string | null;
}

interface UserAgentDataLike {
  brands?: ReadonlyArray<{ brand: string; version: string }>;
  platform?: string;
  getHighEntropyValues?: (hints: string[]) => Promise<object>;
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
  const touchCapable = navigator.maxTouchPoints > 0;
  const secure = window.isSecureContext;
  const hasCamera = Boolean(navigator.mediaDevices?.getUserMedia);
  const hasLocation = Boolean(navigator.geolocation);
  const hasCrypto = Boolean(window.crypto?.subtle);

  const isIOS = /iPhone|iPad|iPod/i.test(ua) ||
    (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
  const isAndroid = /Android/i.test(ua);

  if (!secure) {
    return { allowed: false, platform: 'Unsupported', browser: 'Unknown', reason: 'Capture requires a secure HTTPS connection.' };
  }
  if (navigator.webdriver) {
    return { allowed: false, platform: 'Unsupported', browser: 'Automation detected', reason: 'Automated browser sessions are not supported. Open the link directly on your phone.' };
  }
  if (!hasCamera || !hasLocation || !hasCrypto) {
    return { allowed: false, platform: 'Unsupported', browser: 'Unsupported', reason: 'This browser is missing required camera, location, or cryptography support.' };
  }
  if (!touchCapable || (!isIOS && !isAndroid)) {
    return { allowed: false, platform: 'Unsupported', browser: 'Unsupported', reason: 'Capture links are currently limited to supported Android and iOS mobile devices.' };
  }

  if (isIOS) {
    const safari = /Safari/i.test(ua) && !/(CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo|FBAN|FBAV|Instagram|Twitter|Line\/)/i.test(ua);
    const version = parseMajorVersion(ua.match(/Version\/(\d+)/)?.[1] ?? null);
    if (!safari || version === null || version < 16) {
      return { allowed: false, platform: 'iOS', browser: 'Unsupported', reason: 'On iPhone and iPad, open this link in an up-to-date version of Safari.' };
    }
    return { allowed: true, platform: 'iOS', browser: 'Safari', reason: null };
  }

  const chrome = /Chrome\/(\d+)/i.exec(ua);
  const chromeBrand = nav.userAgentData?.brands?.some((item) => /Google Chrome/i.test(item.brand)) ?? false;
  const hintedAndroid = /Android/i.test(nav.userAgentData?.platform ?? '');
  const unsupportedAndroidBrowser = /(EdgA|OPR|SamsungBrowser|Firefox|YaBrowser|DuckDuckGo|Instagram|FBAN|FBAV|Line\/|Snapchat)/i.test(ua) || /;\s*wv\)/i.test(ua);
  if (!chrome || unsupportedAndroidBrowser || Number(chrome[1]) < 120 || !chromeBrand || !hintedAndroid) {
    return { allowed: false, platform: 'Android', browser: 'Unsupported', reason: 'Use Google Chrome 120 or newer on Android. Other Chromium browsers and in-app browsers are not supported.' };
  }
  return { allowed: true, platform: 'Android', browser: 'Google Chrome', reason: null };
}

export async function createRequestConfirmationId(publicKey: string): Promise<string> {
  return (await sha256Hex(publicKey)).slice(0, 20);
}

export function isKnownVirtualCameraLabel(label: string): boolean {
  return /(virtual camera|obs virtual|manycam|droidcam|snap camera|xsplit|iriun|ivcam|fakecam|screen capture camera)/i.test(label);
}

export function collectCaptureIntegrityChecks(
  track: MediaStreamTrack,
  location: LocationMetadata,
  cameraFrameAdvanced: boolean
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
    Number.isFinite(location.accuracyMeters) && location.accuracyMeters >= 0;

  return {
    browserIdentityMatched: eligibility.allowed,
    mobilePlatform: eligibility.platform === 'Android' || eligibility.platform === 'iOS',
    webdriverDetected: Boolean(navigator.webdriver),
    automationSignals,
    cameraStreamLive: track.readyState === 'live' && track.enabled && !track.muted,
    cameraFrameAdvanced,
    cameraLabelAvailable: Boolean(track.label),
    cameraLabelFlagged: isKnownVirtualCameraLabel(track.label || ''),
    pageVisible: document.visibilityState === 'visible',
    locationFresh: Number.isFinite(locationAgeMs) && locationAgeMs >= -5000 && locationAgeMs <= 120000,
    locationValid,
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
  session?: CaptureSessionMetadata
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
  const fallbackBrowser = /CriOS\/(\d+)/i.exec(navigator.userAgent)
    ? { name: 'Chrome on iOS', version: /CriOS\/(\d+)/i.exec(navigator.userAgent)?.[1] ?? null }
    : /Chrome\/(\d+)/i.exec(navigator.userAgent)
      ? { name: 'Chrome', version: /Chrome\/(\d+)/i.exec(navigator.userAgent)?.[1] ?? null }
      : /Version\/(\d+(?:\.\d+)?).*Safari/i.exec(navigator.userAgent)
        ? { name: 'Safari', version: /Version\/(\d+(?:\.\d+)?).*Safari/i.exec(navigator.userAgent)?.[1] ?? null }
        : { name: 'Browser', version: null };
  const browserName = brands.find((item) => !/Not.?A.?Brand/i.test(item.brand))?.brand ?? fallbackBrowser.name;
  const browserVersion = brands.find((item) => item.brand === browserName)?.version ?? fallbackBrowser.version;

  return {
    schemaVersion: 2,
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
    session,
    integrityChecks: collectCaptureIntegrityChecks(track, location, cameraFrameAdvanced),
    image: {
      mimeType: image.type || 'image/jpeg',
      width: dimensions.width,
      height: dimensions.height,
      sizeBytes: image.size,
      sha256: await sha256Hex(imageBytes),
    },
    limitations: [
      'Available camera checks are designed to make casual spoofing harder, but browser APIs cannot attest to a physical camera.',
      'A rooted device, modified browser or injected camera feed could potentially bypass these checks.',
      'GPS coordinates and device metadata are supplied by the device/browser and may be inaccurate or spoofed.',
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
