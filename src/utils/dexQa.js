// Shared schema, defaults, and strict sanitization for Dex Q&A.
// Zero React/Firebase/DOM imports so it stays tiny across public and admin bundles.

export const DEX_QA_CACHE_KEY = 'codx_dex_qa_cache_v1';

export const DEX_QA_LIMITS = {
  maxItems: 20,
  maxGreeting: 160,
  maxQuestion: 120,
  maxAnswer: 500,
  maxActionLabel: 40,
  maxUrl: 300
};

export const DEX_SECTION_OPTIONS = [
  { id: 'hero', label: 'Home (#hero)' },
  { id: 'events', label: 'Events (#events)' },
  { id: 'about', label: 'About (#about)' },
  { id: 'tracks', label: 'Programs (#tracks)' },
  { id: 'pfp-forge', label: 'PFP Frame (#pfp-forge)' },
  { id: 'council', label: 'Members (#council)' },
  { id: 'contact', label: 'Join (#contact)' }
];

export const ALLOWED_SECTION_IDS = new Set(DEX_SECTION_OPTIONS.map((s) => s.id));

export const ALLOWED_INTERNAL_ROUTES = new Set(['/pass', '/lite', '/lite/index.html']);

export const DEFAULT_DEX_GREETING = "Hey! Tap a question below and I'll point you right to it.";

export const DEFAULT_DEX_QA_ITEMS = [
  {
    id: 'pfp',
    question: 'Where is the PFP generator?',
    answer:
      'Upload a photo in the PFP Frame section, pick any published frame, copy the optional caption if included, and download your codx-pfp.png.',
    actionType: 'scroll',
    actionLabel: 'Go to PFP Frame',
    actionTarget: 'pfp-forge',
    enabled: true
  },
  {
    id: 'join',
    question: 'How do I join CODX?',
    answer:
      'Both General Membership and Officership use our official Google Forms in the Join section below.',
    actionType: 'scroll',
    actionLabel: 'Go to Join',
    actionTarget: 'contact',
    enabled: true
  },
  {
    id: 'pass',
    question: 'How do I get an Event Pass QR?',
    answer:
      'Open the standalone Event Pass page, enter your Name, Student ID, Course, and Section, then download or screenshot your QR pass for check-in.',
    actionType: 'route',
    actionLabel: 'Open /pass',
    actionTarget: '/pass',
    enabled: true
  },
  {
    id: 'events',
    question: 'Where are events & posts?',
    answer:
      'Browse campus highlights in the Events section or catch the latest announcements on our official Facebook page (@FEUD.CODX).',
    actionType: 'scroll',
    actionLabel: 'Go to Events',
    actionTarget: 'events',
    enabled: true
  },
  {
    id: 'programs',
    question: 'What programs are in CCS?',
    answer:
      'FEU Diliman CCS offers BSCS-SE (Software Engineering) and BSIT specializations: Cybersecurity (BSIT-CS), Animation & Game Dev (BSIT-AGD), and Web & Mobile Applications (BSIT-WMA).',
    actionType: 'scroll',
    actionLabel: 'View Programs',
    actionTarget: 'tracks',
    enabled: true
  },
  {
    id: 'members',
    question: 'Who are the officers & committees?',
    answer:
      'Check out the Executive Board, Directors, and Committee Officers in the Members section.',
    actionType: 'scroll',
    actionLabel: 'View Members',
    actionTarget: 'council',
    enabled: true
  },
  {
    id: 'lite',
    question: 'Site lagging on my phone?',
    answer:
      'Switch to the lightweight Lite Mode with zero 3D overhead. It still has events, PFP frames, members, and join links.',
    actionType: 'route',
    actionLabel: 'Open Lite Mode',
    actionTarget: '/lite/index.html',
    enabled: true
  },
  {
    id: 'contact',
    question: 'How do I contact CODX?',
    answer:
      'Email us at codx@feudiliman.edu.ph or message our official Facebook page at facebook.com/FEUD.CODX.',
    actionType: 'url',
    actionLabel: 'Open Facebook Page',
    actionTarget: 'https://www.facebook.com/FEUD.CODX',
    enabled: true
  },
  {
    id: 'game',
    question: 'Any minigame?',
    answer: 'Launching Asteroids right here. Use arrow keys or the touch buttons below the screen.',
    actionType: 'asteroids',
    actionLabel: 'Play Asteroids',
    actionTarget: '',
    enabled: true
  }
];

function stripControlChars(str) {
  let out = '';
  for (const ch of String(str || '')) {
    const code = ch.charCodeAt(0);
    if (code >= 32 && code !== 127) {
      out += ch;
    } else if (ch === '\n' || ch === '\t') {
      out += ' ';
    }
  }
  return out;
}

