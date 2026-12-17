# Capture

Capture is an experimental browser-based photo capture and encrypted file-sharing project by Neubofy.

**Important:** Capture makes best-effort checks of the browser, device, rear-facing camera and available metadata. Browser camera APIs do not provide trusted proof that a physical built-in camera produced the video stream. Virtual cameras, modified browsers, operating-system components or injected feeds may manipulate camera input. GPS and device information can also be inaccurate or spoofed. Capture does not guarantee image originality, scene authenticity, identity, or suitability as legal evidence.

Native Android and iOS applications are planned and coming soon. The current version is a browser-based experiment.

## What it currently does

- Creates a requester key pair in the browser.
- Stores request keys in the browser's IndexedDB.
- Creates a link containing the requester's public key.
- Allows capture only on the currently supported mobile browser combinations: Android Chrome and iOS Safari.
- Requests fresh location permission and rear-facing camera access before capture.
- Collects available device, browser, camera, location, image and timestamp information.
- Creates a SHA-256 image digest.
- Encrypts the image and capture report together into a versioned `.capture` file.
- Shares or downloads the encrypted file.
- Decrypts current and older `.capture` files and displays the available report.
- Exports and imports local request-key backups.

## Capture checks and limitations

The browser version checks for HTTPS, required browser APIs, a supported mobile platform/browser, a rear-facing camera setting where exposed, and some camera labels commonly associated with virtual camera software.

These checks are compatibility and best-effort risk signals only. User-agent strings, camera labels, device details and location are controlled or reported by the browser/device and may be unavailable, misleading or spoofed. A browser cannot reliably block every external or virtual camera, prove the camera sensor identity, or attest that a live scene was not manipulated or prerecorded.

GPS coordinates are collected only after the recipient grants location permission. Reported GPS accuracy is included in the capture report; it is not a guarantee of location authenticity.

## Privacy and local storage

- Request private keys are stored locally in IndexedDB.
- Backups currently contain private keys in readable JSON. Store exported backups securely and do not share them.
- The image and its capture report are encrypted together before the `.capture` file is shared.
- Location coordinates and device information are included in that encrypted report and become visible to whoever can decrypt the file.
- Capture does not upload the photo or report to a Capture application server as part of this workflow. The hosting provider serves the web application.

## Technical stack

- React, TypeScript and Vite
- TweetNaCl for authenticated public-key encryption
- IndexedDB via `idb`
- Browser MediaDevices and Geolocation APIs
- Web Crypto API for SHA-256 integrity hashes
- Vite PWA plugin

## Local development

```bash
git clone https://github.com/pawanwashudev-official/capture.git
cd capture
npm install
npm run dev
```

Production build:

```bash
npm run build
npm run lint
```

## Experimental software notice

Capture is provided for testing and research. It is not a certified evidence collection system, and no guarantee is made that the captured image is original, unedited, live, from a built-in camera, or representative of a genuine scene. Do not use it as the sole basis for legal, insurance, financial, identity or other high-stakes decisions.

## Developer

Pawan Washudev · Neubofy
- Email: pawanwashudev@neubofy.in
- Instagram: [@pawan_washudev](https://instagram.com/pawan_washudev)

## License

The repository currently has no LICENSE file. Do not assume reuse rights until a license is added.
