import QRCode from 'qrcode';
import {
  buildEventPassPayload,
  loadLocalEventPass,
  normalizeStudentId,
  sanitizeQrField,
  saveLocalEventPass,
} from '../utils/eventPassUtils';

const DEFAULT_EVENT_TITLE = 'CODX Official Event Pass';

function getSafeEventTitle() {
  try {
    const params = new URLSearchParams(window.location.search);
    const raw = params.get('event');
    if (!raw) return DEFAULT_EVENT_TITLE;
    const cleaned = String(raw)
      .replace(/[\r\n\t]+/g, ' ')
      .replace(/\s{2,}/g, ' ')
      .trim()
      .slice(0, 140);
    return cleaned || DEFAULT_EVENT_TITLE;
  } catch {
    return DEFAULT_EVENT_TITLE;
  }
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawWrappedText(ctx, text, x, y, maxWidth, lineHeight, maxLines = 2) {
  const words = String(text || '').split(/\s+/);
  let line = '';
  let linesDrawn = 0;

  for (let i = 0; i < words.length; i++) {
    const testLine = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(testLine).width > maxWidth && line) {
      ctx.fillText(line, x, y + linesDrawn * lineHeight);
      linesDrawn += 1;
      line = words[i];
      if (linesDrawn >= maxLines) break;
    } else {
      line = testLine;
    }
  }
  if (linesDrawn < maxLines && line) {
    ctx.fillText(line, x, y + linesDrawn * lineHeight);
    linesDrawn += 1;
  }
  return linesDrawn;
}

