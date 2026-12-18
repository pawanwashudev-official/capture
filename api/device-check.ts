import type { ApiRequest, ApiResponse } from '../lib/capture-security.js';
import { inspectAndroidChrome, noStore, readJsonBody, respondError } from '../lib/capture-security.js';

export default function handler(req: ApiRequest, res: ApiResponse): void {
  noStore(res);
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    res.status(405).json({ error: 'Method not allowed.' });
    return;
  }
  try {
    const body = readJsonBody(req);
    if (Object.keys(body).some((key) => key !== 'clientHints')) {
      res.status(400).json({ error: 'Unexpected device-check request fields.' });
      return;
    }
    res.status(200).json(inspectAndroidChrome(req, body.clientHints));
  } catch (error) {
    respondError(res, error);
  }
}
