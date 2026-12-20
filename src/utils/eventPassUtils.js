export const SAVED_EVENT_PASS_KEY = 'codx_saved_event_pass_v2';
const LEGACY_EVENT_PASS_KEY = 'codx_saved_event_pass_v1';

/**
 * Normalizes Student ID (uppercase, strip spaces, dashes, and extra symbols)
 * so duplicates like "2026-0001" and "2026 0001" and "20260001" always collapse to "20260001".
 */
export function normalizeStudentId(rawId) {
  return String(rawId == null ? '' : rawId)
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 32);
}

/**
 * Strips pipe characters (|), newlines, and collapses whitespace with a hard max length
 * so user input can never corrupt the CODX| QR delimiter.
 */
export function sanitizeQrField(val, maxLen = 80) {
  return String(val == null ? '' : val)
    .replace(/\|+/g, ' ')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function sanitizeFirestoreId(rawId) {
  const norm = normalizeStudentId(rawId);
  if (norm && !/^__.*__$/.test(norm)) {
    return norm.slice(0, 80);
  }
  const cleaned = String(rawId || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 80);
  if (!cleaned || /^__.*__$/.test(cleaned)) {
    return 'ID' + Date.now();
  }
  return cleaned;
}

/**
 * Builds a compact, self-contained pipe-separated QR payload:
 * CODX|{studentId}|{name}|{course}|{section} (plus optional |{role} if non-default)
 */
export function buildEventPassPayload({ studentId, name, course, section, role }) {
  const cleanId = normalizeStudentId(studentId);
  const cleanName = sanitizeQrField(name, 80);
  const cleanCourse = sanitizeQrField(course, 24).toUpperCase();
  const cleanSection = sanitizeQrField(section, 20).toUpperCase();
  const cleanRole = sanitizeQrField(role, 32);

  const parts = ['CODX', cleanId, cleanName, cleanCourse, cleanSection];
  if (cleanRole && cleanRole !== 'Attendee / Non-Member') {
    parts.push(cleanRole);
  }
  return parts.join('|');
}

/**
 * Parses and validates a CODX Event Pass QR string locally without any Firestore lookup.
 */
export function parseEventPassQr(rawText) {
  const raw = String(rawText || '').trim();
  if (!raw || !raw.startsWith('CODX|')) {
    return { valid: false, error: 'Invalid QR code. Must begin with CODX|...' };
  }

  const parts = raw.split('|').map((p) => p.trim());
  if (parts.length < 5 || parts[0] !== 'CODX') {
    return { valid: false, error: 'Invalid QR format. Must contain CODX|ID|Name|Course|Section.' };
  }

  const studentId = normalizeStudentId(parts[1]);
  const name = sanitizeQrField(parts[2], 80);
  const course = sanitizeQrField(parts[3], 24).toUpperCase();
  const section = sanitizeQrField(parts[4], 20).toUpperCase();
  const role = sanitizeQrField(parts[5] || 'Attendee / Non-Member', 32) || 'Attendee / Non-Member';

  if (studentId.length < 3 || name.length < 2 || course.length < 2 || !section) {
    return { valid: false, error: 'QR pass is missing required attendee details.' };
  }

  return {
    valid: true,
    raw,
    docId: sanitizeFirestoreId(studentId),
    studentId,
    name,
    course,
    section,
    role,
  };
}

export function saveLocalEventPass(passData) {
  try {
    const clean = {
      name: sanitizeQrField(passData?.name, 80),
      studentId: normalizeStudentId(passData?.studentId),
      course: sanitizeQrField(passData?.course, 24).toUpperCase(),
      section: sanitizeQrField(passData?.section, 20).toUpperCase(),
      role: sanitizeQrField(passData?.role || 'Attendee / Non-Member', 32) || 'Attendee / Non-Member',
    };
    localStorage.setItem(SAVED_EVENT_PASS_KEY, JSON.stringify(clean));
    localStorage.removeItem(LEGACY_EVENT_PASS_KEY);
    return clean;
  } catch {
    return passData;
  }
}

export function loadLocalEventPass() {
  try {
    const raw = localStorage.getItem(SAVED_EVENT_PASS_KEY) || localStorage.getItem(LEGACY_EVENT_PASS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    const normalized = {
      name: sanitizeQrField(parsed.name, 80),
      studentId: normalizeStudentId(parsed.studentId),
      course: sanitizeQrField(parsed.course, 24).toUpperCase(),
      section: sanitizeQrField(parsed.section, 20).toUpperCase(),
      role: sanitizeQrField(parsed.role || 'Attendee / Non-Member', 32) || 'Attendee / Non-Member',
    };
    if (!normalized.name || !normalized.studentId) return null;
    return normalized;
  } catch {
    return null;
  }
}

export function exportCheckInsToCsv(checkIns, eventTitle = 'event') {
  const esc = (val) => {
    const s = String(val == null ? '' : val);
    const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
    return `"${safe.replace(/"/g, '""')}"`;
  };
  const headers = ['Student ID', 'Full Name', 'Course', 'Section', 'Affiliation', 'Source', 'Scanned By', 'Checked In At'];
  const rows = (checkIns || []).map((row) => [
    esc(row.studentId),
    esc(row.name || 'Walk-in'),
    esc(row.course),
    esc(row.section),
    esc(row.role || 'Attendee'),
    esc(row.source || 'qr'),
    esc(row.scannedBy || 'CODXADMIN'),
    esc(row.checkedInAt || row.scannedAt || row.clientCheckedInAt || row.clientScannedAt || ''),
  ].join(','));

  const csv = [headers.map(esc).join(','), ...rows].join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const safeName = sanitizeFirestoreId(eventTitle || 'codx-attendance').toLowerCase();
  a.href = url;
  a.download = `${safeName}-attendance.csv`;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 150);
}
