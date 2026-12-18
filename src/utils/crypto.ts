import nacl from 'tweetnacl';
import { createRequestConfirmationId, type CaptureMetadata } from './capture';

const MAGIC = new TextEncoder().encode('CAPTURE3');
const KEY_LENGTH = 32;
const NONCE_LENGTH = nacl.box.nonceLength;
const FIXED_HEADER_LENGTH = 8 + KEY_LENGTH + KEY_LENGTH + NONCE_LENGTH + 4;
const MAX_RECEIPT_BYTES = 32_768;

export interface ServerReceiptPayload {
  challengeId: string;
  nonce: string;
  requestId: string;
  ciphertextSha256: string;
  serverCapturedAt: string;
  hardwareAttested: true;
  deviceLocked: true;
  verifiedBoot: 'Verified';
  clientIp: string | null;
  ipCity: string | null;
  ipRegion: string | null;
  ipCountry: string | null;
  ipGeoDistanceKm: number | null;
  browserHeadersMatched: true;
}
export interface ServerReceipt {
  payload: ServerReceiptPayload;
  signature: string;
}
export interface CaptureDraft {
  recipientPublicKey: Uint8Array;
  ephemeralPublicKey: Uint8Array;
  nonce: Uint8Array;
  ciphertext: Uint8Array;
  ciphertextSha256: string;
}
export interface DecryptedCapture {
  image: Blob;
  metadata: CaptureMetadata;
  serverReceipt: ServerReceipt;
  receiptVerified: true;
  imageHashVerified: true;
  formatVersion: 3;
}
export interface KeyPair { publicKey: string; secretKey: string; }

export const toBase64 = (bytes: Uint8Array): string =>
  btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(''));
export const fromBase64 = (base64: string): Uint8Array => {
  try { return Uint8Array.from(atob(base64), (char) => char.charCodeAt(0)); }
  catch { throw new Error('The request key has an invalid base64 encoding.'); }
};
const fromBase64Url = (value: string): Uint8Array => {
  const normalized = value.replace(/-/g, '+').replace(/_/g, '/');
  return fromBase64(normalized + '='.repeat((4 - normalized.length % 4) % 4));
};
const toArrayBuffer = (bytes: Uint8Array): ArrayBuffer => {
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  return buffer;
};
export const generateKeyPair = (): KeyPair => {
  const pair = nacl.box.keyPair();
  return { publicKey: toBase64(pair.publicKey), secretKey: toBase64(pair.secretKey) };
};
const sha256 = async (bytes: Uint8Array): Promise<Uint8Array> => new Uint8Array(await crypto.subtle.digest('SHA-256', toArrayBuffer(bytes)));
const sha256Hex = async (bytes: Uint8Array): Promise<string> =>
  Array.from(await sha256(bytes), (byte) => byte.toString(16).padStart(2, '0')).join('');

export async function encryptCaptureDraft(
  imageBlob: Blob, metadata: CaptureMetadata, publicKeyBase64: string
): Promise<CaptureDraft> {
  const recipientPublicKey = fromBase64(publicKeyBase64);
  if (recipientPublicKey.length !== nacl.box.publicKeyLength) throw new Error('Invalid recipient public key.');
  if (!imageBlob.type.startsWith('image/') || !imageBlob.size) throw new Error('The capture image is empty or unsupported.');
  const imageBytes = new Uint8Array(await imageBlob.arrayBuffer());
  if (imageBytes.length !== metadata.image.sizeBytes || !Number.isFinite(metadata.image.width) || !Number.isFinite(metadata.image.height) || metadata.image.width <= 0 || metadata.image.height <= 0) {
    throw new Error('The captured image changed before encryption. Retake the photo.');
  }
  if (await sha256Hex(imageBytes) !== metadata.image.sha256) throw new Error('The captured image hash changed. Retake the photo.');
  const requestId = await createRequestConfirmationId(publicKeyBase64);
  if (metadata.requestId !== requestId) throw new Error('This capture does not match the request link.');
  if (!Number.isFinite(metadata.location.accuracyMeters) || metadata.location.accuracyMeters <= 0 || metadata.location.accuracyMeters > 100) {
    throw new Error('Precise location with accuracy of 100 metres or better is required.');
  }
  const checks = metadata.integrityChecks;
  if (!checks || !checks.browserIdentityMatched || !checks.mobilePlatform ||
      checks.webdriverDetected || !checks.cameraStreamLive || !checks.cameraFrameAdvanced ||
      !checks.pixelBurstPassed || !checks.pixelProbeResponded || checks.cameraLabelFlagged ||
      !checks.pageVisible || !checks.locationFresh || !checks.locationValid) {
    throw new Error('One or more capture signals failed. Restart capture on a supported Android phone.');
  }

  const metadataBytes = new TextEncoder().encode(JSON.stringify(metadata));
  const plaintext = new Uint8Array(4 + metadataBytes.length + imageBytes.length);
  new DataView(plaintext.buffer).setUint32(0, metadataBytes.length, false);
  plaintext.set(metadataBytes, 4);
  plaintext.set(imageBytes, 4 + metadataBytes.length);
  const ephemeral = nacl.box.keyPair();
  const nonce = nacl.randomBytes(NONCE_LENGTH);
  const ciphertext = nacl.box(plaintext, nonce, recipientPublicKey, ephemeral.secretKey);
  return {
    recipientPublicKey,
    ephemeralPublicKey: ephemeral.publicKey,
    nonce,
    ciphertext,
    ciphertextSha256: await sha256Hex(ciphertext),
  };
}