async function renderStandalonePassCanvas(canvas, attendee, eventTitle) {
  const width = 640;
  const height = 880;
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const qrString = buildEventPassPayload(attendee);
  const sans = 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  const mono = 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';

  // Flat matte obsidian-plum backdrop
  ctx.fillStyle = '#090510';
  ctx.fillRect(0, 0, width, height);

  // Main ticket card with single quiet hairline border
  const cardX = 28;
  const cardY = 28;
  const cardW = width - 56;
  const cardH = height - 56;
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 20);
  ctx.fillStyle = '#110b1c';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
  ctx.stroke();

  // Top header row (left wordmark, right quiet label)
  const padX = 64;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#f3f1f7';
  ctx.font = `700 15px ${sans}`;
  ctx.fillText('CODX', padX, 76);

  ctx.fillStyle = '#d9b85b';
  ctx.beginPath();
  ctx.arc(padX + 52, 71, 3, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#a8a0b8';
  ctx.font = `500 14px ${sans}`;
  ctx.fillText('FEU Diliman', padX + 64, 76);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#766e88';
  ctx.font = `500 13px ${sans}`;
  ctx.fillText('Event Pass', width - padX, 76);

  // Header hairline divider
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.07)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(padX, 98);
  ctx.lineTo(width - padX, 98);
  ctx.stroke();

  // Event title (clean left-aligned sans-serif)
  ctx.textAlign = 'left';
  ctx.fillStyle = '#f3f1f7';
  ctx.font = `600 28px ${sans}`;
  const titleLines = drawWrappedText(ctx, eventTitle, padX, 138, width - padX * 2, 34, 2);

  ctx.fillStyle = '#766e88';
  ctx.font = `500 14px ${sans}`;
  ctx.fillText('FEU Diliman Campus', padX, titleLines > 1 ? 200 : 170);

  // Crisp pure white QR plate (fast scanning, zero colored outline)
  const qrSize = 284;
  const qrOffscreen = document.createElement('canvas');
  await QRCode.toCanvas(qrOffscreen, qrString, {
    width: qrSize,
    margin: 1,
    errorCorrectionLevel: 'M',
    color: { dark: '#090510', light: '#FFFFFF' },
  });

  const qrPlateSize = 316;
  const qrPlateX = (width - qrPlateSize) / 2;
  const qrPlateY = 224;
  drawRoundedRect(ctx, qrPlateX, qrPlateY, qrPlateSize, qrPlateSize, 16);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();

  ctx.drawImage(qrOffscreen, qrPlateX + 16, qrPlateY + 16, qrSize, qrSize);

  // Subtle ticket perforation divider with edge notches
  const perfY = 576;
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.lineWidth = 1.2;
  ctx.setLineDash([6, 6]);
  ctx.beginPath();
  ctx.moveTo(cardX + 20, perfY);
  ctx.lineTo(cardX + cardW - 20, perfY);
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = '#090510';
  ctx.beginPath();
  ctx.arc(cardX, perfY, 12, -Math.PI / 2, Math.PI / 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cardX + cardW, perfY, 12, Math.PI / 2, (Math.PI * 3) / 2);
  ctx.fill();

  // Attendee info section (clean left-aligned architectural grid)
  const roleLabel = attendee.role || 'Attendee / Non-Member';
  ctx.fillStyle = '#d9b85b';
  ctx.beginPath();
  ctx.arc(padX + 4, 616, 3.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.textAlign = 'left';
  ctx.fillStyle = '#a8a0b8';
  ctx.font = `500 13px ${sans}`;
  ctx.fillText(roleLabel, padX + 15, 621);

  ctx.fillStyle = '#f3f1f7';
  ctx.font = `600 26px ${sans}`;
  drawWrappedText(ctx, attendee.name, padX, 659, width - padX * 2, 30, 1);

  ctx.fillStyle = '#d9b85b';
  ctx.font = `600 21px ${mono}`;
  ctx.fillText(attendee.studentId, padX, 694);

  // Subtle horizontal rule before metadata columns
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.07)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(padX, 718);
  ctx.lineTo(width - padX, 718);
  ctx.stroke();

  const colRightX = width / 2 + 24;
  ctx.fillStyle = '#766e88';
  ctx.font = `500 12px ${sans}`;
  ctx.fillText('Course', padX, 745);
  ctx.fillText('Section', colRightX, 745);

  ctx.fillStyle = '#f3f1f7';
  ctx.font = `600 18px ${mono}`;
  ctx.fillText(attendee.course, padX, 773);
  ctx.fillText(attendee.section, colRightX, 773);

  // Quiet bottom caption with generous breathing room inside card
  ctx.fillStyle = '#766e88';
  ctx.font = `500 12px ${sans}`;
  ctx.textAlign = 'center';
  ctx.fillText('Present this pass at check-in', width / 2, 818);

  return canvas.toDataURL('image/png');
}

// ---------------------------------------------------------------------------
// Standalone UI Controller
// ---------------------------------------------------------------------------
const eventTitle = getSafeEventTitle();
const titleEl = document.getElementById('pass-event-title');
if (titleEl) titleEl.textContent = eventTitle;

const offlineNote = document.getElementById('pass-offline-note');
const syncOffline = () => {
  if (offlineNote) {
    offlineNote.hidden = typeof navigator !== 'undefined' ? navigator.onLine : true;
  }
};
syncOffline();
window.addEventListener('online', syncOffline);
window.addEventListener('offline', syncOffline);

const formEl = document.getElementById('pass-form');
const errorEl = document.getElementById('pass-error');
const nameInput = document.getElementById('ep-name');
const idInput = document.getElementById('ep-id');
const idNormHint = document.getElementById('ep-id-norm');
const courseInput = document.getElementById('ep-course');
const sectionInput = document.getElementById('ep-section');
const roleSelect = document.getElementById('ep-role');
const submitBtn = document.getElementById('ep-submit');

const previewWrap = document.getElementById('pass-preview');
const canvasEl = document.getElementById('ep-canvas');
const downloadBtn = document.getElementById('ep-download');
const editBtn = document.getElementById('ep-edit');
const copyBtn = document.getElementById('ep-copy');

