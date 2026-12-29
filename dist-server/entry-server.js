import { renderToString } from "react-dom/server";
import { Link, MemoryRouter, NavLink, Navigate, Route, Routes, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, ArrowLeft, ArrowRight, ArrowUpRight, BriefcaseBusiness, Building2, CalendarDays, Camera, Check, CheckCircle2, ChevronDown, ClipboardCheck, Copy, Download, FileText, Focus, Globe, HelpCircle, Home, Image, Laptop, Link2, LoaderCircle, LockKeyhole, Mail, MapPin, Menu, MessageCircle, Newspaper, PackageCheck, Plus, Scale, Settings, Settings2, ShieldAlert, ShieldCheck, ShoppingBag, Smartphone, Sparkles, Sun, SwitchCamera, Trash2, Truck, Unlock, Upload, UserRound, Users, Wrench, X, Zap, ZapOff } from "lucide-react";
import nacl from "tweetnacl";
import { openDB } from "idb";
import { Fragment, jsx, jsxs } from "react/jsx-runtime";
var LocationAccuracyError = class extends Error {
	accuracyMeters;
	constructor(accuracyMeters) {
		super(`Precise location is required. Your phone returned ±${Math.round(accuracyMeters)} m. Turn on Precise location for this site, then try again.`);
		this.name = "LocationAccuracyError";
		this.accuracyMeters = accuracyMeters;
	}
};
function parseMajorVersion(value) {
	if (!value) return null;
	const match = value.match(/(\d+)/);
	return match ? Number(match[1]) : null;
}
/**
* This is a compatibility allowlist, not device attestation.
* User-agent strings can be spoofed and cannot prove physical camera provenance.
*/
function assessCaptureEligibility() {
	const ua = navigator.userAgent;
	const nav = navigator;
	const isAndroid = /Android/i.test(ua) || /Android/i.test(nav.userAgentData?.platform ?? "");
	const brands = nav.userAgentData?.brands ?? [];
	const chrome = brands.find((item) => item.brand === "Google Chrome");
	const forbidden = brands.some((item) => /Brave|Edge|Opera|Samsung|Vivaldi|DuckDuckGo|Firefox/i.test(item.brand));
	const chromeMajor = parseMajorVersion(chrome?.version ?? null);
	const browserName = chrome ? "Google Chrome" : navigator.vendor || "Unknown browser";
	if (!window.isSecureContext) return {
		allowed: false,
		platform: "Unsupported",
		browser: browserName,
		reason: "HTTPS is required for camera, location and WebAuthn security APIs."
	};
	if (!isAndroid) return {
		allowed: false,
		platform: "Unsupported",
		browser: browserName,
		reason: `Detected ${/iPhone|iPad|iPod/i.test(ua) ? "iOS" : /Windows/i.test(ua) ? "Windows" : /Macintosh|Mac OS/i.test(ua) ? "macOS" : /Linux/i.test(ua) ? "Linux" : "an unrecognized operating system"}. Capture requires an Android phone; iOS, desktop operating systems and tablets are not supported.`
	};
	if (navigator.webdriver) return {
		allowed: false,
		platform: "Android",
		browser: browserName,
		reason: "Browser automation is detected. Open the link directly in the official Chrome app."
	};
	if ("brave" in navigator || forbidden) return {
		allowed: false,
		platform: "Android",
		browser: browserName,
		reason: "A non-standard or privacy-modified Chromium browser was detected. Only official Google Chrome is accepted."
	};
	if (!chrome || chromeMajor === null || chromeMajor < 130) return {
		allowed: false,
		platform: "Android",
		browser: browserName,
		reason: `Detected ${chrome ? `Chrome ${chrome.version}` : "a browser without the official Google Chrome brand"}. Update Google Chrome to version 130 or newer from Google Play.`
	};
	if (!nav.userAgentData?.getHighEntropyValues) return {
		allowed: false,
		platform: "Android",
		browser: browserName,
		reason: "This browser does not expose the required high-entropy Client Hints. Update official Chrome and open the page directly."
	};
	if (navigator.maxTouchPoints < 1 || !window.matchMedia("(pointer: coarse) and (hover: none)").matches) return {
		allowed: false,
		platform: "Android",
		browser: browserName,
		reason: "A touch-first Android phone is required. Desktop mode, remote desktops and devices without a coarse touch pointer are not accepted."
	};
	const cameraMethod = navigator.mediaDevices?.getUserMedia;
	if (!cameraMethod || !Function.prototype.toString.call(cameraMethod).includes("[native code]")) return {
		allowed: false,
		platform: "Android",
		browser: browserName,
		reason: "The native camera API is unavailable or appears to be replaced. Disable camera-modifying extensions or apps and reopen official Chrome."
	};
	if (!navigator.geolocation || !crypto?.subtle) return {
		allowed: false,
		platform: "Android",
		browser: browserName,
		reason: "This browser is missing precise location or Web Crypto support."
	};
	return {
		allowed: true,
		platform: "Android",
		browser: "Google Chrome",
		reason: null
	};
}
async function verifyOfficialAndroidChrome() {
	const initial = assessCaptureEligibility();
	if (!initial.allowed) return {
		allowed: false,
		reason: initial.reason ?? "Unsupported Android browser.",
		chromeVersion: null,
		platformVersion: null,
		model: null
	};
	const nav = navigator;
	try {
		const hints = await nav.userAgentData.getHighEntropyValues([
			"model",
			"platformVersion",
			"fullVersionList"
		]);
		const chrome = (Array.isArray(hints.fullVersionList) ? hints.fullVersionList : []).find((item) => item.brand === "Google Chrome");
		const chromeMajor = parseMajorVersion(chrome?.version ?? null);
		const platform = typeof hints.platform === "string" ? hints.platform : nav.userAgentData?.platform;
		const platformVersion = typeof hints.platformVersion === "string" ? hints.platformVersion : "";
		if (platform !== "Android") return {
			allowed: false,
			reason: `Browser Client Hints report ${platform || "an unknown operating system"}, not Android. Capture is Android-only.`,
			chromeVersion: chrome?.version ?? null,
			platformVersion: platformVersion || null,
			model: typeof hints.model === "string" ? hints.model : null
		};
		if (!chrome || chromeMajor === null || chromeMajor < 130) return {
			allowed: false,
			reason: `Official Google Chrome 130+ could not be confirmed. Reported version: ${chrome?.version ?? "not provided"}. Update Chrome from Google Play.`,
			chromeVersion: chrome?.version ?? null,
			platformVersion: platformVersion || null,
			model: typeof hints.model === "string" ? hints.model : null
		};
		if (!platformVersion) return {
			allowed: false,
			reason: "Android platform version was not exposed by Chrome. Update Chrome and Google Play system components, then retry.",
			chromeVersion: chrome.version ?? null,
			platformVersion: null,
			model: typeof hints.model === "string" ? hints.model : null
		};
		return {
			allowed: true,
			reason: "Official Android Chrome environment checks passed.",
			chromeVersion: chrome.version ?? null,
			platformVersion,
			model: typeof hints.model === "string" ? hints.model : null
		};
	} catch {
		return {
			allowed: false,
			reason: "Chrome could not provide full browser and Android version details. Update official Chrome and retry.",
			chromeVersion: null,
			platformVersion: null,
			model: null
		};
	}
}
async function createRequestConfirmationId(publicKey) {
	return (await sha256Hex$1(publicKey)).slice(0, 20);
}
function isKnownVirtualCameraLabel(label) {
	return /(virtual camera|obs virtual|manycam|droidcam|snap camera|xsplit|iriun|ivcam|fakecam|screen capture camera|usb camera|uvc|hdmi|capture card|external camera|cam link)/i.test(label);
}
function collectCaptureIntegrityChecks(track, location, cameraFrameAdvanced, pixelBurstPassed, pixelProbeResponded) {
	const eligibility = assessCaptureEligibility();
	const injectedWindow = window;
	const injectedDocument = document;
	const automationSignals = [];
	if ("__playwright" in injectedWindow || "playwright" in injectedWindow) automationSignals.push("Playwright marker");
	if ("__puppeteer" in injectedWindow || "puppeteer" in injectedWindow) automationSignals.push("Puppeteer marker");
	if ("Cypress" in injectedWindow) automationSignals.push("Cypress marker");
	if ("__selenium_unwrapped" in injectedWindow || "$cdc_asdjflasutopfhvcZLmcfl_" in injectedDocument) automationSignals.push("Browser automation marker");
	const locationAgeMs = Date.now() - new Date(location.acquiredAt).getTime();
	const locationValid = Number.isFinite(location.latitude) && Number.isFinite(location.longitude) && location.latitude >= -90 && location.latitude <= 90 && location.longitude >= -180 && location.longitude <= 180 && Number.isFinite(location.accuracyMeters) && location.accuracyMeters > 0 && location.accuracyMeters <= 100;
	return {
		browserIdentityMatched: eligibility.allowed,
		mobilePlatform: eligibility.platform === "Android",
		webdriverDetected: Boolean(navigator.webdriver),
		automationSignals,
		cameraStreamLive: track.readyState === "live" && track.enabled && !track.muted,
		cameraFrameAdvanced,
		cameraLabelAvailable: Boolean(track.label),
		cameraLabelFlagged: isKnownVirtualCameraLabel(track.label || ""),
		pageVisible: document.visibilityState === "visible",
		locationFresh: Number.isFinite(locationAgeMs) && locationAgeMs >= -5e3 && locationAgeMs <= 12e4,
		locationValid,
		pixelBurstPassed,
		pixelProbeResponded
	};
}
function requestCurrentLocation(onAccuracyUpdate) {
	return new Promise((resolve, reject) => {
		const LOCATION_WAIT_MS = 6e4;
		let watchId = null;
		let timeoutId = null;
		let settled = false;
		let bestPosition = null;
		const cleanup = () => {
			if (watchId !== null) navigator.geolocation.clearWatch(watchId);
			if (timeoutId !== null) window.clearTimeout(timeoutId);
		};
		const finish = (callback) => {
			if (settled) return;
			settled = true;
			cleanup();
			callback();
		};
		const toMetadata = (position) => {
			const { coords, timestamp } = position;
			return {
				latitude: coords.latitude,
				longitude: coords.longitude,
				accuracyMeters: coords.accuracy,
				altitudeMeters: coords.altitude,
				altitudeAccuracyMeters: coords.altitudeAccuracy,
				headingDegrees: coords.heading,
				speedMetersPerSecond: coords.speed,
				acquiredAt: new Date(timestamp).toISOString()
			};
		};
		timeoutId = window.setTimeout(() => {
			finish(() => {
				if (bestPosition) reject(new LocationAccuracyError(bestPosition.coords.accuracy));
				else reject(/* @__PURE__ */ new Error("Your phone could not determine its location. Check location services, move outdoors or near a window, and try again."));
			});
		}, LOCATION_WAIT_MS);
		try {
			watchId = navigator.geolocation.watchPosition((position) => {
				if (settled) return;
				const accuracy = position.coords.accuracy;
				if (!Number.isFinite(accuracy) || accuracy <= 0) return;
				if (!bestPosition || accuracy < bestPosition.coords.accuracy) {
					bestPosition = position;
					onAccuracyUpdate?.(accuracy);
				}
				if (accuracy <= 100) finish(() => resolve(toMetadata(position)));
			}, (error) => {
				if (settled || error.code !== error.PERMISSION_DENIED) return;
				const messages = {
					1: "Location permission was denied. Allow location access for this site and enable Precise location in your phone settings.",
					2: "Your phone could not determine its location yet. Move outdoors or near a window and try again.",
					3: "Location is taking longer than expected. Keep the page open while your phone searches for GPS."
				};
				finish(() => reject(new Error(messages[error.code] ?? "Unable to obtain device location.")));
			}, {
				enableHighAccuracy: true,
				timeout: 2e4,
				maximumAge: 0
			});
		} catch {
			finish(() => reject(/* @__PURE__ */ new Error("This browser could not start location tracking. Check its location permissions and try again.")));
		}
	});
}
async function sha256Hex$1(data) {
	const bytes = typeof data === "string" ? new TextEncoder().encode(data) : data instanceof Uint8Array ? data : new Uint8Array(data);
	const digest = await crypto.subtle.digest("SHA-256", bytes);
	return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}