export function sanitizePlainText(str, maxLen) {
  return stripControlChars(str).replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

export function sanitizeActionType(type) {
  const valid = new Set(['none', 'scroll', 'route', 'asteroids', 'url']);
  const normalized = String(type || 'none').trim().toLowerCase();
  return valid.has(normalized) ? normalized : 'none';
}

export function sanitizeSafeUrl(raw) {
  const trimmed = stripControlChars(raw).trim().slice(0, DEX_QA_LIMITS.maxUrl);
  if (!trimmed) return '';

  // Explicitly block javascript:, data:, vbscript:, file:, etc.
  if (/^mailto:[^\s<>"]+$/i.test(trimmed)) {
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') {
      return parsed.href;
    }
  } catch {
    return '';
  }
  return '';
}

export function sanitizeDexActionTarget(actionType, rawTarget) {
  const type = sanitizeActionType(actionType);
  const val = String(rawTarget || '').trim();

  if (type === 'scroll') {
    const cleanId = val.replace(/^#/, '');
    return ALLOWED_SECTION_IDS.has(cleanId) ? cleanId : '';
  }
  if (type === 'route') {
    if (val === '/lite') return '/lite/index.html';
    return ALLOWED_INTERNAL_ROUTES.has(val) ? val : '';
  }
  if (type === 'url') {
    return sanitizeSafeUrl(val);
  }
  return '';
}

export function defaultActionLabelFor(actionType, actionTarget) {
  if (actionType === 'scroll') {
    const match = DEX_SECTION_OPTIONS.find((s) => s.id === actionTarget);
    if (match) return `Go to ${match.label.split(' (')[0]}`;
    return 'Jump to section';
  }
  if (actionType === 'route') {
    return actionTarget === '/pass' ? 'Open /pass' : 'Open Lite Mode';
  }
  if (actionType === 'asteroids') {
    return 'Play Asteroids';
  }
  if (actionType === 'url') {
    return /^mailto:/i.test(actionTarget || '') ? 'Send email' : 'Open link';
  }
  return '';
}

export function sanitizeDexQaItem(rawItem, index = 0) {
  if (!rawItem || typeof rawItem !== 'object') return null;
  const question = sanitizePlainText(rawItem.question, DEX_QA_LIMITS.maxQuestion);
  const answer = sanitizePlainText(rawItem.answer, DEX_QA_LIMITS.maxAnswer);
  if (!question || !answer) return null;

  let actionType = sanitizeActionType(rawItem.actionType);
  let actionTarget = sanitizeDexActionTarget(actionType, rawItem.actionTarget);

  // Demote invalid action targets safely to 'none' so public links can never be unsafe
  if ((actionType === 'scroll' || actionType === 'route' || actionType === 'url') && !actionTarget) {
    actionType = 'none';
    actionTarget = '';
  }

  const rawLabel = sanitizePlainText(rawItem.actionLabel, DEX_QA_LIMITS.maxActionLabel);
  const actionLabel =
    actionType === 'none' ? '' : (rawLabel || defaultActionLabelFor(actionType, actionTarget));

  const cleanIdBase = String(rawItem.id || `qa-${Date.now()}-${index}`)
    .replace(/[^A-Za-z0-9_-]/g, '')
    .slice(0, 48);

  return {
    id: cleanIdBase || `qa-${index}`,
    question,
    answer,
    actionType,
    actionLabel,
    actionTarget,
    enabled: rawItem.enabled !== false
  };
}

export function normalizeDexQaDoc(rawDoc) {
  if (!rawDoc || typeof rawDoc !== 'object') {
    return {
      greeting: DEFAULT_DEX_GREETING,
      items: DEFAULT_DEX_QA_ITEMS.map((item) => ({ ...item })),
      exists: false
    };
  }

  const greeting =
    sanitizePlainText(rawDoc.greeting, DEX_QA_LIMITS.maxGreeting) || DEFAULT_DEX_GREETING;

  const rawList = Array.isArray(rawDoc.items) ? rawDoc.items : [];
  const seenIds = new Set();
  const items = [];

  for (let i = 0; i < rawList.length && items.length < DEX_QA_LIMITS.maxItems; i += 1) {
    const clean = sanitizeDexQaItem(rawList[i], i);
    if (!clean) continue;
    let uniqueId = clean.id;
    let suffix = 1;
    while (seenIds.has(uniqueId)) {
      uniqueId = `${clean.id}-${suffix}`;
      suffix += 1;
    }
    seenIds.add(uniqueId);
    items.push({ ...clean, id: uniqueId });
  }

  return {
    greeting,
    items,
    exists: true
  };
}
