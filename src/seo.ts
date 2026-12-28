export const SITE_URL = 'https://capture.neubofy.in';

export interface PageMetadata {
  title: string;
  description: string;
}

export interface FaqItem {
  question: string;
  answer: string;
}

export interface HowToStep {
  name: string;
  text: string;
}

export const HOME_HOW_TO_STEPS: HowToStep[] = [
  {
    name: 'Create a named request link',
    text: 'Enter a clear name such as "Used laptop check" and create a link. Your browser creates a private unlock key locally and puts only the public lock key inside the shareable URL.',
  },
  {
    name: 'The recipient takes a live photo',
    text: 'Send the link over WhatsApp, email or SMS. The recipient opens it in official Google Chrome 130+ on a supported Android phone, passes live camera, precise GPS and hardware attestation checks, and saves an encrypted .capture file.',
  },
  {
    name: 'Unlock and verify privately in your browser',
    text: 'The recipient sends the .capture file back to you. Open Unlock in the same browser that created the request to verify the signed receipt and file hash, then decrypt the photo locally.',
  },
];

export const HOME_FAQS: FaqItem[] = [
  {
    question: 'What is Capture by Neubofy?',
    answer:
      'Capture by Neubofy is a free, open-source web tool for requesting a fresh live-camera photo using a shareable link. Instead of accepting an old gallery image over chat, the recipient captures a new photo inside supported Android Chrome and sends back an encrypted .capture (CAPTURE3) file that only your browser can unlock and verify.',
  },
  {
    question: 'Does Capture upload or store my photos on a server?',
    answer:
      'No. The photo is encrypted on the recipient’s phone before any receipt request is sent. Capture servers receive only the encrypted file’s SHA-256 hash, Android Key Attestation evidence, GPS and request context to issue a signed receipt—never the photo bytes or the .capture file itself.',
  },
  {
    question: 'How do I open and verify a .capture file?',
    answer:
      'Open the Unlock page in the same browser where you originally created the request link (or restore your backed-up keys from Settings first). Select the .capture file. Your browser checks the signed receipt and ciphertext hash offline, then decrypts and displays the photo and capture details locally.',
  },
  {
    question: 'Why does the person taking the photo need Android and Google Chrome 130+?',
    answer:
      'Recipient capture relies on hardware-backed Android Key Attestation to verify a locked bootloader and Verified Boot state, plus live camera and precise GPS checks supported in official Google Chrome 130 or newer on Android. Desktop browsers, iPhones, iPads, emulators and in-app browsers are blocked for capture. Requesting and unlocking work in any modern browser.',
  },
  {
    question: 'Is Capture free to use, and do I need an account?',
    answer:
      'Yes. Capture is completely free with no ads, no tracking scripts and no user accounts. Request keys are stored locally in your browser via IndexedDB, and you can export or restore a JSON backup anytime in Settings.',
  },
  {
    question: 'Can Capture guarantee 100% that a photo is genuine or unstaged?',
    answer:
      'No website can guarantee that. Capture raises the bar significantly by blocking gallery uploads, in-app editing, unsupported browsers and untrusted boot states, and by signing tamper-evident receipts. However, someone could still point a real camera at another screen or printed image, or combine mock GPS with a VPN. Capture is built for high-trust everyday checks—not courtroom or forensic proof.',
  },
];

export const USE_CASE_SUMMARY_NAMES = [
  'Buying second-hand items',
  'Selling an item remotely',
  'Renting a home or workspace',
  'Property and construction updates',
  'Vehicle checks',
  'Delivery and received goods',
  'Repairs and maintenance',
  'Field teams and site visits',
  'Shops and branch operations',
  'Stock and inventory',
  'Meters and physical readings',
  'Local issues and public work',
  'Events and venues',
  'Family and personal coordination',
];

