# Capture by Neubofy

Capture is a browser-based live photo request and verification tool. It is not a camera app, generic file-encryption tool, photo transfer service or photo-hosting service.

Create a named request in your browser. Capture generates a public/private key pair: the public key goes in the request link and can lock a photo, while the private unlock key stays in the browser that created the request. The recipient opens the link on a supported Android phone, takes a live camera photo and gets a CAPTURE3 .capture file. They send that file through WhatsApp, Telegram, email or another chat app. The requester opens Unlock in the browser holding the private key; the browser verifies and decrypts the file locally.

- Website: https://capture.neubofy.in/
- Use cases: https://capture.neubofy.in/use-cases/
- About: https://capture.neubofy.in/about/
- Contact: https://capture.neubofy.in/contact/
- Neubofy: https://neubofy.in/
- Developer: Pawan Washudev — https://github.com/pawanwashudev-official
- Source: https://github.com/pawanwashudev-official/capture

## Supported recipient device
Capture submission requires an Android phone running official Google Chrome 130 or newer, a locked bootloader and Verified Boot state reported by hardware-backed Android Key Attestation. The Android Keystore (TEE or StrongBox) must return a WebAuthn android-key attestation. Precise GPS with reported accuracy of 100 metres or better is required. A live camera flow must pass browser pixel-variance checks and a server-selected exposure or zoom response probe.

iPhones, iPads, tablets, laptops, desktops, emulators, in-app browsers and other browsers are not supported for recipient capture. Root status is not independently inspected by a website: attestation reports boot-state claims such as deviceLocked=true and verifiedBootState=Verified, but does not prove that every runtime exploit, application compromise or camera-feed manipulation is impossible.

## Architecture
1. The requester creates a named key pair in the browser. Only the public key is included in the request link; the private key is stored locally in IndexedDB.
2. The recipient opens the link in supported Android Chrome. The client performs browser and camera checks, requests precise GPS and creates hardware-backed Android Key Attestation.
3. The browser encrypts the photo and metadata locally using the request public key and creates the CAPTURE3 package.
4. The Vercel receipt API receives the ciphertext SHA-256 hash, WebAuthn attestation data, challenge token, claimed GPS coordinates, browser Client Hints and request network context. It does not receive photo bytes or the encrypted .capture package.
5. The server verifies the WebAuthn origin, RP ID, challenge, android-key attestation signature, X.509 chain to Google's Android hardware attestation roots, certificate revocation status, hardware-backed security level, locked-device flag and Verified Boot state.
6. The server signs the receipt payload with Ed25519, including trusted server time and available IP details. The recipient saves the photo, metadata and signed receipt in a local CAPTURE3 .capture file.
7. The requester opens Unlock in the browser with the matching private key. The browser verifies the receipt signature and ciphertext SHA-256 before decrypting.

## Real-world use cases
- Used-item checks through OLX, Facebook Marketplace and WhatsApp.
- Remote PG, flat and rental checks.
- Fresh live-photo requests for online interactions and peer-to-peer deals.
- Parcel damage and defective-product documentation.
- Field work, site progress, technician visits and local service proof.
- Remote property, vehicle and family check-ins.
- Privacy-first snapshots and meter readings.
- Civic and community reports with GPS and signed server-time context.

These are everyday verification scenarios, not proof of identity, ownership, intent or an unstaged scene.

## Capture checks and limits
The receiver flow has no gallery picker or post-capture editing step. It rejects unsupported devices and browsers, checks hardware-backed boot-state attestation, flags known virtual-camera and external capture-device labels, runs pixel and exposure/zoom probes, and verifies the signed receipt and file hash before unlock.

These controls do not guarantee detection of every filter, AI-generated scene, virtual feed or camera spoof. Someone may photograph another screen or printout, use Mock GPS with a VPN, forward the request link to someone with a supported Android phone, or use advanced tools on a compromised device. A website cannot independently prove a scene is genuine. Capture is for high-trust everyday verification, not courtroom evidence, a forensic system or legal proof.

## Privacy and funding
Photo bytes and metadata are encrypted on the recipient's phone before a receipt request. The server receives the encrypted bundle's SHA-256 hash, Android hardware attestation, GPS and request/network context, not the photo bytes or .capture file. The recipient shares the .capture file directly using their own chat or email app. Capture does not host or transfer the photo. The requester decrypts and verifies it in their browser.

Capture has no ads, tracking scripts, user accounts or paywall. Its development is funded by Neubofy's core business: https://neubofy.in/. IP geolocation is approximate and some fields may be unavailable.

## Vercel environment variables
- CAPTURE_CHALLENGE_SECRET: high-entropy hexadecimal HMAC-SHA-256 secret (at least 32 random bytes). Keep server-side.
- CAPTURE_RECEIPT_PRIVATE_KEY: base64-encoded Ed25519 PKCS#8 private key. Keep server-side.
- VITE_CAPTURE_RECEIPT_PUBLIC_KEY: base64-encoded Ed25519 SPKI public key corresponding to the private signing key. This public key is bundled for offline receipt verification.

Never put the private signing key or HMAC secret in a VITE_* variable.

## Application pages
- Saved requests: https://capture.neubofy.in/requests/
- Recipient capture: https://capture.neubofy.in/capture/
- Unlock: https://capture.neubofy.in/unlock/
- Settings: https://capture.neubofy.in/settings/

## Contact
### Pawan Washudev
- General / casual: pawanwashudev@gmail.com
- Professional / work: pawanwashudev@neubofy.in
- GitHub: https://github.com/pawanwashudev-official
- Gravatar: https://gravatar.com/pawanwashudevofficial
- Meeting: https://booking.neubofy.in

### Neubofy official emails
- Support: support@neubofy.in
- General Contact: contact@neubofy.in
- Feedback: feedback@neubofy.in
- Security & Incidents: security@neubofy.in
- Services: services@neubofy.in
- Press & Media: press@neubofy.in
- Legal: legal@neubofy.in
- Direct / CEO: ceo@neubofy.in

### Neubofy links
- Website: https://neubofy.in
- GitHub: https://github.com/neubofy
- Instagram: https://instagram.com/neubofy
- X / Twitter: https://x.com/neubofy
- Facebook: https://facebook.com/neubofy
- Telegram: https://t.me/neubofy

See LICENSE for the project licence.
