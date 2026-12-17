import nacl from 'tweetnacl';
import { createRequestConfirmationId, type CaptureMetadata } from './capture';

const MAGIC = new TextEncoder().encode('CAPTURE2');
const PUBLIC_KEY_LENGTH = 32;
const NONCE_LENGTH = nacl.box.nonceLength;
const HEADER_LENGTH = MAGIC.length + PUBLIC_KEY_LENGTH + NONCE_LENGTH;

export interface DecryptedCapture {
  image: Blob;
  metadata: CaptureMetadata | null;
  metadataIntegrity: 'verified' | 'failed' | 'legacy';
  formatVersion: 1 | 2;
}

export const toBase64 = (bytes: Uint8Array): string =>
  btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(''));

export const fromBase64 = (base64: string): Uint8Array =>
  Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));

export interface KeyPair {
  publicKey: string;
  secretKey: string;
}

export const generateKeyPair = (): KeyPair => {
  const pair = nacl.box.keyPair();
  return { publicKey: toBase64(pair.publicKey), secretKey: toBase64(pair.secretKey) };
};

const sha256Hex = async (bytes: Uint8Array): Promise<string> => {
  const digest = await crypto.subtle.digest('SHA-256', bytes as BufferSource);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
};

export const encryptImage = async (imageBlob: Blob, publicKeyBase64: string): Promise<Uint8Array> => {
  const imageData = new Uint8Array(await imageBlob.arrayBuffer());
  const publicKey = fromBase64(publicKeyBase64);
  if (publicKey.length !== nacl.box.publicKeyLength) throw new Error('Invalid recipient public key.');

  const ephemeral = nacl.box.keyPair();
  const nonce = nacl.randomBytes(NONCE_LENGTH);
  const encrypted = nacl.box(imageData, nonce, publicKey, ephemeral.secretKey);
  const result = new Uint8Array(PUBLIC_KEY_LENGTH + NONCE_LENGTH + encrypted.length);
  result.set(ephemeral.publicKey, 0);
  result.set(nonce, PUBLIC_KEY_LENGTH);
  result.set(encrypted, PUBLIC_KEY_LENGTH + NONCE_LENGTH);
  return result;
};

export const encryptCapturePackage = async (
  imageBlob: Blob,
  metadata: CaptureMetadata,
  publicKeyBase64: string
): Promise<Uint8Array> => {
  const publicKey = fromBase64(publicKeyBase64);
  if (publicKey.length !== nacl.box.publicKeyLength) throw new Error('Invalid recipient public key.');

  const imageBytes = new Uint8Array(await imageBlob.arrayBuffer());
  if (!imageBytes.length || !imageBlob.type.startsWith('image/')) {
    throw new Error('The capture image is empty or has an unsupported format.');
  }
  if (metadata.image.sizeBytes !== imageBytes.length ||
      metadata.image.width <= 0 || metadata.image.height <= 0 ||
      !Number.isFinite(metadata.image.width) || !Number.isFinite(metadata.image.height)) {
    throw new Error('The capture image details changed before packaging. Retake the photo.');
  }
  const imageHash = await sha256Hex(imageBytes);
  if (imageHash !== metadata.image.sha256) {
    throw new Error('The image no longer matches its capture report. Retake the photo before packaging.');
  }
  const expectedRequestId = await createRequestConfirmationId(publicKeyBase64);
  if (metadata.requestId !== expectedRequestId) {
    throw new Error('The capture report does not match this request link.');
  }
  const checks = metadata.integrityChecks;
  if (!checks || !checks.browserIdentityMatched || !checks.mobilePlatform ||
      checks.webdriverDetected || !checks.cameraStreamLive || !checks.cameraFrameAdvanced ||
      checks.cameraLabelFlagged || !checks.pageVisible || !checks.locationFresh || !checks.locationValid) {
    throw new Error('The capture checks are incomplete or did not pass. Retake the photo in a supported mobile browser.');
  }

  const metadataBytes = new TextEncoder().encode(JSON.stringify(metadata));
  const plaintext = new Uint8Array(4 + metadataBytes.length + imageBytes.length);
  new DataView(plaintext.buffer).setUint32(0, metadataBytes.length, false);
  plaintext.set(metadataBytes, 4);
  plaintext.set(imageBytes, 4 + metadataBytes.length);

  const ephemeral = nacl.box.keyPair();
  const nonce = nacl.randomBytes(NONCE_LENGTH);
  const encrypted = nacl.box(plaintext, nonce, publicKey, ephemeral.secretKey);
  const result = new Uint8Array(HEADER_LENGTH + encrypted.length);
  result.set(MAGIC, 0);
  result.set(ephemeral.publicKey, MAGIC.length);
  result.set(nonce, MAGIC.length + PUBLIC_KEY_LENGTH);
  result.set(encrypted, HEADER_LENGTH);
  return result;
};

