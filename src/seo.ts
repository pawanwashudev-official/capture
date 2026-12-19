export const SITE_URL = 'https://capture.neubofy.in';
export interface PageMetadata { title: string; description: string; }
const metadataByPath: Record<string, PageMetadata> = {
  '/': { title: 'Capture by Neubofy — Request Verified Live Photos by Link', description: 'Create a named request link. The recipient captures a fresh photo in supported Android Chrome and shares an encrypted .capture file. Verify and unlock it in your browser; photo bytes are not uploaded to Capture servers.' },
  '/requests': { title: 'My Requests — Capture by Neubofy', description: 'Manage photo request links saved in this browser. Request names and request keys remain in local browser storage rather than a Capture user account.' },
  '/capture': { title: 'Submit a Live Photo — Capture by Neubofy', description: 'Open a Capture request on a supported Android phone using official Google Chrome. Complete the live camera, location and device-attestation checks, then save the encrypted .capture file.' },
  '/unlock': { title: 'Unlock and Verify a Capture File — Capture by Neubofy', description: 'Open a CAPTURE3 .capture file in the browser that holds its matching private request key. Verify the signed receipt and file hash, then decrypt locally.' },
  '/settings': { title: 'Local Key Backup and Settings — Capture by Neubofy', description: 'Export, restore or delete photo request keys stored in this browser. Exported JSON backups contain private keys and must be kept secure.' },
  '/use-cases': { title: 'Live Photo Request Use Cases — Capture by Neubofy', description: 'Practical uses for requesting a fresh, verifiable photo by link, including second-hand purchases, rentals, property checks, deliveries, repairs and field updates.' },
  '/about': { title: 'How Capture Works — Live Capture, Attestation and Local Encryption', description: 'Learn how Capture creates request keys, checks supported Android capture sessions, encrypts photos locally and verifies signed receipts, including the limits a website cannot remove.' },
  '/contact': { title: 'Contact Capture by Neubofy — Pawan Washudev', description: 'Contact Neubofy and developer Pawan Washudev about Capture, product questions, security reports, partnerships, feedback or a meeting.' },
};
export const prerenderRoutes = [
  { pathname: '/', output: 'index.html' },
  { pathname: '/requests/', output: 'requests/index.html' },
  { pathname: '/capture/', output: 'capture/index.html' },
  { pathname: '/unlock/', output: 'unlock/index.html' },
  { pathname: '/settings/', output: 'settings/index.html' },
  { pathname: '/use-cases/', output: 'use-cases/index.html' },
  { pathname: '/about/', output: 'about/index.html' },
  { pathname: '/contact/', output: 'contact/index.html' },
] as const;
function normalizedSeoPath(pathname: string): string {
  const normalized = pathname.length > 1 ? pathname.replace(/\/+$/, '') : '/';
  if (normalized.startsWith('/unlock/')) return '/unlock';
  return normalized;
}
export function getPageMetadata(pathname: string): PageMetadata {
  return metadataByPath[normalizedSeoPath(pathname)] ?? metadataByPath['/'];
}
export function getCanonicalUrl(pathname: string): string {
  const route = normalizedSeoPath(pathname);
  return SITE_URL + (route === '/' ? '/' : route + '/');
}
export function getPageStructuredData(pathname: string): Record<string, unknown> {
  const metadata = getPageMetadata(pathname);
  const canonical = getCanonicalUrl(pathname);
  const page: Record<string, unknown> = {
    '@type': 'WebPage', '@id': canonical + '#webpage', url: canonical,
    name: metadata.title, description: metadata.description, inLanguage: 'en-IN',
    isPartOf: { '@id': SITE_URL + '/#website' }, about: { '@id': SITE_URL + '/#software' },
    publisher: { '@id': 'https://neubofy.in/#organization' },
  };
  if (normalizedSeoPath(pathname) === '/about') {
    page.citation = [
      'https://developer.android.com/privacy-and-security/security-key-attestation',
      'https://source.android.com/docs/security/features/verifiedboot/verified-boot',
      'https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia',
    ];
  }
  return { '@context': 'https://schema.org', ...page };
}
