/// <reference types="node" />
import { Buffer } from 'node:buffer';
import * as process from 'node:process';
import {
  createHash, createHmac, createPrivateKey, randomBytes, randomUUID,
  sign as cryptoSign, timingSafeEqual, verify as cryptoVerify, X509Certificate
} from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';

export type ApiRequest = IncomingMessage & { body?: unknown };
export type ApiResponse = ServerResponse & { status(code: number): ApiResponse; json(value: unknown): void };
export interface ChallengePayload {
  challengeId: string; nonce: string; requestId: string; issuedAt: number; expiresAt: number;
  probeType: 'exposure' | 'zoom';
}
export class ApiError extends Error {
  readonly statusCode: number;

  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
  }
}
const ORIGIN = 'https://capture.neubofy.in';
const RP_ID = 'capture.neubofy.in';
const ANDROID_KEY_ATTESTATION_OID = '1.3.6.1.4.1.11129.2.1.17';

export function readJsonBody(req: ApiRequest): Record<string, unknown> {
  if (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) return req.body as Record<string, unknown>;
  if (typeof req.body === 'string') {
    try { const parsed: unknown = JSON.parse(req.body); if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed as Record<string, unknown>; }
    catch { /* rejected below */ }
  }
  throw new ApiError('A valid JSON request body is required.', 400);
}
export function readHeader(req: ApiRequest, name: string): string {
  const value = req.headers[name.toLowerCase()];
  return Array.isArray(value) ? value.join(', ') : (value ?? '').trim();
}
function parseBrandList(value: string): Array<{ brand: string; version: string }> {
  const parsed: Array<{ brand: string; version: string }> = [];
  const pattern = /"([^"]+)"\s*;\s*v\s*=\s*"([^"]+)"/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(value)) !== null) parsed.push({ brand: match[1].trim(), version: match[2] });
  return parsed;
}
const DISALLOWED_BRANDS = /brave|microsoft edge|edge|opera|samsung|vivaldi|duckduckgo|yandex|firefox/i;
export interface DeviceDiagnosticItem {
  id: string;
  label: string;
  status: 'pass' | 'fail' | 'warn';
  observed: string;
  detail: string;
  fix: string;
}
export interface AndroidBrowserDiagnostic {
  compatible: boolean;
  status: 'compatible' | 'incompatible';
  platform: string;
  browser: string;
  browserVersion: string | null;
  serverCheckedAt: string;
  summary: string;
  checks: DeviceDiagnosticItem[];
}
export function inspectAndroidChrome(req: ApiRequest, clientHints?: unknown): AndroidBrowserDiagnostic {
  const userAgent = readHeader(req, 'user-agent');
  const uaAndroid = /Android/i.test(userAgent);
  const uaChrome = new RegExp('Chrome/([0-9]+(?:[.][0-9]+)*)', 'i').exec(userAgent)?.[1] ?? null;
  const uaChromeMajor = uaChrome ? Number(uaChrome.split('.')[0]) : null;
  const brands = parseBrandList(readHeader(req, 'sec-ch-ua'));
  const fullVersionHeader = readHeader(req, 'sec-ch-ua-full-version-list');
  const fullBrands = parseBrandList(fullVersionHeader);
  const platformHeader = readHeader(req, 'sec-ch-ua-platform').replace(/^"|"$/g, '');
  const mobileHeader = readHeader(req, 'sec-ch-ua-mobile');
  const forbiddenBrand = [...brands, ...fullBrands].find((item) => DISALLOWED_BRANDS.test(item.brand));
  const forbiddenUserAgent = /Brave|EdgA?|OPR|Opera|SamsungBrowser|Vivaldi|DuckDuckGo|YaBrowser|Firefox/i.test(userAgent) || userAgent.includes('; wv)');
  const hints = clientHints && typeof clientHints === 'object' ? clientHints as Record<string, unknown> : {};
  const claimedPlatform = typeof hints.platform === 'string' ? hints.platform : '';
  const claimedVersions = Array.isArray(hints.fullVersionList)
    ? hints.fullVersionList.filter((item): item is { brand: string; version: string } => Boolean(item) && typeof item === 'object' && typeof (item as Record<string, unknown>).brand === 'string' && typeof (item as Record<string, unknown>).version === 'string')
    : [];
  const claimedChrome = claimedVersions.find((item) => item.brand === 'Google Chrome');
  const headerChrome = brands.find((item) => item.brand === 'Google Chrome');
  const fullHeaderChrome = fullBrands.find((item) => item.brand === 'Google Chrome');
  const reportedVersion = uaChrome ?? fullHeaderChrome?.version ?? claimedChrome?.version ?? headerChrome?.version ?? null;
  const checks: DeviceDiagnosticItem[] = [];
  const add = (item: DeviceDiagnosticItem) => checks.push(item);

  add({
    id: 'platform', label: 'Android operating system', status: uaAndroid ? 'pass' : 'fail',
    observed: uaAndroid ? 'User-Agent reports Android' : 'User-Agent does not report Android',
    detail: uaAndroid ? 'The request arrived with an Android platform identifier.' : 'The server did not receive an Android platform identifier.',
    fix: uaAndroid ? 'No action needed.' : 'Open the request link on an Android phone in normal mobile browsing mode. iPhone, iPad and desktop are not supported.',
  });
  const supportedChrome = uaChromeMajor !== null && uaChromeMajor >= 130;
  add({
    id: 'chrome-version', label: 'Google Chrome version', status: supportedChrome && !forbiddenUserAgent ? 'pass' : 'fail',
    observed: uaChrome ? `Chrome/${uaChrome}` : 'Chrome version not found in User-Agent',
    detail: supportedChrome ? 'The browser user-agent reports Chrome 130 or newer.' : 'The server could not confirm a supported Chrome 130+ version from the browser request.',
    fix: supportedChrome ? 'No action needed.' : 'Install or update Google Chrome from Google Play, then open the original link directly in Chrome.',
  });
  const acceptedBrowserBrand = Boolean(headerChrome) && !forbiddenBrand && !forbiddenUserAgent;
  add({
    id: 'browser-brand', label: 'Browser brand', status: acceptedBrowserBrand ? 'pass' : 'fail',
    observed: forbiddenBrand?.brand ?? (headerChrome ? headerChrome.brand : 'Required Sec-CH-UA Google Chrome brand not sent'),
    detail: forbiddenBrand || forbiddenUserAgent ? 'The request identifies a browser that is not accepted for this capture flow.' : headerChrome ? 'The HTTP Sec-CH-UA header includes Google Chrome.' : 'The required Sec-CH-UA header is missing or does not include Google Chrome. A User-Agent string alone is not accepted.',
    fix: acceptedBrowserBrand ? 'No action needed.' : 'Open the request link directly in the official Google Chrome app. In-app browsers and privacy tools that strip Client Hints are not accepted.',
  });
  add({
    id: 'platform-hint', label: 'Platform Client Hint', status: platformHeader === 'Android' ? 'pass' : 'fail',
    observed: platformHeader || (claimedPlatform ? `JavaScript reports ${claimedPlatform}; required HTTP header absent` : 'Required Sec-CH-UA-Platform header not sent'),
    detail: platformHeader === 'Android' ? 'The HTTP platform hint reports Android.' : platformHeader ? 'The HTTP platform hint does not report Android.' : 'The required Sec-CH-UA-Platform header is missing. A JavaScript or User-Agent claim cannot replace it.',
    fix: platformHeader === 'Android' ? 'No action needed.' : 'Open the link directly in official Chrome on Android and disable desktop-site mode or privacy settings that strip Client Hints.',
  });
  add({
    id: 'mobile-hint', label: 'Mobile-device Client Hint', status: mobileHeader === '?1' ? 'pass' : 'fail',
    observed: mobileHeader || 'Required Sec-CH-UA-Mobile header not sent',
    detail: mobileHeader === '?1' ? 'The HTTP request identifies itself as mobile.' : mobileHeader === '?0' ? 'The request identifies itself as desktop/tablet mode.' : 'The required Sec-CH-UA-Mobile header is missing or invalid.',
    fix: mobileHeader === '?1' ? 'No action needed.' : 'Disable Chrome’s Desktop site option and open the link directly in official Chrome on an Android phone.',
  });
  const fullVersion = fullHeaderChrome?.version ? Number(fullHeaderChrome.version.split('.')[0]) : null;
  const fullVersionMissing = !fullVersionHeader;
  const fullVersionSupported = fullVersion !== null && Number.isFinite(fullVersion) && fullVersion >= 130;
  add({
    id: 'full-version', label: 'Full Chrome version hint',
    status: fullVersionMissing ? 'warn' : fullVersionSupported ? 'pass' : 'fail',
    observed: fullVersionMissing ? 'Sec-CH-UA-Full-Version-List not sent' : fullHeaderChrome?.version ?? fullVersionHeader,
    detail: fullVersionMissing ? 'The full-version header is optional. Its absence is recorded as a warning.' : fullVersionSupported ? 'The HTTP full-version list reports Google Chrome 130 or newer.' : 'The full-version header is present but does not contain a supported Google Chrome 130+ version.',
    fix: !fullVersionMissing && !fullVersionSupported ? 'Update official Google Chrome to version 130 or newer and retry.' : 'No action needed.',
  });
  add({
    id: 'hardware-attestation', label: 'Hardware integrity', status: 'warn',
    observed: 'Not checked at link-open stage',
    detail: 'Browser headers cannot prove an unrooted state. Android Key Attestation, its Google certificate chain, locked bootloader and Verified Boot are checked during final signing.',
    fix: 'Continue through capture. The server will issue a signed receipt only if the cryptographic attestation checks pass.',
  });
  const failed = checks.filter((item) => item.status === 'fail');
  const compatible = failed.length === 0;
  return {
    compatible, status: compatible ? 'compatible' : 'incompatible',
    platform: uaAndroid ? 'Android' : 'Not identified as Android',
    browser: forbiddenBrand?.brand ?? (forbiddenUserAgent ? 'Non-Chrome browser' : headerChrome?.brand ?? 'Chrome user-agent'),
    browserVersion: reportedVersion,
    serverCheckedAt: new Date().toISOString(),
    summary: compatible ? 'The server confirmed Android Chrome using the required HTTP Client Hints. Hardware attestation is still pending.' : `${failed.length} device check(s) need attention: ${failed.map((item) => item.label).join(', ')}.`,
    checks,
  };
}
export function assertOfficialAndroidChrome(req: ApiRequest): void {
  const report = inspectAndroidChrome(req);
  const failed = report.checks.filter((item) => item.status === 'fail');
  if (failed.length) {
    const reason = failed.map((item) => `${item.label}: ${item.detail} ${item.fix}`).join(' ');
    throw new ApiError(reason, 403);
  }
}
function challengeSecret(): Buffer {
  const value = process.env.CAPTURE_CHALLENGE_SECRET ?? '';
  if (!/^(?:[0-9a-fA-F]{64,})$/.test(value) || value.length % 2 !== 0) throw new ApiError('Server challenge signing is not configured correctly.', 503);
  return Buffer.from(value, 'hex');
}
export function createChallenge(requestId: string): { token: string; payload: ChallengePayload } {
  if (!/^[0-9a-f]{20}$/i.test(requestId)) throw new ApiError('Invalid request identifier.', 400);
  const issuedAt = Date.now();
  const payload: ChallengePayload = {
    challengeId: randomUUID(), nonce: randomBytes(32).toString('base64url'), requestId,
    issuedAt, expiresAt: issuedAt + 120_000,
    probeType: randomBytes(1)[0] % 2 === 0 ? 'exposure' : 'zoom',
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signature = createHmac('sha256', challengeSecret()).update(encoded).digest('base64url');
  return { token: encoded + '.' + signature, payload };
}
export function verifyChallengeToken(token: string, requestId: string): ChallengePayload {
  if (typeof token !== 'string' || token.length > 4096) throw new ApiError('The capture challenge is missing or invalid.');
  const parts = token.split('.');
  if (parts.length !== 2) throw new ApiError('The capture challenge is invalid.');
  const expected = createHmac('sha256', challengeSecret()).update(parts[0]).digest();
  let supplied: Buffer;
  try { supplied = Buffer.from(parts[1], 'base64url'); } catch { throw new ApiError('The capture challenge signature is invalid.'); }
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) throw new ApiError('The capture challenge signature is invalid.');
  let payload: ChallengePayload;
  try { payload = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8')) as ChallengePayload; }
  catch { throw new ApiError('The capture challenge payload is invalid.'); }
  const now = Date.now();
  if (!payload || payload.requestId !== requestId || typeof payload.challengeId !== 'string' ||
      typeof payload.nonce !== 'string' || !/^[A-Za-z0-9_-]{32,}$/.test(payload.nonce) ||
      !Number.isFinite(payload.issuedAt) || !Number.isFinite(payload.expiresAt) ||
      payload.issuedAt > now + 5000 || payload.expiresAt <= now ||
      payload.expiresAt - payload.issuedAt > 120_000 ||
      !['exposure', 'zoom'].includes(payload.probeType)) {
    throw new ApiError('The capture challenge expired or does not match this request. Retake the photo.');
  }
  return payload;
}
export function getReceiptPrivateKey() {
  const encoded = process.env.CAPTURE_RECEIPT_PRIVATE_KEY ?? '';
  if (!encoded) throw new ApiError('Server receipt signing is not configured.', 503);
  try {
    const key = createPrivateKey({ key: Buffer.from(encoded, 'base64'), format: 'der', type: 'pkcs8' });
    if (key.asymmetricKeyType !== 'ed25519') throw new Error('Unexpected key type');
    return key;
  } catch { throw new ApiError('The server receipt signing key is invalid.', 503); }
}
export function noStore(res: ApiResponse): void {
  res.setHeader('Cache-Control', 'no-store, max-age=0'); res.setHeader('Pragma', 'no-cache');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('X-Content-Type-Options', 'nosniff');
}
export function respondError(res: ApiResponse, error: unknown): void {
  if (error instanceof ApiError) { res.status(error.statusCode).json({ error: error.message }); return; }
  console.error('[capture-api] Unhandled server error:', error);
  res.status(500).json({ error: 'Capture verification could not be completed. Check the Vercel function logs using the request timestamp.' });
}
const sha256 = (data: Buffer | Uint8Array | string) => createHash('sha256').update(data).digest();
const b64url = (data: Buffer | Uint8Array) => Buffer.from(data).toString('base64url');

type CborValue = Buffer | string | number | boolean | null | CborValue[] | Map<unknown, CborValue>;
function decodeCbor(data: Buffer, start = 0): { value: CborValue; offset: number } {
  let offset = start;
  const first = data[offset++];
  if (first === undefined) throw new ApiError('The Android attestation CBOR is truncated.');
  const major = first >> 5; const add = first & 31;
  const readLength = (): number => {
    if (add < 24) return add;
    const n = add === 24 ? 1 : add === 25 ? 2 : add === 26 ? 4 : add === 27 ? 8 : 0;
    if (!n || offset + n > data.length) throw new ApiError('The Android attestation CBOR has an invalid length.');
    let value = 0;
    for (let i = 0; i < n; i++) value = value * 256 + data[offset++];
    if (!Number.isSafeInteger(value)) throw new ApiError('The Android attestation CBOR is too large.');
    return value;
  };
  if (major === 0) return { value: readLength(), offset };
  if (major === 1) return { value: -1 - readLength(), offset };
  if (major === 2 || major === 3) {
    const length = readLength(); if (offset + length > data.length) throw new ApiError('The Android attestation CBOR byte string is truncated.');
    const bytes = data.subarray(offset, offset + length); offset += length;
    return { value: major === 2 ? Buffer.from(bytes) : bytes.toString('utf8'), offset };
  }
  if (major === 4) {
    const length = readLength(); if (length > 100) throw new ApiError('The Android attestation CBOR array is too large.');
    const values: CborValue[] = [];
    for (let i = 0; i < length; i++) { const item = decodeCbor(data, offset); values.push(item.value); offset = item.offset; }
    return { value: values, offset };
  }
  if (major === 5) {
    const length = readLength(); if (length > 100) throw new ApiError('The Android attestation CBOR map is too large.');
    const values = new Map<unknown, CborValue>();
    for (let i = 0; i < length; i++) {
      const key = decodeCbor(data, offset); offset = key.offset;
      const value = decodeCbor(data, offset); offset = value.offset; values.set(key.value instanceof Buffer ? key.value.toString('hex') : key.value, value.value);
    }
    return { value: values, offset };
  }
  if (major === 7) {
    if (add === 20) return { value: false, offset };
    if (add === 21) return { value: true, offset };
    if (add === 22) return { value: null, offset };
  }
  throw new ApiError('The Android attestation uses unsupported CBOR values.');
}
function mapValue(map: CborValue, key: unknown): CborValue | undefined {
  return map instanceof Map ? map.get(key) : undefined;
}
interface DerNode { tagClass: number; tagNumber: number; constructed: boolean; start: number; contentStart: number; end: number; bytes: Buffer; children: DerNode[]; }
function derNode(data: Buffer, start = 0): DerNode {
  let offset = start; const first = data[offset++];
  if (first === undefined) throw new ApiError('The Android attestation certificate extension is truncated.');
  const tagClass = first >> 6; const constructed = Boolean(first & 0x20);
  let tagNumber = first & 31;
  if (tagNumber === 31) {
    tagNumber = 0;
    let count = 0;
    while (true) { const b = data[offset++]; if (b === undefined || ++count > 5) throw new ApiError('Invalid ASN.1 tag.'); tagNumber = (tagNumber << 7) | (b & 0x7f); if (!(b & 0x80)) break; }
  }
  const lengthByte = data[offset++]; if (lengthByte === undefined) throw new ApiError('Invalid ASN.1 length.');
  let length = lengthByte;
  if (lengthByte & 0x80) {
    const n = lengthByte & 0x7f; if (n < 1 || n > 4 || offset + n > data.length) throw new ApiError('Invalid ASN.1 length.');
    length = 0; for (let i = 0; i < n; i++) length = length * 256 + data[offset++];
  }
  const contentStart = offset; const end = contentStart + length;
  if (end > data.length) throw new ApiError('ASN.1 value is truncated.');
  const children: DerNode[] = [];
  if (constructed) while (offset < end) { const child = derNode(data, offset); children.push(child); offset = child.end; }
  return { tagClass, tagNumber, constructed, start, contentStart, end, bytes: data.subarray(contentStart, end), children };
}
function decodeOid(bytes: Buffer): string {
  if (!bytes.length) throw new ApiError('Invalid certificate OID.');
  const values: number[] = []; let value = 0;
  for (const byte of bytes) { value = value * 128 + (byte & 127); if (!(byte & 128)) { values.push(value); value = 0; } }
  const first = values.shift() ?? 0;
  return [Math.min(2, Math.floor(first / 40)), first < 80 ? first % 40 : first - 80, ...values].join('.');
}
function androidKeyDescription(cert: X509Certificate): {
  challenge: Buffer; attestationSecurityLevel: number; keymasterSecurityLevel: number;
  deviceLocked: boolean; verifiedBootState: number;
} {
  const certificate = derNode(cert.raw);
  const tbs = certificate.children[0];
  const extWrapper = tbs.children.find((node) => node.tagClass === 2 && node.tagNumber === 3);
  if (!extWrapper) throw new ApiError('The Android Key Attestation certificate extension is missing.');
  const extSequence = extWrapper.children[0];
  const extension = extSequence.children.find((node) =>
    node.tagClass === 0 && node.tagNumber === 16 &&
    node.children[0]?.tagNumber === 6 && decodeOid(node.children[0].bytes) === ANDROID_KEY_ATTESTATION_OID);
  const extensionValue = extension?.children.find((node) => node.tagNumber === 4)?.bytes;
  if (!extensionValue) throw new ApiError('The Android Key Attestation extension is missing.');
  const keyDescription = derNode(extensionValue);
  const items = keyDescription.children;
  if (items.length < 8) throw new ApiError('The Android Key Attestation extension is incomplete.');
  const number = (node: DerNode | undefined) => node ? node.bytes.reduce((value, byte) => value * 256 + byte, 0) : -1;
  const challenge = items[4].bytes;
  const hardware = items[7];
  const search = (node: DerNode): DerNode | undefined => {
    if (node.tagClass === 2 && node.tagNumber === 704) return node.children[0];
    for (const child of node.children) { const match = search(child); if (match) return match; }
    return undefined;
  };
  const root = search(hardware);
  if (!root || root.children.length < 3) throw new ApiError('Hardware-backed verified-boot information is unavailable.');
  const lockedNode = root.children[1];
  const verifiedBootState = number(root.children[2]);
  const deviceLocked = lockedNode.tagNumber === 1 && lockedNode.bytes.length === 1 && lockedNode.bytes[0] !== 0;
  return {
    challenge: Buffer.from(challenge),
    attestationSecurityLevel: number(items[1]),
    keymasterSecurityLevel: number(items[3]),
    deviceLocked,
    verifiedBootState,
  };
}
function serialHex(cert: X509Certificate): string { return cert.serialNumber.toLowerCase().replace(/^0+/, '') || '0'; }
function checkCertificateDates(cert: X509Certificate): void {
  const now = Date.now();
  if (now < Date.parse(cert.validFrom) || now > Date.parse(cert.validTo)) throw new ApiError('The Android hardware attestation certificate is expired or not yet valid. Update Google Play system services and try again.', 403);
}
let trustCache: {
  expiresAt: number;
  roots: X509Certificate[];
  revoked: Set<string>;
  rootEtag?: string;
  statusEtag?: string;
} | undefined;
let trustInFlight: Promise<{ roots: X509Certificate[]; revoked: Set<string> }> | undefined;

async function googleTrust(): Promise<{ roots: X509Certificate[]; revoked: Set<string> }> {
  if (trustCache && trustCache.expiresAt > Date.now()) return trustCache;
  if (trustInFlight) return trustInFlight;

  trustInFlight = (async () => {
    try {
      const rootHeaders: Record<string, string> = { accept: 'application/json' };
      const statusHeaders: Record<string, string> = { accept: 'application/json' };
      if (trustCache?.rootEtag) rootHeaders['if-none-match'] = trustCache.rootEtag;
      if (trustCache?.statusEtag) statusHeaders['if-none-match'] = trustCache.statusEtag;

      const [rootResponse, statusResponse] = await Promise.all([
        fetch('https://android.googleapis.com/attestation/root', {
          headers: rootHeaders,
          signal: AbortSignal.timeout(5000),
        }),
        fetch('https://android.googleapis.com/attestation/status', {
          headers: statusHeaders,
          signal: AbortSignal.timeout(5000),
        }),
      ]);

      let roots = trustCache?.roots;
      if (rootResponse.status === 304 && trustCache) {
        roots = trustCache.roots;
      } else if (rootResponse.ok) {
        const rootJson = await rootResponse.json() as unknown;
        if (!Array.isArray(rootJson) || rootJson.length < 1) throw new Error('Google attestation trust data incomplete');
        roots = rootJson.map((pem) => {
          if (typeof pem !== 'string' || !pem.includes('BEGIN CERTIFICATE')) throw new Error('Invalid Google trust anchor encoding');
          return new X509Certificate(pem);
        });
      } else {
        throw new Error('Google attestation trust service unavailable');
      }

      let revoked = trustCache?.revoked;
      if (statusResponse.status === 304 && trustCache) {
        revoked = trustCache.revoked;
      } else if (statusResponse.ok) {
        const statusJson = await statusResponse.json() as { entries?: Record<string, unknown> };
        if (!statusJson.entries || typeof statusJson.entries !== 'object') throw new Error('Google attestation trust data incomplete');
        revoked = new Set(Object.keys(statusJson.entries).map((value) => value.toLowerCase().replace(/^0+/, '') || '0'));
      } else {
        throw new Error('Google attestation trust service unavailable');
      }

      trustCache = {
        expiresAt: Date.now() + 15 * 60_000,
        roots: roots!,
        revoked: revoked!,
        rootEtag: rootResponse.headers.get('etag') || trustCache?.rootEtag,
        statusEtag: statusResponse.headers.get('etag') || trustCache?.statusEtag,
      };
      return trustCache;
    } catch {
      throw new ApiError('Google Android attestation trust or revocation data could not be checked. No hardware verification is available right now.', 503);
    } finally {
      trustInFlight = undefined;
    }
  })();

  return trustInFlight;
}
async function verifyAndroidCertificateChain(chainBytes: Buffer[]): Promise<X509Certificate[]> {
  if (!chainBytes.length || chainBytes.length > 8) throw new ApiError('The Android attestation certificate chain is missing or too long.', 403);
  const certificates = chainBytes.map((bytes) => new X509Certificate(bytes));
  const { roots, revoked } = await googleTrust();
  for (const cert of certificates) {
    checkCertificateDates(cert);
    if (revoked.has(serialHex(cert))) throw new ApiError('The Android hardware attestation certificate has been revoked or suspended by Google.', 403);
  }
  for (let i = 0; i < certificates.length - 1; i++) {
    if (!certificates[i + 1].ca || certificates[i].issuer !== certificates[i + 1].subject || !certificates[i].verify(certificates[i + 1].publicKey)) {
      throw new ApiError('The Android hardware attestation certificate chain is invalid.', 403);
    }
  }
  const last = certificates[certificates.length - 1];
  const includedRoot = roots.find((root) => root.fingerprint256 === last.fingerprint256);
  const trustedRoot = includedRoot ?? roots.find((root) => last.issuer === root.subject && last.verify(root.publicKey));
  if (!trustedRoot) throw new ApiError('The Android attestation chain does not terminate at a current Google hardware attestation root.', 403);
  if (!trustedRoot.ca || (!includedRoot && !last.verify(trustedRoot.publicKey))) throw new ApiError('The Google hardware attestation root signature is invalid.', 403);
  return certificates;
}
function verifyCredentialPublicKey(cose: CborValue, leaf: X509Certificate): void {
  if (!(cose instanceof Map)) throw new ApiError('The attested credential public key is invalid.');
  const kty = mapValue(cose, 1); const alg = mapValue(cose, 3);
  const jwk = leaf.publicKey.export({ format: 'jwk' }) as { kty?: string; crv?: string; x?: string; y?: string; n?: string; e?: string };
  if (kty === 2 && alg === -7 && jwk.kty === 'EC' && jwk.crv === 'P-256' &&
      mapValue(cose, -2) instanceof Buffer && mapValue(cose, -3) instanceof Buffer) {
    const x = b64url(mapValue(cose, -2) as Buffer); const y = b64url(mapValue(cose, -3) as Buffer);
    if (x === jwk.x && y === jwk.y) return;
  }
  if (kty === 3 && alg === -257 && jwk.kty === 'RSA' &&
      mapValue(cose, -1) instanceof Buffer && mapValue(cose, -2) instanceof Buffer &&
      b64url(mapValue(cose, -1) as Buffer) === jwk.n && b64url(mapValue(cose, -2) as Buffer) === jwk.e) return;
  throw new ApiError('The attested WebAuthn credential key does not match the Android attestation certificate.', 403);
}
export async function verifyAndroidKeyAttestation(
  attestationObjectB64: string, clientDataJsonB64: string, expectedChallenge: Buffer
): Promise<void> {
  if (attestationObjectB64.length > 100_000 || clientDataJsonB64.length > 20_000) throw new ApiError('The WebAuthn attestation is too large.', 413);
  let attestationBytes: Buffer; let clientDataBytes: Buffer;
  if (!/^[A-Za-z0-9_-]+$/.test(attestationObjectB64) || !/^[A-Za-z0-9_-]+$/.test(clientDataJsonB64)) {
    throw new ApiError('The WebAuthn attestation encoding is invalid.');
  }
  let decodedObject: { value: CborValue; offset: number };
  try {
    attestationBytes = Buffer.from(attestationObjectB64, 'base64url');
    clientDataBytes = Buffer.from(clientDataJsonB64, 'base64url');
    decodedObject = decodeCbor(attestationBytes);
  } catch { throw new ApiError('The WebAuthn attestation encoding is invalid.'); }
  if (decodedObject.offset !== attestationBytes.length) throw new ApiError('The Android attestation CBOR contains trailing data.');
  const decoded = decodedObject.value;
  const fmt = mapValue(decoded, 'fmt'); const authData = mapValue(decoded, 'authData'); const attStmt = mapValue(decoded, 'attStmt');
  if (fmt !== 'android-key' || !(authData instanceof Buffer) || !(attStmt instanceof Map)) {
    throw new ApiError('This phone did not provide Android hardware Key Attestation. Use an Android device that supports hardware-backed attestation in official Chrome.', 403);
  }
  let clientData: { type?: string; challenge?: string; origin?: string; crossOrigin?: boolean };
  try { clientData = JSON.parse(clientDataBytes.toString('utf8')) as typeof clientData; }
  catch { throw new ApiError('The WebAuthn client data is invalid.'); }
  if (clientData.type !== 'webauthn.create' || clientData.origin !== ORIGIN || clientData.crossOrigin === true ||
      clientData.challenge !== b64url(expectedChallenge)) {
    throw new ApiError('The WebAuthn origin or challenge does not match this capture.', 403);
  }
  if (authData.length < 55 || !authData.subarray(0, 32).equals(sha256(RP_ID)) || !(authData[32] & 0x01) || !(authData[32] & 0x04) || !(authData[32] & 0x40)) {
    throw new ApiError('The Android authenticator data is incomplete or belongs to another site.', 403);
  }
  const credentialIdLength = authData.readUInt16BE(53);
  const coseOffset = 55 + credentialIdLength;
  if (!credentialIdLength || coseOffset >= authData.length) throw new ApiError('The attested WebAuthn credential data is truncated.', 403);
  const cose = decodeCbor(authData, coseOffset).value;
  const x5cValue = mapValue(attStmt, 'x5c');
  const signature = mapValue(attStmt, 'sig');
  if (!Array.isArray(x5cValue) || !x5cValue.every((value) => value instanceof Buffer) || !(signature instanceof Buffer)) {
    throw new ApiError('The Android Key Attestation certificate chain or signature is missing.', 403);
  }
  const chain = await verifyAndroidCertificateChain(x5cValue as Buffer[]);
  const leaf = chain[0];
  const description = androidKeyDescription(leaf);
  const clientDataHash = sha256(clientDataBytes);
  if (!description.challenge.equals(clientDataHash)) throw new ApiError('The Android attestation challenge does not bind this WebAuthn request.', 403);
  if (description.attestationSecurityLevel < 1 || description.attestationSecurityLevel > 2 ||
      description.keymasterSecurityLevel < 1 || description.keymasterSecurityLevel > 2) {
    throw new ApiError('This device did not prove a hardware-backed Android Keystore. Software-only attestation is not accepted.', 403);
  }
  if (!description.deviceLocked || description.verifiedBootState !== 0) {
    throw new ApiError('Android hardware attestation reports an unlocked device or a boot state other than Verified. Lock the bootloader and install official signed firmware.', 403);
  }
  verifyCredentialPublicKey(cose, leaf);
  const signedBytes = Buffer.concat([authData, clientDataHash]);
  const attestationAlgorithm = mapValue(attStmt, 'alg');
  if (attestationAlgorithm !== mapValue(cose, 3)) {
    throw new ApiError('The Android attestation signature algorithm does not match the credential key.', 403);
  }
  if (attestationAlgorithm !== -7 && attestationAlgorithm !== -257 && attestationAlgorithm !== -8) {
    throw new ApiError('The Android Key Attestation uses an unsupported signature algorithm.', 403);
  }
  const validSignature = attestationAlgorithm === -8
    ? cryptoVerify(null, signedBytes, leaf.publicKey, signature)
    : cryptoVerify('sha256', signedBytes, leaf.publicKey, signature);
  if (!validSignature) throw new ApiError('The Android Key Attestation signature is invalid.', 403);
}
export function expectedWebAuthnChallenge(ciphertextSha256: string, nonce: string, requestId: string): Buffer {
  if (!/^[0-9a-f]{64}$/i.test(ciphertextSha256) || !/^[0-9a-f]{20}$/i.test(requestId)) throw new ApiError('Invalid ciphertext hash or request ID.');
  return sha256(Buffer.from(ciphertextSha256 + nonce + requestId, 'utf8'));
}
function geoDistanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const radians = (value: number) => value * Math.PI / 180;
  const dLat = radians(lat2 - lat1); const dLon = radians(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(radians(lat1)) * Math.cos(radians(lat2)) * Math.sin(dLon / 2) ** 2;
  return 6371.0088 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
export interface IpGeoDetails {
  clientIp: string | null;
  ipCity: string | null;
  ipRegion: string | null;
  ipCountry: string | null;
  ipGeoDistanceKm: number | null;
}
function decodeIpGeoHeader(value: string): string | null {
  if (!value) return null;
  try { return decodeURIComponent(value); }
  catch { return value; }
}
export function getIpGeoDistance(req: ApiRequest, location: Record<string, unknown>): IpGeoDetails {
  const parseCoordinate = (raw: unknown): number => {
    if (typeof raw !== 'string' && typeof raw !== 'number') return Number.NaN;
    if (typeof raw === 'string' && !raw.trim()) return Number.NaN;
    return Number(raw);
  };
  const latitude = parseCoordinate(location.latitude);
  const longitude = parseCoordinate(location.longitude);
  const accuracy = parseCoordinate(location.accuracyMeters);

  // GPS remains mandatory and is validated independently of edge geolocation.
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude) ||
      latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180 ||
      !Number.isFinite(accuracy) || accuracy <= 0 || accuracy > 100) {
    throw new ApiError('Valid precise GPS location with accuracy of 100 metres or better is required.', 403);
  }

  const edgeLatitude = parseCoordinate(readHeader(req, 'x-vercel-ip-latitude'));
  const edgeLongitude = parseCoordinate(readHeader(req, 'x-vercel-ip-longitude'));
  const validEdgeCoordinates = Number.isFinite(edgeLatitude) && Number.isFinite(edgeLongitude) &&
    edgeLatitude >= -90 && edgeLatitude <= 90 && edgeLongitude >= -180 && edgeLongitude <= 180;
  const forwardedFor = readHeader(req, 'x-forwarded-for');
  const forwardedClientIp = forwardedFor.split(',')[0]?.trim();
  const realClientIp = readHeader(req, 'x-real-ip');

  return {
    clientIp: forwardedClientIp || realClientIp || null,
    ipCity: decodeIpGeoHeader(readHeader(req, 'x-vercel-ip-city')),
    ipRegion: decodeIpGeoHeader(readHeader(req, 'x-vercel-ip-country-region')),
    ipCountry: readHeader(req, 'x-vercel-ip-country') || null,
    ipGeoDistanceKm: validEdgeCoordinates
      ? Math.round(geoDistanceKm(latitude, longitude, edgeLatitude, edgeLongitude) * 100) / 100
      : null,
  };
}
export function signServerReceipt(payload: Record<string, unknown>): { payload: Record<string, unknown>; signature: string } {
  const key = getReceiptPrivateKey();
  return { payload, signature: cryptoSign(null, Buffer.from(JSON.stringify(payload)), key).toString('base64url') };
}