export const decryptImage = async (
  packagedData: Uint8Array,
  secretKeyBase64: string
): Promise<DecryptedCapture> => {
  const secretKey = fromBase64(secretKeyBase64);
  if (secretKey.length !== nacl.box.secretKeyLength) throw new Error('Invalid private key.');
  
  const isV2 = MAGIC.every((byte, index) => packagedData[index] === byte);
  const headerLength = isV2 ? HEADER_LENGTH : PUBLIC_KEY_LENGTH + NONCE_LENGTH;
  if (packagedData.length <= headerLength + nacl.box.overheadLength) {
    throw new Error('Invalid or incomplete encrypted file.');
  }

  const offset = isV2 ? MAGIC.length : 0;
  const ephemeralPublicKey = packagedData.slice(offset, offset + PUBLIC_KEY_LENGTH);
  const nonce = packagedData.slice(offset + PUBLIC_KEY_LENGTH, offset + PUBLIC_KEY_LENGTH + NONCE_LENGTH);
  const encryptedData = packagedData.slice(headerLength);
  const decrypted = nacl.box.open(encryptedData, nonce, ephemeralPublicKey, secretKey);
  if (!decrypted) throw new Error('Decryption failed. The selected key is incorrect or the file was modified.');

  if (!isV2) {
    const imageBuffer = new Uint8Array(decrypted).buffer as ArrayBuffer;
    return {
      image: new Blob([imageBuffer], { type: 'image/jpeg' }),
      metadata: null,
      metadataIntegrity: 'legacy',
      formatVersion: 1,
    };
  }

  if (decrypted.length < 5) throw new Error('Capture package is incomplete.');
  const metadataLength = new DataView(decrypted.buffer, decrypted.byteOffset, decrypted.byteLength).getUint32(0, false);
  if (metadataLength === 0 || metadataLength > decrypted.length - 4) throw new Error('Capture metadata is invalid.');
  
  let metadata: CaptureMetadata;
  try {
    metadata = JSON.parse(new TextDecoder().decode(decrypted.slice(4, 4 + metadataLength))) as CaptureMetadata;
  } catch {
    throw new Error('Capture metadata could not be read.');
  }

  const imageBytes = decrypted.slice(4 + metadataLength);
  if (!metadata || metadata.schemaVersion !== 2 || !metadata.image?.sha256 || !metadata.capturedAt) {
    throw new Error('Unsupported or incomplete capture metadata.');
  }
  const actualHash = await sha256Hex(imageBytes);
  const integrity = actualHash === metadata.image.sha256 ? 'verified' : 'failed';
  if (integrity === 'failed') throw new Error('The image does not match its metadata integrity hash.');

  const imageBuffer = new Uint8Array(imageBytes).buffer as ArrayBuffer;
  return {
    image: new Blob([imageBuffer], { type: metadata.image.mimeType || 'image/jpeg' }),
    metadata,
    metadataIntegrity: integrity,
    formatVersion: 2,
  };
};