export function assembleCapturePackage(draft: CaptureDraft, receipt: ServerReceipt): Uint8Array {
  if (!receipt?.payload || !receipt.signature || receipt.payload.ciphertextSha256 !== draft.ciphertextSha256) {
    throw new Error('The server receipt does not match this encrypted photo.');
  }
  const receiptBytes = new TextEncoder().encode(JSON.stringify(receipt));
  if (!receiptBytes.length || receiptBytes.length > MAX_RECEIPT_BYTES) throw new Error('The server receipt is invalid or too large.');
  if (draft.recipientPublicKey.length !== KEY_LENGTH || draft.ephemeralPublicKey.length !== KEY_LENGTH || draft.nonce.length !== NONCE_LENGTH || draft.ciphertext.length < nacl.box.overheadLength || draft.ciphertext.length > 0xffffffff) throw new Error('The encrypted capture header is invalid.');
  const totalLength = FIXED_HEADER_LENGTH + draft.ciphertext.length + 4 + receiptBytes.length;
  const packaged = new Uint8Array(totalLength);
  let offset = 0;
  packaged.set(MAGIC, offset); offset += MAGIC.length;
  packaged.set(draft.recipientPublicKey, offset); offset += KEY_LENGTH;
  packaged.set(draft.ephemeralPublicKey, offset); offset += KEY_LENGTH;
  packaged.set(draft.nonce, offset); offset += NONCE_LENGTH;
  new DataView(packaged.buffer).setUint32(offset, draft.ciphertext.length, false); offset += 4;
  packaged.set(draft.ciphertext, offset); offset += draft.ciphertext.length;
  new DataView(packaged.buffer).setUint32(offset, receiptBytes.length, false); offset += 4;
  packaged.set(receiptBytes, offset);
  return packaged;
}

export function extractRecipientPublicKey(packagedData: Uint8Array): string | null {
  if (packagedData.length < FIXED_HEADER_LENGTH || !MAGIC.every((byte, index) => packagedData[index] === byte)) return null;
  const key = packagedData.slice(8, 8 + KEY_LENGTH);
  return key.length === KEY_LENGTH ? toBase64(key) : null;
}

export async function verifyServerReceipt(receipt: ServerReceipt, ciphertextSha256: string): Promise<boolean> {
  const encodedKey = import.meta.env.VITE_CAPTURE_RECEIPT_PUBLIC_KEY as string | undefined;
  if (!encodedKey || !receipt?.payload || typeof receipt.signature !== 'string' || !/^[A-Za-z0-9_-]{80,100}$/.test(receipt.signature) ||
      receipt.payload.ciphertextSha256 !== ciphertextSha256) return false;
  try {
    const publicKey = await crypto.subtle.importKey(
      'spki', toArrayBuffer(fromBase64(encodedKey)), { name: 'Ed25519' }, false, ['verify']
    );
    return crypto.subtle.verify(
      { name: 'Ed25519' }, publicKey, toArrayBuffer(fromBase64Url(receipt.signature)),
      toArrayBuffer(new TextEncoder().encode(JSON.stringify(receipt.payload)))
    );
  } catch { return false; }
}