async function buildCaptureMetadata(image, dimensions, track, location, publicKey, cameraFrameAdvanced = true, session, pixelEvidence) {
	const nav = navigator;
	const uaData = nav.userAgentData;
	let hints = {};
	if (uaData?.getHighEntropyValues) try {
		hints = await uaData.getHighEntropyValues([
			"architecture",
			"model",
			"platformVersion",
			"uaFullVersion",
			"fullVersionList"
		]);
	} catch {}
	const settings = track.getSettings();
	const capabilities = track.getCapabilities();
	const imageBytes = await image.arrayBuffer();
	const publicKeyFingerprint = await sha256Hex$1(publicKey);
	const brands = uaData?.brands ?? [];
	const fallbackChrome = /Chrome\/(\d+)/i.exec(navigator.userAgent);
	const fallbackBrowser = fallbackChrome ? {
		name: "Chrome",
		version: fallbackChrome[1]
	} : {
		name: "Browser",
		version: null
	};
	const browserName = brands.find((item) => !/Not.?A.?Brand/i.test(item.brand))?.brand ?? fallbackBrowser.name;
	const browserVersion = brands.find((item) => item.brand === browserName)?.version ?? fallbackBrowser.version;
	return {
		schemaVersion: 3,
		captureId: crypto.randomUUID(),
		requestId: publicKeyFingerprint.slice(0, 20),
		capturedAt: (/* @__PURE__ */ new Date()).toISOString(),
		timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "Unknown",
		browser: {
			userAgent: navigator.userAgent,
			vendor: navigator.vendor || "Unknown",
			platform: navigator.platform || "Unknown",
			language: navigator.language || "Unknown",
			languages: Array.from(navigator.languages ?? []),
			name: browserName,
			version: browserVersion,
			userAgentHints: hints
		},
		device: {
			model: typeof hints.model === "string" && hints.model ? hints.model : null,
			platformVersion: typeof hints.platformVersion === "string" ? hints.platformVersion : null,
			architecture: typeof hints.architecture === "string" ? hints.architecture : null,
			hardwareConcurrency: navigator.hardwareConcurrency || null,
			deviceMemoryGb: nav.deviceMemory ?? null,
			maxTouchPoints: navigator.maxTouchPoints,
			screen: {
				width: screen.width,
				height: screen.height,
				pixelRatio: window.devicePixelRatio || 1,
				colorDepth: screen.colorDepth,
				orientationType: screen.orientation?.type ?? null,
				orientationAngle: screen.orientation?.angle ?? null
			}
		},
		camera: {
			label: track.label || null,
			deviceIdSha256: settings.deviceId ? await sha256Hex$1(settings.deviceId) : null,
			facingMode: settings.facingMode ?? null,
			width: settings.width ?? dimensions.width,
			height: settings.height ?? dimensions.height,
			frameRate: settings.frameRate ?? null,
			aspectRatio: settings.aspectRatio ?? dimensions.width / dimensions.height,
			torchAvailable: Boolean(capabilities.torch),
			zoomRange: capabilities.zoom ? {
				min: capabilities.zoom.min,
				max: capabilities.zoom.max
			} : null,
			focusMode: settings.focusMode ?? null,
			exposureMode: settings.exposureMode ?? null,
			exposureCompensation: settings.exposureCompensation ?? null
		},
		location,
		pixelEvidence: pixelEvidence ?? {
			frameVariance: 0,
			burstPassed: false,
			probeType: "zoom",
			probeResponded: false
		},
		session,
		integrityChecks: collectCaptureIntegrityChecks(track, location, cameraFrameAdvanced, pixelEvidence?.burstPassed ?? false, pixelEvidence?.probeResponded ?? false),
		image: {
			mimeType: image.type || "image/jpeg",
			width: dimensions.width,
			height: dimensions.height,
			sizeBytes: image.size,
			sha256: await sha256Hex$1(imageBytes)
		},
		limitations: [
			"Google Android Key Attestation verifies the attested key hardware security level, deviceLocked state and Verified Boot claim at attestation time; it is not a guarantee against every runtime exploit.",
			"Browser, native camera, pixel variance and camera-control responses are client-side signals. They can be manipulated by a compromised operating system or browser.",
			"GPS and Vercel IP geolocation are approximate location signals and do not prove the phone was physically at the reported coordinates.",
			"Device model and camera labels are included only when the browser exposes them."
		]
	};
}
function createCaptureFilename(metadata) {
	const date = new Date(metadata.capturedAt);
	return `Capture_${[
		date.getUTCFullYear(),
		String(date.getUTCMonth() + 1).padStart(2, "0"),
		String(date.getUTCDate()).padStart(2, "0"),
		"_",
		String(date.getUTCHours()).padStart(2, "0"),
		String(date.getUTCMinutes()).padStart(2, "0"),
		String(date.getUTCSeconds()).padStart(2, "0")
	].join("")}_${metadata.captureId.slice(0, 8)}.capture`;
}
function createImageFilename(metadata, requestName) {
	if (!metadata) {
		const stamp = (/* @__PURE__ */ new Date()).toISOString().replace(/[:.]/g, "-");
		return `Capture_${requestName.replace(/[^a-z0-9_-]/gi, "_")}_${stamp}.jpg`;
	}
	return `Capture_${new Date(metadata.capturedAt).toISOString().replace(/[:.]/g, "-")}_${metadata.captureId.slice(0, 8)}.jpg`;
}
//#endregion
//#region src/utils/crypto.ts
var MAGIC = new TextEncoder().encode("CAPTURE3");
var KEY_LENGTH = 32;
var NONCE_LENGTH = nacl.box.nonceLength;
var FIXED_HEADER_LENGTH = 8 + KEY_LENGTH + KEY_LENGTH + NONCE_LENGTH + 4;
var MAX_RECEIPT_BYTES = 32768;
var toBase64 = (bytes) => btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(""));
var fromBase64 = (base64) => {
	try {
		return Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
	} catch {
		throw new Error("The request key has an invalid base64 encoding.");
	}
};
var toArrayBuffer = (bytes) => {
	const buffer = new ArrayBuffer(bytes.byteLength);
	new Uint8Array(buffer).set(bytes);
	return buffer;
};
var generateKeyPair = () => {
	const pair = nacl.box.keyPair();
	return {
		publicKey: toBase64(pair.publicKey),
		secretKey: toBase64(pair.secretKey)
	};
};
var sha256 = async (bytes) => new Uint8Array(await crypto.subtle.digest("SHA-256", toArrayBuffer(bytes)));
var sha256Hex = async (bytes) => Array.from(await sha256(bytes), (byte) => byte.toString(16).padStart(2, "0")).join("");
async function encryptCaptureDraft(imageBlob, metadata, publicKeyBase64) {
	const recipientPublicKey = fromBase64(publicKeyBase64);
	if (recipientPublicKey.length !== nacl.box.publicKeyLength) throw new Error("Invalid recipient public key.");
	if (!imageBlob.type.startsWith("image/") || !imageBlob.size) throw new Error("The capture image is empty or unsupported.");
	const imageBytes = new Uint8Array(await imageBlob.arrayBuffer());
	if (imageBytes.length !== metadata.image.sizeBytes || !Number.isFinite(metadata.image.width) || !Number.isFinite(metadata.image.height) || metadata.image.width <= 0 || metadata.image.height <= 0) throw new Error("The captured image changed before encryption. Retake the photo.");
	if (await sha256Hex(imageBytes) !== metadata.image.sha256) throw new Error("The captured image hash changed. Retake the photo.");
	const requestId = await createRequestConfirmationId(publicKeyBase64);
	if (metadata.requestId !== requestId) throw new Error("This capture does not match the request link.");
	if (!Number.isFinite(metadata.location.accuracyMeters) || metadata.location.accuracyMeters <= 0 || metadata.location.accuracyMeters > 100) throw new Error("Precise location with accuracy of 100 metres or better is required.");
	const checks = metadata.integrityChecks;
	if (!checks || !checks.browserIdentityMatched || !checks.mobilePlatform || checks.webdriverDetected || !checks.cameraStreamLive || !checks.cameraFrameAdvanced || !checks.pixelBurstPassed || !checks.pixelProbeResponded || checks.cameraLabelFlagged || !checks.pageVisible || !checks.locationFresh || !checks.locationValid) throw new Error("One or more capture signals failed. Restart capture on a supported Android phone.");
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
		ciphertextSha256: await sha256Hex(ciphertext)
	};
}
function assembleCapturePackage(draft, receipt) {
	if (!receipt?.payload || !receipt.signature || receipt.payload.ciphertextSha256 !== draft.ciphertextSha256) throw new Error("The server receipt does not match this encrypted photo.");
	const receiptBytes = new TextEncoder().encode(JSON.stringify(receipt));
	if (!receiptBytes.length || receiptBytes.length > MAX_RECEIPT_BYTES) throw new Error("The server receipt is invalid or too large.");
	if (draft.recipientPublicKey.length !== KEY_LENGTH || draft.ephemeralPublicKey.length !== KEY_LENGTH || draft.nonce.length !== NONCE_LENGTH || draft.ciphertext.length < nacl.box.overheadLength || draft.ciphertext.length > 4294967295) throw new Error("The encrypted capture header is invalid.");
	const totalLength = FIXED_HEADER_LENGTH + draft.ciphertext.length + 4 + receiptBytes.length;
	const packaged = new Uint8Array(totalLength);
	let offset = 0;
	packaged.set(MAGIC, offset);
	offset += MAGIC.length;
	packaged.set(draft.recipientPublicKey, offset);
	offset += KEY_LENGTH;
	packaged.set(draft.ephemeralPublicKey, offset);
	offset += KEY_LENGTH;
	packaged.set(draft.nonce, offset);
	offset += NONCE_LENGTH;
	new DataView(packaged.buffer).setUint32(offset, draft.ciphertext.length, false);
	offset += 4;
	packaged.set(draft.ciphertext, offset);
	offset += draft.ciphertext.length;
	new DataView(packaged.buffer).setUint32(offset, receiptBytes.length, false);
	offset += 4;
	packaged.set(receiptBytes, offset);
	return packaged;
}
function extractRecipientPublicKey(packagedData) {
	if (packagedData.length < FIXED_HEADER_LENGTH || !MAGIC.every((byte, index) => packagedData[index] === byte)) return null;
	const key = packagedData.slice(8, 8 + KEY_LENGTH);
	return key.length === KEY_LENGTH ? toBase64(key) : null;
}
async function verifyServerReceipt(receipt, ciphertextSha256) {
	return false;
}
async function decryptImage(packagedData, secretKeyBase64) {
	const secretKey = fromBase64(secretKeyBase64);
	if (secretKey.length !== nacl.box.secretKeyLength) throw new Error("Invalid private key.");
	if (packagedData.length < FIXED_HEADER_LENGTH + nacl.box.overheadLength + 4 || !MAGIC.every((byte, index) => packagedData[index] === byte)) throw new Error("Unsupported file. Only current CAPTURE3 files with server receipts are accepted; older formats are not supported.");
	let offset = 8;
	const recipientPublicKey = packagedData.slice(offset, offset + KEY_LENGTH);
	offset += KEY_LENGTH;
	const keyPair = nacl.box.keyPair.fromSecretKey(secretKey);
	if (!nacl.verify(recipientPublicKey, keyPair.publicKey)) throw new Error("This file belongs to a different request key.");
	const ephemeralPublicKey = packagedData.slice(offset, offset + KEY_LENGTH);
	offset += KEY_LENGTH;
	const nonce = packagedData.slice(offset, offset + NONCE_LENGTH);
	offset += NONCE_LENGTH;
	const view = new DataView(packagedData.buffer, packagedData.byteOffset, packagedData.byteLength);
	const ciphertextLength = view.getUint32(offset, false);
	offset += 4;
	if (ciphertextLength < nacl.box.overheadLength || ciphertextLength > packagedData.length - offset - 4) throw new Error("CAPTURE3 ciphertext length is invalid.");
	const ciphertext = packagedData.slice(offset, offset + ciphertextLength);
	offset += ciphertextLength;
	const receiptLength = view.getUint32(offset, false);
	offset += 4;
	if (!receiptLength || receiptLength > MAX_RECEIPT_BYTES || offset + receiptLength !== packagedData.length) throw new Error("CAPTURE3 server receipt length is invalid.");
	let receipt;
	try {
		receipt = JSON.parse(new TextDecoder().decode(packagedData.slice(offset)));
	} catch {
		throw new Error("The server receipt cannot be read.");
	}
	const ciphertextHash = await sha256Hex(ciphertext);
	if (!await verifyServerReceipt(receipt, ciphertextHash)) throw new Error("Server receipt verification failed. The file may have been altered or its signing key is not configured.");
	if (receipt.payload.requestId !== await createRequestConfirmationId(toBase64(recipientPublicKey))) throw new Error("The server receipt is bound to a different request.");
	const plaintext = nacl.box.open(ciphertext, nonce, ephemeralPublicKey, secretKey);
	if (!plaintext) throw new Error("Decryption failed. The request key is incorrect or the file was modified.");
	if (plaintext.length < 5) throw new Error("CAPTURE3 encrypted payload is incomplete.");
	const metadataLength = new DataView(plaintext.buffer, plaintext.byteOffset, plaintext.byteLength).getUint32(0, false);
	if (!metadataLength || metadataLength > plaintext.length - 4) throw new Error("CAPTURE3 metadata length is invalid.");
	let metadata;
	try {
		metadata = JSON.parse(new TextDecoder().decode(plaintext.slice(4, 4 + metadataLength)));
	} catch {
		throw new Error("CAPTURE3 metadata could not be decoded.");
	}
	const imageBytes = plaintext.slice(4 + metadataLength);
	if (!metadata || metadata.schemaVersion !== 3 || !metadata.image?.sha256 || !metadata.capturedAt || !metadata.location) throw new Error("CAPTURE3 metadata is incomplete or does not match the server receipt.");
	if (metadata.requestId !== receipt.payload.requestId) throw new Error("The encrypted capture metadata request ID does not match the signed server receipt.");
	if (await sha256Hex(imageBytes) !== metadata.image.sha256 || imageBytes.length !== metadata.image.sizeBytes) throw new Error("The encrypted photo does not match its metadata integrity hash or size.");
	return {
		image: new Blob([imageBytes], { type: metadata.image.mimeType || "image/jpeg" }),
		metadata,
		serverReceipt: receipt,
		receiptVerified: true,
		imageHashVerified: true,
		formatVersion: 3
	};
}
//#endregion
//#region src/utils/db.ts
var dbPromise;
var getDB = () => {
	if (!dbPromise) dbPromise = openDB("honest-photo-db", 1, { upgrade(db) {
		db.createObjectStore("requests", { keyPath: "id" });
	} });
	return dbPromise;
};
var saveRequest = async (request) => {
	await (await getDB()).put("requests", request);
};
var getAllRequests = async () => {
	return (await getDB()).getAll("requests");
};
var getRequest = async (id) => {
	return (await getDB()).get("requests", id);
};
var deleteRequest = async (id) => {
	await (await getDB()).delete("requests", id);
};
var clearAllRequests = async () => {
	await (await getDB()).clear("requests");
};
//#endregion
//#region src/seo.ts
var SITE_URL = "https://capture.neubofy.in";
var HOME_HOW_TO_STEPS = [
	{
		name: "Create a named request link",
		text: "Enter a clear name such as \"Used laptop check\" and create a link. Your browser creates a private unlock key locally and puts only the public lock key inside the shareable URL."
	},
	{
		name: "The recipient takes a live photo",
		text: "Send the link over WhatsApp, email or SMS. The recipient opens it in official Google Chrome 130+ on a supported Android phone, passes live camera, precise GPS and hardware attestation checks, and saves an encrypted .capture file."
	},
	{
		name: "Unlock and verify privately in your browser",
		text: "The recipient sends the .capture file back to you. Open Unlock in the same browser that created the request to verify the signed receipt and file hash, then decrypt the photo locally."
	}
];
var HOME_FAQS = [
	{
		question: "What is Capture by Neubofy?",
		answer: "Capture by Neubofy is a free, open-source web tool for requesting a fresh live-camera photo using a shareable link. Instead of accepting an old gallery image over chat, the recipient captures a new photo inside supported Android Chrome and sends back an encrypted .capture (CAPTURE3) file that only your browser can unlock and verify."
	},
	{
		question: "Does Capture upload or store my photos on a server?",
		answer: "No. The photo is encrypted on the recipient’s phone before any receipt request is sent. Capture servers receive only the encrypted file’s SHA-256 hash, Android Key Attestation evidence, GPS and request context to issue a signed receipt—never the photo bytes or the .capture file itself."
	},
	{
		question: "How do I open and verify a .capture file?",
		answer: "Open the Unlock page in the same browser where you originally created the request link (or restore your backed-up keys from Settings first). Select the .capture file. Your browser checks the signed receipt and ciphertext hash offline, then decrypts and displays the photo and capture details locally."
	},
	{
		question: "Why does the person taking the photo need Android and Google Chrome 130+?",
		answer: "Recipient capture relies on hardware-backed Android Key Attestation to verify a locked bootloader and Verified Boot state, plus live camera and precise GPS checks supported in official Google Chrome 130 or newer on Android. Desktop browsers, iPhones, iPads, emulators and in-app browsers are blocked for capture. Requesting and unlocking work in any modern browser."
	},
	{
		question: "Is Capture free to use, and do I need an account?",
		answer: "Yes. Capture is completely free with no ads, no tracking scripts and no user accounts. Request keys are stored locally in your browser via IndexedDB, and you can export or restore a JSON backup anytime in Settings."
	},
	{
		question: "Can Capture guarantee 100% that a photo is genuine or unstaged?",
		answer: "No website can guarantee that. Capture raises the bar significantly by blocking gallery uploads, in-app editing, unsupported browsers and untrusted boot states, and by signing tamper-evident receipts. However, someone could still point a real camera at another screen or printed image, or combine mock GPS with a VPN. Capture is built for high-trust everyday checks—not courtroom or forensic proof."
	}
];
var USE_CASE_SUMMARY_NAMES = [
	"Buying second-hand items",
	"Selling an item remotely",
	"Renting a home or workspace",
	"Property and construction updates",
	"Vehicle checks",
	"Delivery and received goods",
	"Repairs and maintenance",
	"Field teams and site visits",
	"Shops and branch operations",
	"Stock and inventory",
	"Meters and physical readings",
	"Local issues and public work",
	"Events and venues",
	"Family and personal coordination"
];
var metadataByPath = {
	"/": {
		title: "Capture by Neubofy — Request Verified Live Photos by Link",
		description: "Request a fresh live-camera photo with a simple link—not a gallery upload. Encrypted locally into a .capture file with Android attestation and signed receipts. Zero server photo storage. Free and open source."
	},
	"/requests": {
		title: "My Requests — Capture by Neubofy",
		description: "Manage saved photo request links and local confirmation IDs stored privately inside this browser. No Capture account required."
	},
	"/capture": {
		title: "Submit a Live Photo — Capture by Neubofy",
		description: "Open a Capture request on a supported Android phone using official Google Chrome 130+. Complete live camera, GPS and device-attestation checks, then save the encrypted .capture file."
	},
	"/unlock": {
		title: "Unlock and Verify a .capture File — Capture by Neubofy",
		description: "Open a CAPTURE3 .capture file in the browser holding its matching private request key. Verify the signed receipt and SHA-256 hash offline, then decrypt the photo locally."
	},
	"/settings": {
		title: "Local Key Backup and Settings — Capture by Neubofy",
		description: "Export, restore or clear photo request keys stored locally in this browser. Backups are JSON files containing private keys—keep them safe."
	},
	"/use-cases": {
		title: "14 Live Photo Request Use Cases — Capture by Neubofy",
		description: "Practical real-world uses for requesting a fresh, verifiable photo by link: second-hand buying, rentals, property checks, deliveries, vehicles, repairs, stock and field teams."
	},
	"/about": {
		title: "How Capture Works — Live Camera, Attestation & Honest Limits",
		description: "Plain-English guide to how Capture creates request keys, checks Android hardware attestation, encrypts photos locally into .capture files, verifies signed receipts and what a website cannot guarantee."
	},
	"/contact": {
		title: "Contact Capture by Neubofy — Pawan Washudev",
		description: "Contact Neubofy and developer Pawan Washudev about Capture, product support, security reports, feedback, partnerships or scheduling a call."
	}
};
var prerenderRoutes = [
	{
		pathname: "/",
		output: "index.html"
	},
	{
		pathname: "/requests/",
		output: "requests/index.html"
	},
	{
		pathname: "/capture/",
		output: "capture/index.html"
	},
	{
		pathname: "/unlock/",
		output: "unlock/index.html"
	},
	{
		pathname: "/settings/",
		output: "settings/index.html"
	},
	{
		pathname: "/use-cases/",
		output: "use-cases/index.html"
	},
	{
		pathname: "/about/",
		output: "about/index.html"
	},
	{
		pathname: "/contact/",
		output: "contact/index.html"
	}
];
var breadcrumbLabelByPath = {
	"/": "Home",
	"/requests": "My Requests",
	"/capture": "Submit Live Photo",
	"/unlock": "Unlock & Verify",
	"/settings": "Settings & Key Backup",
	"/use-cases": "Use Cases",
	"/about": "How It Works",
	"/contact": "Contact"
};
function normalizedSeoPath(pathname) {
	const normalized = pathname.length > 1 ? pathname.replace(/\/+$/, "") : "/";
	if (normalized.startsWith("/unlock/")) return "/unlock";
	return normalized;
}
function getPageMetadata(pathname) {
	return metadataByPath[normalizedSeoPath(pathname)] ?? metadataByPath["/"];
}
function getCanonicalUrl(pathname) {
	const route = normalizedSeoPath(pathname);
	return SITE_URL + (route === "/" ? "/" : route + "/");
}
function getPageStructuredData(pathname) {
	const route = normalizedSeoPath(pathname);
	const metadata = getPageMetadata(route);
	const canonical = getCanonicalUrl(route);
	const webPage = {
		"@type": route === "/contact" ? "ContactPage" : route === "/use-cases" ? "CollectionPage" : "WebPage",
		"@id": canonical + "#webpage",
		url: canonical,
		name: metadata.title,
		description: metadata.description,
		inLanguage: "en-IN",
		isPartOf: { "@id": SITE_URL + "/#website" },
		about: { "@id": SITE_URL + "/#software" },
		publisher: { "@id": "https://neubofy.in/#organization" },
		speakable: {
			"@type": "SpeakableSpecification",
			cssSelector: [
				"h1",
				".hero-description",
				".info-page-heading p"
			]
		}
	};
	if (route === "/about") webPage.citation = [
		"https://developer.android.com/privacy-and-security/security-key-attestation",
		"https://source.android.com/docs/security/features/verifiedboot/verified-boot",
		"https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia"
	];
	const graph = [webPage];
	if (route !== "/") graph.push({
		"@type": "BreadcrumbList",
		itemListElement: [{
			"@type": "ListItem",
			position: 1,
			name: "Home",
			item: SITE_URL + "/"
		}, {
			"@type": "ListItem",
			position: 2,
			name: breadcrumbLabelByPath[route] ?? metadata.title,
			item: canonical
		}]
	});
	if (route === "/") {
		graph.push({
			"@type": "HowTo",
			"@id": SITE_URL + "/#how-to",
			name: "How to request a verified live photo with Capture",
			description: "Request, capture and locally verify a fresh live-camera photo in three steps with no app install or account.",
			totalTime: "PT2M",
			step: HOME_HOW_TO_STEPS.map((step, index) => ({
				"@type": "HowToStep",
				position: index + 1,
				name: step.name,
				text: step.text
			}))
		});
		graph.push({
			"@type": "FAQPage",
			"@id": SITE_URL + "/#faq",
			mainEntity: HOME_FAQS.map((item) => ({
				"@type": "Question",
				name: item.question,
				acceptedAnswer: {
					"@type": "Answer",
					text: item.answer
				}
			}))
		});
	}
	if (route === "/use-cases") graph.push({
		"@type": "ItemList",
		"@id": SITE_URL + "/use-cases/#list",
		name: "Real-world uses for Capture live photo requests",
		numberOfItems: USE_CASE_SUMMARY_NAMES.length,
		itemListElement: USE_CASE_SUMMARY_NAMES.map((name, index) => ({
			"@type": "ListItem",
			position: index + 1,
			name
		}))
	});
	return {
		"@context": "https://schema.org",
		"@graph": graph
	};
}
//#endregion
//#region src/views/Home.tsx
var comparisonRows = [
	{
		feature: "Old gallery upload allowed?",
		regular: "Yes — anyone can resend an old photo",
		capture: "No — live camera capture only"
	},
	{
		feature: "In-app crop or edit before sending?",
		regular: "Yes — easy to alter or filter",
		capture: "No — encrypted right after shutter"
	},
	{
		feature: "Photo uploaded to our servers?",
		regular: "Stored on chat/cloud servers",
		capture: "Never — zero server photo storage"
	},
	{
		feature: "Tamper-evident receipt & server time?",
		regular: "No — file timestamps are easy to fake",
		capture: "Yes — signed receipt & SHA-256 hash"
	},
	{
		feature: "App install or account needed?",
		regular: "Usually needs an app account",
		capture: "No — works directly in the browser"
	}
];
var featuredUses = [
	{
		title: "Second-hand buying",
		description: "Check a used phone, laptop, bike or appliance before paying or travelling.",
		Icon: ShoppingBag
	},
	{
		title: "Rental & room checks",
		description: "Ask a landlord or caretaker for a current look at a flat, PG or office.",
		Icon: Building2
	},
	{
		title: "Deliveries & parcels",
		description: "See a box, seal or damaged item right at the point of handover.",
		Icon: PackageCheck
	},
	{
		title: "Vehicle condition",
		description: "Request a fresh look at bodywork, odometer or a workshop repair.",
		Icon: Truck
	},
	{
		title: "Repairs & maintenance",
		description: "Verify equipment before and after an AC, electrical or plumbing visit.",
		Icon: Wrench
	},
	{
		title: "Site & branch updates",
		description: "Get a quick visual check from a team member or store without an app.",
		Icon: ShieldCheck
	}
];
var Home$1 = () => {
	const [newName, setNewName] = useState("");
	const [formError, setFormError] = useState("");
	const [showDisclaimer, setShowDisclaimer] = useState(false);
	const [isCreating, setIsCreating] = useState(false);
	const [createdLink, setCreatedLink] = useState(null);
	const [linkCopied, setLinkCopied] = useState(false);
	const [idCopied, setIdCopied] = useState(false);
	const [statusMessage, setStatusMessage] = useState("");
	const nameInputRef = useRef(null);
	const disclaimerCloseRef = useRef(null);
	const successCloseRef = useRef(null);
	const getCaptureLink = (publicKey) => {
		const url = new URL("/capture/", window.location.origin);
		url.searchParams.set("k", publicKey);
		return url.toString();
	};
	const createStoredRequest = async (rawName) => {
		const name = typeof rawName === "string" ? rawName.trim() : "";
		if (!name) throw new Error("Please enter a short name for this request.");
		if (name.length > 80) throw new Error("Request names must be 80 characters or fewer.");
		if (await getRequest(name)) throw new Error(`A request named "${name}" already exists in this browser. Choose a different name or view it in Requests.`);
		const keys = generateKeyPair();
		const request = {
			id: name,
			publicKey: keys.publicKey,
			secretKey: keys.secretKey,
			createdAt: Date.now()
		};
		await saveRequest(request);
		return request;
	};
	useEffect(() => {
		const modelContext = document.modelContext;
		if (!modelContext) return;
		const controller = new AbortController();
		modelContext.registerTool({
			name: "get_capture_overview",
			description: "Explain what Capture by Neubofy does, how the 3-step live photo request flow works, supported device requirements, privacy guarantees and honest limitations.",
			annotations: { readOnlyHint: true },
			inputSchema: {
				type: "object",
				properties: {},
				additionalProperties: false
			},
			execute: async () => JSON.stringify({
				name: "Capture by Neubofy",
				url: window.location.origin,
				summary: "Request a fresh live-camera photo via link. Encrypted locally into a CAPTURE3 .capture file. Photo bytes are never uploaded to Capture servers.",
				steps: HOME_HOW_TO_STEPS,
				requirements: {
					requester: "Any modern desktop or mobile browser (no account required).",
					photographer: "Android phone with official Google Chrome 130+, locked bootloader / Verified Boot hardware attestation, and precise GPS (<= 100 m)."
				},
				limitations: "A website cannot stop someone from pointing a real camera at another screen or combining mock GPS with a VPN. Intended for high-trust everyday checks, not courtroom forensics.",
				faqs: HOME_FAQS
			})
		}, { signal: controller.signal });
		modelContext.registerTool({
			name: "create_capture_request",
			description: "Create a named Capture photo request in this browser and return its shareable link. This stores the private decryption key locally in this browser. The returned link contains only the public request key. Capture is restricted to official Android Chrome 130+ and requires Google hardware attestation reporting deviceLocked=true and Verified Boot.",
			inputSchema: {
				type: "object",
				properties: { name: {
					type: "string",
					description: "A short name for this photo request.",
					minLength: 1,
					maxLength: 80
				} },
				required: ["name"],
				additionalProperties: false
			},
			execute: async ({ name }, { signal }) => {
				if (signal.aborted) throw new DOMException("Request cancelled.", "AbortError");
				const request = await createStoredRequest(name ?? "");
				return JSON.stringify({
					name: request.id,
					link: getCaptureLink(request.publicKey)
				});
			}
		}, { signal: controller.signal });
		return () => controller.abort();
	}, []);
	useEffect(() => {
		if (showDisclaimer) disclaimerCloseRef.current?.focus();
		else if (createdLink) successCloseRef.current?.focus();
	}, [showDisclaimer, createdLink]);
	useEffect(() => {
		if (!showDisclaimer && !createdLink) return;
		const onKeyDown = (event) => {
			if (event.key === "Escape") {
				if (showDisclaimer && !isCreating) setShowDisclaimer(false);
				if (createdLink) {
					setCreatedLink(null);
					setLinkCopied(false);
					setIdCopied(false);
					nameInputRef.current?.focus();
				}
			}
		};
		document.addEventListener("keydown", onKeyDown);
		return () => document.removeEventListener("keydown", onKeyDown);
	}, [
		showDisclaimer,
		createdLink,
		isCreating
	]);
	const openCreateConfirmation = () => {
		setFormError("");
		if (!newName.trim()) {
			setFormError("Please enter a short name for this request.");
			nameInputRef.current?.focus();
			return;
		}
		if (!isCreating) setShowDisclaimer(true);
	};
	const handleCreate = async () => {
		if (!newName.trim() || isCreating) return;
		setIsCreating(true);
		setFormError("");
		setStatusMessage("");
		try {
			const request = await createStoredRequest(newName);
			const link = getCaptureLink(request.publicKey);
			const confirmationId = await createRequestConfirmationId(request.publicKey);
			setCreatedLink({
				name: request.id,
				link,
				confirmationId
			});
			setLinkCopied(false);
			setIdCopied(false);
			setNewName("");
			setShowDisclaimer(false);
			try {
				if (!navigator.clipboard?.writeText) throw new Error("Clipboard unavailable.");
				await navigator.clipboard.writeText(link);
				setLinkCopied(true);
				setStatusMessage("Request created and link copied to clipboard.");
			} catch {
				setLinkCopied(false);
				setStatusMessage("Request created. Copy the link below to share it.");
			}
		} catch (error) {
			setShowDisclaimer(false);
			setFormError(error instanceof Error ? error.message : "The request could not be created. Please try again.");
			nameInputRef.current?.focus();
		} finally {
			setIsCreating(false);
		}
	};
	const copyCreatedLink = async () => {
		if (!createdLink) return;
		try {
			if (!navigator.clipboard?.writeText) throw new Error("Clipboard unavailable.");
			await navigator.clipboard.writeText(createdLink.link);
			setLinkCopied(true);
			setStatusMessage("Photo request link copied to clipboard.");
		} catch {
			setLinkCopied(false);
			setStatusMessage("Select the link field below and copy it manually.");
		}
	};
	const copyConfirmationId = async () => {
		if (!createdLink) return;
		try {
			if (!navigator.clipboard?.writeText) throw new Error("Clipboard unavailable.");
			await navigator.clipboard.writeText(createdLink.confirmationId);
			setIdCopied(true);
			setStatusMessage("Request confirmation ID copied to clipboard.");
		} catch {
			setIdCopied(false);
			setStatusMessage("Select the confirmation ID and copy it manually.");
		}
	};
	const scrollToCreateForm = () => {
		nameInputRef.current?.scrollIntoView({
			behavior: "smooth",
			block: "center"
		});
		nameInputRef.current?.focus({ preventScroll: true });
	};
	return /* @__PURE__ */ jsxs("div", {
		className: "home-view revamp-home",
		children: [
			/* @__PURE__ */ jsx("div", {
				className: "sr-only",
				"aria-live": "polite",
				"aria-atomic": "true",
				children: statusMessage
			}),
			/* @__PURE__ */ jsxs("section", {
				className: "home-hero revamp-hero",
				"aria-labelledby": "home-title",
				children: [/* @__PURE__ */ jsxs("div", {
					className: "home-hero-copy",
					children: [
						/* @__PURE__ */ jsxs("p", {
							className: "hero-eyebrow",
							children: [
								/* @__PURE__ */ jsx("span", {
									className: "eyebrow-mark",
									"aria-hidden": "true"
								}),
								/* @__PURE__ */ jsx("span", { children: "FREE & OPEN SOURCE" }),
								/* @__PURE__ */ jsx("span", {
									className: "eyebrow-divider",
									"aria-hidden": "true",
									children: "·"
								}),
								/* @__PURE__ */ jsx("span", { children: "NO ACCOUNT OR APP" })
							]
						}),
						/* @__PURE__ */ jsxs("h1", {
							id: "home-title",
							children: [
								"Request a fresh live photo.",
								" ",
								/* @__PURE__ */ jsx("span", { children: "Not a gallery upload." })
							]
						}),
						/* @__PURE__ */ jsxs("p", {
							className: "hero-description",
							children: [
								"Send a link to see an item, room or parcel ",
								/* @__PURE__ */ jsx("strong", { children: "right now" }),
								". The recipient captures in Android Chrome and returns a locked ",
								/* @__PURE__ */ jsx("code", { children: ".capture" }),
								" file only your browser can verify and open."
							]
						}),
						/* @__PURE__ */ jsxs("ul", {
							className: "revamp-hero-points",
							"aria-label": "Key benefits",
							children: [
								/* @__PURE__ */ jsxs("li", { children: [/* @__PURE__ */ jsx(CheckCircle2, {
									size: 16,
									"aria-hidden": "true"
								}), /* @__PURE__ */ jsx("span", { children: "Blocks old gallery photos & in-app editing" })] }),
								/* @__PURE__ */ jsxs("li", { children: [/* @__PURE__ */ jsx(CheckCircle2, {
									size: 16,
									"aria-hidden": "true"
								}), /* @__PURE__ */ jsx("span", { children: "Zero photo uploads to Capture servers" })] }),
								/* @__PURE__ */ jsxs("li", { children: [/* @__PURE__ */ jsx(CheckCircle2, {
									size: 16,
									"aria-hidden": "true"
								}), /* @__PURE__ */ jsx("span", { children: "Private unlock key stays only in this browser" })] })
							]
						}),
						/* @__PURE__ */ jsxs("div", {
							className: "revamp-hero-links",
							children: [/* @__PURE__ */ jsxs("a", {
								className: "revamp-text-cta",
								href: "#how-it-works",
								children: ["See how it works ", /* @__PURE__ */ jsx(ArrowRight, {
									size: 15,
									"aria-hidden": "true"
								})]
							}), /* @__PURE__ */ jsxs(Link, {
								className: "revamp-secondary-cta",
								to: "/unlock/",
								children: [/* @__PURE__ */ jsx(Unlock, {
									size: 15,
									"aria-hidden": "true"
								}), " Unlock a .capture file"]
							})]
						})
					]
				}), /* @__PURE__ */ jsxs("aside", {
					className: "creation-panel revamp-create-panel",
					"aria-labelledby": "create-request-title",
					children: [
						/* @__PURE__ */ jsxs("div", {
							className: "creation-panel-top",
							children: [/* @__PURE__ */ jsx("span", {
								className: "creation-icon",
								children: /* @__PURE__ */ jsx(Link2, {
									size: 19,
									"aria-hidden": "true"
								})
							}), /* @__PURE__ */ jsx("span", {
								className: "creation-label",
								children: "START IN SECONDS"
							})]
						}),
						/* @__PURE__ */ jsx("h2", {
							id: "create-request-title",
							children: "Create a photo request link"
						}),
						/* @__PURE__ */ jsx("p", {
							className: "creation-intro",
							children: "Name what you want to see so you can recognise it when the locked file comes back."
						}),
						/* @__PURE__ */ jsxs("form", {
							className: "request-form",
							onSubmit: (event) => {
								event.preventDefault();
								openCreateConfirmation();
							},
							noValidate: true,
							children: [
								/* @__PURE__ */ jsxs("div", {
									className: "revamp-label-row",
									children: [/* @__PURE__ */ jsx("label", {
										htmlFor: "recipient-name",
										children: "REQUEST NAME"
									}), /* @__PURE__ */ jsxs("span", {
										className: "revamp-char-count",
										"aria-live": "polite",
										children: [newName.length, "/80"]
									})]
								}),
								/* @__PURE__ */ jsx("input", {
									ref: nameInputRef,
									id: "recipient-name",
									type: "text",
									placeholder: "e.g. Used laptop check",
									value: newName,
									onChange: (event) => {
										setNewName(event.target.value);
										if (formError) setFormError("");
									},
									maxLength: 80,
									autoComplete: "off",
									"aria-describedby": formError ? "request-name-error request-privacy-note" : "request-privacy-note",
									"aria-invalid": Boolean(formError),
									required: true
								}),
								formError && /* @__PURE__ */ jsx("p", {
									id: "request-name-error",
									className: "revamp-form-error",
									role: "alert",
									children: formError
								}),
								/* @__PURE__ */ jsxs("button", {
									className: "btn btn-primary create-button",
									type: "submit",
									disabled: !newName.trim() || isCreating,
									children: [
										/* @__PURE__ */ jsx(Plus, {
											size: 17,
											"aria-hidden": "true"
										}),
										/* @__PURE__ */ jsx("span", { children: isCreating ? "Creating…" : "Create request link" }),
										/* @__PURE__ */ jsx(ArrowRight, {
											size: 17,
											"aria-hidden": "true"
										})
									]
								})
							]
						}),
						/* @__PURE__ */ jsxs("p", {
							id: "request-privacy-note",
							className: "creation-note",
							children: [/* @__PURE__ */ jsx(LockKeyhole, {
								size: 15,
								"aria-hidden": "true"
							}), /* @__PURE__ */ jsxs("span", { children: [
								"Your private unlock key stays on this device. Back it up anytime in ",
								/* @__PURE__ */ jsx(Link, {
									to: "/settings/",
									className: "revamp-inline-link",
									children: "Settings"
								}),
								"."
							] })]
						})
					]
				})]
			}),
			/* @__PURE__ */ jsxs("section", {
				id: "how-it-works",
				className: "revamp-section",
				"aria-labelledby": "how-it-works-title",
				children: [/* @__PURE__ */ jsxs("div", {
					className: "revamp-section-header",
					children: [
						/* @__PURE__ */ jsx("span", {
							className: "section-kicker",
							children: "HOW IT WORKS"
						}),
						/* @__PURE__ */ jsx("h2", {
							id: "how-it-works-title",
							children: "Three simple steps. Zero confusion."
						}),
						/* @__PURE__ */ jsx("p", { children: "Capture works like a tamper-evident envelope for a single photo." })
					]
				}), /* @__PURE__ */ jsx("ol", {
					className: "revamp-steps-grid",
					children: HOME_HOW_TO_STEPS.map((step, index) => /* @__PURE__ */ jsxs("li", {
						className: "revamp-step-card",
						children: [
							/* @__PURE__ */ jsxs("span", {
								className: "revamp-step-num",
								"aria-hidden": "true",
								children: ["0", index + 1]
							}),
							/* @__PURE__ */ jsx("h3", { children: step.name }),
							/* @__PURE__ */ jsx("p", { children: step.text })
						]
					}, step.name))
				})]
			}),
			/* @__PURE__ */ jsxs("section", {
				className: "revamp-section",
				"aria-labelledby": "comparison-title",
				children: [/* @__PURE__ */ jsxs("div", {
					className: "revamp-section-header",
					children: [
						/* @__PURE__ */ jsx("span", {
							className: "section-kicker",
							children: "WHY NOT JUST WHATSAPP?"
						}),
						/* @__PURE__ */ jsx("h2", {
							id: "comparison-title",
							children: "Regular chat photo vs. Capture file"
						}),
						/* @__PURE__ */ jsx("p", { children: "See exactly what changes when you ask for a Capture link instead of a normal picture." })
					]
				}), /* @__PURE__ */ jsx("div", {
					className: "revamp-table-wrap",
					children: /* @__PURE__ */ jsxs("table", {
						className: "revamp-compare-table",
						children: [/* @__PURE__ */ jsx("thead", { children: /* @__PURE__ */ jsxs("tr", { children: [
							/* @__PURE__ */ jsx("th", {
								scope: "col",
								children: "Check"
							}),
							/* @__PURE__ */ jsx("th", {
								scope: "col",
								children: "Normal chat photo"
							}),
							/* @__PURE__ */ jsx("th", {
								scope: "col",
								className: "is-highlight",
								children: "Capture (.capture) file"
							})
						] }) }), /* @__PURE__ */ jsx("tbody", { children: comparisonRows.map((row) => /* @__PURE__ */ jsxs("tr", { children: [
							/* @__PURE__ */ jsx("th", {
								scope: "row",
								children: row.feature
							}),
							/* @__PURE__ */ jsx("td", {
								"data-label": "Normal chat photo",
								children: row.regular
							}),
							/* @__PURE__ */ jsxs("td", {
								className: "is-highlight",
								"data-label": "Capture (.capture) file",
								children: [/* @__PURE__ */ jsx(Check, {
									size: 15,
									"aria-hidden": "true"
								}), /* @__PURE__ */ jsx("span", { children: row.capture })]
							})
						] }, row.feature)) })]
					})
				})]
			}),
			/* @__PURE__ */ jsxs("section", {
				className: "revamp-section",
				"aria-labelledby": "requirements-title",
				children: [/* @__PURE__ */ jsxs("div", {
					className: "revamp-section-header",
					children: [
						/* @__PURE__ */ jsx("span", {
							className: "section-kicker",
							children: "BEFORE YOU SHARE A LINK"
						}),
						/* @__PURE__ */ jsx("h2", {
							id: "requirements-title",
							children: "Who needs what?"
						}),
						/* @__PURE__ */ jsx("p", { children: "Avoid surprises by knowing the device rules for each person upfront." })
					]
				}), /* @__PURE__ */ jsxs("div", {
					className: "revamp-two-col",
					children: [/* @__PURE__ */ jsxs("div", {
						className: "revamp-info-card",
						children: [
							/* @__PURE__ */ jsx("div", {
								className: "revamp-card-icon",
								children: /* @__PURE__ */ jsx(Laptop, {
									size: 21,
									"aria-hidden": "true"
								})
							}),
							/* @__PURE__ */ jsx("h3", { children: "You (Requester & Unlocker)" }),
							/* @__PURE__ */ jsxs("ul", {
								className: "revamp-bullet-list",
								children: [
									/* @__PURE__ */ jsxs("li", { children: [
										"Works in ",
										/* @__PURE__ */ jsx("strong", { children: "any modern browser" }),
										" on phone, tablet or computer."
									] }),
									/* @__PURE__ */ jsx("li", { children: "No account or app installation required." }),
									/* @__PURE__ */ jsx("li", { children: "Keep this same browser to unlock files (or export a backup in Settings)." })
								]
							})
						]
					}), /* @__PURE__ */ jsxs("div", {
						className: "revamp-info-card is-accent",
						children: [
							/* @__PURE__ */ jsx("div", {
								className: "revamp-card-icon",
								children: /* @__PURE__ */ jsx(Smartphone, {
									size: 21,
									"aria-hidden": "true"
								})
							}),
							/* @__PURE__ */ jsx("h3", { children: "The person taking the photo" }),
							/* @__PURE__ */ jsxs("ul", {
								className: "revamp-bullet-list",
								children: [
									/* @__PURE__ */ jsxs("li", { children: [
										/* @__PURE__ */ jsx("strong", { children: "Android phone" }),
										" with official ",
										/* @__PURE__ */ jsx("strong", { children: "Google Chrome 130 or newer" }),
										"."
									] }),
									/* @__PURE__ */ jsx("li", { children: "Locked bootloader & Verified Boot (stock, unrooted firmware)." }),
									/* @__PURE__ */ jsx("li", { children: "Precise GPS enabled (reported accuracy of 100 metres or better)." }),
									/* @__PURE__ */ jsx("li", { children: "Desktop, iPhone/iPad, emulators and in-app browsers are blocked." })
								]
							})
						]
					})]
				})]
			}),
			/* @__PURE__ */ jsxs("section", {
				className: "revamp-section",
				"aria-labelledby": "use-cases-preview-title",
				children: [/* @__PURE__ */ jsxs("div", {
					className: "revamp-section-header revamp-header-split",
					children: [/* @__PURE__ */ jsxs("div", { children: [
						/* @__PURE__ */ jsx("span", {
							className: "section-kicker",
							children: "WHERE IT HELPS"
						}),
						/* @__PURE__ */ jsx("h2", {
							id: "use-cases-preview-title",
							children: "Built for everyday checks"
						}),
						/* @__PURE__ */ jsx("p", { children: "One simple workflow for buying, renting, deliveries, repairs and remote updates." })
					] }), /* @__PURE__ */ jsxs(Link, {
						className: "revamp-outline-link",
						to: "/use-cases/",
						children: ["View all 14 use cases ", /* @__PURE__ */ jsx(ArrowRight, {
							size: 15,
							"aria-hidden": "true"
						})]
					})]
				}), /* @__PURE__ */ jsx("div", {
					className: "revamp-uses-grid",
					children: featuredUses.map(({ title, description, Icon }) => /* @__PURE__ */ jsxs("article", {
						className: "revamp-use-card",
						children: [
							/* @__PURE__ */ jsx("span", {
								className: "revamp-use-icon",
								"aria-hidden": "true",
								children: /* @__PURE__ */ jsx(Icon, {
									size: 19,
									strokeWidth: 1.9
								})
							}),
							/* @__PURE__ */ jsx("h3", { children: title }),
							/* @__PURE__ */ jsx("p", { children: description })
						]
					}, title))
				})]
			}),
			/* @__PURE__ */ jsxs("section", {
				className: "revamp-limits-band",
				"aria-labelledby": "limits-title",
				children: [
					/* @__PURE__ */ jsx("div", {
						className: "revamp-limits-icon",
						"aria-hidden": "true",
						children: /* @__PURE__ */ jsx(ShieldAlert, { size: 22 })
					}),
					/* @__PURE__ */ jsxs("div", {
						className: "revamp-limits-copy",
						children: [
							/* @__PURE__ */ jsx("span", {
								className: "section-kicker",
								children: "TRANSPARENCY FIRST"
							}),
							/* @__PURE__ */ jsx("h2", {
								id: "limits-title",
								children: "What a website cannot guarantee"
							}),
							/* @__PURE__ */ jsx("p", { children: "Capture verifies hardware-backed boot state and blocks gallery uploads, editing and known virtual cameras—but no website can stop someone from pointing a real camera at another screen or printed image. Use Capture for high-trust everyday checks, not courtroom forensics." })
						]
					}),
					/* @__PURE__ */ jsxs(Link, {
						className: "revamp-outline-link",
						to: "/about/",
						children: ["Read technical details ", /* @__PURE__ */ jsx(ArrowRight, {
							size: 15,
							"aria-hidden": "true"
						})]
					})
				]
			}),
			/* @__PURE__ */ jsxs("section", {
				className: "revamp-section",
				"aria-labelledby": "faq-title",
				children: [/* @__PURE__ */ jsxs("div", {
					className: "revamp-section-header",
					children: [
						/* @__PURE__ */ jsx("span", {
							className: "section-kicker",
							children: "COMMON QUESTIONS"
						}),
						/* @__PURE__ */ jsx("h2", {
							id: "faq-title",
							children: "Frequently asked questions"
						}),
						/* @__PURE__ */ jsx("p", { children: "Straight answers about privacy, .capture files, browser support and verification." })
					]
				}), /* @__PURE__ */ jsx("div", {
					className: "revamp-faq-list",
					children: HOME_FAQS.map((item) => /* @__PURE__ */ jsxs("details", {
						className: "revamp-faq-item",
						children: [/* @__PURE__ */ jsx("summary", { children: item.question }), /* @__PURE__ */ jsx("p", { children: item.answer })]
					}, item.question))
				})]
			}),
			/* @__PURE__ */ jsxs("section", {
				className: "revamp-final-cta",
				"aria-labelledby": "final-cta-title",
				children: [/* @__PURE__ */ jsxs("div", { children: [/* @__PURE__ */ jsx("h2", {
					id: "final-cta-title",
					children: "Ready to request a fresh photo?"
				}), /* @__PURE__ */ jsx("p", { children: "Create a free request link in seconds, or open a .capture file you already received." })] }), /* @__PURE__ */ jsxs("div", {
					className: "revamp-final-cta-actions",
					children: [/* @__PURE__ */ jsxs("button", {
						type: "button",
						className: "btn btn-primary",
						onClick: scrollToCreateForm,
						children: ["Create request link ", /* @__PURE__ */ jsx(ArrowRight, {
							size: 16,
							"aria-hidden": "true"
						})]
					}), /* @__PURE__ */ jsxs(Link, {
						to: "/unlock/",
						className: "btn revamp-btn-dark-outline",
						children: [/* @__PURE__ */ jsx(Unlock, {
							size: 16,
							"aria-hidden": "true"
						}), " Unlock a file"]
					})]
				})]
			}),
			showDisclaimer && /* @__PURE__ */ jsx("div", {
				className: "dialog-backdrop",
				onMouseDown: (event) => {
					if (event.target === event.currentTarget && !isCreating) setShowDisclaimer(false);
				},
				children: /* @__PURE__ */ jsxs("section", {
					className: "disclaimer-dialog",
					role: "dialog",
					"aria-modal": "true",
					"aria-labelledby": "capture-disclaimer-title",
					"aria-describedby": "capture-disclaimer-copy",
					children: [
						/* @__PURE__ */ jsxs("div", {
							className: "dialog-topline",
							children: [/* @__PURE__ */ jsx("span", {
								className: "dialog-icon",
								children: /* @__PURE__ */ jsx(ShieldAlert, {
									size: 21,
									"aria-hidden": "true"
								})
							}), /* @__PURE__ */ jsx("button", {
								ref: disclaimerCloseRef,
								className: "icon-button dialog-close",
								type: "button",
								onClick: () => setShowDisclaimer(false),
								"aria-label": "Close notice",
								disabled: isCreating,
								children: /* @__PURE__ */ jsx(X, {
									size: 18,
									"aria-hidden": "true"
								})
							})]
						}),
						/* @__PURE__ */ jsx("span", {
							className: "section-kicker",
							children: "BEFORE YOU CONTINUE"
						}),
						/* @__PURE__ */ jsx("h2", {
							id: "capture-disclaimer-title",
							children: "A quick note on device requirements"
						}),
						/* @__PURE__ */ jsx("p", {
							id: "capture-disclaimer-copy",
							children: "The person taking the photo must open your link in official Google Chrome 130+ on a supported Android phone with a locked bootloader, Verified Boot and precise GPS. Browser and camera checks are supplemental signals; no website can reliably detect every root method or physical spoof."
						}),
						/* @__PURE__ */ jsxs("div", {
							className: "dialog-actions",
							children: [/* @__PURE__ */ jsx("button", {
								className: "btn btn-secondary",
								type: "button",
								onClick: () => setShowDisclaimer(false),
								disabled: isCreating,
								children: "Go back"
							}), /* @__PURE__ */ jsx("button", {
								className: "btn btn-primary",
								type: "button",
								onClick: () => void handleCreate(),
								disabled: isCreating,
								children: isCreating ? "Creating…" : "I understand — create link"
							})]
						})
					]
				})
			}),
			createdLink && /* @__PURE__ */ jsx("div", {
				className: "dialog-backdrop",
				onMouseDown: (event) => {
					if (event.target === event.currentTarget) {
						setCreatedLink(null);
						setLinkCopied(false);
						setIdCopied(false);
						nameInputRef.current?.focus();
					}
				},
				children: /* @__PURE__ */ jsxs("section", {
					className: "disclaimer-dialog capture-success-dialog",
					role: "dialog",
					"aria-modal": "true",
					"aria-labelledby": "capture-link-title",
					"aria-describedby": "capture-link-instructions",
					children: [
						/* @__PURE__ */ jsxs("div", {
							className: "dialog-topline",
							children: [/* @__PURE__ */ jsx("span", {
								className: "dialog-icon",
								children: /* @__PURE__ */ jsx(Check, {
									size: 21,
									"aria-hidden": "true"
								})
							}), /* @__PURE__ */ jsx("button", {
								ref: successCloseRef,
								className: "icon-button dialog-close",
								type: "button",
								onClick: () => {
									setCreatedLink(null);
									setLinkCopied(false);
									setIdCopied(false);
									nameInputRef.current?.focus();
								},
								"aria-label": "Close link details",
								children: /* @__PURE__ */ jsx(X, {
									size: 18,
									"aria-hidden": "true"
								})
							})]
						}),
						/* @__PURE__ */ jsx("span", {
							className: "section-kicker",
							children: "REQUEST CREATED"
						}),
						/* @__PURE__ */ jsx("h2", {
							id: "capture-link-title",
							children: "Your photo link is ready"
						}),
						/* @__PURE__ */ jsxs("p", { children: [
							"“",
							createdLink.name,
							"” is saved in this browser. ",
							linkCopied ? "The link has been copied to your clipboard." : "Copy the link below to share it."
						] }),
						/* @__PURE__ */ jsxs("div", {
							className: "capture-confirmation-id",
							children: [
								/* @__PURE__ */ jsx("span", { children: "REQUEST CONFIRMATION ID" }),
								/* @__PURE__ */ jsx("code", { children: createdLink.confirmationId }),
								/* @__PURE__ */ jsx("button", {
									type: "button",
									onClick: () => void copyConfirmationId(),
									"aria-label": "Copy confirmation ID",
									children: idCopied ? /* @__PURE__ */ jsxs(Fragment, { children: [/* @__PURE__ */ jsx(Check, {
										size: 14,
										"aria-hidden": "true"
									}), " Copied"] }) : /* @__PURE__ */ jsxs(Fragment, { children: [/* @__PURE__ */ jsx(Copy, {
										size: 14,
										"aria-hidden": "true"
									}), " Copy ID"] })
								})
							]
						}),
						/* @__PURE__ */ jsxs("div", {
							className: "request-link-row capture-created-link-row",
							children: [/* @__PURE__ */ jsx("input", {
								className: "capture-created-link",
								type: "text",
								"aria-label": "Created photo request link",
								value: createdLink.link,
								readOnly: true,
								onFocus: (event) => event.currentTarget.select()
							}), /* @__PURE__ */ jsx("button", {
								className: "btn btn-copy",
								type: "button",
								onClick: () => void copyCreatedLink(),
								children: linkCopied ? /* @__PURE__ */ jsxs(Fragment, { children: [/* @__PURE__ */ jsx(Check, {
									size: 15,
									"aria-hidden": "true"
								}), " Copied"] }) : /* @__PURE__ */ jsxs(Fragment, { children: [/* @__PURE__ */ jsx(Copy, {
									size: 15,
									"aria-hidden": "true"
								}), " Copy link"] })
							})]
						}),
						/* @__PURE__ */ jsxs("p", {
							id: "capture-link-instructions",
							className: "capture-link-instructions",
							children: [
								"Send this link over WhatsApp, email or SMS. The recipient captures a live photo in Android Chrome 130+ and sends back the locked ",
								/* @__PURE__ */ jsx("code", { children: ".capture" }),
								" file. Open ",
								/* @__PURE__ */ jsx("strong", { children: "Unlock" }),
								" in this same browser to verify and view it."
							]
						}),
						/* @__PURE__ */ jsx("div", {
							className: "dialog-actions",
							children: /* @__PURE__ */ jsx("button", {
								className: "btn btn-primary",
								type: "button",
								onClick: () => {
									setCreatedLink(null);
									setLinkCopied(false);
									setIdCopied(false);
									nameInputRef.current?.focus();
								},
								children: "Done"
							})
						})
					]
				})
			})
		]
	});
};
//#endregion
//#region src/views/Requests.tsx
var Requests = () => {
	const [requests, setRequests] = useState([]);
	const [copiedId, setCopiedId] = useState(null);
	const [error, setError] = useState(null);
	const loadRequests = async () => {
		setRequests((await getAllRequests()).sort((a, b) => b.createdAt - a.createdAt));
	};
	useEffect(() => {
		loadRequests().catch(() => setError("Saved requests could not be loaded."));
	}, []);
	const getCaptureLink = (publicKey) => {
		const url = new URL("/capture/", window.location.origin);
		url.searchParams.set("k", publicKey);
		return url.toString();
	};
	const copyToClipboard = async (text, id) => {
		try {
			await navigator.clipboard.writeText(text);
			setCopiedId(id);
			window.setTimeout(() => setCopiedId(null), 2200);
		} catch {
			window.alert("Clipboard access is unavailable. Copy the link manually.");
		}
	};
	const handleDelete = async (id) => {
		if (!window.confirm("Delete request \"" + id + "\"? Without a backup, its encrypted captures can no longer be unlocked.")) return;
		try {
			await deleteRequest(id);
			await loadRequests();
		} catch {
			setError("The request could not be deleted.");
		}
	};
	return /* @__PURE__ */ jsxs("div", {
		className: "requests-view",
		children: [
			/* @__PURE__ */ jsxs("div", {
				className: "section-heading-row",
				children: [/* @__PURE__ */ jsxs("div", { children: [
					/* @__PURE__ */ jsx("span", {
						className: "section-kicker",
						children: "YOUR WORKSPACE"
					}),
					/* @__PURE__ */ jsx("h1", { children: "My Requests" }),
					/* @__PURE__ */ jsx("p", { children: "Manage your saved photo request links." })
				] }), /* @__PURE__ */ jsxs("span", {
					className: "request-count",
					children: [
						requests.length,
						" ",
						requests.length === 1 ? "request" : "requests"
					]
				})]
			}),
			error && /* @__PURE__ */ jsx("p", {
				role: "alert",
				className: "requests-error",
				children: error
			}),
			requests.length === 0 ? /* @__PURE__ */ jsxs("div", {
				className: "empty-state",
				children: [
					/* @__PURE__ */ jsx("span", {
						className: "empty-state-icon",
						children: /* @__PURE__ */ jsx(Link2, {
							size: 22,
							"aria-hidden": "true"
						})
					}),
					/* @__PURE__ */ jsx("strong", { children: "No requests yet" }),
					/* @__PURE__ */ jsx("p", { children: "Create a new photo request to get started." }),
					/* @__PURE__ */ jsx(Link, {
						className: "btn btn-primary",
						to: "/",
						children: "Create request"
					})
				]
			}) : /* @__PURE__ */ jsx("div", {
				className: "request-list",
				children: requests.map((request) => /* @__PURE__ */ jsxs("article", {
					className: "request-card",
					children: [/* @__PURE__ */ jsxs("div", {
						className: "request-card-heading",
						children: [/* @__PURE__ */ jsxs("div", {
							className: "request-card-title",
							children: [/* @__PURE__ */ jsx("h2", { children: request.id }), /* @__PURE__ */ jsx("time", {
								dateTime: new Date(request.createdAt).toISOString(),
								children: new Date(request.createdAt).toLocaleString()
							})]
						}), /* @__PURE__ */ jsx("button", {
							className: "icon-button delete-button",
							type: "button",
							onClick: () => void handleDelete(request.id),
							"aria-label": "Delete request " + request.id,
							title: "Delete request",
							children: /* @__PURE__ */ jsx(Trash2, {
								size: 16,
								"aria-hidden": "true"
							})
						})]
					}), /* @__PURE__ */ jsxs("div", {
						className: "request-link-panel",
						children: [/* @__PURE__ */ jsx("span", {
							className: "request-link-label",
							children: "PRIVATE PHOTO LINK"
						}), /* @__PURE__ */ jsxs("div", {
							className: "request-link-row",
							children: [/* @__PURE__ */ jsx("code", { children: getCaptureLink(request.publicKey) }), /* @__PURE__ */ jsx("button", {
								className: "btn btn-copy",
								type: "button",
								onClick: () => void copyToClipboard(getCaptureLink(request.publicKey), request.id),
								children: copiedId === request.id ? /* @__PURE__ */ jsxs(Fragment, { children: [/* @__PURE__ */ jsx(Check, {
									size: 15,
									"aria-hidden": "true"
								}), " Copied"] }) : /* @__PURE__ */ jsxs(Fragment, { children: [/* @__PURE__ */ jsx(Copy, {
									size: 15,
									"aria-hidden": "true"
								}), " Copy link"] })
							})]
						})]
					})]
				}, request.id))
			})
		]
	});
};
//#endregion
//#region src/views/Capture.tsx
var toBase64Url = (bytes) => btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join("")).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
var getGrayFrame = (video, canvas) => {
	canvas.width = 32;
	canvas.height = 32;
	const context = canvas.getContext("2d", { willReadFrequently: true });
	if (!context || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) throw new Error("The live camera did not provide a readable frame.");
	context.drawImage(video, 0, 0, 32, 32);
	const rgba = context.getImageData(0, 0, 32, 32).data;
	const gray = new Uint8Array(1024);
	for (let index = 0; index < gray.length; index++) gray[index] = Math.round(rgba[index * 4] * .299 + rgba[index * 4 + 1] * .587 + rgba[index * 4 + 2] * .114);
	return gray;
};
var meanPixelDifference = (a, b) => {
	if (a.length !== b.length || !a.length) return 0;
	let difference = 0;
	for (let index = 0; index < a.length; index++) difference += Math.abs(a[index] - b[index]);
	return difference / a.length;
};
var waitForFrame = (milliseconds) => new Promise((resolve) => window.setTimeout(resolve, milliseconds));
function readableApiError(value) {
	if (typeof value === "string" && value.trim()) return value;
	if (value && typeof value === "object") {
		const record = value;
		for (const key of [
			"message",
			"error",
			"detail",
			"reason",
			"description"
		]) {
			const nested = record[key];
			if (typeof nested === "string" && nested.trim()) return nested;
		}
		try {
			return JSON.stringify(value);
		} catch {
			return "The server returned an unreadable error object.";
		}
	}
	return value == null ? "" : String(value);
}
async function readApiResponse(response) {
	const raw = await response.text();
	let parsed;
	try {
		parsed = raw ? JSON.parse(raw) : {};
	} catch {
		const detail = raw.replace(/<[^>]*>/g, " ").replace(/\\s+/g, " ").trim().slice(0, 180);
		throw new Error(`Capture server returned a non-JSON response (HTTP ${response.status})${detail ? `: ${detail}` : ""}. The API function may be unavailable; share this HTTP status with the site owner.`);
	}
	if (!response.ok) throw new Error(readableApiError(parsed.error) || `Capture server request failed (HTTP ${response.status}).`);
	return parsed;
}
async function checkServerAndroidEnvironment() {
	const nav = navigator;
	let fullVersionList = [];
	try {
		if (nav.userAgentData?.getHighEntropyValues) {
			const hints = await nav.userAgentData.getHighEntropyValues(["fullVersionList"]);
			if (Array.isArray(hints.fullVersionList)) fullVersionList = hints.fullVersionList;
		}
	} catch {}
	return readApiResponse(await fetch("/api/device-check", {
		method: "POST",
		headers: {
			"Content-Type": "application/json",
			Accept: "application/json"
		},
		body: JSON.stringify({ clientHints: {
			platform: nav.userAgentData?.platform ?? null,
			brands: nav.userAgentData?.brands ?? [],
			fullVersionList
		} }),
		cache: "no-store"
	}));
}
var Capture = () => {
	const [searchParams] = useSearchParams();
	const navigate = useNavigate();
	const publicKey = searchParams.get("k");
	const videoRef = useRef(null);
	const canvasRef = useRef(null);
	const streamRef = useRef(null);
	const challengeRef = useRef(null);
	const pageOpenedAtRef = useRef((/* @__PURE__ */ new Date()).toISOString());
	const pageOpenedMonotonicRef = useRef(null);
	const cameraReadyAtRef = useRef(null);
	const cameraPermissionDurationMsRef = useRef(0);
	const locationPermissionDurationMsRef = useRef(0);
	const permissionAttemptsRef = useRef(0);
	const captureAttemptsRef = useRef(0);
	const retakeCountRef = useRef(0);
	const cameraSwitchCountRef = useRef(0);
	const [eligibility, setEligibility] = useState(null);
	const [stage, setStage] = useState("eligibility");
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState(null);
	const [notice, setNotice] = useState(null);
	const [location, setLocation] = useState(null);
	const [metadata, setMetadata] = useState(null);
	const [capturedBlob, setCapturedBlob] = useState(null);
	const [previewUrl, setPreviewUrl] = useState(null);
	const [encryptedData, setEncryptedData] = useState(null);
	const [ratio, setRatio] = useState("Sensor");
	const [sensorRatio, setSensorRatio] = useState(3 / 4);
	const [isPortrait, setIsPortrait] = useState(true);
	const [hasTorch, setHasTorch] = useState(false);
	const [torchOn, setTorchOn] = useState(false);
	const [zoomRange, setZoomRange] = useState(null);
	const [zoom, setZoom] = useState(1);
	const [showFlash, setShowFlash] = useState(false);
	const [cameraFacing, setCameraFacing] = useState("environment");
	const [permissionProgress, setPermissionProgress] = useState("");
	const [preciseLocationAccuracy, setPreciseLocationAccuracy] = useState(null);
	const [showCameraSettings, setShowCameraSettings] = useState(false);
	const [exposureRange, setExposureRange] = useState(null);
	const [exposureCompensation, setExposureCompensation] = useState(0);
	const [focusModes, setFocusModes] = useState([]);
	const [focusMode, setFocusMode] = useState("continuous");
	const [mirrorSelfie, setMirrorSelfie] = useState(true);
	const [environmentDetails, setEnvironmentDetails] = useState({
		chromeVersion: null,
		platformVersion: null,
		model: null
	});
	const [serverDeviceCheck, setServerDeviceCheck] = useState({
		status: "checking",
		message: "Checking Android and Chrome with the server…",
		checks: []
	});
	const stopCamera = () => {
		streamRef.current?.getTracks().forEach((track) => track.stop());
		streamRef.current = null;
		if (videoRef.current) videoRef.current.srcObject = null;
	};
	useEffect(() => {
		pageOpenedMonotonicRef.current = performance.now();
	}, []);
	useEffect(() => {
		setEligibility(assessCaptureEligibility());
	}, []);
	useEffect(() => {
		let cancelled = false;
		if (!publicKey) {
			setServerDeviceCheck({
				status: "failed",
				message: "This request link is missing its public key.",
				checks: []
			});
			return;
		}
		setServerDeviceCheck({
			status: "checking",
			message: "Checking Android and Chrome with the server…",
			checks: []
		});
		checkServerAndroidEnvironment().then((result) => {
			if (cancelled) return;
			setServerDeviceCheck({
				status: result.compatible ? "passed" : "failed",
				message: result.summary,
				checks: result.checks
			});
		}).catch((checkError) => {
			if (cancelled) return;
			setServerDeviceCheck({
				status: "failed",
				message: checkError instanceof Error ? checkError.message : readableApiError(checkError) || "The server-side Android check failed.",
				checks: []
			});
		});
		return () => {
			cancelled = true;
		};
	}, [publicKey]);
	useEffect(() => () => stopCamera(), []);
	useEffect(() => {
		if (!previewUrl) return;
		return () => URL.revokeObjectURL(previewUrl);
	}, [previewUrl]);
	const startCamera = async (currentLocation, providedStream, requestedFacing = "environment") => {
		setBusy(true);
		setError(null);
		setNotice(null);
		stopCamera();
		try {
			const mediaDevices = navigator.mediaDevices;
			if (!mediaDevices?.getUserMedia) throw new Error("Camera access is unavailable in this browser.");
			const mediaStream = providedStream ?? await mediaDevices.getUserMedia({
				video: {
					facingMode: { ideal: requestedFacing },
					width: { ideal: 1920 },
					height: { ideal: 1080 }
				},
				audio: false
			});
			streamRef.current = mediaStream;
			const track = mediaStream.getVideoTracks()[0];
			if (!track) {
				mediaStream.getTracks().forEach((item) => item.stop());
				throw new Error("No camera track was provided by the browser.");
			}
			const settings = track.getSettings();
			if (isKnownVirtualCameraLabel(track.label || "")) {
				mediaStream.getTracks().forEach((item) => item.stop());
				throw new Error("A known virtual-camera source was detected. Choose a built-in phone camera to continue.");
			}
			if (!videoRef.current) throw new Error("Camera preview could not be initialized.");
			videoRef.current.srcObject = mediaStream;
			await videoRef.current.play();
			if (videoRef.current.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) await new Promise((resolve, reject) => {
				const timeout = window.setTimeout(() => reject(/* @__PURE__ */ new Error("Camera did not produce a video frame in time.")), 12e3);
				videoRef.current?.addEventListener("loadeddata", () => {
					window.clearTimeout(timeout);
					resolve();
				}, { once: true });
			});
			const capabilities = track.getCapabilities();
			setHasTorch(Boolean(capabilities.torch));
			setTorchOn(false);
			setZoomRange(capabilities.zoom ? {
				min: capabilities.zoom.min,
				max: capabilities.zoom.max
			} : null);
			setZoom(settings.zoom ?? capabilities.zoom?.min ?? 1);
			setExposureRange(capabilities.exposureCompensation ? {
				min: capabilities.exposureCompensation.min,
				max: capabilities.exposureCompensation.max,
				step: capabilities.exposureCompensation.step || .1
			} : null);
			setExposureCompensation(settings.exposureCompensation ?? 0);
			setFocusModes(Array.from(capabilities.focusMode ?? []));
			setFocusMode(settings.focusMode ?? capabilities.focusMode?.[0] ?? "continuous");
			setCameraFacing(settings.facingMode === "user" || settings.facingMode === "environment" ? settings.facingMode : requestedFacing);
			setLocation(currentLocation);
			cameraReadyAtRef.current = performance.now();
			setStage("camera");
		} catch (err) {
			stopCamera();
			setError(err instanceof Error ? err.message : "Unable to start the camera.");
		} finally {
			setBusy(false);
		}
	};
	const requestCameraStream = (facing) => new Promise((resolve, reject) => {
		let completed = false;
		const timeout = window.setTimeout(() => {
			completed = true;
			reject(/* @__PURE__ */ new Error("Camera permission is still pending. Check the camera prompt, then try again."));
		}, 3e4);
		navigator.mediaDevices.getUserMedia({
			video: {
				facingMode: { ideal: facing },
				width: { ideal: 1920 },
				height: { ideal: 1080 }
			},
			audio: false
		}).then((stream) => {
			if (completed) {
				stream.getTracks().forEach((track) => track.stop());
				return;
			}
			completed = true;
			window.clearTimeout(timeout);
			resolve(stream);
		}).catch((permissionError) => {
			if (completed) return;
			completed = true;
			window.clearTimeout(timeout);
			reject(permissionError);
		});
	});
	const fetchChallenge = async () => {
		if (!publicKey) throw new Error("The photo request link does not contain a public key.");
		const requestId = await createRequestConfirmationId(publicKey);
		const result = await readApiResponse(await fetch("/api/challenge", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ requestId }),
			cache: "no-store"
		}));
		if (!result.challengeToken || !result.challengeId || !result.nonce || !result.expiresAt || result.requestId !== requestId || result.probeType !== "exposure" && result.probeType !== "zoom") throw new Error("The capture server returned an invalid or incomplete security challenge.");
		const challenge = result;
		challengeRef.current = challenge;
		return challenge;
	};
	const verifyPixelBurstAndProbe = async (track, probeType) => {
		const video = videoRef.current;
		const canvas = canvasRef.current;
		if (!video || !canvas) throw new Error("Camera pixel verification is unavailable.");
		const frames = [];
		for (let index = 0; index < 4; index++) {
			if (document.visibilityState !== "visible" || track.readyState !== "live" || !track.enabled || track.muted) throw new Error("The live camera stopped during the four-frame security check.");
			frames.push(getGrayFrame(video, canvas));
			if (index < 3) await waitForFrame(400);
		}
		const frameDeltas = frames.slice(1).map((frame, index) => meanPixelDifference(frames[index], frame));
		const frameVariance = frameDeltas.reduce((sum, value) => sum + value, 0) / frameDeltas.length;
		if (!Number.isFinite(frameVariance) || frameVariance < .5) throw new Error("The four-frame camera burst was static or identical. Point the phone at a live scene and retake the photo.");
		const baseline = getGrayFrame(video, canvas);
		const settings = track.getSettings();
		const capabilities = track.getCapabilities();
		let change;
		let restore;
		if (probeType === "exposure") {
			const range = capabilities.exposureCompensation;
			if (!range || range.max <= range.min) throw new Error("This camera cannot perform the server-selected exposure hardware probe. Use another supported Android phone.");
			const current = settings.exposureCompensation ?? 0;
			const step = Math.max(range.step ?? .5, .5);
			const target = current + step <= range.max ? current + step : current - step;
			if (target < range.min || target > range.max || target === current) throw new Error("The camera exposure probe has no usable adjustment range.");
			change = { exposureCompensation: target };
			restore = { exposureCompensation: current };
		} else {
			const range = capabilities.zoom;
			if (!range || range.max <= range.min) throw new Error("This camera cannot perform the server-selected zoom hardware probe. Use another supported Android phone.");
			const current = settings.zoom ?? range.min;
			const step = Math.max((range.max - range.min) * .1, .1);
			const target = current + step <= range.max ? current + step : current - step;
			if (target < range.min || target > range.max || target === current) throw new Error("The camera zoom probe has no usable adjustment range.");
			change = { zoom: target };
			restore = { zoom: current };
		}
		let probeResponded;
		let restoreFailed = false;
		try {
			await track.applyConstraints({ advanced: [change] });
			await waitForFrame(450);
			probeResponded = meanPixelDifference(baseline, getGrayFrame(video, canvas)) >= .5;
		} catch {
			throw new Error("The phone camera did not accept the server-selected pixel probe. Hardware capture checks cannot be completed.");
		} finally {
			try {
				await track.applyConstraints({ advanced: [restore] });
			} catch {
				restoreFailed = true;
			}
		}
		if (restoreFailed) throw new Error("The camera could not restore its settings after the hardware probe. Restart the camera and try again.");
		if (!probeResponded) throw new Error("The camera pixels did not respond to the server-selected hardware probe. Capture is blocked.");
		return {
			frameVariance,
			burstPassed: true,
			probeType,
			probeResponded
		};
	};
	const handleConsentAndPermissions = async () => {
		if (!publicKey) {
			setError("This photo link is incomplete. Ask the requester to send a new link.");
			return;
		}
		const currentEligibility = assessCaptureEligibility();
		if (!currentEligibility.allowed) {
			setError(currentEligibility.reason ?? "This phone or browser is not supported.");
			return;
		}
		setBusy(true);
		setError(null);
		setPermissionProgress("Checking official Android Chrome and hardware readiness…");
		setPreciseLocationAccuracy(null);
		permissionAttemptsRef.current += 1;
		let cameraStream = null;
		try {
			const environment = await verifyOfficialAndroidChrome();
			setEnvironmentDetails({
				chromeVersion: environment.chromeVersion,
				platformVersion: environment.platformVersion,
				model: environment.model
			});
			if (!environment.allowed) throw new Error(environment.reason);
			if (serverDeviceCheck.status !== "passed") {
				setPermissionProgress("Verifying Android with the server before requesting permissions…");
				const serverResult = await checkServerAndroidEnvironment();
				setServerDeviceCheck({
					status: serverResult.compatible ? "passed" : "failed",
					message: serverResult.summary,
					checks: serverResult.checks
				});
				if (!serverResult.compatible) throw new Error(serverResult.summary);
			}
			setPermissionProgress("Waiting for camera permission…");
			const cameraStarted = performance.now();
			try {
				cameraStream = await requestCameraStream("environment");
			} finally {
				cameraPermissionDurationMsRef.current += performance.now() - cameraStarted;
			}
			setPermissionProgress("Checking precise location…");
			const locationStarted = performance.now();
			let currentLocation;
			try {
				currentLocation = await requestCurrentLocation((accuracy) => {
					setPreciseLocationAccuracy(accuracy);
					setPermissionProgress(`Waiting for precise GPS… ±${Math.round(accuracy)} m`);
				});
			} finally {
				locationPermissionDurationMsRef.current += performance.now() - locationStarted;
			}
			setPreciseLocationAccuracy(currentLocation.accuracyMeters);
			setPermissionProgress("Requesting a signed security challenge…");
			await fetchChallenge();
			setPermissionProgress("Starting camera…");
			await startCamera(currentLocation, cameraStream, "environment");
			cameraStream = null;
			setPermissionProgress("");
		} catch (err) {
			cameraStream?.getTracks().forEach((track) => track.stop());
			setPermissionProgress("");
			if (err instanceof LocationAccuracyError) setPreciseLocationAccuracy(err.accuracyMeters);
			setError(err instanceof Error ? err.message : "Could not prepare the camera and location. Please try again.");
			setBusy(false);
		}
	};
	const handleLoadedMetadata = () => {
		const video = videoRef.current;
		if (!video) return;
		setIsPortrait(video.videoHeight > video.videoWidth);
		setSensorRatio(video.videoWidth / video.videoHeight);
	};
	const getTargetRatio = () => {
		if (ratio === "1:1") return 1;
		if (ratio === "4:3") return isPortrait ? 3 / 4 : 4 / 3;
		if (ratio === "9:16") return 9 / 16;
		if (ratio === "16:9") return 16 / 9;
		return sensorRatio;
	};
	const captureFrame = async () => {
		if (busy) return;
		captureAttemptsRef.current += 1;
		const video = videoRef.current;
		const canvas = canvasRef.current;
		const stream = streamRef.current;
		const track = stream?.getVideoTracks()[0];
		if (!video || !canvas || !stream || !track || !location || !stream.active || track.readyState !== "live" || !track.enabled || track.muted || video.srcObject !== stream || video.paused || video.ended || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA || document.visibilityState !== "visible") {
			setError("A visible, live camera stream is required. Please restart the camera and try again.");
			return;
		}
		const currentEligibility = assessCaptureEligibility();
		if (!currentEligibility.allowed) {
			setError(currentEligibility.reason ?? "The browser or device no longer passes the required checks.");
			return;
		}
		setBusy(true);
		setError(null);
		try {
			const challenge = challengeRef.current;
			if (!challenge || challenge.expiresAt <= Date.now()) throw new Error("The 120-second security challenge expired. Return to the start and prepare capture again.");
			const evidence = await verifyPixelBurstAndProbe(track, challenge.probeType);
			const initialVideoTime = video.currentTime;
			await new Promise((resolve) => window.setTimeout(resolve, 180));
			const cameraFrameAdvanced = video.currentTime > initialVideoTime + .01 && video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && track.readyState === "live" && !track.muted;
			if (!cameraFrameAdvanced) throw new Error("The camera feed did not advance. Restart the camera before taking a photo.");
			let currentLocation = location;
			const locationAge = Date.now() - new Date(location.acquiredAt).getTime();
			if (!Number.isFinite(locationAge) || locationAge > 12e4 || locationAge < -5e3) {
				currentLocation = await requestCurrentLocation();
				setLocation(currentLocation);
			}
			const targetRatio = getTargetRatio();
			const sourceWidth = video.videoWidth;
			const sourceHeight = video.videoHeight;
			if (!sourceWidth || !sourceHeight || sourceWidth > 2e4 || sourceHeight > 2e4) throw new Error("The camera returned invalid image dimensions.");
			let drawWidth = sourceWidth;
			let drawHeight = sourceHeight;
			if (sourceWidth / sourceHeight > targetRatio) drawWidth = sourceHeight * targetRatio;
			else drawHeight = sourceWidth / targetRatio;
			canvas.width = Math.round(drawWidth);
			canvas.height = Math.round(drawHeight);
			const context = canvas.getContext("2d");
			if (!context) throw new Error("Image processing is unavailable in this browser.");
			context.filter = "none";
			context.globalAlpha = 1;
			context.setTransform(1, 0, 0, 1, 0, 0);
			if (cameraFacing === "user" && mirrorSelfie) {
				context.translate(canvas.width, 0);
				context.scale(-1, 1);
			}
			const sourceX = (sourceWidth - drawWidth) / 2;
			const sourceY = (sourceHeight - drawHeight) / 2;
			context.drawImage(video, sourceX, sourceY, drawWidth, drawHeight, 0, 0, canvas.width, canvas.height);
			setShowFlash(true);
			window.setTimeout(() => setShowFlash(false), 250);
			const blob = await new Promise((resolve, reject) => {
				canvas.toBlob((value) => value ? resolve(value) : reject(/* @__PURE__ */ new Error("Could not create the captured image.")), "image/jpeg", .96);
			});
			const captureMetadata = await buildCaptureMetadata(blob, {
				width: canvas.width,
				height: canvas.height
			}, track, currentLocation, publicKey ?? "", cameraFrameAdvanced, {
				pageOpenedAt: pageOpenedAtRef.current,
				pageToCaptureMs: Math.round(performance.now() - (pageOpenedMonotonicRef.current ?? performance.now())),
				cameraReadyToCaptureMs: cameraReadyAtRef.current === null ? null : Math.round(performance.now() - cameraReadyAtRef.current),
				cameraPermissionDurationMs: Math.round(cameraPermissionDurationMsRef.current),
				locationPermissionDurationMs: Math.round(locationPermissionDurationMsRef.current),
				permissionAttempts: permissionAttemptsRef.current,
				captureAttempts: captureAttemptsRef.current,
				retakeCount: retakeCountRef.current,
				cameraSwitchCount: cameraSwitchCountRef.current
			}, evidence);
			const checks = captureMetadata.integrityChecks;
			if (!checks || !checks.browserIdentityMatched || !checks.mobilePlatform || checks.webdriverDetected || !checks.cameraStreamLive || !checks.cameraFrameAdvanced || checks.cameraLabelFlagged || !checks.pageVisible || !checks.locationFresh || !checks.locationValid || !checks.pixelBurstPassed || !checks.pixelProbeResponded) throw new Error("One or more capture checks did not pass. Reopen the link in official Android Google Chrome 130+ and try again.");
			setCapturedBlob(blob);
			setMetadata(captureMetadata);
			setPreviewUrl(URL.createObjectURL(blob));
			stopCamera();
			setStage("preview");
		} catch (err) {
			setError(err instanceof Error ? err.message : "Capture could not be prepared.");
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
			await startCamera(location, void 0, cameraFacing);
		} catch (err) {
			setError(err instanceof Error ? err.message : "A fresh capture challenge could not be obtained.");
			setBusy(false);
		}
	};
	const handleSwitchCamera = async () => {
		if (!location || busy) return;
		const nextFacing = cameraFacing === "environment" ? "user" : "environment";
		cameraSwitchCountRef.current += 1;
		await startCamera(location, void 0, nextFacing);
	};
	const handleLock = async () => {
		if (!capturedBlob || !metadata || !publicKey) return;
		setBusy(true);
		setError(null);
		try {
			const challenge = challengeRef.current;
			if (!challenge || challenge.expiresAt <= Date.now()) throw new Error("The 120-second security challenge expired before signing. Retake the photo to obtain a fresh challenge.");
			if (metadata.location.accuracyMeters > 100) throw new Error("Precise GPS accuracy must be 100 metres or better.");
			const draft = await encryptCaptureDraft(capturedBlob, metadata, publicKey);
			const challengeBytes = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(draft.ciphertextSha256 + challenge.nonce + challenge.requestId)));
			if (!navigator.credentials?.create) throw new Error("This Android Chrome version does not support WebAuthn platform attestation.");
			const credential = await navigator.credentials.create({ publicKey: {
				challenge: challengeBytes.buffer,
				rp: {
					id: "capture.neubofy.in",
					name: "Capture by Neubofy"
				},
				user: {
					id: crypto.getRandomValues(new Uint8Array(32)).buffer,
					name: "capture-" + challenge.requestId + "@capture.neubofy.in",
					displayName: "Capture device verification"
				},
				pubKeyCredParams: [{
					type: "public-key",
					alg: -7
				}, {
					type: "public-key",
					alg: -257
				}],
				timeout: Math.max(1, challenge.expiresAt - Date.now()),
				attestation: "direct",
				attestationFormats: ["android-key"],
				authenticatorSelection: {
					authenticatorAttachment: "platform",
					residentKey: "discouraged",
					userVerification: "required"
				}
			} });
			if (!(credential instanceof PublicKeyCredential) || !(credential.response instanceof AuthenticatorAttestationResponse)) throw new Error("Android Chrome did not return a platform Android Key Attestation. This device cannot complete hardware verification.");
			const response = credential.response;
			const result = await readApiResponse(await fetch("/api/sign-receipt", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				cache: "no-store",
				body: JSON.stringify({
					requestId: challenge.requestId,
					ciphertextSha256: draft.ciphertextSha256,
					challengeToken: challenge.challengeToken,
					attestationObject: toBase64Url(new Uint8Array(response.attestationObject)),
					clientDataJSON: toBase64Url(new Uint8Array(response.clientDataJSON)),
					location: {
						latitude: metadata.location.latitude,
						longitude: metadata.location.longitude,
						accuracyMeters: metadata.location.accuracyMeters
					}
				})
			}));
			if (!result.serverReceipt) throw new Error("The server response did not contain a hardware-verified receipt.");
			if (!await verifyServerReceipt(result.serverReceipt, draft.ciphertextSha256)) throw new Error("The server receipt signature could not be verified locally. Do not send this file.");
			setEncryptedData(assembleCapturePackage(draft, result.serverReceipt));
			setStage("locked");
		} catch (err) {
			setError(err instanceof Error ? err.message : "Encryption failed.");
		} finally {
			setBusy(false);
		}
	};
	const handleDownload = () => {
		if (!encryptedData || !metadata) return;
		const packageBuffer = new Uint8Array(encryptedData).buffer;
		const blob = new Blob([packageBuffer], { type: "application/octet-stream" });
		const url = URL.createObjectURL(blob);
		const anchor = document.createElement("a");
		anchor.href = url;
		anchor.download = createCaptureFilename(metadata);
		anchor.click();
		window.setTimeout(() => URL.revokeObjectURL(url), 1e3);
	};
	const handleTorch = async () => {
		const track = streamRef.current?.getVideoTracks()[0];
		if (!track || !hasTorch) return;
		try {
			await track.applyConstraints({ advanced: [{ torch: !torchOn }] });
			setTorchOn((value) => !value);
		} catch {
			setNotice("Torch control is not available on this camera.");
		}
	};
	const handleZoom = async (value) => {
		const track = streamRef.current?.getVideoTracks()[0];
		if (!track || !zoomRange) return;
		try {
			await track.applyConstraints({ advanced: [{ zoom: value }] });
			setZoom(value);
		} catch {
			setNotice("Zoom control is not available on this camera.");
		}
	};
	const handleExposure = async (value) => {
		const track = streamRef.current?.getVideoTracks()[0];
		if (!track || !exposureRange) return;
		try {
			await track.applyConstraints({ advanced: [{ exposureCompensation: value }] });
			setExposureCompensation(value);
		} catch {
			setNotice("Exposure adjustment is not available on this camera.");
		}
	};
	const handleFocusMode = async (value) => {
		const track = streamRef.current?.getVideoTracks()[0];
		if (!track || !focusModes.includes(value)) return;
		try {
			await track.applyConstraints({ advanced: [{ focusMode: value }] });
			setFocusMode(value);
		} catch {
			setNotice("Focus mode is not available on this camera.");
		}
	};
	const displayTime = metadata ? new Date(metadata.capturedAt).toLocaleString() : "";
	if (!eligibility) return /* @__PURE__ */ jsx("div", {
		className: "capture-view",
		children: /* @__PURE__ */ jsxs("section", {
			className: "card capture-eligibility-card",
			role: "status",
			"aria-live": "polite",
			children: [/* @__PURE__ */ jsx("h2", { children: "Checking device compatibility…" }), /* @__PURE__ */ jsx("p", { children: "Capture checks run in your browser before camera or location access is requested." })]
		})
	});
	if (!publicKey) return /* @__PURE__ */ jsxs("div", {
		className: "card",
		children: [
			/* @__PURE__ */ jsx(AlertCircle, {
				color: "#dc2626",
				size: 40
			}),
			/* @__PURE__ */ jsx("h2", { children: "Invalid capture link" }),
			/* @__PURE__ */ jsx("p", { children: "This link does not contain a valid capture request key." }),
			/* @__PURE__ */ jsx("button", {
				className: "btn btn-outline",
				onClick: () => navigate("/"),
				children: "Return home"
			})
		]
	});
	return /* @__PURE__ */ jsxs("div", {
		className: "capture-view",
		children: [
			/* @__PURE__ */ jsx("video", {
				ref: videoRef,
				autoPlay: true,
				playsInline: true,
				muted: true,
				onLoadedMetadata: handleLoadedMetadata,
				className: "capture-video",
				style: {
					position: "fixed",
					inset: 0,
					width: "100%",
					height: "100%",
					objectFit: ratio === "Sensor" ? "contain" : "cover",
					background: "#000",
					zIndex: 1999,
					transform: cameraFacing === "user" && mirrorSelfie ? "scaleX(-1)" : "none",
					display: stage === "camera" ? "block" : "none"
				}
			}),
			stage === "eligibility" && /* @__PURE__ */ jsxs("section", {
				className: "card capture-eligibility-card",
				children: [serverDeviceCheck.status !== "passed" && /* @__PURE__ */ jsx("div", {
					className: `capture-server-device-check is-${serverDeviceCheck.status}`,
					role: "status",
					"aria-live": "polite",
					children: serverDeviceCheck.status === "checking" ? /* @__PURE__ */ jsx("small", { children: "Checking device…" }) : (() => {
						const failed = serverDeviceCheck.checks.find((check) => check.status === "fail");
						return /* @__PURE__ */ jsxs("small", { children: [
							/* @__PURE__ */ jsxs("strong", { children: [
								"Failed: ",
								failed?.label ?? "Device check",
								"."
							] }),
							" ",
							failed?.fix ?? serverDeviceCheck.message
						] });
					})()
				}), !eligibility.allowed ? /* @__PURE__ */ jsxs("div", {
					className: "capture-unsupported",
					children: [
						/* @__PURE__ */ jsx("span", {
							className: "capture-eligibility-icon",
							children: /* @__PURE__ */ jsx(Camera, {
								size: 23,
								"aria-hidden": "true"
							})
						}),
						/* @__PURE__ */ jsx("h2", { children: "Device or browser not compatible" }),
						/* @__PURE__ */ jsx("p", { children: "Capture accepts only an unrooted Android phone with a locked bootloader, verified stock firmware and the latest official Google Chrome 130 or newer. iPhone/iPad, desktop operating systems, emulators and other browsers are not supported." }),
						/* @__PURE__ */ jsxs("p", {
							className: "capture-unsupported-reason",
							children: [
								/* @__PURE__ */ jsx("strong", { children: "Detected issue:" }),
								" ",
								eligibility.reason || "This browser or device does not meet the required Android security checks."
							]
						}),
						/* @__PURE__ */ jsxs("div", {
							className: "capture-support-requirements",
							children: [
								/* @__PURE__ */ jsx("strong", { children: "Required security checks" }),
								/* @__PURE__ */ jsxs("ul", { children: [
									/* @__PURE__ */ jsx("li", { children: "Official Google Chrome 130+ with Android Client Hints" }),
									/* @__PURE__ */ jsx("li", { children: "Android device with a locked bootloader and Verified Boot state" }),
									/* @__PURE__ */ jsx("li", { children: "Hardware-backed Android Key Attestation (TEE or StrongBox)" }),
									/* @__PURE__ */ jsx("li", { children: "Native live camera, responsive exposure/zoom probe and precise GPS within 100 metres" })
								] }),
								/* @__PURE__ */ jsx("p", { children: "Root status cannot be reliably read by a web page. The server verifies Google hardware attestation, including the locked-bootloader and Verified Boot claims; this cannot guarantee that every runtime exploit or compromise is absent." })
							]
						}),
						environmentDetails.chromeVersion && /* @__PURE__ */ jsxs("p", { children: [
							"Detected Chrome ",
							environmentDetails.chromeVersion,
							" · Android ",
							environmentDetails.platformVersion || "version unavailable",
							" · ",
							environmentDetails.model || "model unavailable"
						] }),
						error && /* @__PURE__ */ jsxs("p", {
							className: "capture-unsupported-reason",
							role: "alert",
							children: [
								/* @__PURE__ */ jsx("strong", { children: "Latest check:" }),
								" ",
								error
							]
						})
					]
				}) : /* @__PURE__ */ jsxs(Fragment, { children: [
					/* @__PURE__ */ jsx("span", {
						className: "capture-eligibility-kicker",
						children: "PHOTO REQUEST"
					}),
					/* @__PURE__ */ jsx("h2", { children: "Ready to take your photo?" }),
					/* @__PURE__ */ jsx("p", {
						className: "capture-consent-copy",
						children: "Use your Android phone camera to take the requested photo. The photo is encrypted locally; a server receipt is issued only after hardware attestation and location checks pass."
					}),
					/* @__PURE__ */ jsxs("div", {
						className: "capture-steps",
						"aria-label": "Capture steps",
						children: [
							/* @__PURE__ */ jsxs("div", {
								className: "capture-step",
								children: [/* @__PURE__ */ jsx("b", { children: "01" }), /* @__PURE__ */ jsxs("span", { children: [/* @__PURE__ */ jsx("strong", { children: "Allow camera" }), /* @__PURE__ */ jsx("small", { children: "Open the live camera preview." })] })]
							}),
							/* @__PURE__ */ jsxs("div", {
								className: "capture-step",
								children: [/* @__PURE__ */ jsx("b", { children: "02" }), /* @__PURE__ */ jsxs("span", { children: [/* @__PURE__ */ jsx("strong", { children: "Allow precise location" }), /* @__PURE__ */ jsx("small", { children: "Choose Precise, not Approximate. Accuracy must be within 100 metres." })] })]
							}),
							/* @__PURE__ */ jsxs("div", {
								className: "capture-step",
								children: [/* @__PURE__ */ jsx("b", { children: "03" }), /* @__PURE__ */ jsxs("span", { children: [/* @__PURE__ */ jsx("strong", { children: "Take and review" }), /* @__PURE__ */ jsx("small", { children: "Switch lenses, adjust available camera controls, then review." })] })]
							}),
							/* @__PURE__ */ jsxs("div", {
								className: "capture-step",
								children: [/* @__PURE__ */ jsx("b", { children: "04" }), /* @__PURE__ */ jsxs("span", { children: [/* @__PURE__ */ jsx("strong", { children: "Encrypt and send" }), /* @__PURE__ */ jsx("small", { children: "Save the encrypted .capture file and send it to the requester." })] })]
							})
						]
					}),
					preciseLocationAccuracy !== null && /* @__PURE__ */ jsxs("p", {
						className: "capture-location-status",
						children: [
							"Precise location ready · ±",
							Math.round(preciseLocationAccuracy),
							" m"
						]
					}),
					permissionProgress && /* @__PURE__ */ jsxs("p", {
						className: "capture-permission-progress",
						children: [
							/* @__PURE__ */ jsx(LoaderCircle, {
								className: "spin",
								size: 16
							}),
							" ",
							permissionProgress
						]
					}),
					/* @__PURE__ */ jsx("button", {
						className: "btn btn-primary capture-permission-button",
						onClick: handleConsentAndPermissions,
						disabled: busy,
						children: busy ? /* @__PURE__ */ jsxs(Fragment, { children: [
							/* @__PURE__ */ jsx(LoaderCircle, {
								className: "spin",
								size: 18
							}),
							" ",
							permissionProgress || "Checking access…"
						] }) : "Allow camera & precise location"
					}),
					/* @__PURE__ */ jsx("button", {
						className: "btn btn-outline capture-cancel-button",
						onClick: () => navigate("/"),
						children: "Cancel"
					})
				] })]
			}),
			stage === "camera" && /* @__PURE__ */ jsxs("div", {
				className: "capture-view-camera",
				style: {
					position: "fixed",
					inset: 0,
					zIndex: 2e3,
					background: "transparent"
				},
				children: [/* @__PURE__ */ jsx("div", { className: `camera-flash ${showFlash ? "active" : ""}` }), /* @__PURE__ */ jsx("div", {
					className: "camera-preview-area",
					style: {
						height: "100dvh",
						background: "transparent"
					},
					children: /* @__PURE__ */ jsxs("div", {
						className: "camera-overlay",
						children: [
							/* @__PURE__ */ jsxs("div", {
								className: "camera-top-bar",
								children: [
									/* @__PURE__ */ jsx("button", {
										className: "camera-utility-button",
										onClick: () => {
											stopCamera();
											navigate("/");
										},
										"aria-label": "Exit capture",
										children: "×"
									}),
									/* @__PURE__ */ jsxs("span", {
										className: "camera-live-label",
										children: [/* @__PURE__ */ jsx("span", {}), " LIVE CAMERA"]
									}),
									/* @__PURE__ */ jsxs("button", {
										className: "camera-utility-button camera-settings-trigger",
										onClick: () => setShowCameraSettings(true),
										"aria-label": "Camera settings",
										children: [/* @__PURE__ */ jsx(Settings2, { size: 19 }), /* @__PURE__ */ jsx("span", { children: "Settings" })]
									})
								]
							}),
							notice && /* @__PURE__ */ jsx("div", {
								className: "camera-notice",
								children: notice
							}),
							showCameraSettings && /* @__PURE__ */ jsx("div", {
								className: "camera-settings-backdrop",
								role: "presentation",
								onClick: () => setShowCameraSettings(false),
								children: /* @__PURE__ */ jsxs("section", {
									className: "camera-settings-panel",
									role: "dialog",
									"aria-modal": "true",
									"aria-labelledby": "camera-settings-title",
									onClick: (event) => event.stopPropagation(),
									children: [
										/* @__PURE__ */ jsxs("div", {
											className: "camera-settings-heading",
											children: [/* @__PURE__ */ jsxs("div", { children: [/* @__PURE__ */ jsx("span", { children: "CAMERA OPTIONS" }), /* @__PURE__ */ jsx("h3", {
												id: "camera-settings-title",
												children: "Adjust your view"
											})] }), /* @__PURE__ */ jsx("button", {
												className: "camera-settings-close",
												onClick: () => setShowCameraSettings(false),
												"aria-label": "Close camera settings",
												children: /* @__PURE__ */ jsx(X, { size: 19 })
											})]
										}),
										cameraFacing === "user" && /* @__PURE__ */ jsxs("div", {
											className: "camera-setting-group camera-mirror-setting",
											children: [/* @__PURE__ */ jsxs("label", {
												htmlFor: "camera-mirror-selfie",
												children: [/* @__PURE__ */ jsx("span", { children: "Mirror selfie" }), /* @__PURE__ */ jsx("strong", { children: mirrorSelfie ? "On" : "Off" })]
											}), /* @__PURE__ */ jsxs("label", {
												className: "camera-mirror-toggle",
												htmlFor: "camera-mirror-selfie",
												children: [/* @__PURE__ */ jsx("input", {
													id: "camera-mirror-selfie",
													type: "checkbox",
													checked: mirrorSelfie,
													onChange: (event) => setMirrorSelfie(event.target.checked)
												}), /* @__PURE__ */ jsx("span", { children: "Save selfies as they appear in the mirror" })]
											})]
										}),
										/* @__PURE__ */ jsxs("div", {
											className: "camera-setting-group",
											children: [/* @__PURE__ */ jsx("label", { children: "Photo framing" }), /* @__PURE__ */ jsx("div", {
												className: "ratio-selector camera-ratio-selector",
												children: [
													"Sensor",
													"1:1",
													"4:3",
													isPortrait ? "9:16" : "16:9"
												].map((value) => /* @__PURE__ */ jsx("button", {
													className: `ratio-option ${ratio === value ? "active" : ""}`,
													onClick: () => setRatio(value),
													children: value
												}, value))
											})]
										}),
										zoomRange && zoomRange.max > zoomRange.min && /* @__PURE__ */ jsxs("div", {
											className: "camera-setting-group",
											children: [/* @__PURE__ */ jsxs("label", {
												htmlFor: "camera-zoom",
												children: [/* @__PURE__ */ jsxs("span", { children: [/* @__PURE__ */ jsx(Focus, { size: 15 }), " Zoom"] }), /* @__PURE__ */ jsxs("strong", { children: [zoom.toFixed(1), "×"] })]
											}), /* @__PURE__ */ jsx("input", {
												id: "camera-zoom",
												"aria-label": "Camera zoom",
												type: "range",
												min: zoomRange.min,
												max: zoomRange.max,
												step: "0.1",
												value: zoom,
												onChange: (event) => void handleZoom(Number(event.target.value))
											})]
										}),
										exposureRange && exposureRange.max > exposureRange.min && /* @__PURE__ */ jsxs("div", {
											className: "camera-setting-group",
											children: [/* @__PURE__ */ jsxs("label", {
												htmlFor: "camera-exposure",
												children: [/* @__PURE__ */ jsxs("span", { children: [/* @__PURE__ */ jsx(Sun, { size: 15 }), " Exposure"] }), /* @__PURE__ */ jsx("strong", { children: exposureCompensation.toFixed(1) })]
											}), /* @__PURE__ */ jsx("input", {
												id: "camera-exposure",
												"aria-label": "Exposure compensation",
												type: "range",
												min: exposureRange.min,
												max: exposureRange.max,
												step: exposureRange.step,
												value: exposureCompensation,
												onChange: (event) => void handleExposure(Number(event.target.value))
											})]
										}),
										focusModes.length > 1 && /* @__PURE__ */ jsxs("div", {
											className: "camera-setting-group",
											children: [/* @__PURE__ */ jsx("label", {
												htmlFor: "camera-focus",
												children: "Focus mode"
											}), /* @__PURE__ */ jsx("select", {
												id: "camera-focus",
												value: focusMode,
												onChange: (event) => void handleFocusMode(event.target.value),
												children: focusModes.map((mode) => /* @__PURE__ */ jsx("option", {
													value: mode,
													children: mode
												}, mode))
											})]
										}),
										!zoomRange && !exposureRange && focusModes.length <= 1 && /* @__PURE__ */ jsx("p", {
											className: "camera-settings-empty",
											children: "This camera does not expose additional manual controls. You can still switch lenses and take a photo."
										}),
										/* @__PURE__ */ jsx("button", {
											className: "btn btn-primary camera-settings-done",
											onClick: () => setShowCameraSettings(false),
											children: "Done"
										})
									]
								})
							}),
							/* @__PURE__ */ jsx("div", {
								className: "camera-bottom-bar",
								children: /* @__PURE__ */ jsxs("div", {
									className: "camera-capture-controls",
									children: [
										hasTorch ? /* @__PURE__ */ jsxs("button", {
											className: `camera-feature-btn ${torchOn ? "is-active" : ""}`,
											type: "button",
											onClick: () => void handleTorch(),
											"aria-label": torchOn ? "Turn torch off" : "Turn torch on",
											children: [torchOn ? /* @__PURE__ */ jsx(Zap, { size: 20 }) : /* @__PURE__ */ jsx(ZapOff, { size: 20 }), /* @__PURE__ */ jsx("span", { children: torchOn ? "Torch on" : "Torch" })]
										}) : /* @__PURE__ */ jsx("span", { className: "camera-control-placeholder" }),
										/* @__PURE__ */ jsx("button", {
											className: "shutter-btn",
											onClick: () => void captureFrame(),
											disabled: busy,
											"aria-label": "Take photo",
											children: busy ? /* @__PURE__ */ jsx(LoaderCircle, { className: "spin" }) : /* @__PURE__ */ jsx("span", { className: "shutter-inner" })
										}),
										/* @__PURE__ */ jsxs("button", {
											className: "camera-switch-btn",
											type: "button",
											onClick: () => void handleSwitchCamera(),
											disabled: busy,
											"aria-label": cameraFacing === "environment" ? "Switch to front camera" : "Switch to rear camera",
											title: cameraFacing === "environment" ? "Switch to front camera" : "Switch to rear camera",
											children: [/* @__PURE__ */ jsx(SwitchCamera, {
												size: 21,
												"aria-hidden": "true"
											}), /* @__PURE__ */ jsx("span", { children: cameraFacing === "environment" ? "Front" : "Rear" })]
										})
									]
								})
							})
						]
					})
				})]
			}),
			stage === "preview" && capturedBlob && previewUrl && metadata && /* @__PURE__ */ jsxs("section", {
				className: "card",
				children: [
					/* @__PURE__ */ jsx("span", {
						className: "capture-eligibility-kicker",
						children: "PHOTO CAPTURED"
					}),
					/* @__PURE__ */ jsx("h2", { children: "Review your photo" }),
					/* @__PURE__ */ jsx("p", { children: "Check your photo and capture details before creating the encrypted file." }),
					/* @__PURE__ */ jsx("img", {
						src: previewUrl,
						alt: "Captured preview",
						style: {
							display: "block",
							width: "100%",
							borderRadius: 12,
							marginBottom: "1rem"
						}
					}),
					/* @__PURE__ */ jsxs("div", {
						style: {
							background: "var(--bg)",
							padding: "1rem",
							borderRadius: 12,
							marginBottom: "1rem"
						},
						children: [
							/* @__PURE__ */ jsx("strong", { children: displayTime }),
							/* @__PURE__ */ jsxs("p", {
								style: {
									margin: "0.35rem 0",
									fontSize: "0.85rem"
								},
								children: [
									metadata.camera.label || "Camera name unavailable",
									" · ",
									metadata.image.width,
									" × ",
									metadata.image.height
								]
							}),
							/* @__PURE__ */ jsxs("p", {
								style: {
									margin: 0,
									fontSize: "0.85rem"
								},
								children: [
									"Location accuracy: ±",
									Math.round(metadata.location.accuracyMeters),
									" m"
								]
							})
						]
					}),
					metadata.integrityChecks && /* @__PURE__ */ jsxs("div", {
						className: "capture-check-summary",
						role: "status",
						children: [
							/* @__PURE__ */ jsx("strong", { children: "Capture checks complete" }),
							/* @__PURE__ */ jsxs("span", { children: [[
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
								!metadata.integrityChecks.cameraLabelFlagged
							].filter(Boolean).length, " of 11 checks passed"] }),
							metadata.integrityChecks.automationSignals.length > 0 && /* @__PURE__ */ jsxs("small", { children: ["Unusual browser markers: ", metadata.integrityChecks.automationSignals.join(", ")] }),
							/* @__PURE__ */ jsx("small", { children: "Browser-reported camera and location checks are encrypted with the photo; the signed server receipt separately binds the ciphertext hash to Android hardware attestation." })
						]
					}),
					/* @__PURE__ */ jsxs("p", {
						className: "capture-pixel-evidence",
						children: [
							"Pixel burst passed · Mean frame variance ",
							metadata.pixelEvidence.frameVariance.toFixed(2),
							" · ",
							metadata.pixelEvidence.probeType,
							" probe ",
							metadata.pixelEvidence.probeResponded ? "responded" : "did not respond"
						]
					}),
					/* @__PURE__ */ jsxs("div", {
						style: {
							display: "flex",
							gap: "0.75rem"
						},
						children: [/* @__PURE__ */ jsx("button", {
							className: "btn btn-outline",
							onClick: () => void handleRetake(),
							disabled: busy,
							children: "Retake"
						}), /* @__PURE__ */ jsx("button", {
							className: "btn btn-primary",
							onClick: () => void handleLock(),
							disabled: busy,
							children: busy ? "Encrypting…" : "Encrypt image and report"
						})]
					})
				]
			}),
			stage === "locked" && encryptedData && metadata && /* @__PURE__ */ jsxs("section", {
				className: "card",
				children: [
					/* @__PURE__ */ jsx(ShieldCheck, {
						size: 36,
						color: "var(--success)"
					}),
					/* @__PURE__ */ jsx("span", {
						className: "capture-eligibility-kicker",
						children: "READY TO SEND"
					}),
					/* @__PURE__ */ jsx("h2", { children: "Encrypted file is ready" }),
					/* @__PURE__ */ jsx("p", { children: "Your encrypted package is ready. Save the file and send it to the person who requested the photo." }),
					/* @__PURE__ */ jsxs("div", {
						className: "capture-package-summary",
						children: [
							/* @__PURE__ */ jsxs("div", {
								className: "capture-package-status",
								children: [
									/* @__PURE__ */ jsx(ShieldCheck, { size: 19 }),
									/* @__PURE__ */ jsx("span", { children: "Encrypted on this device" }),
									/* @__PURE__ */ jsx("strong", { children: "Ready" })
								]
							}),
							/* @__PURE__ */ jsxs("div", {
								className: "capture-package-grid",
								children: [
									/* @__PURE__ */ jsxs("div", { children: [/* @__PURE__ */ jsx("span", { children: "PHOTO" }), /* @__PURE__ */ jsxs("strong", { children: [
										metadata.image.width,
										" × ",
										metadata.image.height
									] })] }),
									/* @__PURE__ */ jsxs("div", { children: [/* @__PURE__ */ jsx("span", { children: "PHOTO SIZE" }), /* @__PURE__ */ jsxs("strong", { children: [(metadata.image.sizeBytes / 1024).toFixed(1), " KB"] })] }),
									/* @__PURE__ */ jsxs("div", { children: [/* @__PURE__ */ jsx("span", { children: "CAPTURED" }), /* @__PURE__ */ jsx("strong", { children: new Date(metadata.capturedAt).toLocaleString() })] }),
									/* @__PURE__ */ jsxs("div", { children: [/* @__PURE__ */ jsx("span", { children: "LOCATION ACCURACY" }), /* @__PURE__ */ jsxs("strong", { children: [
										"±",
										Math.round(metadata.location.accuracyMeters),
										" m"
									] })] }),
									/* @__PURE__ */ jsxs("div", { children: [/* @__PURE__ */ jsx("span", { children: "VERIFICATION" }), /* @__PURE__ */ jsx("strong", { children: metadata.integrityChecks ? [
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
										!metadata.integrityChecks.cameraLabelFlagged
									].filter(Boolean).length + " of 11 checks passed" : "Capture report included" })] }),
									/* @__PURE__ */ jsxs("div", { children: [/* @__PURE__ */ jsx("span", { children: "PIXEL PROBE" }), /* @__PURE__ */ jsxs("strong", { children: [metadata.pixelEvidence.probeType, " · responded"] })] }),
									/* @__PURE__ */ jsxs("div", { children: [/* @__PURE__ */ jsx("span", { children: "PACKAGE" }), /* @__PURE__ */ jsxs("strong", { children: [(encryptedData.length / 1024).toFixed(1), " KB · CAPTURE3"] })] })
								]
							}),
							/* @__PURE__ */ jsx("p", {
								className: "capture-package-note",
								children: "The image bytes never leave this device in plaintext. The server receives only a ciphertext hash, attestation and GPS for signing the receipt; the signed receipt and encrypted report are packaged together."
							})
						]
					}),
					/* @__PURE__ */ jsxs("div", {
						className: "capture-file-ready",
						children: [/* @__PURE__ */ jsx("strong", { children: createCaptureFilename(metadata) }), /* @__PURE__ */ jsxs("span", { children: [(encryptedData.length / 1024).toFixed(1), " KB encrypted"] })]
					}),
					/* @__PURE__ */ jsx("div", {
						className: "capture-final-actions",
						children: /* @__PURE__ */ jsxs("button", {
							className: "btn btn-primary",
							onClick: handleDownload,
							children: [/* @__PURE__ */ jsx(Download, { size: 18 }), " Save encrypted file"]
						})
					})
				]
			}),
			error && /* @__PURE__ */ jsxs("div", {
				className: "card",
				role: "alert",
				style: {
					border: "1px solid rgba(239, 68, 68, 0.35)",
					color: "#FCA5A5",
					background: "rgba(239, 68, 68, 0.1)"
				},
				children: [
					/* @__PURE__ */ jsxs("div", {
						style: {
							display: "flex",
							gap: "0.5rem",
							alignItems: "center",
							fontWeight: 700
						},
						children: [/* @__PURE__ */ jsx(AlertCircle, { size: 19 }), " Capture unavailable"]
					}),
					/* @__PURE__ */ jsx("p", {
						style: {
							color: "inherit",
							margin: "0.5rem 0 0"
						},
						children: error
					}),
					stage === "eligibility" && preciseLocationAccuracy !== null && preciseLocationAccuracy > 100 && /* @__PURE__ */ jsxs("p", {
						className: "capture-precision-help",
						children: [
							"Approximate location is not accepted. Turn on ",
							/* @__PURE__ */ jsx("strong", { children: "Precise location" }),
							" for Google Chrome in your Android settings, then retry. Move outdoors or near a window if GPS accuracy remains low."
						]
					}),
					stage === "eligibility" && /* @__PURE__ */ jsx("button", {
						className: "btn btn-outline",
						style: { marginTop: "0.75rem" },
						onClick: () => void handleConsentAndPermissions(),
						disabled: busy,
						children: preciseLocationAccuracy !== null ? "Try precise location again" : "Try permissions again"
					}),
					stage === "camera" && /* @__PURE__ */ jsx("button", {
						className: "btn btn-outline",
						style: { marginTop: "0.75rem" },
						onClick: () => {
							stopCamera();
							setStage("eligibility");
						},
						children: "Back to checks"
					})
				]
			}),
			stage !== "camera" && /* @__PURE__ */ jsxs("footer", {
				className: "capture-privacy-footer",
				children: [/* @__PURE__ */ jsxs("p", { children: [/* @__PURE__ */ jsx("a", {
					href: "https://github.com/pawanwashudev-official/capture",
					target: "_blank",
					rel: "noopener noreferrer",
					children: "Open source · Inspect the code"
				}), ". Photo bytes are encrypted on this device and are never uploaded. The receipt API receives a ciphertext hash, WebAuthn attestation and GPS data, but not the photo or its ciphertext."] }), /* @__PURE__ */ jsx("p", { children: "Only locked, Verified Boot Android phones with official Chrome and hardware-backed attestation can complete capture." })]
			}),
			/* @__PURE__ */ jsx("canvas", {
				ref: canvasRef,
				style: { display: "none" }
			})
		]
	});
};
//#endregion
//#region src/views/Unlock.tsx
var formatDetailValue = (value) => {
	if (value === null || value === void 0 || value === "") return "Not provided";
	if (typeof value === "boolean") return value ? "Yes" : "No";
	if (Array.isArray(value)) return value.length ? value.map(formatDetailValue).join(", ") : "None";
	if (typeof value === "object") return Object.entries(value).map(([key, item]) => {
		return `${key.replace(/([A-Z])/g, " $1").replace(/^./, (letter) => letter.toUpperCase())}: ${formatDetailValue(item)}`;
	}).join(" · ") || "Not provided";
	return String(value);
};
var formatDetailDate = (value) => {
	if (!value) return "Not provided";
	const date = new Date(value);
	return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
};
var formatDetailBytes = (value) => {
	if (value === null || value === void 0 || !Number.isFinite(value)) return "Not provided";
	if (value < 1024) return `${value} B`;
	const units = [
		"KB",
		"MB",
		"GB"
	];
	let size = value / 1024;
	let unit = units[0];
	for (let index = 1; size >= 1024 && index < units.length; index += 1) {
		size /= 1024;
		unit = units[index];
	}
	return `${size.toFixed(size >= 10 ? 1 : 2)} ${unit}`;
};
var DetailGroup = ({ title, fields }) => /* @__PURE__ */ jsxs("section", {
	className: "unlock-detail-info-group",
	children: [/* @__PURE__ */ jsx("h3", { children: title }), /* @__PURE__ */ jsx("dl", { children: fields.map((field) => /* @__PURE__ */ jsxs("div", { children: [/* @__PURE__ */ jsx("dt", { children: field.label }), /* @__PURE__ */ jsx("dd", { children: field.mono ? /* @__PURE__ */ jsx("code", { children: formatDetailValue(field.value) }) : formatDetailValue(field.value) })] }, field.label)) })]
});
var Unlock$1 = () => {
	const [requests, setRequests] = useState([]);
	const [error, setError] = useState(null);
	const [isDecrypting, setIsDecrypting] = useState(false);
	const [additionalInfoOpen, setAdditionalInfoOpen] = useState(false);
	const navigate = useNavigate();
	const location = useLocation();
	const { requestId } = useParams();
	const normalizedRequestId = useMemo(() => {
		if (!requestId) return null;
		try {
			return decodeURIComponent(requestId);
		} catch {
			return requestId;
		}
	}, [requestId]);
	const routeState = location.state;
	const matchedRequest = routeState?.matchedRequest ?? null;
	const decrypted = routeState?.decrypted ?? null;
	const metadata = decrypted?.metadata ?? null;
	const hasDetailState = Boolean(requestId && matchedRequest && metadata && (matchedRequest.id === requestId || matchedRequest.id === normalizedRequestId));
	const previewUrl = useMemo(() => hasDetailState && decrypted?.image ? URL.createObjectURL(decrypted.image) : null, [decrypted, hasDetailState]);
	useEffect(() => {
		getAllRequests().then(setRequests).catch(() => setError("Could not load saved request keys."));
	}, []);
	useEffect(() => {
		if (!previewUrl) return;
		return () => URL.revokeObjectURL(previewUrl);
	}, [previewUrl]);
	const handleFileChange = async (event) => {
		const file = event.target.files?.[0];
		if (!file) return;
		setError(null);
		setIsDecrypting(true);
		try {
			if (file.size < 104 || file.size > 100 * 1024 * 1024) throw new Error("The selected file is empty or exceeds the 100 MB limit.");
			const packagedData = new Uint8Array(await file.arrayBuffer());
			const recipientPublicKey = extractRecipientPublicKey(packagedData);
			if (!recipientPublicKey) throw new Error("This file format is not supported. Ask the sender to create a new capture.");
			const matching = requests.find((request) => request.publicKey === recipientPublicKey);
			if (!matching) throw new Error("No matching request key was found. Restore the original key backup in Settings and try again.");
			let offset = 8;
			const recipientKeyBytes = packagedData.slice(offset, offset + 32);
			offset += 32;
			const ephemeralPublicKey = packagedData.slice(offset, offset + 32);
			offset += 32;
			const nonce = packagedData.slice(offset, offset + 24);
			offset += 24;
			const ciphertextLengthBytes = new DataView(packagedData.buffer, packagedData.byteOffset, packagedData.byteLength).getUint32(offset, false);
			const nextState = {
				matchedRequest: matching,
				decrypted: await decryptImage(packagedData, matching.secretKey),
				sourceFile: {
					name: file.name,
					sizeBytes: file.size,
					mimeType: file.type || "application/octet-stream",
					lastModified: file.lastModified
				},
				packageHeader: {
					format: "CAPTURE3",
					recipientPublicKey: toBase64(recipientKeyBytes),
					ephemeralPublicKey: toBase64(ephemeralPublicKey),
					nonce: toBase64(nonce),
					ciphertextLengthBytes
				}
			};
			navigate(`/unlock/${encodeURIComponent(matching.id)}`, { state: nextState });
		} catch (err) {
			setError(err instanceof Error ? err.message : "Could not open this file.");
		} finally {
			setIsDecrypting(false);
			event.target.value = "";
		}
	};
	const downloadImage = () => {
		if (!previewUrl || !decrypted || !matchedRequest) return;
		const link = document.createElement("a");
		link.href = previewUrl;
		link.download = createImageFilename(decrypted.metadata, matchedRequest.id);
		link.click();
	};
	const downloadReport = () => {
		if (!decrypted || !matchedRequest || !routeState) return;
		const report = {
			reportType: "Capture unlocked-file details",
			reportGeneratedAt: (/* @__PURE__ */ new Date()).toISOString(),
			requestName: matchedRequest.id,
			sourceFile: routeState.sourceFile,
			packageHeader: routeState.packageHeader,
			verification: {
				receiptSignatureVerified: decrypted.receiptVerified,
				imageHashVerified: decrypted.imageHashVerified,
				formatVersion: decrypted.formatVersion
			},
			metadata: decrypted.metadata,
			serverReceipt: decrypted.serverReceipt
		};
		const url = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], { type: "application/json" }));
		const link = document.createElement("a");
		link.href = url;
		link.download = `Capture_${matchedRequest.id.replace(/[^a-z0-9-_]+/gi, "_")}_details.json`;
		link.click();
		window.setTimeout(() => URL.revokeObjectURL(url), 1e3);
	};
	if (requestId && !hasDetailState) return /* @__PURE__ */ jsxs("main", {
		className: "unlock-detail-page",
		children: [/* @__PURE__ */ jsxs("button", {
			className: "btn btn-outline",
			onClick: () => navigate("/unlock"),
			children: [/* @__PURE__ */ jsx(ArrowLeft, { size: 17 }), " Back to Unlock"]
		}), /* @__PURE__ */ jsxs("section", {
			className: "unlock-detail-unavailable",
			children: [
				/* @__PURE__ */ jsx(AlertCircle, { size: 24 }),
				/* @__PURE__ */ jsx("h1", { children: "Photo details unavailable" }),
				/* @__PURE__ */ jsx("p", { children: "This named page was opened without its decrypted file data. Select the encrypted file again in this browser to load the photo and its full details." }),
				/* @__PURE__ */ jsx("button", {
					className: "btn btn-primary",
					onClick: () => navigate("/unlock"),
					children: "Select file again"
				})
			]
		})]
	});
	if (hasDetailState && previewUrl && decrypted && metadata && matchedRequest && routeState) {
		const accuracy = metadata.location.accuracyMeters;
		const mapsUrl = `https://www.google.com/maps?q=${metadata.location.latitude},${metadata.location.longitude}`;
		return /* @__PURE__ */ jsxs("main", {
			className: "unlock-detail-page",
			children: [
				/* @__PURE__ */ jsxs("div", {
					className: "unlock-detail-topbar",
					children: [/* @__PURE__ */ jsxs("button", {
						className: "btn btn-outline",
						onClick: () => navigate("/unlock"),
						children: [/* @__PURE__ */ jsx(ArrowLeft, { size: 17 }), " Unlock another file"]
					}), /* @__PURE__ */ jsx("span", {
						className: "unlock-detail-format",
						children: "CAPTURE3 · DETAILS"
					})]
				}),
				/* @__PURE__ */ jsxs("header", {
					className: "unlock-detail-heading",
					children: [
						/* @__PURE__ */ jsx("span", {
							className: "section-kicker",
							children: "REQUEST KEY"
						}),
						/* @__PURE__ */ jsx("h1", { children: matchedRequest.id }),
						/* @__PURE__ */ jsx("p", { children: "Unlocked photo and complete capture details for this request." })
					]
				}),
				/* @__PURE__ */ jsxs("section", {
					className: "unlock-detail-photo-card",
					children: [
						/* @__PURE__ */ jsxs("div", {
							className: "unlock-detail-photo-title",
							children: [/* @__PURE__ */ jsxs("span", { children: [/* @__PURE__ */ jsx(Image, { size: 17 }), " Unlocked photo"] }), /* @__PURE__ */ jsx("time", {
								dateTime: metadata.capturedAt,
								children: new Date(metadata.capturedAt).toLocaleString()
							})]
						}),
						/* @__PURE__ */ jsx("div", {
							className: "unlock-detail-media",
							children: /* @__PURE__ */ jsx("img", {
								src: previewUrl,
								alt: `Unlocked photo for ${matchedRequest.id}`
							})
						}),
						/* @__PURE__ */ jsx("div", {
							className: "unlock-detail-actions",
							children: /* @__PURE__ */ jsxs("button", {
								className: "btn btn-primary",
								onClick: downloadImage,
								children: [/* @__PURE__ */ jsx(Download, { size: 17 }), " Save photo"]
							})
						})
					]
				}),
				/* @__PURE__ */ jsxs("section", {
					className: "unlock-detail-gps-card",
					children: [
						/* @__PURE__ */ jsxs("div", {
							className: "unlock-detail-gps-title",
							children: [
								/* @__PURE__ */ jsx("span", {
									className: "unlock-detail-gps-icon",
									children: /* @__PURE__ */ jsx(MapPin, { size: 19 })
								}),
								/* @__PURE__ */ jsxs("div", { children: [/* @__PURE__ */ jsx("strong", { children: "Capture location" }), /* @__PURE__ */ jsx("small", { children: "GPS-reported accuracy" })] }),
								/* @__PURE__ */ jsx("b", { children: Number.isFinite(accuracy) ? `±${Math.round(accuracy)} m` : "Unavailable" })
							]
						}),
						/* @__PURE__ */ jsxs("p", { children: [
							metadata.location.latitude,
							", ",
							metadata.location.longitude
						] }),
						/* @__PURE__ */ jsx("a", {
							className: "unlock-map-link",
							href: mapsUrl,
							target: "_blank",
							rel: "noreferrer",
							children: "Open location in Google Maps ↗"
						})
					]
				}),
				/* @__PURE__ */ jsxs("section", {
					className: "unlock-detail-verification",
					children: [
						/* @__PURE__ */ jsxs("div", { children: [/* @__PURE__ */ jsx(ShieldCheck, { size: 18 }), /* @__PURE__ */ jsx("strong", { children: "File integrity" })] }),
						/* @__PURE__ */ jsxs("p", { children: ["Signed server receipt: ", /* @__PURE__ */ jsx("b", { children: decrypted.receiptVerified ? "Verified" : "Not verified" })] }),
						/* @__PURE__ */ jsxs("p", { children: ["Image hash: ", /* @__PURE__ */ jsx("b", { children: decrypted.imageHashVerified ? "Verified" : "Not verified" })] }),
						/* @__PURE__ */ jsxs("p", { children: [
							"Boot state in signed receipt: ",
							/* @__PURE__ */ jsx("b", { children: decrypted.serverReceipt.payload.verifiedBoot }),
							" · Device locked: ",
							/* @__PURE__ */ jsx("b", { children: String(decrypted.serverReceipt.payload.deviceLocked) })
						] }),
						/* @__PURE__ */ jsxs("p", { children: ["Hardware attestation in signed receipt: ", /* @__PURE__ */ jsx("b", { children: String(decrypted.serverReceipt.payload.hardwareAttested) })] })
					]
				}),
				/* @__PURE__ */ jsxs("section", {
					className: "unlock-additional-info-card",
					children: [/* @__PURE__ */ jsxs("div", {
						className: "unlock-additional-info-header",
						children: [/* @__PURE__ */ jsxs("button", {
							className: "unlock-additional-info-toggle",
							type: "button",
							"aria-expanded": additionalInfoOpen,
							onClick: () => setAdditionalInfoOpen((open) => !open),
							children: [
								/* @__PURE__ */ jsx("span", {
									className: "unlock-additional-info-icon",
									children: /* @__PURE__ */ jsx(FileText, { size: 18 })
								}),
								/* @__PURE__ */ jsxs("span", {
									className: "unlock-additional-info-copy",
									children: [/* @__PURE__ */ jsx("strong", { children: "Additional information" }), /* @__PURE__ */ jsx("small", { children: "Capture, device, camera, location and verification details" })]
								}),
								/* @__PURE__ */ jsx(ChevronDown, {
									className: additionalInfoOpen ? "is-expanded" : "",
									size: 19
								})
							]
						}), additionalInfoOpen && /* @__PURE__ */ jsx("button", {
							className: "unlock-additional-info-download",
							type: "button",
							onClick: downloadReport,
							"aria-label": "Download all capture details",
							title: "Download all capture details",
							children: /* @__PURE__ */ jsx(Download, { size: 18 })
						})]
					}), /* @__PURE__ */ jsxs("div", {
						className: "unlock-additional-info-content",
						hidden: !additionalInfoOpen,
						children: [/* @__PURE__ */ jsxs("div", {
							className: "unlock-additional-info-grid",
							children: [
								/* @__PURE__ */ jsx(DetailGroup, {
									title: "Capture",
									fields: [
										{
											label: "Captured at",
											value: formatDetailDate(metadata.capturedAt)
										},
										{
											label: "Time zone",
											value: metadata.timezone
										},
										{
											label: "Capture ID",
											value: metadata.captureId,
											mono: true
										},
										{
											label: "Request ID",
											value: metadata.requestId,
											mono: true
										},
										{
											label: "Metadata version",
											value: metadata.schemaVersion
										}
									]
								}),
								/* @__PURE__ */ jsx(DetailGroup, {
									title: "Image file",
									fields: [
										{
											label: "Format",
											value: metadata.image.mimeType
										},
										{
											label: "Dimensions",
											value: `${metadata.image.width} × ${metadata.image.height} px`
										},
										{
											label: "File size",
											value: formatDetailBytes(metadata.image.sizeBytes)
										},
										{
											label: "SHA-256 checksum",
											value: metadata.image.sha256,
											mono: true
										}
									]
								}),
								/* @__PURE__ */ jsx(DetailGroup, {
									title: "Location data",
									fields: [
										{
											label: "Latitude",
											value: metadata.location.latitude,
											mono: true
										},
										{
											label: "Longitude",
											value: metadata.location.longitude,
											mono: true
										},
										{
											label: "Reported accuracy",
											value: Number.isFinite(metadata.location.accuracyMeters) ? `±${metadata.location.accuracyMeters} m` : null
										},
										{
											label: "Altitude",
											value: metadata.location.altitudeMeters === null ? null : `${metadata.location.altitudeMeters} m`
										},
										{
											label: "Altitude accuracy",
											value: metadata.location.altitudeAccuracyMeters === null ? null : `±${metadata.location.altitudeAccuracyMeters} m`
										},
										{
											label: "Heading",
											value: metadata.location.headingDegrees === null ? null : `${metadata.location.headingDegrees}°`
										},
										{
											label: "Speed",
											value: metadata.location.speedMetersPerSecond === null ? null : `${metadata.location.speedMetersPerSecond} m/s`
										},
										{
											label: "Location acquired",
											value: formatDetailDate(metadata.location.acquiredAt)
										}
									]
								}),
								/* @__PURE__ */ jsx(DetailGroup, {
									title: "Device",
									fields: [
										{
											label: "Model",
											value: metadata.device.model
										},
										{
											label: "Platform version",
											value: metadata.device.platformVersion
										},
										{
											label: "Architecture",
											value: metadata.device.architecture
										},
										{
											label: "CPU cores",
											value: metadata.device.hardwareConcurrency
										},
										{
											label: "Device memory",
											value: metadata.device.deviceMemoryGb === null ? null : `${metadata.device.deviceMemoryGb} GB`
										},
										{
											label: "Touch points",
											value: metadata.device.maxTouchPoints
										},
										{
											label: "Screen size",
											value: `${metadata.device.screen.width} × ${metadata.device.screen.height} px`
										},
										{
											label: "Pixel ratio",
											value: metadata.device.screen.pixelRatio
										},
										{
											label: "Color depth",
											value: `${metadata.device.screen.colorDepth}-bit`
										},
										{
											label: "Orientation",
											value: metadata.device.screen.orientationType
										},
										{
											label: "Orientation angle",
											value: metadata.device.screen.orientationAngle === null ? null : `${metadata.device.screen.orientationAngle}°`
										}
									]
								}),
								/* @__PURE__ */ jsx(DetailGroup, {
									title: "Browser",
									fields: [
										{
											label: "Browser",
											value: [metadata.browser.name, metadata.browser.version].filter(Boolean).join(" ")
										},
										{
											label: "Vendor",
											value: metadata.browser.vendor
										},
										{
											label: "Platform",
											value: metadata.browser.platform
										},
										{
											label: "Language",
											value: metadata.browser.language
										},
										{
											label: "Available languages",
											value: metadata.browser.languages
										},
										{
											label: "User agent",
											value: metadata.browser.userAgent,
											mono: true
										},
										{
											label: "Browser hints",
											value: metadata.browser.userAgentHints
										}
									]
								}),
								/* @__PURE__ */ jsx(DetailGroup, {
									title: "Camera",
									fields: [
										{
											label: "Camera label",
											value: metadata.camera.label
										},
										{
											label: "Facing mode",
											value: metadata.camera.facingMode
										},
										{
											label: "Resolution",
											value: metadata.camera.width && metadata.camera.height ? `${metadata.camera.width} × ${metadata.camera.height} px` : null
										},
										{
											label: "Frame rate",
											value: metadata.camera.frameRate === null ? null : `${metadata.camera.frameRate} fps`
										},
										{
											label: "Aspect ratio",
											value: metadata.camera.aspectRatio
										},
										{
											label: "Torch available",
											value: metadata.camera.torchAvailable
										},
										{
											label: "Zoom range",
											value: metadata.camera.zoomRange
										},
										{
											label: "Focus mode",
											value: metadata.camera.focusMode
										},
										{
											label: "Exposure mode",
											value: metadata.camera.exposureMode
										},
										{
											label: "Exposure compensation",
											value: metadata.camera.exposureCompensation
										},
										{
											label: "Camera ID checksum",
											value: metadata.camera.deviceIdSha256,
											mono: true
										}
									]
								}),
								/* @__PURE__ */ jsx(DetailGroup, {
									title: "Capture signals",
									fields: [
										{
											label: "Frame variance",
											value: metadata.pixelEvidence.frameVariance
										},
										{
											label: "Pixel burst check",
											value: metadata.pixelEvidence.burstPassed
										},
										{
											label: "Probe type",
											value: metadata.pixelEvidence.probeType
										},
										{
											label: "Probe responded",
											value: metadata.pixelEvidence.probeResponded
										},
										{
											label: "Browser identity matched",
											value: metadata.integrityChecks?.browserIdentityMatched
										},
										{
											label: "Mobile platform detected",
											value: metadata.integrityChecks?.mobilePlatform
										},
										{
											label: "Automation detected",
											value: metadata.integrityChecks?.webdriverDetected
										},
										{
											label: "Automation signals",
											value: metadata.integrityChecks?.automationSignals
										},
										{
											label: "Camera stream live",
											value: metadata.integrityChecks?.cameraStreamLive
										},
										{
											label: "Camera frame advanced",
											value: metadata.integrityChecks?.cameraFrameAdvanced
										},
										{
											label: "Camera label available",
											value: metadata.integrityChecks?.cameraLabelAvailable
										},
										{
											label: "Camera label flagged",
											value: metadata.integrityChecks?.cameraLabelFlagged
										},
										{
											label: "Page visible",
											value: metadata.integrityChecks?.pageVisible
										},
										{
											label: "Location signals",
											value: metadata.integrityChecks ? `${metadata.integrityChecks.locationFresh ? "Fresh" : "Not fresh"} · ${metadata.integrityChecks.locationValid ? "Valid" : "Invalid"}` : null
										},
										{
											label: "Integrity pixel burst",
											value: metadata.integrityChecks?.pixelBurstPassed
										},
										{
											label: "Integrity pixel probe",
											value: metadata.integrityChecks?.pixelProbeResponded
										}
									]
								}),
								/* @__PURE__ */ jsx(DetailGroup, {
									title: "Verification",
									fields: [
										{
											label: "Signed receipt",
											value: decrypted.receiptVerified ? "Verified" : "Not verified"
										},
										{
											label: "Image checksum",
											value: decrypted.imageHashVerified ? "Verified" : "Not verified"
										},
										{
											label: "File format",
											value: `CAPTURE${decrypted.formatVersion}`
										},
										{
											label: "Verified boot claim",
											value: decrypted.serverReceipt.payload.verifiedBoot
										},
										{
											label: "Device locked claim",
											value: decrypted.serverReceipt.payload.deviceLocked
										},
										{
											label: "Hardware attestation claim",
											value: decrypted.serverReceipt.payload.hardwareAttested
										}
									]
								}),
								metadata.session && /* @__PURE__ */ jsx(DetailGroup, {
									title: "Capture session",
									fields: [
										{
											label: "Page opened",
											value: formatDetailDate(metadata.session.pageOpenedAt)
										},
										{
											label: "Page-to-capture time",
											value: `${metadata.session.pageToCaptureMs} ms`
										},
										{
											label: "Camera ready-to-capture",
											value: metadata.session.cameraReadyToCaptureMs === null ? null : `${metadata.session.cameraReadyToCaptureMs} ms`
										},
										{
											label: "Camera permission duration",
											value: `${metadata.session.cameraPermissionDurationMs} ms`
										},
										{
											label: "Location permission duration",
											value: `${metadata.session.locationPermissionDurationMs} ms`
										},
										{
											label: "Permission attempts",
											value: metadata.session.permissionAttempts
										},
										{
											label: "Capture attempts",
											value: metadata.session.captureAttempts
										},
										{
											label: "Retakes",
											value: metadata.session.retakeCount
										},
										{
											label: "Camera switches",
											value: metadata.session.cameraSwitchCount
										}
									]
								}),
								/* @__PURE__ */ jsx(DetailGroup, {
									title: "Signed server receipt",
									fields: [
										{
											label: "Challenge ID",
											value: decrypted.serverReceipt.payload.challengeId,
											mono: true
										},
										{
											label: "Receipt nonce",
											value: decrypted.serverReceipt.payload.nonce,
											mono: true
										},
										{
											label: "Request ID",
											value: decrypted.serverReceipt.payload.requestId,
											mono: true
										},
										{
											label: "Ciphertext SHA-256",
											value: decrypted.serverReceipt.payload.ciphertextSha256,
											mono: true
										},
										{
											label: "Server captured at",
											value: formatDetailDate(decrypted.serverReceipt.payload.serverCapturedAt)
										},
										{
											label: "Client IP",
											value: decrypted.serverReceipt.payload.clientIp
										},
										{
											label: "IP city",
											value: decrypted.serverReceipt.payload.ipCity
										},
										{
											label: "IP region",
											value: decrypted.serverReceipt.payload.ipRegion
										},
										{
											label: "IP country",
											value: decrypted.serverReceipt.payload.ipCountry
										},
										{
											label: "IP geolocation distance",
											value: decrypted.serverReceipt.payload.ipGeoDistanceKm === null || decrypted.serverReceipt.payload.ipGeoDistanceKm === void 0 ? null : `${decrypted.serverReceipt.payload.ipGeoDistanceKm} km`
										},
										{
											label: "Browser headers matched",
											value: decrypted.serverReceipt.payload.browserHeadersMatched
										},
										{
											label: "Receipt signature",
											value: decrypted.serverReceipt.signature,
											mono: true
										}
									]
								}),
								/* @__PURE__ */ jsx(DetailGroup, {
									title: "Encrypted file",
									fields: [
										{
											label: "Container format",
											value: routeState.packageHeader.format
										},
										{
											label: "Selected file name",
											value: routeState.sourceFile.name,
											mono: true
										},
										{
											label: "Original file size",
											value: formatDetailBytes(routeState.sourceFile.sizeBytes)
										},
										{
											label: "Original MIME type",
											value: routeState.sourceFile.mimeType
										},
										{
											label: "Last modified",
											value: routeState.sourceFile.lastModified ? formatDetailDate(new Date(routeState.sourceFile.lastModified).toISOString()) : "Not provided"
										},
										{
											label: "Recipient public key",
											value: routeState.packageHeader.recipientPublicKey,
											mono: true
										},
										{
											label: "Ephemeral public key",
											value: routeState.packageHeader.ephemeralPublicKey,
											mono: true
										},
										{
											label: "Package nonce",
											value: routeState.packageHeader.nonce,
											mono: true
										},
										{
											label: "Ciphertext size",
											value: formatDetailBytes(routeState.packageHeader.ciphertextLengthBytes)
										}
									]
								})
							]
						}), metadata.limitations.length > 0 && /* @__PURE__ */ jsxs("section", {
							className: "unlock-detail-info-group unlock-detail-info-limitations",
							children: [/* @__PURE__ */ jsx("h3", { children: "Important limitations" }), /* @__PURE__ */ jsx("ul", { children: metadata.limitations.map((limitation, index) => /* @__PURE__ */ jsx("li", { children: limitation }, index)) })]
						})]
					})]
				}),
				/* @__PURE__ */ jsxs("p", {
					className: "unlock-experimental-note",
					children: [/* @__PURE__ */ jsx("strong", { children: "Experimental product — no guarantees." }), " Browser-based checks can be bypassed, although doing so may not be easy and can require technical knowledge. Results depend on the recipient’s device and technical ability. Do not treat this photo as guaranteed proof."]
				})
			]
		});
	}
	return /* @__PURE__ */ jsx("div", {
		className: "unlock-view",
		children: /* @__PURE__ */ jsxs("section", {
			className: "card unlock-select-card",
			children: [
				/* @__PURE__ */ jsx("h2", { children: "Unlock a photo" }),
				/* @__PURE__ */ jsx("p", { children: "Choose the encrypted file. Capture matches it to the named request key saved in this browser and decrypts it locally." }),
				/* @__PURE__ */ jsxs("div", {
					className: "unlock-dropzone",
					style: { position: "relative" },
					children: [/* @__PURE__ */ jsx("input", {
						type: "file",
						accept: ".capture,application/octet-stream",
						onChange: handleFileChange,
						disabled: isDecrypting || requests.length === 0,
						style: {
							position: "absolute",
							inset: 0,
							opacity: 0,
							cursor: "pointer",
							zIndex: 2
						}
					}), /* @__PURE__ */ jsxs("div", {
						className: "unlock-upload-content",
						children: [
							/* @__PURE__ */ jsx("span", {
								className: "unlock-upload-icon",
								children: /* @__PURE__ */ jsx(Upload, { size: 27 })
							}),
							/* @__PURE__ */ jsx("strong", { children: isDecrypting ? "Unlocking photo…" : "Choose encrypted file" }),
							/* @__PURE__ */ jsx("small", { children: "Tap to select a file" })
						]
					})]
				}),
				requests.length === 0 && /* @__PURE__ */ jsxs("p", {
					className: "unlock-key-help",
					children: [
						"No request keys saved in this browser. ",
						/* @__PURE__ */ jsx(Link, {
							to: "/settings/",
							className: "revamp-inline-link",
							children: "Restore your backup in Settings"
						}),
						" or ",
						/* @__PURE__ */ jsx(Link, {
							to: "/",
							className: "revamp-inline-link",
							children: "create a new request"
						}),
						"."
					]
				}),
				error && /* @__PURE__ */ jsxs("div", {
					className: "unlock-error",
					role: "alert",
					children: [/* @__PURE__ */ jsx(AlertCircle, { size: 18 }), /* @__PURE__ */ jsx("span", { children: error })]
				})
			]
		})
	});
};
//#endregion
//#region src/views/Settings.tsx
var SettingsView = () => {
	const [requests, setRequests] = useState([]);
	const [status, setStatus] = useState(null);
	const loadRequests = async () => {
		try {
			setRequests(await getAllRequests());
		} catch (err) {
			console.error(err);
		}
	};
	useEffect(() => {
		loadRequests();
	}, []);
	const showStatus = (type, message) => {
		setStatus({
			type,
			message
		});
		setTimeout(() => setStatus(null), 3e3);
	};
	const handleExport = () => {
		try {
			if (requests.length === 0) {
				showStatus("error", "No data to export.");
				return;
			}
			const data = JSON.stringify(requests, null, 2);
			const blob = new Blob([data], { type: "application/json" });
			const url = URL.createObjectURL(blob);
			const a = document.createElement("a");
			a.href = url;
			a.download = `capture_backup_${(/* @__PURE__ */ new Date()).toISOString().split("T")[0]}.json`;
			a.click();
			URL.revokeObjectURL(url);
			showStatus("success", "Backup exported successfully!");
		} catch (err) {
			console.error(err);
			showStatus("error", "Export failed.");
		}
	};
	const handleImport = async (e) => {
		const file = e.target.files?.[0];
		if (!file) return;
		try {
			const text = await file.text();
			const imported = JSON.parse(text);
			if (!Array.isArray(imported) || imported.length === 0) throw new Error("Invalid format");
			const validated = imported.map((value) => {
				if (!value || typeof value !== "object") throw new Error("Invalid request entry.");
				const request = value;
				if (typeof request.id !== "string" || !request.id.trim() || request.id.length > 80 || typeof request.publicKey !== "string" || typeof request.secretKey !== "string" || !Number.isSafeInteger(request.createdAt) || (request.createdAt ?? 0) <= 0 || (request.createdAt ?? 0) > Date.now() + 5 * 6e4) throw new Error("A request entry has an invalid name, key or creation timestamp.");
				const publicKey = fromBase64(request.publicKey);
				const secretKey = fromBase64(request.secretKey);
				if (publicKey.length !== nacl.box.publicKeyLength || secretKey.length !== nacl.box.secretKeyLength) throw new Error("A request key must contain 32-byte base64 public and private keys.");
				const derived = nacl.box.keyPair.fromSecretKey(secretKey);
				if (!nacl.verify(publicKey, derived.publicKey)) throw new Error("A public/private request-key pair does not match.");
				return {
					id: request.id,
					publicKey: request.publicKey,
					secretKey: request.secretKey,
					createdAt: request.createdAt
				};
			});
			const existingRequests = await getAllRequests();
			const existingById = new Map(existingRequests.map((request) => [request.id, request]));
			const conflictingNames = /* @__PURE__ */ new Set();
			let restoredCount = 0;
			let alreadyPresentCount = 0;
			for (const req of validated) {
				const existing = existingById.get(req.id);
				if (existing) {
					if (existing.publicKey !== req.publicKey || existing.secretKey !== req.secretKey) conflictingNames.add(req.id);
					else alreadyPresentCount += 1;
					continue;
				}
				await saveRequest(req);
				existingById.set(req.id, req);
				restoredCount += 1;
			}
			await loadRequests();
			const alreadyPresentMessage = alreadyPresentCount ? ` ${alreadyPresentCount} matching key(s) were already saved and left unchanged.` : "";
			const conflictMessage = conflictingNames.size ? ` Skipped ${conflictingNames.size} conflicting request(s) to protect existing keys: ${Array.from(conflictingNames).join(", ")}.` : "";
			showStatus("success", `Restored ${restoredCount} key(s).${alreadyPresentMessage}${conflictMessage}`);
			e.target.value = "";
		} catch (err) {
			console.error(err);
			showStatus("error", err instanceof Error ? err.message : "Import failed. Invalid file format.");
		}
	};
	const handleClearAll = async () => {
		if (confirm("CRITICAL: This will erase ALL requests and private keys from this browser. This cannot be undone. Proceed?")) try {
			await clearAllRequests();
			await loadRequests();
			showStatus("success", "All data has been erased.");
		} catch (err) {
			console.error(err);
			showStatus("error", "Failed to erase data.");
		}
	};
	return /* @__PURE__ */ jsxs("div", {
		className: "settings-view",
		children: [
			/* @__PURE__ */ jsx("h2", { children: "Settings" }),
			/* @__PURE__ */ jsx("p", {
				style: { marginBottom: "2rem" },
				children: "Manage your saved request keys and backups."
			}),
			status && /* @__PURE__ */ jsxs("div", {
				className: "card",
				style: {
					background: status.type === "success" ? "rgba(255, 106, 0, 0.12)" : "rgba(239, 68, 68, 0.12)",
					border: `1px solid ${status.type === "success" ? "rgba(255, 106, 0, 0.35)" : "rgba(239, 68, 68, 0.35)"}`,
					color: status.type === "success" ? "#FF8533" : "#FCA5A5",
					display: "flex",
					gap: "0.75rem",
					animation: "slideIn 0.3s ease-out",
					marginBottom: "1.5rem"
				},
				children: [status.type === "success" ? /* @__PURE__ */ jsx(Check, { size: 20 }) : /* @__PURE__ */ jsx(AlertCircle, { size: 20 }), /* @__PURE__ */ jsx("p", {
					style: {
						margin: 0,
						fontWeight: 600,
						color: "inherit"
					},
					children: status.message
				})]
			}),
			/* @__PURE__ */ jsxs("section", {
				className: "card",
				children: [
					/* @__PURE__ */ jsx("h3", { children: "Backup and restore" }),
					/* @__PURE__ */ jsx("p", { children: "Move your request keys to another device or keep a backup file in a secure location." }),
					/* @__PURE__ */ jsx("p", {
						style: {
							margin: "0 0 1rem",
							color: "#FF8533",
							fontSize: "0.8rem",
							lineHeight: 1.55
						},
						children: "Warning: The exported .json file contains unencrypted private keys. Keep it private and store it securely."
					}),
					/* @__PURE__ */ jsxs("div", {
						style: {
							display: "flex",
							flexDirection: "column",
							gap: "1rem"
						},
						children: [/* @__PURE__ */ jsxs("button", {
							className: "btn btn-outline",
							onClick: handleExport,
							children: [/* @__PURE__ */ jsx(Download, { size: 18 }), "Export Data (.json)"]
						}), /* @__PURE__ */ jsxs("div", {
							style: { position: "relative" },
							children: [/* @__PURE__ */ jsx("input", {
								type: "file",
								accept: ".json",
								onChange: handleImport,
								style: {
									position: "absolute",
									inset: 0,
									opacity: 0,
									cursor: "pointer",
									zIndex: 2,
									marginBottom: 0
								}
							}), /* @__PURE__ */ jsxs("button", {
								className: "btn btn-outline",
								style: { width: "100%" },
								children: [/* @__PURE__ */ jsx(Upload, { size: 18 }), "Import Data (.json)"]
							})]
						})]
					})
				]
			}),
			/* @__PURE__ */ jsxs("section", {
				className: "card danger-card",
				style: { border: "1px solid rgba(239, 68, 68, 0.35)" },
				children: [
					/* @__PURE__ */ jsxs("h3", {
						style: {
							color: "#FCA5A5",
							display: "flex",
							alignItems: "center",
							gap: "0.5rem"
						},
						children: [/* @__PURE__ */ jsx(ShieldAlert, { size: 20 }), "Danger Zone"]
					}),
					/* @__PURE__ */ jsx("p", { children: "Permanently remove all local data from this browser." }),
					/* @__PURE__ */ jsxs("button", {
						className: "btn btn-outline danger-button",
						style: {
							color: "#FCA5A5",
							borderColor: "rgba(239, 68, 68, 0.4)"
						},
						onClick: handleClearAll,
						children: [/* @__PURE__ */ jsx(Trash2, { size: 18 }), "Erase all local data"]
					})
				]
			})
		]
	});
};
//#endregion
//#region src/views/UseCases.tsx
var cases = [
	{
		number: "01",
		category: "Buying something second-hand",
		title: "Before you travel or send the money",
		description: "I would use Capture when I am checking a phone, laptop, camera, bike or appliance being sold by someone I have only spoken to online. Instead of asking for another old listing picture, I can send a request for the seller to show the actual item through a fresh camera capture.",
		examples: "Used phones and laptops · Cars and bikes · Cameras · Furniture · Appliances",
		Icon: ShoppingBag
	},
	{
		number: "02",
		category: "Selling an item",
		title: "Show a buyer what is in front of you now",
		description: "If I were selling something remotely, I could receive a request from a serious buyer and capture the item as it currently looks. It gives the conversation a specific request and a returned file with capture details, rather than another unlabelled image in the chat.",
		examples: "Marketplace listings · Direct WhatsApp sales · Collectibles · Electronics",
		Icon: PackageCheck
	},
	{
		number: "03",
		category: "Renting a home or workspace",
		title: "See the place before making the trip",
		description: "When I am looking at a flat, PG, hostel room, office or shop in another area, I can ask the owner or caretaker for a current view. I would use it to check the room, fittings, entrance, parking or the particular corner I want to see before arranging a visit.",
		examples: "Rental flats · PG and hostel rooms · Offices · Shops · Warehouses",
		Icon: Building2
	},
	{
		number: "04",
		category: "Property and construction",
		title: "Get an update from a site you cannot visit",
		description: "For a renovation, building project or property that I manage from a distance, I can request a fresh view from the person at the location. It is useful when I want to see the present state of a room, wall, roof, installation or work area without relying only on a verbal update.",
		examples: "Construction progress · Renovations · New fittings · Property inspections",
		Icon: Building2
	},
	{
		number: "05",
		category: "Vehicle checks",
		title: "Ask for a current look at a vehicle",
		description: "If a car or bike is parked with a driver, at a workshop or in another city, I can ask someone there to capture its current condition. I might ask for the bodywork, dashboard, odometer or a particular part to be shown.",
		examples: "Cars and motorcycles · Fleet vehicles · Workshop visits · Odometer views",
		Icon: Truck
	},
	{
		number: "06",
		category: "Delivery and received goods",
		title: "Look at a parcel or item at the point of handover",
		description: "When a package, shipment or supplied item needs to be checked, I can ask the person handling it to capture the parcel, label or visible condition while it is there. This can help keep a delivery conversation tied to the item being discussed.",
		examples: "Parcel condition · Packaging · Received stock · Visible damage · Wrong item",
		Icon: Truck
	},
	{
		number: "07",
		category: "Repairs and maintenance",
		title: "See the equipment before and after a service",
		description: "I can send a request to a technician or service person who is already at the site. It is a practical way to ask for a view of the appliance, machine, installation or repair area that we are discussing.",
		examples: "AC and appliance repairs · Electrical work · Solar installations · Plumbing",
		Icon: Wrench
	},
	{
		number: "08",
		category: "Field teams and site visits",
		title: "Get a visual update from someone on the ground",
		description: "If a team member is visiting a branch, client site or work location, I can create a named request for the specific view I need. The person can open the link in their browser and return the capture without setting up a separate Capture account.",
		examples: "Site visits · Installation checks · Field inspections · Remote coordination",
		Icon: ClipboardCheck
	},
	{
		number: "09",
		category: "Shops and business operations",
		title: "Check what is happening at a branch",
		description: "For a shop, showroom, restaurant or small business, I can ask the person on duty for a current view of the counter, display, opening setup or a particular area. It is useful when I am coordinating operations from somewhere else.",
		examples: "Store opening · Display setup · Counter checks · Branch updates",
		Icon: BriefcaseBusiness
	},
	{
		number: "10",
		category: "Stock and inventory",
		title: "Ask for a current view of stock",
		description: "When stock is stored at another location, I can request a capture of the shelves, cartons, batch labels or a particular item. This gives the person a clear task and gives me a file I can match to that request later.",
		examples: "Warehouse stock · Retail shelves · Batch labels · Equipment inventory",
		Icon: PackageCheck
	},
	{
		number: "11",
		category: "Meters and physical readings",
		title: "Get a fresh look at a reading or display",
		description: "If I need someone to check a physical meter or machine display, I can ask for a current camera capture of the exact reading. This is handy when the person responsible for the location is not the person maintaining the records.",
		examples: "Electricity and water meters · Fuel gauges · Machine displays · Control panels",
		Icon: ShieldCheck
	},
	{
		number: "12",
		category: "Local issues and public work",
		title: "Ask someone nearby to show the situation",
		description: "When I hear about a damaged road, a blocked drain, a streetlight issue or work happening in a neighbourhood, I can send a request to someone at the location. The capture can include location and server-time context with the returned file.",
		examples: "Road conditions · Streetlights · Drainage · Public works · Local infrastructure",
		Icon: Users
	},
	{
		number: "13",
		category: "Events and venues",
		title: "Check a venue or setup before arriving",
		description: "If I am organising an event or coordinating with a venue, I can request a fresh view of the room, stage, seating, entrance or setup. It helps answer a practical question without waiting for someone to find and send the right photo.",
		examples: "Event halls · Meeting rooms · Stage setup · Seating · Venue readiness",
		Icon: Users
	},
	{
		number: "14",
		category: "Family and personal coordination",
		title: "Ask for a specific view when you are away",
		description: "I can also use it for ordinary coordination with people I know: checking a repair at home, looking at an item someone found, or asking a family member to show a particular thing while I am away. The request name helps make it clear what I asked them to capture.",
		examples: "Home repairs · Items left behind · Stored belongings · Personal errands",
		Icon: Users
	}
];
var UseCases = () => /* @__PURE__ */ jsxs("article", {
	className: "info-page use-cases-page use-cases-editorial",
	children: [
		/* @__PURE__ */ jsxs("header", {
			className: "info-page-heading use-cases-heading",
			children: [
				/* @__PURE__ */ jsx("span", {
					className: "info-kicker",
					children: "WHEN I WOULD USE CAPTURE"
				}),
				/* @__PURE__ */ jsx("h1", { children: "Sometimes, you need to see it as it is now." }),
				/* @__PURE__ */ jsx("p", { children: "I built Capture for those moments when someone is describing an item, place or situation from somewhere else, and I need to see it for myself. I create a named request, share one link, and the person at the location makes a fresh camera capture. They send the resulting .capture file back to me, and I can open it in the browser where I created the request." }),
				/* @__PURE__ */ jsxs(Link, {
					className: "use-cases-primary-link",
					to: "/",
					children: ["Create a photo request ", /* @__PURE__ */ jsx(ArrowRight, {
						size: 16,
						"aria-hidden": "true"
					})]
				})
			]
		}),
		/* @__PURE__ */ jsxs("section", {
			className: "use-cases-intro-strip",
			"aria-label": "Capture at a glance",
			children: [
				/* @__PURE__ */ jsxs("div", { children: [/* @__PURE__ */ jsx("strong", { children: "Ask for a fresh view" }), /* @__PURE__ */ jsx("span", { children: "Describe what you want the other person to show." })] }),
				/* @__PURE__ */ jsxs("div", { children: [/* @__PURE__ */ jsx("strong", { children: "Share a request link" }), /* @__PURE__ */ jsx("span", { children: "The recipient opens it in a supported browser." })] }),
				/* @__PURE__ */ jsxs("div", { children: [/* @__PURE__ */ jsx("strong", { children: "Keep the returned file" }), /* @__PURE__ */ jsx("span", { children: "Open and check the capture record yourself." })] })
			]
		}),
		/* @__PURE__ */ jsxs("section", {
			className: "info-section use-cases-section",
			children: [/* @__PURE__ */ jsxs("div", {
				className: "info-section-heading",
				children: [
					/* @__PURE__ */ jsx("span", {
						className: "info-kicker",
						children: "WAYS TO USE IT"
					}),
					/* @__PURE__ */ jsx("h2", { children: "Here are the situations I had in mind." }),
					/* @__PURE__ */ jsx("p", {
						className: "use-cases-section-copy",
						children: "These are not separate tools or modes. They are everyday jobs that can all start with the same kind of request."
					})
				]
			}), /* @__PURE__ */ jsx("div", {
				className: "use-case-grid use-case-grid-premium",
				children: cases.map(({ number, category, title, description, examples, Icon }) => /* @__PURE__ */ jsxs("article", {
					className: "use-case-card use-case-card-premium",
					children: [
						/* @__PURE__ */ jsxs("div", {
							className: "use-case-card-top",
							children: [/* @__PURE__ */ jsx("span", {
								className: "use-case-icon",
								children: /* @__PURE__ */ jsx(Icon, {
									size: 19,
									strokeWidth: 1.8,
									"aria-hidden": "true"
								})
							}), /* @__PURE__ */ jsx("span", {
								className: "use-case-number",
								children: number
							})]
						}),
						/* @__PURE__ */ jsx("span", {
							className: "use-case-category",
							children: category
						}),
						/* @__PURE__ */ jsx("h3", { children: title }),
						/* @__PURE__ */ jsx("p", { children: description }),
						/* @__PURE__ */ jsxs("div", {
							className: "use-case-examples",
							children: [/* @__PURE__ */ jsx("span", { children: "YOU MIGHT USE IT FOR" }), examples]
						})
					]
				}, number))
			})]
		}),
		/* @__PURE__ */ jsxs("section", {
			className: "use-cases-next-step",
			children: [/* @__PURE__ */ jsxs("div", { children: [
				/* @__PURE__ */ jsx("span", {
					className: "info-kicker",
					children: "HAVE SOMETHING SPECIFIC IN MIND?"
				}),
				/* @__PURE__ */ jsx("h2", { children: "Make the request about the thing you need to see." }),
				/* @__PURE__ */ jsx("p", { children: "Give the request a clear name, share the link with the person at the location, and ask them to show the detail that matters to you. The same flow works whether it is a vehicle, a room, a parcel or a work site." })
			] }), /* @__PURE__ */ jsxs(Link, {
				to: "/",
				children: ["Create request ", /* @__PURE__ */ jsx(ArrowRight, {
					size: 16,
					"aria-hidden": "true"
				})]
			})]
		}),
		/* @__PURE__ */ jsxs("p", {
			className: "info-page-cta",
			children: [
				"I explain the capture process and technical details on the ",
				/* @__PURE__ */ jsxs(Link, {
					to: "/about/",
					children: ["About Capture page ", /* @__PURE__ */ jsx(ArrowRight, { size: 15 })]
				}),
				"."
			]
		})
	]
});
//#endregion
//#region src/views/About.tsx
var About = () => /* @__PURE__ */ jsxs("article", {
	className: "info-page",
	children: [
		/* @__PURE__ */ jsxs("header", {
			className: "info-page-heading",
			children: [
				/* @__PURE__ */ jsx("span", {
					className: "info-kicker",
					children: "A NOTE FROM THE DEVELOPER"
				}),
				/* @__PURE__ */ jsx("h1", { children: "Why I built Capture." }),
				/* @__PURE__ */ jsx("p", { children: "I’m Pawan Washudev. I built Capture by Neubofy because AI-generated images, heavy filters and easy gallery sharing have made it harder to know whether a chat photo was taken just now. I wanted a way to request a live photo without asking someone to install an app or sending the photo to a hosting server." })
			]
		}),
		/* @__PURE__ */ jsxs("section", {
			className: "info-section",
			children: [
				/* @__PURE__ */ jsxs("div", {
					className: "info-section-heading",
					children: [/* @__PURE__ */ jsx("span", {
						className: "info-kicker",
						children: "THE IDEA"
					}), /* @__PURE__ */ jsx("h2", { children: "A link, a live capture and a file you can verify" })]
				}),
				/* @__PURE__ */ jsx("p", { children: "When you create a named request, Capture makes a public/private key pair in your browser. The request link contains the public lock key. It can encrypt a capture, but it cannot decrypt one. The matching private unlock key stays in the browser that created the request." }),
				/* @__PURE__ */ jsxs("p", { children: [
					"The recipient opens the link on a supported Android phone in official Google Chrome 130 or newer. Capture checks browser and ",
					/* @__PURE__ */ jsx("a", {
						href: "https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia",
						target: "_blank",
						rel: "noopener noreferrer",
						children: "live camera"
					}),
					" signals, asks for precise GPS, and requests ",
					/* @__PURE__ */ jsx("a", {
						href: "https://developer.android.com/privacy-and-security/security-key-attestation",
						target: "_blank",
						rel: "noopener noreferrer",
						children: "hardware-backed Android Key Attestation"
					}),
					". The server checks the attestation against Google's Android hardware trust chain and revocation information, including locked-device and ",
					/* @__PURE__ */ jsx("a", {
						href: "https://source.android.com/docs/security/features/verifiedboot/verified-boot",
						target: "_blank",
						rel: "noopener noreferrer",
						children: "Verified Boot"
					}),
					" claims."
				] }),
				/* @__PURE__ */ jsx("p", { children: "The photo and capture details are encrypted on the recipient's phone before the receipt request. The server receives the encrypted bundle's SHA-256 hash, attestation data, GPS and request context—not the photo bytes or the encrypted file. It signs a receipt with server time and available IP details. The recipient saves a tamper-evident .capture (CAPTURE3) file locally." }),
				/* @__PURE__ */ jsx("p", { children: "The recipient sends that file through WhatsApp, Telegram, email or another chat app. You open Unlock in the browser where you created the request. It matches your saved private key, verifies the server signature and file hash offline, then decrypts the photo and metadata in your browser." })
			]
		}),
		/* @__PURE__ */ jsxs("section", {
			className: "info-section",
			children: [
				/* @__PURE__ */ jsxs("div", {
					className: "info-section-heading",
					children: [/* @__PURE__ */ jsx("span", {
						className: "info-kicker",
						children: "WHAT IT CHECKS"
					}), /* @__PURE__ */ jsx("h2", { children: "What Capture is designed to block" })]
				}),
				/* @__PURE__ */ jsxs("ul", {
					className: "info-check-list",
					children: [
						/* @__PURE__ */ jsx("li", { children: "Gallery uploads: the recipient flow requests a live camera capture instead of a file picker." }),
						/* @__PURE__ */ jsx("li", { children: "Post-capture editing: there is no in-app edit or crop step between capture and encryption." }),
						/* @__PURE__ */ jsx("li", { children: "Unsupported iOS, tablet, desktop, emulator, in-app browser and other-browser environments." }),
						/* @__PURE__ */ jsx("li", { children: "Untrusted Android boot states: hardware-backed attestation must report a locked device and Verified Boot, and pass Google's trust and revocation checks." }),
						/* @__PURE__ */ jsx("li", { children: "Known virtual-camera and external capture-device labels, including recognised USB/HDMI capture sources." }),
						/* @__PURE__ */ jsx("li", { children: "CAPTURE3 file tampering: the browser checks the ciphertext hash and signed receipt before decrypting." }),
						/* @__PURE__ */ jsx("li", { children: "Some filter or injected-camera paths: live pixel checks and exposure/zoom probes can flag suspicious behaviour." })
					]
				}),
				/* @__PURE__ */ jsx("p", {
					className: "info-footnote",
					children: "These checks are not a promise that every filter, AI image, virtual feed or physical-camera spoof can be detected. A website cannot prove the scene in front of the camera."
				})
			]
		}),
		/* @__PURE__ */ jsxs("section", {
			className: "info-section info-limitations",
			children: [
				/* @__PURE__ */ jsxs("div", {
					className: "info-section-heading",
					children: [/* @__PURE__ */ jsx("span", {
						className: "info-kicker",
						children: "HONEST LIMITS"
					}), /* @__PURE__ */ jsx("h2", { children: "What a website cannot guarantee" })]
				}),
				/* @__PURE__ */ jsxs("ul", { children: [
					/* @__PURE__ */ jsx("li", { children: "Someone can point a real camera at another screen or a printed image." }),
					/* @__PURE__ */ jsx("li", { children: "Mock GPS combined with a VPN can make location context misleading; IP geolocation is approximate." }),
					/* @__PURE__ */ jsx("li", { children: "The recipient can forward the request link to another person with a supported Android phone." }),
					/* @__PURE__ */ jsx("li", { children: "Advanced USB debugging or a compromised device can create risks a website cannot reliably inspect." }),
					/* @__PURE__ */ jsx("li", { children: "Hardware attestation and browser probes do not prove identity, ownership, intent or that a scene was not staged." })
				] }),
				/* @__PURE__ */ jsx("p", { children: "Capture is built for high-trust everyday checks. It is not courtroom evidence, a forensic tool or a legal proof system." })
			]
		}),
		/* @__PURE__ */ jsxs("section", {
			className: "info-section",
			children: [
				/* @__PURE__ */ jsxs("div", {
					className: "info-section-heading",
					children: [/* @__PURE__ */ jsx("span", {
						className: "info-kicker",
						children: "WHY IT COSTS NOTHING"
					}), /* @__PURE__ */ jsx("h2", { children: "Free to use, with no ads or accounts" })]
				}),
				/* @__PURE__ */ jsxs("p", { children: [
					"Capture has no ads, no tracking scripts and no user accounts. There is no paywall. Our main source of income comes from our core business at ",
					/* @__PURE__ */ jsx("a", {
						href: "https://neubofy.in",
						target: "_blank",
						rel: "noopener noreferrer",
						children: "Neubofy"
					}),
					". That gives me room to build and maintain useful open-source privacy tools without charging people to use them."
				] }),
				/* @__PURE__ */ jsxs("p", { children: [
					"The source code is public: ",
					/* @__PURE__ */ jsx("a", {
						href: "https://github.com/pawanwashudev-official/capture",
						target: "_blank",
						rel: "noopener noreferrer",
						children: "github.com/pawanwashudev-official/capture"
					}),
					"."
				] })
			]
		}),
		/* @__PURE__ */ jsxs("p", {
			className: "info-page-cta",
			children: ["Have a question? ", /* @__PURE__ */ jsxs(Link, {
				to: "/contact/",
				children: ["Contact me ", /* @__PURE__ */ jsx(ArrowRight, { size: 15 })]
			})]
		})
	]
});
//#endregion
//#region src/components/SocialIcons.tsx
var baseProps = (size, props) => ({
	width: size,
	height: size,
	viewBox: "0 0 24 24",
	fill: "currentColor",
	"aria-hidden": true,
	focusable: "false",
	...props
});
var GitHubIcon = ({ size = 18, ...props }) => /* @__PURE__ */ jsx("svg", {
	...baseProps(size, props),
	children: /* @__PURE__ */ jsx("path", { d: "M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" })
});
var InstagramIcon = ({ size = 18, ...props }) => /* @__PURE__ */ jsx("svg", {
	...baseProps(size, props),
	children: /* @__PURE__ */ jsx("path", { d: "M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zM12 0C8.741 0 8.333.014 7.053.072 2.695.272.273 2.69.073 7.052.014 8.333 0 8.741 0 12c0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98C8.333 23.986 8.741 24 12 24c3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98C15.668.014 15.259 0 12 0zm0 5.838a6.162 6.162 0 100 12.324 6.162 6.162 0 000-12.324zM12 16a4 4 0 110-8 4 4 0 010 8zm6.406-11.845a1.44 1.44 0 100 2.881 1.44 1.44 0 000-2.881z" })
});
var XIcon = ({ size = 16, ...props }) => /* @__PURE__ */ jsx("svg", {
	...baseProps(size, props),
	children: /* @__PURE__ */ jsx("path", { d: "M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.638 7.584H.474l8.6-9.83L0 1.154h7.594l5.243 6.932ZM17.61 20.644h2.039L6.486 3.24H4.298Z" })
});
var FacebookIcon = ({ size = 18, ...props }) => /* @__PURE__ */ jsx("svg", {
	...baseProps(size, props),
	children: /* @__PURE__ */ jsx("path", { d: "M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" })
});
var TelegramIcon = ({ size = 18, ...props }) => /* @__PURE__ */ jsx("svg", {
	...baseProps(size, props),
	children: /* @__PURE__ */ jsx("path", { d: "M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z" })
});
//#endregion
//#region src/views/Contact.tsx
var primaryContacts = [
	{
		label: "General enquiries",
		address: "contact@neubofy.in",
		description: "Product questions, partnerships and general messages",
		Icon: Mail
	},
	{
		label: "Product help",
		address: "support@neubofy.in",
		description: "Help using Capture or reporting a product issue",
		Icon: MessageCircle
	},
	{
		label: "Feedback",
		address: "feedback@neubofy.in",
		description: "Suggestions, ideas and product feedback",
		Icon: MessageCircle
	}
];
var specialistContacts = [
	{
		label: "Security and incidents",
		address: "security@neubofy.in",
		Icon: ShieldAlert
	},
	{
		label: "Services",
		address: "services@neubofy.in",
		Icon: BriefcaseBusiness
	},
	{
		label: "Press and media",
		address: "press@neubofy.in",
		Icon: Newspaper
	},
	{
		label: "Legal",
		address: "legal@neubofy.in",
		Icon: Scale
	},
	{
		label: "Direct / CEO",
		address: "ceo@neubofy.in",
		Icon: UserRound
	}
];
var socialLinks = [
	{
		label: "Website",
		detail: "neubofy.in",
		url: "https://neubofy.in",
		Icon: Globe
	},
	{
		label: "GitHub",
		detail: "github.com/neubofy",
		url: "https://github.com/neubofy",
		Icon: GitHubIcon
	},
	{
		label: "Instagram",
		detail: "@neubofy",
		url: "https://instagram.com/neubofy",
		Icon: InstagramIcon
	},
	{
		label: "X",
		detail: "@neubofy",
		url: "https://x.com/neubofy",
		Icon: XIcon
	},
	{
		label: "Facebook",
		detail: "@neubofy",
		url: "https://facebook.com/neubofy",
		Icon: FacebookIcon
	},
	{
		label: "Telegram",
		detail: "@neubofy",
		url: "https://t.me/neubofy",
		Icon: TelegramIcon
	}
];
var Contact = () => /* @__PURE__ */ jsxs("article", {
	className: "info-page contact-page contact-page-premium",
	children: [
		/* @__PURE__ */ jsxs("header", {
			className: "info-page-heading contact-heading",
			children: [
				/* @__PURE__ */ jsx("span", {
					className: "info-kicker",
					children: "CONTACT NEUBOFY"
				}),
				/* @__PURE__ */ jsx("h1", { children: "Tell us what you need." }),
				/* @__PURE__ */ jsx("p", { children: "Whether you are using Capture, exploring a partnership or getting in touch with me about the project, there is a direct route below. Choose the one that best matches your message." })
			]
		}),
		/* @__PURE__ */ jsxs("section", {
			className: "contact-first-row",
			"aria-label": "Main contact options",
			children: [/* @__PURE__ */ jsxs("div", {
				className: "contact-primary-panel",
				children: [
					/* @__PURE__ */ jsx("span", {
						className: "contact-panel-kicker",
						children: "START HERE · GENERAL ENQUIRIES"
					}),
					/* @__PURE__ */ jsx("h2", { children: "Not sure who to contact?" }),
					/* @__PURE__ */ jsx("p", { children: "Send your message to Neubofy’s general contact address. It is the right place for product questions, business enquiries and anything that does not need a specialist department." }),
					/* @__PURE__ */ jsxs("a", {
						className: "contact-primary-email",
						href: "mailto:contact@neubofy.in",
						children: ["contact@neubofy.in ", /* @__PURE__ */ jsx(ArrowUpRight, { size: 17 })]
					})
				]
			}), /* @__PURE__ */ jsxs("a", {
				className: "contact-booking-card contact-booking-premium",
				href: "https://booking.neubofy.in",
				target: "_blank",
				rel: "noopener noreferrer",
				children: [
					/* @__PURE__ */ jsx("span", {
						className: "contact-card-icon",
						children: /* @__PURE__ */ jsx(CalendarDays, { size: 21 })
					}),
					/* @__PURE__ */ jsxs("span", { children: [/* @__PURE__ */ jsx("strong", { children: "Prefer to talk?" }), /* @__PURE__ */ jsx("small", { children: "Book a time through Neubofy Booking." })] }),
					/* @__PURE__ */ jsx(ArrowUpRight, { size: 20 })
				]
			})]
		}),
		/* @__PURE__ */ jsxs("section", {
			className: "contact-section contact-section-premium",
			children: [
				/* @__PURE__ */ jsxs("div", {
					className: "info-section-heading",
					children: [
						/* @__PURE__ */ jsx("span", {
							className: "info-kicker",
							children: "EMAIL THE RIGHT TEAM"
						}),
						/* @__PURE__ */ jsx("h2", { children: "Neubofy departments" }),
						/* @__PURE__ */ jsx("p", {
							className: "contact-section-description",
							children: "A few direct addresses, so your message reaches the right place."
						})
					]
				}),
				/* @__PURE__ */ jsx("div", {
					className: "contact-primary-grid",
					children: primaryContacts.map(({ label, address, description, Icon }) => /* @__PURE__ */ jsxs("a", {
						className: "contact-primary-card",
						href: `mailto:${address}`,
						children: [
							/* @__PURE__ */ jsx("span", {
								className: "contact-option-icon",
								children: /* @__PURE__ */ jsx(Icon, { size: 18 })
							}),
							/* @__PURE__ */ jsxs("span", {
								className: "contact-option-copy",
								children: [
									/* @__PURE__ */ jsx("strong", { children: label }),
									/* @__PURE__ */ jsx("small", { children: description }),
									/* @__PURE__ */ jsx("b", { children: address })
								]
							}),
							/* @__PURE__ */ jsx(ArrowUpRight, { size: 15 })
						]
					}, address))
				}),
				/* @__PURE__ */ jsx("div", {
					className: "contact-specialist-list",
					children: specialistContacts.map(({ label, address, Icon }) => /* @__PURE__ */ jsxs("a", {
						href: `mailto:${address}`,
						children: [
							/* @__PURE__ */ jsx("span", {
								className: "contact-specialist-icon",
								children: /* @__PURE__ */ jsx(Icon, { size: 16 })
							}),
							/* @__PURE__ */ jsx("span", { children: label }),
							/* @__PURE__ */ jsx("strong", { children: address }),
							/* @__PURE__ */ jsx(ArrowUpRight, { size: 14 })
						]
					}, address))
				})
			]
		}),
		/* @__PURE__ */ jsxs("section", {
			className: "contact-section contact-section-premium",
			children: [/* @__PURE__ */ jsxs("div", {
				className: "info-section-heading",
				children: [
					/* @__PURE__ */ jsx("span", {
						className: "info-kicker",
						children: "A DIRECT LINE TO THE DEVELOPER"
					}),
					/* @__PURE__ */ jsx("h2", { children: "Contact me" }),
					/* @__PURE__ */ jsx("p", {
						className: "contact-section-description",
						children: "I’m Pawan Washudev, the developer behind Capture. For a project-specific conversation or development-related message, you can reach me here."
					})
				]
			}), /* @__PURE__ */ jsxs("div", {
				className: "contact-developer-panel",
				children: [
					/* @__PURE__ */ jsxs("div", {
						className: "contact-developer-identity",
						children: [/* @__PURE__ */ jsx("span", {
							className: "contact-developer-avatar",
							children: "PW"
						}), /* @__PURE__ */ jsxs("span", { children: [/* @__PURE__ */ jsx("strong", { children: "Pawan Washudev" }), /* @__PURE__ */ jsx("small", { children: "Developer · Capture by Neubofy" })] })]
					}),
					/* @__PURE__ */ jsxs("div", {
						className: "contact-developer-emails",
						children: [/* @__PURE__ */ jsxs("a", {
							href: "mailto:pawanwashudev@neubofy.in",
							children: [
								/* @__PURE__ */ jsx("span", { children: "Work email" }),
								/* @__PURE__ */ jsx("strong", { children: "pawanwashudev@neubofy.in" }),
								/* @__PURE__ */ jsx(ArrowUpRight, { size: 14 })
							]
						}), /* @__PURE__ */ jsxs("a", {
							href: "mailto:pawanwashudev@gmail.com",
							children: [
								/* @__PURE__ */ jsx("span", { children: "Personal email" }),
								/* @__PURE__ */ jsx("strong", { children: "pawanwashudev@gmail.com" }),
								/* @__PURE__ */ jsx(ArrowUpRight, { size: 14 })
							]
						})]
					}),
					/* @__PURE__ */ jsxs("div", {
						className: "contact-developer-profiles",
						children: [/* @__PURE__ */ jsxs("a", {
							href: "https://github.com/pawanwashudev-official",
							target: "_blank",
							rel: "noopener noreferrer",
							children: ["GitHub ", /* @__PURE__ */ jsx(ArrowUpRight, { size: 13 })]
						}), /* @__PURE__ */ jsxs("a", {
							href: "https://gravatar.com/pawanwashudevofficial",
							target: "_blank",
							rel: "noopener noreferrer",
							children: ["Gravatar ", /* @__PURE__ */ jsx(ArrowUpRight, { size: 13 })]
						})]
					})
				]
			})]
		}),
		/* @__PURE__ */ jsxs("section", {
			className: "contact-section contact-section-premium",
			children: [/* @__PURE__ */ jsxs("div", {
				className: "info-section-heading",
				children: [/* @__PURE__ */ jsx("span", {
					className: "info-kicker",
					children: "AROUND THE WEB"
				}), /* @__PURE__ */ jsx("h2", { children: "Neubofy online" })]
			}), /* @__PURE__ */ jsx("div", {
				className: "contact-social-grid",
				children: socialLinks.map(({ label, detail, url, Icon }) => /* @__PURE__ */ jsxs("a", {
					href: url,
					target: "_blank",
					rel: "noopener noreferrer",
					children: [
						/* @__PURE__ */ jsx("span", {
							className: "contact-social-mark",
							"aria-hidden": "true",
							children: /* @__PURE__ */ jsx(Icon, {
								size: 17,
								strokeWidth: 1.9
							})
						}),
						/* @__PURE__ */ jsxs("span", { children: [/* @__PURE__ */ jsx("strong", { children: label }), /* @__PURE__ */ jsx("small", { children: detail })] }),
						/* @__PURE__ */ jsx(ArrowUpRight, { size: 14 })
					]
				}, url))
			})]
		})
	]
});
//#endregion
//#region src/components/Header.tsx
var primaryNavigation = [
	{
		to: "/",
		label: "New Request",
		Icon: Home,
		end: true
	},
	{
		to: "/requests/",
		label: "Requests",
		Icon: Link2,
		end: false
	},
	{
		to: "/unlock/",
		label: "Unlock",
		Icon: Unlock,
		end: false
	},
	{
		to: "/use-cases/",
		label: "Use Cases",
		Icon: Sparkles,
		end: false
	},
	{
		to: "/about/",
		label: "How It Works",
		Icon: HelpCircle,
		end: false
	},
	{
		to: "/settings/",
		label: "Settings",
		Icon: Settings,
		end: false
	}
];
var Header = () => {
	const [menuOpen, setMenuOpen] = useState(false);
	const menuButtonRef = useRef(null);
	const location = useLocation();
	useEffect(() => {
		setMenuOpen(false);
	}, [location.pathname, location.search]);
	useEffect(() => {
		if (!menuOpen) return;
		const closeOnEscape = (event) => {
			if (event.key === "Escape") {
				setMenuOpen(false);
				menuButtonRef.current?.focus();
			}
		};
		document.addEventListener("keydown", closeOnEscape);
		return () => document.removeEventListener("keydown", closeOnEscape);
	}, [menuOpen]);
	const renderLinks = (onNavigate) => primaryNavigation.map(({ to, label, Icon, end }) => /* @__PURE__ */ jsxs(NavLink, {
		to,
		end,
		onClick: onNavigate,
		className: ({ isActive }) => "nav-item" + (isActive ? " is-active" : ""),
		children: [/* @__PURE__ */ jsx(Icon, {
			size: 17,
			strokeWidth: 2,
			"aria-hidden": "true"
		}), /* @__PURE__ */ jsx("span", { children: label })]
	}, to));
	return /* @__PURE__ */ jsxs(Fragment, { children: [/* @__PURE__ */ jsx("a", {
		className: "skip-link",
		href: "#main-content",
		children: "Skip to main content"
	}), /* @__PURE__ */ jsxs("header", {
		className: "site-header",
		children: [/* @__PURE__ */ jsxs("div", {
			className: "header-content",
			children: [
				/* @__PURE__ */ jsxs(NavLink, {
					to: "/",
					className: "brand-lockup",
					"aria-label": "Capture by Neubofy home",
					children: [/* @__PURE__ */ jsx("img", {
						src: "/favicon.svg",
						alt: "",
						width: "40",
						height: "40"
					}), /* @__PURE__ */ jsxs("span", {
						className: "brand-wordmark",
						children: [/* @__PURE__ */ jsx("strong", { children: "CAPTURE" }), /* @__PURE__ */ jsx("small", { children: "BY NEUBOFY" })]
					})]
				}),
				/* @__PURE__ */ jsx("nav", {
					className: "primary-nav desktop-primary-nav",
					"aria-label": "Main navigation",
					children: renderLinks()
				}),
				/* @__PURE__ */ jsx("button", {
					ref: menuButtonRef,
					className: "mobile-menu-button",
					type: "button",
					"aria-label": menuOpen ? "Close navigation menu" : "Open navigation menu",
					"aria-expanded": menuOpen,
					"aria-controls": "mobile-navigation",
					onClick: () => setMenuOpen((open) => !open),
					children: menuOpen ? /* @__PURE__ */ jsx(X, {
						size: 22,
						"aria-hidden": "true"
					}) : /* @__PURE__ */ jsx(Menu, {
						size: 22,
						"aria-hidden": "true"
					})
				})
			]
		}), menuOpen && /* @__PURE__ */ jsx("div", {
			className: "mobile-menu-backdrop",
			role: "presentation",
			onClick: () => setMenuOpen(false),
			children: /* @__PURE__ */ jsxs("nav", {
				className: "mobile-nav-drawer",
				id: "mobile-navigation",
				"aria-label": "Mobile navigation",
				onClick: (event) => event.stopPropagation(),
				children: [
					/* @__PURE__ */ jsx("span", {
						className: "mobile-nav-heading",
						children: "NAVIGATION"
					}),
					renderLinks(() => setMenuOpen(false)),
					/* @__PURE__ */ jsx("div", {
						className: "mobile-nav-secondary",
						children: /* @__PURE__ */ jsx(NavLink, {
							to: "/contact/",
							onClick: () => setMenuOpen(false),
							children: "Contact & Support"
						})
					})
				]
			})
		})]
	})] });
};
//#endregion
//#region src/components/Footer.tsx
var Footer = () => /* @__PURE__ */ jsxs("footer", {
	className: "site-footer",
	children: [/* @__PURE__ */ jsxs("div", {
		className: "footer-content",
		children: [
			/* @__PURE__ */ jsxs("section", {
				className: "footer-brand",
				"aria-label": "Capture product",
				children: [
					/* @__PURE__ */ jsxs("a", {
						className: "neubofy-lockup",
						href: "https://neubofy.in",
						target: "_blank",
						rel: "noopener noreferrer",
						children: [
							/* @__PURE__ */ jsx("img", {
								src: "https://neubofy.in/neubofylogo.webp",
								alt: "",
								width: "36",
								height: "36",
								loading: "lazy"
							}),
							/* @__PURE__ */ jsx("span", { children: "NEUBOFY" }),
							/* @__PURE__ */ jsx(ArrowUpRight, {
								size: 14,
								"aria-hidden": "true"
							})
						]
					}),
					/* @__PURE__ */ jsx("p", {
						className: "footer-product-name",
						children: "Capture"
					}),
					/* @__PURE__ */ jsx("p", {
						className: "footer-description",
						children: "Free, open-source live photo requests. No app install, no account, and zero photo uploads to Capture servers."
					}),
					/* @__PURE__ */ jsxs("a", {
						className: "footer-source-link",
						href: "https://github.com/pawanwashudev-official/capture",
						target: "_blank",
						rel: "noopener noreferrer",
						children: ["Open-source code ", /* @__PURE__ */ jsx(ArrowUpRight, {
							size: 14,
							"aria-hidden": "true"
						})]
					}),
					/* @__PURE__ */ jsxs("nav", {
						className: "footer-page-links",
						"aria-label": "Capture pages and references",
						children: [
							/* @__PURE__ */ jsx(Link, {
								to: "/use-cases/",
								children: "Use Cases"
							}),
							/* @__PURE__ */ jsx(Link, {
								to: "/about/",
								children: "How It Works & Limits"
							}),
							/* @__PURE__ */ jsx(Link, {
								to: "/unlock/",
								children: "Unlock a .capture File"
							}),
							/* @__PURE__ */ jsx(Link, {
								to: "/contact/",
								children: "Contact & Security"
							}),
							/* @__PURE__ */ jsx("a", {
								href: "/sitemap.xml",
								children: "Sitemap"
							}),
							/* @__PURE__ */ jsx("a", {
								href: "/llms.txt",
								children: "AI Summary (llms.txt)"
							})
						]
					})
				]
			}),
			/* @__PURE__ */ jsxs("section", {
				className: "footer-contact",
				"aria-labelledby": "footer-contact-title",
				children: [
					/* @__PURE__ */ jsx("h2", {
						id: "footer-contact-title",
						children: "Contact & booking"
					}),
					/* @__PURE__ */ jsxs(Link, {
						to: "/contact/",
						children: ["All contact details ", /* @__PURE__ */ jsx(ArrowUpRight, {
							size: 13,
							"aria-hidden": "true"
						})]
					}),
					/* @__PURE__ */ jsxs("a", {
						href: "mailto:support@neubofy.in",
						children: [/* @__PURE__ */ jsx(Mail, {
							size: 16,
							"aria-hidden": "true"
						}), " support@neubofy.in"]
					}),
					/* @__PURE__ */ jsxs("a", {
						href: "https://booking.neubofy.in",
						target: "_blank",
						rel: "noopener noreferrer",
						children: ["Book a meeting ", /* @__PURE__ */ jsx(ArrowUpRight, {
							size: 13,
							"aria-hidden": "true"
						})]
					}),
					/* @__PURE__ */ jsxs("a", {
						href: "https://neubofy.in",
						target: "_blank",
						rel: "noopener noreferrer",
						children: ["neubofy.in ", /* @__PURE__ */ jsx(ArrowUpRight, {
							size: 13,
							"aria-hidden": "true"
						})]
					}),
					/* @__PURE__ */ jsxs("div", {
						className: "footer-social-links",
						"aria-label": "Neubofy social channels",
						children: [
							/* @__PURE__ */ jsx("a", {
								href: "https://github.com/neubofy",
								target: "_blank",
								rel: "noopener noreferrer",
								"aria-label": "Neubofy on GitHub",
								children: /* @__PURE__ */ jsx(GitHubIcon, { size: 18 })
							}),
							/* @__PURE__ */ jsx("a", {
								href: "https://instagram.com/neubofy",
								target: "_blank",
								rel: "noopener noreferrer",
								"aria-label": "Neubofy on Instagram",
								children: /* @__PURE__ */ jsx(InstagramIcon, { size: 18 })
							}),
							/* @__PURE__ */ jsx("a", {
								href: "https://x.com/neubofy",
								target: "_blank",
								rel: "noopener noreferrer",
								"aria-label": "Neubofy on X",
								children: /* @__PURE__ */ jsx(XIcon, { size: 16 })
							}),
							/* @__PURE__ */ jsx("a", {
								href: "https://facebook.com/neubofy",
								target: "_blank",
								rel: "noopener noreferrer",
								"aria-label": "Neubofy on Facebook",
								children: /* @__PURE__ */ jsx(FacebookIcon, { size: 18 })
							}),
							/* @__PURE__ */ jsx("a", {
								href: "https://t.me/neubofy",
								target: "_blank",
								rel: "noopener noreferrer",
								"aria-label": "Neubofy on Telegram",
								children: /* @__PURE__ */ jsx(TelegramIcon, { size: 18 })
							})
						]
					})
				]
			}),
			/* @__PURE__ */ jsxs("section", {
				className: "footer-profile",
				"aria-label": "Developer",
				children: [/* @__PURE__ */ jsxs("div", {
					className: "founder-card",
					children: [
						/* @__PURE__ */ jsx("img", {
							className: "founder-avatar",
							src: "https://0.gravatar.com/avatar/f1b5ad3b6a5c5ff2617ea5477983f25a265036eee4f453f3c4806fb78c894494?s=116&d=initials",
							width: "58",
							height: "58",
							alt: "Pawan Washudev",
							loading: "lazy"
						}),
						/* @__PURE__ */ jsx("strong", { children: "Pawan Washudev" }),
						/* @__PURE__ */ jsx("span", { children: "Developer, Neubofy" }),
						/* @__PURE__ */ jsxs("a", {
							href: "https://github.com/pawanwashudev-official",
							target: "_blank",
							rel: "noopener noreferrer",
							children: ["GitHub profile ", /* @__PURE__ */ jsx(ArrowUpRight, {
								size: 13,
								"aria-hidden": "true"
							})]
						}),
						/* @__PURE__ */ jsxs("a", {
							href: "https://gravatar.com/pawanwashudevofficial",
							target: "_blank",
							rel: "noopener noreferrer",
							children: ["Gravatar profile ", /* @__PURE__ */ jsx(ArrowUpRight, {
								size: 13,
								"aria-hidden": "true"
							})]
						})
					]
				}), /* @__PURE__ */ jsx("p", {
					className: "developer-credit",
					children: "A free, privacy-first Neubofy product"
				})]
			})
		]
	}), /* @__PURE__ */ jsxs("div", {
		className: "footer-bottom",
		children: [/* @__PURE__ */ jsxs("span", { children: [
			"© ",
			(/* @__PURE__ */ new Date()).getFullYear(),
			" Neubofy™. All rights reserved."
		] }), /* @__PURE__ */ jsxs("a", {
			href: "https://neubofy.in",
			target: "_blank",
			rel: "noopener noreferrer",
			children: ["Built by Neubofy ", /* @__PURE__ */ jsx(ArrowUpRight, {
				size: 13,
				"aria-hidden": "true"
			})]
		})]
	})]
});
//#endregion
//#region src/App.tsx
function RouteMetadata() {
	const { pathname } = useLocation();
	useEffect(() => {
		const page = getPageMetadata(pathname);
		const canonical = getCanonicalUrl(pathname);
		document.title = page.title;
		document.querySelector("meta[name=\"description\"]")?.setAttribute("content", page.description);
		document.querySelector("meta[name=\"robots\"]")?.setAttribute("content", "index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1");
		document.querySelector("meta[property=\"og:title\"]")?.setAttribute("content", page.title);
		document.querySelector("meta[property=\"og:description\"]")?.setAttribute("content", page.description);
		document.querySelector("meta[property=\"og:url\"]")?.setAttribute("content", canonical);
		document.querySelector("meta[name=\"twitter:title\"]")?.setAttribute("content", page.title);
		document.querySelector("meta[name=\"twitter:description\"]")?.setAttribute("content", page.description);
		document.querySelector("link[rel=\"canonical\"]")?.setAttribute("href", canonical);
		const pageSchema = document.querySelector("#page-structured-data");
		if (pageSchema) pageSchema.textContent = JSON.stringify(getPageStructuredData(pathname));
	}, [pathname]);
	return null;
}
function ScrollToTop() {
	const { pathname } = useLocation();
	useEffect(() => {
		window.scrollTo(0, 0);
	}, [pathname]);
	return null;
}
function AppShell() {
	const { pathname } = useLocation();
	const normalizedPath = pathname.replace(/\/+$/, "");
	const isReceiverCapturePage = normalizedPath === "/capture";
	const isUnlockDetailPage = normalizedPath.startsWith("/unlock/");
	const isStandalonePage = isReceiverCapturePage || isUnlockDetailPage;
	return /* @__PURE__ */ jsxs("div", {
		className: isUnlockDetailPage ? "app-container unlock-detail-shell" : "app-container",
		children: [
			/* @__PURE__ */ jsx(ScrollToTop, {}),
			/* @__PURE__ */ jsx(RouteMetadata, {}),
			!isStandalonePage && /* @__PURE__ */ jsx(Header, {}),
			/* @__PURE__ */ jsx("main", {
				id: "main-content",
				tabIndex: -1,
				className: isUnlockDetailPage ? "main-content unlock-detail-main" : "main-content",
				children: /* @__PURE__ */ jsxs(Routes, { children: [
					/* @__PURE__ */ jsx(Route, {
						path: "/",
						element: /* @__PURE__ */ jsx(Home$1, {})
					}),
					/* @__PURE__ */ jsx(Route, {
						path: "/requests",
						element: /* @__PURE__ */ jsx(Requests, {})
					}),
					/* @__PURE__ */ jsx(Route, {
						path: "/capture",
						element: /* @__PURE__ */ jsx(Capture, {})
					}),
					/* @__PURE__ */ jsx(Route, {
						path: "/unlock",
						element: /* @__PURE__ */ jsx(Unlock$1, {})
					}),
					/* @__PURE__ */ jsx(Route, {
						path: "/unlock/:requestId",
						element: /* @__PURE__ */ jsx(Unlock$1, {})
					}),
					/* @__PURE__ */ jsx(Route, {
						path: "/settings",
						element: /* @__PURE__ */ jsx(SettingsView, {})
					}),
					/* @__PURE__ */ jsx(Route, {
						path: "/use-cases",
						element: /* @__PURE__ */ jsx(UseCases, {})
					}),
					/* @__PURE__ */ jsx(Route, {
						path: "/about",
						element: /* @__PURE__ */ jsx(About, {})
					}),
					/* @__PURE__ */ jsx(Route, {
						path: "/contact",
						element: /* @__PURE__ */ jsx(Contact, {})
					}),
					/* @__PURE__ */ jsx(Route, {
						path: "*",
						element: /* @__PURE__ */ jsx(Navigate, {
							to: "/",
							replace: true
						})
					})
				] })
			}),
			!isStandalonePage && /* @__PURE__ */ jsx(Footer, {})
		]
	});
}
//#endregion
//#region src/entry-server.tsx
function render(url) {
	return renderToString(/* @__PURE__ */ jsx(MemoryRouter, {
		initialEntries: [url],
		children: /* @__PURE__ */ jsx(AppShell, {})
	}));
}
//#endregion
export { getCanonicalUrl, getPageMetadata, getPageStructuredData, prerenderRoutes, render };
