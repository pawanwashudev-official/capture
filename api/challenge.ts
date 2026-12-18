import type { ApiRequest, ApiResponse } from '../lib/capture-security.js';
import { ApiError, assertOfficialAndroidChrome, createChallenge, noStore, readJsonBody, respondError } from '../lib/capture-security.js';

export default function handler(req: ApiRequest, res: ApiResponse): void {
  noStore(res);
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); res.status(405).json({ error: 'Method not allowed.' }); return; }
  try {
    assertOfficialAndroidChrome(req);
    const body = readJsonBody(req);
    if (Object.keys(body).some((key) => key !== 'requestId')) throw new ApiError('Unexpected challenge request fields.');
    const result = createChallenge(String(body.requestId ?? ''));
    res.status(201).json({ challengeToken: result.token, ...result.payload });
  } catch (error) { respondError(res, error); }
}
