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
  const height = 860;
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const qrString = buildEventPassPayload(attendee);

  ctx.fillStyle = '#0a0414';
  ctx.fillRect(0, 0, width, height);

  const topGlow = ctx.createRadialGradient(width / 2, 120, 20, width / 2, 120, 340);
  topGlow.addColorStop(0, 'rgba(109, 40, 217, 0.35)');
  topGlow.addColorStop(1, 'rgba(10, 4, 20, 0)');
  ctx.fillStyle = topGlow;
  ctx.fillRect(0, 0, width, 440);

  drawRoundedRect(ctx, 20, 20, width - 40, height - 40, 28);
  ctx.fillStyle = '#110722';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#FFD700';
  ctx.stroke();

  drawRoundedRect(ctx, 32, 32, width - 64, height - 64, 20);
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(139, 92, 246, 0.45)';
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#FFD700';
  ctx.font = 'bold 14px ui-monospace, Menlo, Consolas, monospace';
  ctx.fillText('CODX FEU DILIMAN  •  OFFICIAL EVENT PASS', width / 2, 74);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 26px system-ui, -apple-system, sans-serif';
  const titleLines = drawWrappedText(ctx, eventTitle, width / 2, 120, width - 100, 34, 2);

  ctx.fillStyle = '#C4B5FD';
  ctx.font = '600 13px ui-monospace, Menlo, Consolas, monospace';
  ctx.fillText('FEU DILIMAN CAMPUS', width / 2, titleLines > 1 ? 182 : 156);

  const qrOffscreen = document.createElement('canvas');
  await QRCode.toCanvas(qrOffscreen, qrString, {
    width: 310,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: { dark: '#0a0414', light: '#FFFFFF' },
  });

  const qrBoxSize = 336;
  const qrBoxX = (width - qrBoxSize) / 2;
  const qrBoxY = 208;
  drawRoundedRect(ctx, qrBoxX, qrBoxY, qrBoxSize, qrBoxSize, 20);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#FFD700';
  ctx.stroke();

  ctx.drawImage(qrOffscreen, (width - 310) / 2, qrBoxY + 13, 310, 310);

  const infoX = 56;
  const infoY = 572;
  const infoW = width - 112;
  const infoH = 210;
  drawRoundedRect(ctx, infoX, infoY, infoW, infoH, 18);
  ctx.fillStyle = '#070310';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(255, 215, 0, 0.35)';
  ctx.stroke();

  const roleLabel = (attendee.role || 'Attendee / Non-Member').toUpperCase();
  ctx.fillStyle = '#6D28D9';
  drawRoundedRect(ctx, width / 2 - 120, infoY - 14, 240, 28, 14);
  ctx.fill();
  ctx.strokeStyle = '#FFD700';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#FFD700';
  ctx.font = 'bold 11px ui-monospace, Menlo, Consolas, monospace';
  ctx.fillText(roleLabel, width / 2, infoY + 4);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 24px system-ui, -apple-system, sans-serif';
  drawWrappedText(ctx, attendee.name, width / 2, infoY + 52, infoW - 36, 28, 1);

  ctx.fillStyle = '#FFD700';
  ctx.font = 'bold 22px ui-monospace, Menlo, Consolas, monospace';
  ctx.fillText(attendee.studentId, width / 2, infoY + 94);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(infoX + 28, infoY + 116);
  ctx.lineTo(infoX + infoW - 28, infoY + 116);
  ctx.stroke();

  ctx.fillStyle = '#A1A1AA';
  ctx.font = '600 11px ui-monospace, Menlo, Consolas, monospace';
  ctx.fillText('COURSE / PROGRAM', width * 0.31, infoY + 146);
  ctx.fillText('SECTION', width * 0.69, infoY + 146);

  ctx.fillStyle = '#F8FAFC';
  ctx.font = 'bold 19px ui-monospace, Menlo, Consolas, monospace';
  ctx.fillText(attendee.course, width * 0.31, infoY + 178);
  ctx.fillText(attendee.section, width * 0.69, infoY + 178);

  ctx.fillStyle = '#94A3B8';
  ctx.font = '500 12px ui-monospace, Menlo, Consolas, monospace';
  ctx.fillText('PRESENT THIS QR CODE AT THE REGISTRATION TABLE', width / 2, height - 42);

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
      submitBtn.textContent = 'GENERATING PASS...';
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
        submitBtn.textContent = 'GENERATE MY QR PASS';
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