const metadataByPath: Record<string, PageMetadata> = {
  '/': {
    title: 'Capture by Neubofy — Request Verified Live Photos by Link',
    description:
      'Request a fresh live-camera photo with a simple link—not a gallery upload. Encrypted locally into a .capture file with Android attestation and signed receipts. Zero server photo storage. Free and open source.',
  },
  '/requests': {
    title: 'My Requests — Capture by Neubofy',
    description:
      'Manage saved photo request links and local confirmation IDs stored privately inside this browser. No Capture account required.',
  },
  '/capture': {
    title: 'Submit a Live Photo — Capture by Neubofy',
    description:
      'Open a Capture request on a supported Android phone using official Google Chrome 130+. Complete live camera, GPS and device-attestation checks, then save the encrypted .capture file.',
  },
  '/unlock': {
    title: 'Unlock and Verify a .capture File — Capture by Neubofy',
    description:
      'Open a CAPTURE3 .capture file in the browser holding its matching private request key. Verify the signed receipt and SHA-256 hash offline, then decrypt the photo locally.',
  },
  '/settings': {
    title: 'Local Key Backup and Settings — Capture by Neubofy',
    description:
      'Export, restore or clear photo request keys stored locally in this browser. Backups are JSON files containing private keys—keep them safe.',
  },
  '/use-cases': {
    title: '14 Live Photo Request Use Cases — Capture by Neubofy',
    description:
      'Practical real-world uses for requesting a fresh, verifiable photo by link: second-hand buying, rentals, property checks, deliveries, vehicles, repairs, stock and field teams.',
  },
  '/about': {
    title: 'How Capture Works — Live Camera, Attestation & Honest Limits',
    description:
      'Plain-English guide to how Capture creates request keys, checks Android hardware attestation, encrypts photos locally into .capture files, verifies signed receipts and what a website cannot guarantee.',
  },
  '/contact': {
    title: 'Contact Capture by Neubofy — Pawan Washudev',
    description:
      'Contact Neubofy and developer Pawan Washudev about Capture, product support, security reports, feedback, partnerships or scheduling a call.',
  },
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

const breadcrumbLabelByPath: Record<string, string> = {
  '/': 'Home',
  '/requests': 'My Requests',
  '/capture': 'Submit Live Photo',
  '/unlock': 'Unlock & Verify',
  '/settings': 'Settings & Key Backup',
  '/use-cases': 'Use Cases',
  '/about': 'How It Works',
  '/contact': 'Contact',
};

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
  const route = normalizedSeoPath(pathname);
  const metadata = getPageMetadata(route);
  const canonical = getCanonicalUrl(route);

  const webPage: Record<string, unknown> = {
    '@type': route === '/contact' ? 'ContactPage' : route === '/use-cases' ? 'CollectionPage' : 'WebPage',
    '@id': canonical + '#webpage',
    url: canonical,
    name: metadata.title,
    description: metadata.description,
    inLanguage: 'en-IN',
    isPartOf: { '@id': SITE_URL + '/#website' },
    about: { '@id': SITE_URL + '/#software' },
    publisher: { '@id': 'https://neubofy.in/#organization' },
    speakable: {
      '@type': 'SpeakableSpecification',
      cssSelector: ['h1', '.hero-description', '.info-page-heading p'],
    },
  };

  if (route === '/about') {
    webPage.citation = [
      'https://developer.android.com/privacy-and-security/security-key-attestation',
      'https://source.android.com/docs/security/features/verifiedboot/verified-boot',
      'https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia',
    ];
  }

  const graph: Array<Record<string, unknown>> = [webPage];

  if (route !== '/') {
    graph.push({
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: SITE_URL + '/' },
        { '@type': 'ListItem', position: 2, name: breadcrumbLabelByPath[route] ?? metadata.title, item: canonical },
      ],
    });
  }

  if (route === '/') {
    graph.push({
      '@type': 'HowTo',
      '@id': SITE_URL + '/#how-to',
      name: 'How to request a verified live photo with Capture',
      description: 'Request, capture and locally verify a fresh live-camera photo in three steps with no app install or account.',
      totalTime: 'PT2M',
      step: HOME_HOW_TO_STEPS.map((step, index) => ({
        '@type': 'HowToStep',
        position: index + 1,
        name: step.name,
        text: step.text,
      })),
    });

    graph.push({
      '@type': 'FAQPage',
      '@id': SITE_URL + '/#faq',
      mainEntity: HOME_FAQS.map((item) => ({
        '@type': 'Question',
        name: item.question,
        acceptedAnswer: {
          '@type': 'Answer',
          text: item.answer,
        },
      })),
    });
  }

  if (route === '/use-cases') {
    graph.push({
      '@type': 'ItemList',
      '@id': SITE_URL + '/use-cases/#list',
      name: 'Real-world uses for Capture live photo requests',
      numberOfItems: USE_CASE_SUMMARY_NAMES.length,
      itemListElement: USE_CASE_SUMMARY_NAMES.map((name, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        name,
      })),
    });
  }

  return { '@context': 'https://schema.org', '@graph': graph };
}