let savedPass = loadLocalEventPass();
let renderedPngUrl = '';
let isBusy = false;

function fillFormFromSaved(data) {
  if (!data) return;
  if (nameInput) nameInput.value = data.name || '';
  if (idInput) idInput.value = data.studentId || '';
  if (courseInput) courseInput.value = data.course || '';
  if (sectionInput) sectionInput.value = data.section || '';
  if (roleSelect && data.role) roleSelect.value = data.role;
}

if (idInput && idNormHint) {
  idInput.addEventListener('input', () => {
    const raw = idInput.value || '';
    const norm = normalizeStudentId(raw);
    if (raw.trim() && norm !== raw.trim()) {
      idNormHint.hidden = false;
      idNormHint.textContent = '';
      const prefix = document.createTextNode('Normalized ID: ');
      const strong = document.createElement('strong');
      strong.textContent = norm || '(empty)';
      idNormHint.appendChild(prefix);
      idNormHint.appendChild(strong);
    } else {
      idNormHint.hidden = true;
    }
  });
}

async function showPreview(passObj) {
  if (!previewWrap || !formEl || !canvasEl) return;
  formEl.hidden = true;
  previewWrap.hidden = false;
  renderedPngUrl = await renderStandalonePassCanvas(canvasEl, passObj, eventTitle);
}

function showForm() {
  if (!previewWrap || !formEl) return;
  previewWrap.hidden = true;
  formEl.hidden = false;
  fillFormFromSaved(savedPass);
}

if (savedPass) {
  showPreview(savedPass).catch(() => showForm());
} else {
  showForm();
}

if (formEl) {
  formEl.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (isBusy) return;

    const cleanId = normalizeStudentId(idInput?.value);
    const cleanName = sanitizeQrField(nameInput?.value, 80);
    const cleanCourse = sanitizeQrField(courseInput?.value, 24).toUpperCase();
    const cleanSection = sanitizeQrField(sectionInput?.value, 20).toUpperCase();
    const cleanRole =
      sanitizeQrField(roleSelect?.value || 'Attendee / Non-Member', 32) ||
      'Attendee / Non-Member';

    if (cleanId.length < 3 || cleanName.length < 2 || cleanCourse.length < 2 || !cleanSection) {
      if (errorEl) {
        errorEl.textContent =
          'Please enter valid details (Student ID needs at least 3 letters/numbers; pipes "|" are stripped).';
        errorEl.hidden = false;
      }
      return;
    }

    if (errorEl) errorEl.hidden = true;
    isBusy = true;
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = 'Generating pass...';
    }

    try {
      savedPass = saveLocalEventPass({
        name: cleanName,
        studentId: cleanId,
        course: cleanCourse,
        section: cleanSection,
        role: cleanRole,
      });
      await showPreview(savedPass);
    } catch {
      if (errorEl) {
        errorEl.textContent = 'Could not generate QR pass. Please verify your inputs and try again.';
        errorEl.hidden = false;
      }
    } finally {
      isBusy = false;
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Generate pass';
      }
    }
  });
}

if (downloadBtn) {
  downloadBtn.addEventListener('click', () => {
    if (!renderedPngUrl || !savedPass) return;
    const a = document.createElement('a');
    a.href = renderedPngUrl;
    a.download = `CODX-Event-Pass-${savedPass.studentId}.png`;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => document.body.removeChild(a), 100);
  });
}

if (editBtn) {
  editBtn.addEventListener('click', () => {
    showForm();
  });
}

if (copyBtn) {
  copyBtn.addEventListener('click', () => {
    if (!savedPass || !navigator.clipboard) return;
    navigator.clipboard
      .writeText(buildEventPassPayload(savedPass))
      .then(() => {
        copyBtn.textContent = 'Copied!';
        setTimeout(() => {
          copyBtn.textContent = 'Copy QR text';
        }, 2000);
      })
      .catch(() => {});
  });
}
