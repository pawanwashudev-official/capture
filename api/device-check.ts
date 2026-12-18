import type { ApiRequest, ApiResponse } from '../lib/capture-security';
import { assertOfficialAndroidChrome, noStore, readHeader, respondError } from '../lib/capture-security';

export default function handler(req: ApiRequest, res: ApiResponse): void {
  noStore(res);
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); res.status(405).json({ error: 'Method not allowed.' }); return; }
  try {
    assertOfficialAndroidChrome(req);
    const userAgent = readHeader(req, 'user-agent');
    const browserVersion = /Chrome\\/([0-9]+(?:\\.[0-9]+)*)/i.exec(userAgent)?.[1] ?? '130+';
    res.status(200).json({ status: 'compatible', platform: 'Android', browser: 'Google Chrome', browserVersion, serverCheckedAt: new Date().toISOString(), verificationStage: 'client-hints', hardwareAttestation: 'pending' });
  } catch (error) { respondError(res, error); }
}
