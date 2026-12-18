# Capture by Neubofy

Capture creates private photo-request links. A requester creates a key pair in their browser, shares the public-key link, and receives a CAPTURE3 package encrypted for that key. The matching private key remains in the requester's browser storage.

## Supported capture devices

Photo submission is restricted to:

- An Android phone with official Google Chrome 130 or newer.
- A locked bootloader and stock, Google-signed Android firmware.
- A hardware-backed Android Keystore (TEE or StrongBox) able to return a WebAuthn `android-key` attestation.
- Precise GPS with reported accuracy of 100 metres or better.
- A native live camera feed that passes a four-frame pixel-variance test and the server-selected exposure or zoom response probe.

iOS, desktop browsers, emulators, in-app browsers and Chromium-based alternatives are not supported. The receiver page shows the specific browser or operating-system requirement that failed when the client can identify it. Hardware boot-state failures are reported after the attestation is returned to the server.

**Rooting limitation:** A website cannot independently and reliably inspect Android root access. Capture therefore does not claim to be a root-detection application. It requires a Google hardware-backed attestation whose Android Key Attestation extension reports `deviceLocked = true` and `verifiedBootState = Verified`. Those values attest to the boot chain at attestation time; they do not prove that every runtime exploit, application compromise or camera-feed manipulation is impossible.

## CAPTURE3 encryption and receipt

The browser packages each capture using the CAPTURE3 binary layout:

`CAPTURE3 | recipient public key | ephemeral public key | 24-byte nonce | ciphertext length | ciphertext | receipt length | signed receipt JSON`

The recipient public key is visible in the package header solely to allow automatic request-key lookup. Metadata and photo bytes remain inside the NaCl authenticated ciphertext. The server never receives the photo bytes or ciphertext.

Before issuing a receipt, Vercel functions:

1. Require strict Android Chrome Client Hints and check the 120-second HMAC challenge.
2. Verify the WebAuthn origin, RP ID, challenge, `android-key` attestation signature, X.509 chain to Google's current Android hardware attestation roots, certificate revocation status, hardware-backed security level, locked-device flag and Verified Boot state.
3. Compare claimed GPS with Vercel edge geolocation headers and include the approximate distance in the receipt.
4. Sign the receipt payload with Ed25519.

The browser verifies the Ed25519 receipt signature and ciphertext SHA-256 before decrypting. Unlock also checks the request ID, GPS accuracy, hardware-attestation claims and the recorded pixel/camera/browser signals. A failed client-side signal produces **Signals Flagged**, not a hardware-verified status.

The Vercel API receives the ciphertext hash, WebAuthn attestation data, challenge token, claimed GPS coordinates and browser Client Hints. It does not receive the photo or the encrypted package. The functions are stateless: challenges expire after 120 seconds and there is no database or persistent replay store. The server does not intentionally read or store the raw client IP; Vercel provides edge-geolocation headers for the IP/GPS comparison.

## Legacy format policy

Only CAPTURE3 is accepted. CAPTURE1 and CAPTURE2 files are intentionally rejected and cannot be unlocked by this application. Create a fresh photo request and capture to receive a new file.

## Request keys and backups

Request keys are stored in IndexedDB in the browser that created them. The private key is not included in the shareable URL or sent to the server. Export a backup before clearing browser data or moving to another browser/device. Settings validates key lengths, public/private key correspondence and creation timestamps before importing a backup.

## Vercel environment variables

Configure all three variables in the Vercel project for Production, Preview and Development as appropriate:

- `CAPTURE_RECEIPT_PRIVATE_KEY`: base64-encoded Ed25519 PKCS#8 private key. Keep server-side only.
- `CAPTURE_CHALLENGE_SECRET`: high-entropy hexadecimal HMAC-SHA-256 secret (at least 32 random bytes). Keep server-side only.
- `VITE_CAPTURE_RECEIPT_PUBLIC_KEY`: base64-encoded Ed25519 SPKI public key corresponding to the private signing key. This is public and is bundled into the frontend for offline receipt verification.

Never put the private signing key or HMAC secret in a `VITE_*` variable.

## Verification limitations

The hardware receipt verifies the attested WebAuthn key and Android boot-state claims made by the device's Android Keystore, with Google's attestation trust chain and revocation status. Browser identity, native camera API checks, pixel variance, exposure/zoom response and GPS are additional signals—not independent proof of scene authenticity or a guarantee that the image originated from an unmodified physical camera. IP-based geolocation is approximate and can differ from GPS. Capture is not a certified evidence, identity-proofing or forensic system.

A Neubofy product · Developed by Pawan Washudev  
[Neubofy](https://neubofy.in) · [Product support](mailto:support@neubofy.in)