export async function decryptImage(packagedData: Uint8Array, secretKeyBase64: string): Promise<DecryptedCapture> {
  const secretKey = fromBase64(secretKeyBase64);
  if (secretKey.length !== nacl.box.secretKeyLength) throw new Error('Invalid private key.');
  if (packagedData.length < FIXED_HEADER_LENGTH + nacl.box.overheadLength + 4 ||
      !MAGIC.every((byte, index) => packagedData[index] === byte)) {
    throw new Error('Unsupported file. Only current CAPTURE3 files with server receipts are accepted; older formats are not supported.');
  }
  let offset = 8;
  const recipientPublicKey = packagedData.slice(offset, offset + KEY_LENGTH); offset += KEY_LENGTH;
  const keyPair = nacl.box.keyPair.fromSecretKey(secretKey);
  if (!nacl.verify(recipientPublicKey, keyPair.publicKey)) throw new Error('This file belongs to a different request key.');
  const ephemeralPublicKey = packagedData.slice(offset, offset + KEY_LENGTH); offset += KEY_LENGTH;
  const nonce = packagedData.slice(offset, offset + NONCE_LENGTH); offset += NONCE_LENGTH;
  const view = new DataView(packagedData.buffer, packagedData.byteOffset, packagedData.byteLength);
  const ciphertextLength = view.getUint32(offset, false); offset += 4;
  if (ciphertextLength < nacl.box.overheadLength || ciphertextLength > packagedData.length - offset - 4) {
    throw new Error('CAPTURE3 ciphertext length is invalid.');
  }
  const ciphertext = packagedData.slice(offset, offset + ciphertextLength); offset += ciphertextLength;
  const receiptLength = view.getUint32(offset, false); offset += 4;
  if (!receiptLength || receiptLength > MAX_RECEIPT_BYTES || offset + receiptLength !== packagedData.length) {
    throw new Error('CAPTURE3 server receipt length is invalid.');
  }
  let receipt: ServerReceipt;
  try { receipt = JSON.parse(new TextDecoder().decode(packagedData.slice(offset))) as ServerReceipt; }
  catch { throw new Error('The server receipt cannot be read.'); }
  const ciphertextHash = await sha256Hex(ciphertext);
  if (!(await verifyServerReceipt(receipt, ciphertextHash))) {
    throw new Error('Server receipt verification failed. The file may have been altered or its signing key is not configured.');
  }
  if (receipt.payload.requestId !== await createRequestConfirmationId(toBase64(recipientPublicKey))) {
    throw new Error('The server receipt is bound to a different request.');
  }
  const plaintext = nacl.box.open(ciphertext, nonce, ephemeralPublicKey, secretKey);
  if (!plaintext) throw new Error('Decryption failed. The request key is incorrect or the file was modified.');
  if (plaintext.length < 5) throw new Error('CAPTURE3 encrypted payload is incomplete.');
  const metadataLength = new DataView(plaintext.buffer, plaintext.byteOffset, plaintext.byteLength).getUint32(0, false);
  if (!metadataLength || metadataLength > plaintext.length - 4) throw new Error('CAPTURE3 metadata length is invalid.');
  let metadata: CaptureMetadata;
  try { metadata = JSON.parse(new TextDecoder().decode(plaintext.slice(4, 4 + metadataLength))) as CaptureMetadata; }
  catch { throw new Error('CAPTURE3 metadata could not be decoded.'); }
  const imageBytes = plaintext.slice(4 + metadataLength);
  if (!metadata || metadata.schemaVersion !== 3 || !metadata.image?.sha256 ||
      !metadata.capturedAt || !metadata.location) {
    throw new Error('CAPTURE3 metadata is incomplete or does not match the server receipt.');
  }
  if (metadata.requestId !== receipt.payload.requestId) {
    throw new Error('The encrypted capture metadata request ID does not match the signed server receipt.');
  }
  const actualImageHash = await sha256Hex(imageBytes);
  if (actualImageHash !== metadata.image.sha256 || imageBytes.length !== metadata.image.sizeBytes) {
    throw new Error('The encrypted photo does not match its metadata integrity hash or size.');
  }
  return {
    image: new Blob([imageBytes], { type: metadata.image.mimeType || 'image/jpeg' }),
    metadata,
    serverReceipt: receipt,
    receiptVerified: true,
    imageHashVerified: true,
    formatVersion: 3,
  };
}
