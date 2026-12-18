import type { ApiRequest, ApiResponse } from '../lib/capture-security.js';
import {
  ApiError, assertOfficialAndroidChrome, expectedWebAuthnChallenge, getIpGeoDistance,
  noStore, readJsonBody, respondError, signServerReceipt, verifyAndroidKeyAttestation,
  verifyChallengeToken
} from '../lib/capture-security.js';

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  noStore(res);
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); res.status(405).json({ error: 'Method not allowed.' }); return; }
  try {
    assertOfficialAndroidChrome(req);
    const body = readJsonBody(req);
    const allowed = ['requestId', 'ciphertextSha256', 'challengeToken', 'attestationObject', 'clientDataJSON', 'location'];
    if (Object.keys(body).some((key) => !allowed.includes(key))) throw new ApiError('Unexpected receipt request fields.');
    const requestId = String(body.requestId ?? '');
    const ciphertextSha256 = String(body.ciphertextSha256 ?? '');
    const challenge = verifyChallengeToken(String(body.challengeToken ?? ''), requestId);
    const location = body.location;
    if (!location || typeof location !== 'object' || Array.isArray(location)) throw new ApiError('Precise GPS location is missing.');
    const ipGeoDistanceKm = getIpGeoDistance(req, location as Record<string, unknown>);
    const expectedChallenge = expectedWebAuthnChallenge(ciphertextSha256, challenge.nonce, requestId);
    await verifyAndroidKeyAttestation(String(body.attestationObject ?? ''), String(body.clientDataJSON ?? ''), expectedChallenge);

    const payload = {
      challengeId: challenge.challengeId,
      nonce: challenge.nonce,
      requestId,
      ciphertextSha256,
      serverCapturedAt: new Date().toISOString(),
      hardwareAttested: true,
      deviceLocked: true,
      verifiedBoot: 'Verified',
      ipGeoDistanceKm,
      browserHeadersMatched: true,
    };
    res.status(200).json({ serverReceipt: signServerReceipt(payload) });
  } catch (error) { respondError(res, error); }
}
