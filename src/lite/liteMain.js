import { firebaseData } from '../services/firebaseService';
import { cyberAudio } from '../utils/audioSynth';

// Live state mirrors synchronized directly with firebaseData
let articlesState = [];
let framesState = [];
let teamState = [];
let tracksState = [];
let applicationsState = [];

// Toast helper
const toastEl = document.getElementById('lite-toast');
let toastTimer = null;
function showToast(msg) {
  if (!toastEl) return;
  toastEl.textContent = msg;
  toastEl.hidden = false;
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.hidden = true;
  }, 3200);
}

// warn when a change could not be saved to the shared database
window.addEventListener('codx:sync-error', (e) => {
  showToast((e.detail && e.detail.message) || 'Could not sync to the database.');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    if (toastEl) toastEl.hidden = true;
  }, 6000);
});

function escapeHtml(val) {
  return String(val == null ? '' : val)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// ---------------------------------------------------------------------------
// 1. Auto-Switch Device Performance Banner & Christmas Music Toggle
// ---------------------------------------------------------------------------
const autoBanner = document.getElementById('lite-auto-banner');
const autoDismiss = document.getElementById('lite-auto-dismiss');
try {
  const params = new URLSearchParams(window.location.search);
  if (autoBanner && params.get('auto')) {
    autoBanner.hidden = false;
  }
  if (autoDismiss && autoBanner) {
    autoDismiss.addEventListener('click', () => {
      autoBanner.hidden = true;
    });
  }
} catch {
  // ignore URL parsing errors
}

const audioToggleBtn = document.getElementById('lite-audio-toggle');
if (audioToggleBtn) {
  audioToggleBtn.addEventListener('click', () => {
    const active = cyberAudio.toggleSound();
    audioToggleBtn.textContent = active ? 'Xmas On' : 'Xmas Music';
    audioToggleBtn.classList.toggle('is-active', active);
  });
}

// ---------------------------------------------------------------------------
// 2. Official CCS Degree Programs (#tracks) + Live Articles & Events (#events)
// ---------------------------------------------------------------------------
const tracksClusterEl = document.getElementById('lite-tracks-cluster');
const DEGREE_PROGRAMS = [
  {
    badge: 'SOFTWARE ENGINEERING • BSCS',
    title: 'BS in Computer Science (BSCS)',
    desc: 'Algorithmic foundations, large-scale software design, application development, and mobile programming.',
    img: '/lite/src/assets/comsci.jpg',
  },
  {
    badge: 'NEW SPECIALIZATION • BSIT',
    title: 'BS in Information Technology (BSIT) - Cybersecurity Track',
    desc: 'Managing threat vulnerabilities, network security, and organization infrastructure defense.',
    img: '/lite/src/assets/cybersecurity.jpg',
  },
  {
    badge: 'CREATIVE TECH • BSIT',
    title: 'BS in Information Technology (BSIT) - Animation & Game Dev Track',
    desc: 'Covers 3D animation environments, interactive mechanics, and game design practices.',
    img: '/lite/src/assets/agd.jpg',
  },
  {
    badge: 'ENTERPRISE TRACK • BSIT',
    title: 'BS in Information Technology (BSIT) - Web & Mobile Applications Track',
    desc: 'Commercial tech deployment, software integration, and real-world system implementations.',
    img: '/lite/src/assets/wma.jpg',
  },
];

function renderDegreePrograms() {
  if (!tracksClusterEl) return;
  tracksClusterEl.innerHTML = DEGREE_PROGRAMS.map(
    (prog) => `
      <div class="box2-box">
        <div>
          <span style="color: gold; font-family: 'JetBrains Mono', monospace; font-size: 11px; font-weight: 700;">${escapeHtml(prog.badge)}</span>
          <h3 class="box-header-small" style="margin-top: 6px;">${escapeHtml(prog.title)}</h3>
          <p class="box-text">${escapeHtml(prog.desc)}</p>
        </div>
        <div class="degree-img-container">
          <img src="${escapeHtml(prog.img)}" alt="${escapeHtml(prog.title)}" loading="lazy" decoding="async">
        </div>
      </div>
    `
  ).join('');
}
renderDegreePrograms();

// Lite-optimized Articles & Events feed (#events)
const eventsGridEl = document.getElementById('lite-events-grid');
const eventsFiltersEl = document.getElementById('lite-events-filters');
const eventsSearchEl = document.getElementById('lite-events-search');
const readerBackdrop = document.getElementById('lite-reader-backdrop');
const readerMeta = document.getElementById('lite-reader-meta');
const readerHeading = document.getElementById('lite-reader-heading');
const readerBody = document.getElementById('lite-reader-body');
const readerCloseBtn = document.getElementById('lite-reader-close-btn');

let eventsCategory = 'ALL';
let eventsQuery = '';

function mapLiteLinkUrl(url) {
  if (!url) return '';
  if (url === '#pfp-forge') return '#pfp';
  if (url === '#council') return '#leadership';
  if (url === '#contact') return '#apply';
  return url;
}

function openLiteArticleReader(art) {
  if (!readerBackdrop || !readerBody || !art) return;
  cyberAudio.playClick();
  if (readerMeta) {
    const parts = [art.category || 'ANNOUNCEMENT', art.date || '', art.author || 'CODX FEU Diliman'].filter(Boolean);
    readerMeta.textContent = parts.join(' • ');
  }
  if (readerHeading) {
    readerHeading.textContent = art.title || 'CODX Dispatch';
  }

  const tags = Array.isArray(art.tags) ? art.tags : [];
  const mappedLink = mapLiteLinkUrl(art.linkUrl || '');
  const isAnchor = mappedLink.startsWith('#');

  readerBody.innerHTML = `
    ${art.location ? `<div class="lite-event-location">VENUE: ${escapeHtml(art.location)}</div>` : ''}
    ${art.imageUrl ? `<img src="${escapeHtml(art.imageUrl)}" alt="${escapeHtml(art.title || '')}" class="lite-article-reader-img" loading="lazy">` : ''}
    <div class="lite-article-reader-content">${escapeHtml(art.content || art.excerpt || '')}</div>
    ${
      tags.length > 0
        ? `<div class="lite-event-tags" style="margin-bottom: 16px;">${tags
            .map((t) => `<span class="lite-event-tag">#${escapeHtml(String(t).replace(/^#/, ''))}</span>`)
            .join('')}</div>`
        : ''
    }
    <div style="display: flex; flex-wrap: wrap; gap: 8px; padding-top: 12px; border-top: 1px solid rgba(255,255,255,0.1);">
      ${
        art.facebookUrl
          ? `<a href="${escapeHtml(art.facebookUrl)}" target="_blank" rel="noopener noreferrer" class="lite-admin-btn">VIEW ON FACEBOOK ↗</a>`
          : ''
      }
      ${
        mappedLink
          ? `<a href="${escapeHtml(mappedLink)}" ${isAnchor ? 'data-lite-reader-anchor="1"' : 'target="_blank" rel="noopener noreferrer"'} class="lite-admin-btn lite-admin-btn-secondary">${escapeHtml(art.linkLabel || 'OPEN LINK')}</a>`
          : ''
      }
    </div>
  `;

  const anchorBtn = readerBody.querySelector('a[data-lite-reader-anchor="1"]');
  if (anchorBtn) {
    anchorBtn.addEventListener('click', () => {
      closeLiteArticleReader();
    });
  }

  readerBackdrop.hidden = false;
}

function closeLiteArticleReader() {
  if (readerBackdrop) readerBackdrop.hidden = true;
}

if (readerCloseBtn) readerCloseBtn.addEventListener('click', closeLiteArticleReader);
if (readerBackdrop) {
  readerBackdrop.addEventListener('click', (e) => {
    if (e.target === readerBackdrop) closeLiteArticleReader();
  });
}

function renderArticlesSection() {
  if (!eventsGridEl) return;

  const baseOrder = ['Announcement', 'Event', 'Facebook Post', 'Article', 'Workshop', 'Hackathon'];
  const present = new Set(articlesState.map((a) => String(a.category || '').trim()).filter(Boolean));
  const cats = ['ALL', ...baseOrder.filter((c) => present.has(c))];
  present.forEach((c) => {
    if (!cats.includes(c)) cats.push(c);
  });
  if (!cats.some((c) => c.toLowerCase() === eventsCategory.toLowerCase())) {
    eventsCategory = 'ALL';
  }

  if (eventsFiltersEl) {
    eventsFiltersEl.innerHTML = cats
      .map((cat) => {
        const count =
          cat === 'ALL'
            ? articlesState.length
            : articlesState.filter((a) => String(a.category || '').toLowerCase() === cat.toLowerCase()).length;
        const active = eventsCategory.toLowerCase() === cat.toLowerCase();
        return `<button type="button" data-ev-cat="${escapeHtml(cat)}" class="lite-filter-pill${active ? ' is-active' : ''}">${escapeHtml(cat)} (${count})</button>`;
      })
      .join('');

    eventsFiltersEl.querySelectorAll('button[data-ev-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        cyberAudio.playClick();
        eventsCategory = btn.getAttribute('data-ev-cat') || 'ALL';
        renderArticlesSection();
      });
    });
  }

  const q = eventsQuery.trim().toLowerCase();
  const filtered = articlesState.filter((art) => {
    if (eventsCategory !== 'ALL' && String(art.category || '').toLowerCase() !== eventsCategory.toLowerCase()) {
      return false;
    }
    if (!q) return true;
    return (
      String(art.title || '').toLowerCase().includes(q) ||
      String(art.category || '').toLowerCase().includes(q) ||
      String(art.badge || '').toLowerCase().includes(q) ||
      String(art.date || '').toLowerCase().includes(q) ||
      String(art.location || '').toLowerCase().includes(q) ||
      String(art.excerpt || '').toLowerCase().includes(q) ||
      String(art.content || '').toLowerCase().includes(q) ||
      (Array.isArray(art.tags) && art.tags.some((t) => String(t).toLowerCase().includes(q)))
    );
  });

  if (filtered.length === 0) {
    eventsGridEl.innerHTML = `<p class="page-text" style="grid-column: 1 / -1;">No matching articles or events found.</p>`;
    return;
  }

  eventsGridEl.innerHTML = filtered
    .map((art) => {
      const title = escapeHtml(art.title || 'CODX Dispatch');
      const cat = escapeHtml(art.category || 'Announcement');
      const date = escapeHtml(art.date || '');
      const excerpt = escapeHtml(art.excerpt || art.content || '');
      const tags = Array.isArray(art.tags) ? art.tags.slice(0, 4) : [];
      const mappedLink = mapLiteLinkUrl(art.linkUrl || '');
      const isAnchor = mappedLink.startsWith('#');

      const thumbHtml = art.imageUrl
        ? `<div class="lite-event-thumb"><img src="${escapeHtml(art.imageUrl)}" alt="${title}" loading="lazy" decoding="async"></div>`
        : `<div class="lite-event-thumb"><span style="color: gold; font-family: 'JetBrains Mono', monospace; font-size: 12px; font-weight: 700;">${escapeHtml(art.badge || '@FEUD.CODX')}</span></div>`;

      return `
        <article class="lite-event-card">
          <div>
            ${thumbHtml}
            <div class="lite-event-body">
              <div class="lite-event-meta-top">
                <span class="lite-event-cat">${cat}</span>
                ${date ? `<span class="lite-event-date">${date}</span>` : ''}
              </div>
              <h3 class="lite-event-title" data-read-art="${escapeHtml(art.id)}">${title}</h3>
              ${art.location ? `<div class="lite-event-location">${escapeHtml(art.location)}</div>` : ''}
              <p class="lite-event-excerpt">${excerpt}</p>
              ${
                tags.length > 0
                  ? `<div class="lite-event-tags">${tags
                      .map((t) => `<span class="lite-event-tag">#${escapeHtml(String(t).replace(/^#/, ''))}</span>`)
                      .join('')}</div>`
                  : ''
              }
            </div>
          </div>
          <div class="lite-event-actions">
            <button type="button" class="lite-event-btn" data-read-art="${escapeHtml(art.id)}">Read Post</button>
            ${
              art.facebookUrl
                ? `<a href="${escapeHtml(art.facebookUrl)}" target="_blank" rel="noopener noreferrer" class="lite-event-btn lite-event-btn-fb">FB ↗</a>`
                : ''
            }
            ${
              mappedLink
                ? `<a href="${escapeHtml(mappedLink)}" ${isAnchor ? '' : 'target="_blank" rel="noopener noreferrer"'} class="lite-event-btn">${escapeHtml(art.linkLabel || 'Open')}</a>`
                : ''
            }
          </div>
        </article>
      `;
    })
    .join('');

  eventsGridEl.querySelectorAll('[data-read-art]').forEach((el) => {
    el.addEventListener('click', () => {
      const id = el.getAttribute('data-read-art');
      const found = articlesState.find((x) => x.id === id);
      if (found) openLiteArticleReader(found);
    });
  });
}

if (eventsSearchEl) {
  eventsSearchEl.addEventListener('input', (e) => {
    eventsQuery = e.target.value || '';
    renderArticlesSection();
  });
}

// ---------------------------------------------------------------------------
// 3. Live-Synced PFP Frame Generator Foundation (#pfp)
// ---------------------------------------------------------------------------
const canvas = document.getElementById('pfp-lite-canvas');
const ctx = canvas ? canvas.getContext('2d') : null;
const fileInput = document.getElementById('pfp-lite-file-input');
const uploadBtn = document.getElementById('pfp-lite-upload-btn');
const downloadBtn = document.getElementById('pfp-lite-download-btn');
const zoomBar = document.getElementById('pfp-lite-zoom-bar');
const zoomSlider = document.getElementById('pfp-lite-zoom-slider');
const zoomValEl = document.getElementById('pfp-lite-zoom-val');
const resetBtn = document.getElementById('pfp-lite-reset-btn');
const hintEl = document.getElementById('pfp-lite-hint');
const framesListEl = document.getElementById('pfp-lite-frames-list');
const framesCountEl = document.getElementById('pfp-lite-frames-count');
const pfpStatusEl = document.getElementById('pfp-lite-status');

let selectedFrame = null;
let userImage = null;
let currentObjectUrl = null;
let overlayImage = null;
let overlayToken = 0;
let zoom = 1;
let pan = { x: 0, y: 0 };
let isDragging = false;
let lastPointer = { x: 0, y: 0 };
let rafPending = false;

function setPfpStatus(msg) {
  if (pfpStatusEl) pfpStatusEl.textContent = msg;
}

function schedulePfpRender() {
  if (rafPending || !canvas || !ctx) return;
  rafPending = true;
  requestAnimationFrame(() => {
    rafPending = false;
    renderPfpCanvas();
  });
}

function loadSelectedFrameOverlay() {
  overlayToken += 1;
  const token = overlayToken;
  const src = selectedFrame && (selectedFrame.overlayUrl || selectedFrame.customPng);
  if (!src) {
    overlayImage = null;
    schedulePfpRender();
    return;
  }
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    if (token !== overlayToken) return;
    overlayImage = img;
    schedulePfpRender();
  };
  img.onerror = () => {
    if (token !== overlayToken) return;
    overlayImage = null;
    schedulePfpRender();
  };
  img.src = src;
}

function renderPfpCanvas() {
  if (!canvas || !ctx) return;
  const size = canvas.width;
  const center = size / 2;
  const radius = size * 0.4;

  ctx.clearRect(0, 0, size, size);

  ctx.save();
  ctx.beginPath();
  ctx.arc(center, center, radius, 0, Math.PI * 2);
  ctx.closePath();
  ctx.clip();

  ctx.fillStyle = '#050508';
  ctx.fillRect(0, 0, size, size);

  if (userImage) {
    const imgAspect = userImage.width / Math.max(userImage.height, 1);
    let baseW;
    let baseH;
    if (imgAspect > 1) {
      baseH = radius * 2.15;
      baseW = baseH * imgAspect;
    } else {
      baseW = radius * 2.15;
      baseH = baseW / imgAspect;
    }
    const drawW = baseW * zoom;
    const drawH = baseH * zoom;
    const drawX = center - drawW / 2 + pan.x;
    const drawY = center - drawH / 2 + pan.y;
    ctx.drawImage(userImage, drawX, drawY, drawW, drawH);
  } else {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#FFD700';
    ctx.font = 'bold 14px JetBrains Mono, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('[UPLOAD PHOTO]', center, center - 8);

    ctx.fillStyle = '#A1A1AA';
    ctx.font = '12px Outfit, sans-serif';
    ctx.fillText('Click here or button below to choose photo', center, center + 16);
  }
  ctx.restore();

  if (selectedFrame) {
    ctx.save();
    const accent = selectedFrame.accentColor || '#FFD700';
    const styleType = selectedFrame.styleType || 'neon-apex';

    if (overlayImage) {
      ctx.drawImage(overlayImage, 0, 0, size, size);
    } else if (styleType === 'neon-apex') {
      ctx.beginPath();
      ctx.arc(center, center, radius + 8, 0, Math.PI * 2);
      ctx.strokeStyle = '#FFD700';
      ctx.lineWidth = 4;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(center, center, radius + 2, 0, Math.PI * 2);
      ctx.strokeStyle = '#6D28D9';
      ctx.lineWidth = 2;
      ctx.stroke();

      const bOff = radius + 24;
      const bLen = 14;
      const corners = [
        { x: center - bOff, y: center - bOff, dx: 1, dy: 1 },
        { x: center + bOff, y: center - bOff, dx: -1, dy: 1 },
        { x: center - bOff, y: center + bOff, dx: 1, dy: -1 },
        { x: center + bOff, y: center + bOff, dx: -1, dy: -1 },
      ];
      corners.forEach((c) => {
        ctx.beginPath();
        ctx.strokeStyle = '#FFD700';
        ctx.lineWidth = 2;
        ctx.moveTo(c.x, c.y + c.dy * bLen);
        ctx.lineTo(c.x, c.y);
        ctx.lineTo(c.x + c.dx * bLen, c.y);
        ctx.stroke();
      });
    } else if (styleType === 'feu-gold') {
      ctx.beginPath();
      ctx.arc(center, center, radius + 10, 0, Math.PI * 2);
      ctx.strokeStyle = '#FFD700';
      ctx.lineWidth = 4;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(center, center, radius + 4, 0, Math.PI * 2);
      ctx.strokeStyle = '#10b981';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = '#FFD700';
      ctx.font = 'bold 11px Space Grotesk, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('FEU DILIMAN // TAMARAW TECH', center, center - radius - 18);
    } else if (styleType === 'dextron-visor') {
      ctx.beginPath();
      ctx.arc(center, center, radius + 8, 0, Math.PI * 2);
      ctx.strokeStyle = '#6D28D9';
      ctx.lineWidth = 4;
      ctx.stroke();

      ctx.fillStyle = '#FFD700';
      ctx.beginPath();
      ctx.arc(center - radius - 8, center, 5, 0, Math.PI * 2);
      ctx.arc(center + radius + 8, center, 5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 10px JetBrains Mono, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('CODX DEXTRON EDITION', center, center - radius - 16);
    } else if (styleType === 'hack-vanguard') {
      ctx.beginPath();
      ctx.arc(center, center, radius + 8, 0, Math.PI * 2);
      ctx.strokeStyle = '#ec4899';
      ctx.lineWidth = 4;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(center, center, radius + 2, 0, Math.PI * 2);
      ctx.strokeStyle = '#FFD700';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = '#ec4899';
      ctx.font = 'bold 10px JetBrains Mono, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('HACKDILIMAN 2026 // VANGUARD', center, center - radius - 16);
    } else if (styleType === 'aurora-minimal') {
      ctx.beginPath();
      ctx.arc(center, center, radius + 7, 0, Math.PI * 2);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 3;
      ctx.stroke();

      ctx.fillStyle = '#38bdf8';
      ctx.font = 'bold 10px JetBrains Mono, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('CODX GENERAL ASSEMBLY', center, center - radius - 16);
    } else {
      ctx.beginPath();
      ctx.arc(center, center, radius + 8, 0, Math.PI * 2);
      ctx.strokeStyle = accent;
      ctx.lineWidth = 3.5;
      ctx.stroke();
    }
    ctx.restore();
  }
}

function renderFramesList() {
  if (!framesListEl) return;
  framesListEl.innerHTML = '';
  if (framesCountEl) {
    framesCountEl.textContent = `${framesState.length} AVAILABLE`;
  }

  framesState.forEach((frame) => {
    const isSelected = selectedFrame && selectedFrame.id === frame.id;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `pfp-lite-frame-item${isSelected ? ' is-selected' : ''}`;
    btn.setAttribute('role', 'radio');
    btn.setAttribute('aria-checked', isSelected ? 'true' : 'false');
    btn.innerHTML = `
      <div>
        <div class="pfp-lite-frame-name-row">
          <span class="pfp-lite-frame-name">${escapeHtml(frame.title || 'CODX Frame')}</span>
          <span class="pfp-lite-frame-dot" style="background-color: ${escapeHtml(frame.accentColor || '#FFD700')};"></span>
        </div>
        <div class="pfp-lite-frame-meta">
          ${escapeHtml(frame.event || 'CODX Event')} • <span class="pfp-lite-frame-badge">${escapeHtml(frame.badge || 'OFFICIAL')}</span>
        </div>
      </div>
      <div class="pfp-lite-frame-check">✓</div>
    `;

    btn.addEventListener('click', () => {
      cyberAudio.playClick();
      selectedFrame = frame;
      renderFramesList();
      loadSelectedFrameOverlay();
    });

    framesListEl.appendChild(btn);
  });
}

function updateZoomUI() {
  if (zoomValEl) zoomValEl.textContent = `${zoom.toFixed(2)}x`;
  if (zoomSlider) zoomSlider.value = String(zoom);
}

if (canvas && fileInput && uploadBtn && downloadBtn) {
  uploadBtn.addEventListener('click', () => {
    cyberAudio.playClick();
    fileInput.click();
  });

  canvas.addEventListener('click', () => {
    if (!userImage) fileInput.click();
  });

  fileInput.addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    cyberAudio.playClick();

    const nextUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      if (currentObjectUrl) URL.revokeObjectURL(currentObjectUrl);
      currentObjectUrl = nextUrl;
      userImage = img;
      zoom = 1;
      pan = { x: 0, y: 0 };

      canvas.classList.add('has-image');
      canvas.title = 'Drag to reposition • Scroll to zoom';
      if (zoomBar) zoomBar.hidden = false;
      if (hintEl) hintEl.hidden = false;
      updateZoomUI();
      setPfpStatus('Photo framed! Drag to reposition or pick a frame.');
      schedulePfpRender();
    };
    img.src = nextUrl;
    e.target.value = '';
  });

  canvas.addEventListener('pointerdown', (e) => {
    if (!userImage) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    isDragging = true;
    canvas.classList.add('is-dragging');
    lastPointer = { x: e.clientX, y: e.clientY };
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {}
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!isDragging || !userImage) return;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    pan.x += (e.clientX - lastPointer.x) * (canvas.width / rect.width);
    pan.y += (e.clientY - lastPointer.y) * (canvas.height / rect.height);
    lastPointer = { x: e.clientX, y: e.clientY };
    schedulePfpRender();
  });

  const stopDrag = (e) => {
    if (!isDragging) return;
    isDragging = false;
    canvas.classList.remove('is-dragging');
    try {
      if (e && canvas.hasPointerCapture(e.pointerId)) {
        canvas.releasePointerCapture(e.pointerId);
      }
    } catch {}
  };

  canvas.addEventListener('pointerup', stopDrag);
  canvas.addEventListener('pointercancel', stopDrag);

  canvas.addEventListener(
    'wheel',
    (e) => {
      if (!userImage) return;
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.08 : -0.08;
      zoom = parseFloat(Math.min(3.0, Math.max(0.5, zoom + delta)).toFixed(2));
      updateZoomUI();
      schedulePfpRender();
    },
    { passive: false }
  );

  if (zoomSlider) {
    zoomSlider.addEventListener('input', (e) => {
      zoom = parseFloat(e.target.value) || 1;
      updateZoomUI();
      schedulePfpRender();
    });
  }

  if (resetBtn) {
    resetBtn.addEventListener('click', () => {
      cyberAudio.playClick();
      zoom = 1;
      pan = { x: 0, y: 0 };
      updateZoomUI();
      setPfpStatus('Position and zoom reset.');
      schedulePfpRender();
    });
  }

  downloadBtn.addEventListener('click', () => {
    renderPfpCanvas();
    const dataUrl = canvas.toDataURL('image/png');
    const link = document.createElement('a');
    link.style.display = 'none';
    link.href = dataUrl;
    link.setAttribute('download', 'codx-pfp.png');
    document.body.appendChild(link);
    link.click();
    setTimeout(() => document.body.removeChild(link), 100);
    cyberAudio.playChime(783.99, 0.4);
    setPfpStatus('Downloaded codx-pfp.png!');
    showToast('Avatar downloaded as codx-pfp.png!');
  });
}

// ---------------------------------------------------------------------------
// 4. Live-Synced Officer Directory (#leadership)
// ---------------------------------------------------------------------------
const execClusterEl = document.getElementById('lite-exec-cluster');
const commClusterEl = document.getElementById('lite-comm-cluster');
const dirFiltersEl = document.getElementById('lite-dir-filters');
const dirSearchEl = document.getElementById('lite-dir-search');

let dirFilter = 'ALL';
let dirQuery = '';

function classifyOfficer(member) {
  if (member.category) return member.category;
  const badge = String(member.badge || '').toUpperCase();
  const role = String(member.role || '').toUpperCase();
  if (
    badge === 'PRESIDENT' ||
    badge === 'EXEC BOARD' ||
    badge === 'GROUP CREATOR' ||
    badge === 'ADMIN' ||
    role.includes('PRESIDENT') ||
    role === 'SECRETARY'
  ) {
    return 'EXEC';
  }
  if (badge === 'DIRECTOR' || role.startsWith('DIRECTOR')) {
    return 'DIRECTOR';
  }
  return 'COMMITTEE';
}

function getOfficerBorderClass(member) {
  const cat = classifyOfficer(member);
  if (cat === 'EXEC') return 'officer-executive';
  const hay = `${member.badge || ''} ${member.division || ''} ${member.role || ''}`.toUpperCase();
  if (hay.includes('DMC') || hay.includes('DOCUMENTATION')) return 'officer-dmc';
  if (hay.includes('CMD') || hay.includes('CREATIVES')) return 'officer-cmd';
  if (hay.includes('CCL') || hay.includes('CODES')) return 'officer-ccl';
  if (hay.includes('LOGI')) return 'officer-logi';
  if (hay.includes('SMC') || hay.includes('SOCIAL')) return 'officer-smc';
  if (hay.includes('PREA') || hay.includes('PUBLIC')) return 'officer-prea';
  if (hay.includes('SPC') || hay.includes('SECRETARIAT')) return 'officer-spc';
  if (hay.includes('HRC') || hay.includes('HUMAN')) return 'officer-hrc';
  return '';
}

function renderOfficerCard(m) {
  const cls = getOfficerBorderClass(m);
  const avatarHtml = m.avatar
    ? `<img src="${escapeHtml(m.avatar)}" alt="${escapeHtml(m.name)}" class="officer-avatar-thumb">`
    : '';
  const courseLine = m.courseYear || m.division || '';
  const links = [];
  if (m.facebook) links.push(`<a href="${escapeHtml(m.facebook)}" target="_blank" rel="noopener noreferrer">FB</a>`);
  if (m.github) links.push(`<a href="${escapeHtml(m.github)}" target="_blank" rel="noopener noreferrer">GitHub</a>`);
  if (m.linkedin) links.push(`<a href="${escapeHtml(m.linkedin)}" target="_blank" rel="noopener noreferrer">LinkedIn</a>`);
  if (m.website) links.push(`<a href="${escapeHtml(m.website)}" target="_blank" rel="noopener noreferrer">Web</a>`);

  return `
    <div class="officer-box ${cls}">
      <div class="officer-avatar-row">
        ${avatarHtml}
        <h3 class="box-header-small" style="margin: 0;">${escapeHtml(m.name)}</h3>
      </div>
      <p class="box-text-small" style="margin: 4px 0 0 0;">${escapeHtml(m.role)}</p>
      ${courseLine ? `<p class="officer-course-tag">${escapeHtml(courseLine)}</p>` : ''}
      ${links.length > 0 ? `<div class="officer-links-row">${links.join('')}</div>` : ''}
    </div>
  `;
}

function renderDirectorySection() {
  if (!execClusterEl || !commClusterEl) return;

  const execCount = teamState.filter((m) => classifyOfficer(m) === 'EXEC').length;
  const dirCount = teamState.filter((m) => classifyOfficer(m) === 'DIRECTOR').length;
  const commCount = teamState.filter((m) => classifyOfficer(m) === 'COMMITTEE').length;

  if (dirFiltersEl) {
    const pills = [
      { id: 'ALL', label: `ALL OFFICERS (${teamState.length})` },
      { id: 'EXEC', label: `EXECUTIVE BOARD (${execCount})` },
      { id: 'DIRECTOR', label: `DIRECTORS (${dirCount})` },
      { id: 'COMMITTEE', label: `COMMITTEES (${commCount})` },
    ];
    dirFiltersEl.innerHTML = pills
      .map(
        (p) =>
          `<button type="button" data-filter="${p.id}" class="lite-filter-pill${dirFilter === p.id ? ' is-active' : ''}">${p.label}</button>`
      )
      .join('');
    dirFiltersEl.querySelectorAll('button[data-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        cyberAudio.playClick();
        dirFilter = btn.getAttribute('data-filter') || 'ALL';
        renderDirectorySection();
      });
    });
  }

  const q = dirQuery.trim().toLowerCase();
  const filtered = teamState.filter((m) => {
    const cat = classifyOfficer(m);
    if (dirFilter !== 'ALL' && cat !== dirFilter) return false;
    if (!q) return true;
    return (
      String(m.name || '').toLowerCase().includes(q) ||
      String(m.role || '').toLowerCase().includes(q) ||
      String(m.division || '').toLowerCase().includes(q) ||
      String(m.badge || '').toLowerCase().includes(q) ||
      String(m.courseYear || '').toLowerCase().includes(q)
    );
  });

  const execItems = filtered.filter((m) => classifyOfficer(m) === 'EXEC');
  const otherItems = filtered.filter((m) => classifyOfficer(m) !== 'EXEC');

  execClusterEl.innerHTML = execItems.map(renderOfficerCard).join('');
  commClusterEl.innerHTML = otherItems.map(renderOfficerCard).join('');

  if (filtered.length === 0) {
    commClusterEl.innerHTML = `<p class="page-text" style="width: 100%;">No officers found matching "${escapeHtml(dirQuery)}".</p>`;
  }
}

if (dirSearchEl) {
  dirSearchEl.addEventListener('input', (e) => {
    dirQuery = e.target.value || '';
    renderDirectorySection();
  });
}

// ---------------------------------------------------------------------------
// 5. Live-Synced Student Membership Application (#apply)
// ---------------------------------------------------------------------------
const appTrackSelect = document.getElementById('lite-app-track');
const applyForm = document.getElementById('lite-apply-form');
const applyFormWrap = document.getElementById('lite-apply-form-wrap');
const passWrap = document.getElementById('lite-pass-wrap');
const applySubmitBtn = document.getElementById('lite-apply-submit');

function renderTrackOptions() {
  if (!appTrackSelect) return;
  const prevValue = appTrackSelect.value;
  const options =
    tracksState.length > 0
      ? tracksState.map((t) => t.name)
      : [
          'Committee of Codes and Languages (CCL)',
          'Creatives on Media and Designs (CMD)',
          'Documentation and Media Coverage (DMC)',
          'Social Media Committee (SMC)',
          'Public Relations and External Affairs (PREA)',
          'Secretariat and Programs Committee (SPC)',
          'Logitech (Logistics & Technical)',
          'Human Resources Committee (HRC)',
          'General Membership',
        ];

  appTrackSelect.innerHTML = options
    .map((name) => `<option value="${escapeHtml(name)}">${escapeHtml(name)}</option>`)
    .join('');

  if (prevValue && options.includes(prevValue)) {
    appTrackSelect.value = prevValue;
  }
}

if (applyForm) {
  applyForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    cyberAudio.playClick();

    const fullName = (document.getElementById('lite-app-name').value || '').trim();
    const email = (document.getElementById('lite-app-email').value || '').trim();
    const nickname = (document.getElementById('lite-app-nickname').value || '').trim();
    const year = document.getElementById('lite-app-year').value;
    const track = appTrackSelect ? appTrackSelect.value : 'General Membership';
    const interest = (document.getElementById('lite-app-interest').value || '').trim();
    const emailPermission = document.getElementById('lite-app-consent').checked;

    if (!fullName || !email || !nickname || !emailPermission) return;

    if (applySubmitBtn) {
      applySubmitBtn.disabled = true;
      applySubmitBtn.textContent = 'SUBMITTING APPLICATION...';
    }

    const passId = 'CODX-' + Math.floor(100000 + Math.random() * 900000);
    const issuedDate = new Date().toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });

    try {
      await firebaseData.submitApplication({
        fullName,
        email,
        nickname,
        discord: nickname,
        year,
        track,
        interest,
        emailPermission,
        sentToEmail: 'codx@feudiliman.edu.ph',
        status: 'pending',
      });
    } catch {
      // local fallback handled inside firebaseData
    }

    const subject = encodeURIComponent(
      `[CODX Membership Application] - ${fullName} (${track})`
    );
    const body = encodeURIComponent(
      `Dear CODX Council,\n\nI am submitting my student membership application to CODX FEU Diliman.\n\nApplicant Information:\n----------------------\nFull Name: ${fullName}\nNickname: ${nickname}\nEmail: ${email}\nYear Level: ${year}\nPreferred Track: ${track}\n\nStatement of Interest / Goals:\n${interest || 'N/A'}\n\nAccess Pass ID: ${passId}\nApplication Date: ${issuedDate}\n\nI consent and grant permission for my application details to be processed by CODX.`
    );
    const mailtoUrl = `mailto:codx@feudiliman.edu.ph?subject=${subject}&body=${body}`;

    cyberAudio.playChime(659.25, 0.35);
    showToast('Application submitted! Digital Access Pass issued.');

    if (applyFormWrap && passWrap) {
      applyFormWrap.hidden = true;
      passWrap.hidden = false;
      passWrap.innerHTML = `
        <div style="font-size: 11px; color: #34d399; font-weight: 700;">CODX DIGITAL ACCESS PASS • ACTIVE</div>
        <div class="lite-pass-code">${escapeHtml(passId)}</div>
        <div class="lite-pass-grid">
          <div><span style="color:#a1a1aa;">APPLICANT:</span><br><strong>${escapeHtml(fullName)}</strong></div>
          <div><span style="color:#a1a1aa;">NICKNAME:</span><br><strong>${escapeHtml(nickname)}</strong></div>
          <div><span style="color:#a1a1aa;">COMMITTEE / TRACK:</span><br><strong style="color:gold;">${escapeHtml(track)}</strong></div>
          <div><span style="color:#a1a1aa;">EMAIL:</span><br><strong>${escapeHtml(email)}</strong></div>
          <div><span style="color:#a1a1aa;">DATE ISSUED:</span><br><strong>${escapeHtml(issuedDate)}</strong></div>
          <div><span style="color:#a1a1aa;">DESTINATION:</span><br><strong style="color:#34d399;">codx@feudiliman.edu.ph</strong></div>
        </div>
        <div class="lite-pass-actions">
          <button type="button" id="lite-copy-pass-btn">COPY PASS ID</button>
          <a href="${escapeHtml(mailtoUrl)}">OPEN EMAIL CLIENT</a>
          <button type="button" id="lite-new-app-btn" style="border-color: rgba(255,255,255,0.25); color: #fff; background: rgba(255,255,255,0.06);">NEW APPLICATION</button>
        </div>
      `;

      const copyBtn = document.getElementById('lite-copy-pass-btn');
      if (copyBtn) {
        copyBtn.addEventListener('click', () => {
          if (navigator.clipboard) {
            navigator.clipboard.writeText(passId).catch(() => {});
          }
          copyBtn.textContent = 'COPIED!';
          showToast('Pass ID copied to clipboard.');
        });
      }

      const newAppBtn = document.getElementById('lite-new-app-btn');
      if (newAppBtn) {
        newAppBtn.addEventListener('click', () => {
          applyForm.reset();
          renderTrackOptions();
          passWrap.hidden = true;
          applyFormWrap.hidden = false;
        });
      }
    }

    if (applySubmitBtn) {
      applySubmitBtn.disabled = false;
      applySubmitBtn.textContent = 'SUBMIT APPLICATION';
    }
  });
}

// ---------------------------------------------------------------------------
// 6. Full Correlated CODX Admin Dashboard Modal (CODXADMIN / CODXthebest)
// ---------------------------------------------------------------------------
const adminBackdrop = document.getElementById('lite-admin-backdrop');
const adminBody = document.getElementById('lite-admin-body');
const adminSub = document.getElementById('lite-admin-sub');
const adminLogoutBtn = document.getElementById('lite-admin-logout-btn');
const adminCloseBtn = document.getElementById('lite-admin-close-btn');
const navAdminBtn = document.getElementById('lite-nav-admin-btn');
const footerAdminBtn = document.getElementById('lite-footer-admin-btn');

let isAdminOpen = false;
let adminSession = firebaseData.getAdminSession();
let adminTab = 'team'; // 'team' | 'applications' | 'frames' | 'tracks' | 'articles'
let adminLoginError = '';
let appFilter = 'all';
let appSearch = '';

let editingOfficer = null;
let pendingOfficerAvatar = '';
let editingTrack = null;
let editingArticle = null;
let pendingArticleImage = '';
let pendingFrameOverlay = '';

function openAdminModal() {
  cyberAudio.playClick();
  adminSession = firebaseData.getAdminSession();
  isAdminOpen = true;
  if (adminBackdrop) adminBackdrop.hidden = false;
  renderAdminModal();
}

function closeAdminModal() {
  cyberAudio.playClick();
  isAdminOpen = false;
  if (adminBackdrop) adminBackdrop.hidden = true;
}

if (navAdminBtn) navAdminBtn.addEventListener('click', openAdminModal);
if (footerAdminBtn) footerAdminBtn.addEventListener('click', openAdminModal);
if (adminCloseBtn) adminCloseBtn.addEventListener('click', closeAdminModal);

if (adminBackdrop) {
  adminBackdrop.addEventListener('click', (e) => {
    if (e.target === adminBackdrop) closeAdminModal();
  });
}

window.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === 'A' || e.key === 'a')) {
    e.preventDefault();
    if (isAdminOpen) closeAdminModal();
    else openAdminModal();
  } else if (e.key === 'Escape') {
    if (readerBackdrop && !readerBackdrop.hidden) closeLiteArticleReader();
    else if (isAdminOpen) closeAdminModal();
  }
});

if (adminLogoutBtn) {
  adminLogoutBtn.addEventListener('click', () => {
    cyberAudio.playClick();
    firebaseData.logoutAdmin();
    adminSession = null;
    showToast('Signed out of Admin Dashboard.');
    renderAdminModal();
  });
}

function renderAdminModal() {
  if (!isAdminOpen || !adminBody) return;

  if (adminSub) {
    adminSub.textContent = adminSession
      ? `Signed in as: ${adminSession.username || adminSession.email}`
      : 'Officer Authentication Required';
  }
  if (adminLogoutBtn) {
    adminLogoutBtn.hidden = !adminSession;
  }

  if (!adminSession) {
    adminBody.innerHTML = `
      <form id="lite-admin-login-form" class="lite-admin-login-box">
        <h4 style="margin: 0 0 4px 0; font-family: 'Space Grotesk', sans-serif; font-size: 19px; text-align: center;">CODX OFFICER PORTAL</h4>
        <p style="margin: 0 0 8px 0; font-size: 12px; color: #a1a1aa; text-align: center; font-family: 'JetBrains Mono', monospace;">
          Sign in with your administrator credentials to manage officers, applications, committees, frames, and programs.
        </p>
        ${adminLoginError ? `<div class="lite-admin-error">${escapeHtml(adminLoginError)}</div>` : ''}
        <div>
          <label class="sign-text" for="lite-admin-user" style="font-size: 12px;">ADMIN USERNAME</label>
          <input id="lite-admin-user" type="text" class="lite-admin-input" autocomplete="username" placeholder="Enter admin username" required />
        </div>
        <div>
          <label class="sign-text" for="lite-admin-pass" style="font-size: 12px;">PASSWORD</label>
          <input id="lite-admin-pass" type="password" class="lite-admin-input" autocomplete="current-password" placeholder="Enter password" required />
        </div>
        <button type="submit" class="lite-admin-btn" style="padding: 11px; margin-top: 4px;">SIGN IN</button>
      </form>
    `;

    const loginForm = document.getElementById('lite-admin-login-form');
    if (loginForm) {
      loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        cyberAudio.playClick();
        const userVal = document.getElementById('lite-admin-user').value;
        const passVal = document.getElementById('lite-admin-pass').value;
        const res = await firebaseData.loginAdmin(userVal, passVal);
        if (res.success) {
          adminSession = res.user;
          adminLoginError = '';
          cyberAudio.playChime(659.25, 0.3);
          showToast('Signed in to CODX Admin Dashboard.');
          renderAdminModal();
        } else {
          adminLoginError = res.error || 'Invalid admin username or password.';
          renderAdminModal();
        }
      });
    }
    return;
  }

  const pendingCount = applicationsState.filter((a) => (a.status || 'pending') === 'pending').length;

  const tabsHtml = `
    <div class="lite-admin-tabs">
      <div class="lite-admin-tab-group">
        <button type="button" data-tab="team" class="lite-admin-tab${adminTab === 'team' ? ' is-active' : ''}">Officers Roster (${teamState.length})</button>
        <button type="button" data-tab="applications" class="lite-admin-tab${adminTab === 'applications' ? ' is-active' : ''}">Applications (${applicationsState.length})${pendingCount > 0 ? ` [${pendingCount} NEW]` : ''}</button>
        <button type="button" data-tab="frames" class="lite-admin-tab${adminTab === 'frames' ? ' is-active' : ''}">Event Frames (${framesState.length})</button>
        <button type="button" data-tab="tracks" class="lite-admin-tab${adminTab === 'tracks' ? ' is-active' : ''}">Committees (${tracksState.length})</button>
        <button type="button" data-tab="articles" class="lite-admin-tab${adminTab === 'articles' ? ' is-active' : ''}">Articles &amp; Events (${articlesState.length})</button>
      </div>
      <button type="button" id="lite-admin-reset-btn" class="lite-admin-btn lite-admin-btn-danger">Reset Factory Data</button>
    </div>
  `;

  let tabContent = '';

  if (adminTab === 'team') {
    const m = editingOfficer || {
      name: '',
      role: '',
      division: 'Executive Board',
      badge: 'EXEC BOARD',
      courseYear: '',
      bio: '',
      facebook: '',
      github: '',
      linkedin: '',
      website: '',
      avatar: '',
    };
    tabContent = `
      <div class="lite-admin-grid">
        <div class="lite-admin-card">
          <h4 style="margin: 0 0 10px 0; font-family: 'JetBrains Mono', monospace; font-size: 12px; color: gold;">
            ${editingOfficer ? 'EDIT OFFICER PROFILE' : 'ADD OFFICER TO DIRECTORY'}
          </h4>
          <form id="lite-officer-form" style="display: flex; flex-direction: column; gap: 9px;">
            <input type="file" id="lite-officer-file" accept="image/*" class="lite-admin-input" />
            <input type="text" id="lite-officer-avatar" class="lite-admin-input" placeholder="Or avatar image URL" value="${escapeHtml(pendingOfficerAvatar || m.avatar || '')}" />
            <input type="text" id="lite-officer-name" class="lite-admin-input" placeholder="Full Name *" value="${escapeHtml(m.name)}" required />
            <input type="text" id="lite-officer-role" class="lite-admin-input" placeholder="Position / Role (e.g. President) *" value="${escapeHtml(m.role)}" required />
            <input type="text" id="lite-officer-div" class="lite-admin-input" placeholder="Committee / Division" value="${escapeHtml(m.division || '')}" />
            <input type="text" id="lite-officer-badge" class="lite-admin-input" placeholder="Badge (e.g. EXEC BOARD, DIRECTOR, CCL)" value="${escapeHtml(m.badge || '')}" />
            <input type="text" id="lite-officer-course" class="lite-admin-input" placeholder="Program & Year (e.g. BSCS-SE • 1st Year)" value="${escapeHtml(m.courseYear || '')}" />
            <input type="url" id="lite-officer-fb" class="lite-admin-input" placeholder="Facebook URL (optional)" value="${escapeHtml(m.facebook || '')}" />
            <input type="url" id="lite-officer-gh" class="lite-admin-input" placeholder="GitHub URL (optional)" value="${escapeHtml(m.github || '')}" />
            <input type="url" id="lite-officer-li" class="lite-admin-input" placeholder="LinkedIn URL (optional)" value="${escapeHtml(m.linkedin || '')}" />
            <textarea id="lite-officer-bio" rows="2" class="lite-admin-textarea" placeholder="Short biography...">${escapeHtml(m.bio || '')}</textarea>
            <div style="display: flex; gap: 8px;">
              <button type="submit" class="lite-admin-btn" style="flex: 1;">${editingOfficer ? 'SAVE CHANGES' : 'ADD OFFICER'}</button>
              ${editingOfficer ? '<button type="button" id="lite-officer-cancel" class="lite-admin-btn lite-admin-btn-secondary">CANCEL</button>' : ''}
            </div>
          </form>
        </div>
        <div class="lite-admin-list">
          ${teamState
            .map(
              (item) => `
            <div class="lite-admin-row">
              <div>
                <strong style="font-size: 13px;">${escapeHtml(item.name)}</strong>
                <div style="font-family: 'JetBrains Mono', monospace; font-size: 11px; color: #c4b5fd;">${escapeHtml(item.role)} • ${escapeHtml(item.badge || '')}</div>
                <div style="font-family: 'JetBrains Mono', monospace; font-size: 10px; color: #94a3b8;">${escapeHtml(item.courseYear || item.division || '')}</div>
              </div>
              <div style="display: flex; gap: 6px;">
                <button type="button" data-edit-officer="${escapeHtml(item.id)}" class="lite-admin-btn lite-admin-btn-secondary">Edit</button>
                <button type="button" data-del-officer="${escapeHtml(item.id)}" class="lite-admin-btn lite-admin-btn-danger">Delete</button>
              </div>
            </div>
          `
            )
            .join('')}
        </div>
      </div>
    `;
  } else if (adminTab === 'applications') {
    const q = appSearch.trim().toLowerCase();
    const list = applicationsState.filter((a) => {
      const st = a.status || 'pending';
      if (appFilter !== 'all' && st !== appFilter) return false;
      if (!q) return true;
      return (
        String(a.fullName || '').toLowerCase().includes(q) ||
        String(a.email || '').toLowerCase().includes(q) ||
        String(a.track || '').toLowerCase().includes(q) ||
        String(a.nickname || '').toLowerCase().includes(q)
      );
    });

    tabContent = `
      <div>
        <div style="display: flex; flex-wrap: wrap; justify-content: space-between; gap: 10px; margin-bottom: 14px;">
          <div style="display: flex; flex-wrap: wrap; gap: 6px;">
            ${['all', 'pending', 'approved', 'archived']
              .map(
                (st) =>
                  `<button type="button" data-app-filter="${st}" class="lite-admin-tab${appFilter === st ? ' is-active' : ''}">${st.toUpperCase()}</button>`
              )
              .join('')}
          </div>
          <input type="text" id="lite-admin-app-search" class="lite-admin-input" style="max-width: 260px;" placeholder="Search applicant..." value="${escapeHtml(appSearch)}" />
        </div>
        <div class="lite-admin-list">
          ${
            list.length === 0
              ? '<div style="text-align: center; padding: 28px; color: #94a3b8; font-family: JetBrains Mono, monospace; font-size: 12px;">No membership applications found.</div>'
              : list
                  .map(
                    (app) => `
              <div class="lite-admin-card" style="display: flex; flex-direction: column; gap: 8px;">
                <div style="display: flex; flex-wrap: wrap; justify-content: space-between; gap: 8px;">
                  <div>
                    <strong style="font-size: 14px;">${escapeHtml(app.fullName)}</strong>
                    <span style="font-family: 'JetBrains Mono', monospace; font-size: 11px; color: gold; margin-left: 8px;">[${escapeHtml((app.status || 'pending').toUpperCase())}]</span>
                  </div>
                  <span style="font-family: 'JetBrains Mono', monospace; font-size: 11px; color: #94a3b8;">${escapeHtml(app.year || '')}</span>
                </div>
                <div style="font-family: 'JetBrains Mono', monospace; font-size: 11px; color: #cbd5e1;">
                  Email: ${escapeHtml(app.email)} | Nickname: ${escapeHtml(app.nickname || app.discord || 'N/A')} | Committee: <strong style="color: gold;">${escapeHtml(app.track || '')}</strong>
                </div>
                ${app.interest ? `<div style="font-size: 12px; color: #e2e8f0; background: rgba(0,0,0,0.4); padding: 8px 10px; border-radius: 8px;">"${escapeHtml(app.interest)}"</div>` : ''}
                <div style="display: flex; gap: 8px; justify-content: flex-end;">
                  ${app.status !== 'approved' ? `<button type="button" data-approve-app="${escapeHtml(app.id)}" class="lite-admin-btn lite-admin-btn-approve">Approve</button>` : ''}
                  ${app.status !== 'archived' ? `<button type="button" data-archive-app="${escapeHtml(app.id)}" class="lite-admin-btn lite-admin-btn-secondary">Archive</button>` : ''}
                  <button type="button" data-del-app="${escapeHtml(app.id)}" class="lite-admin-btn lite-admin-btn-danger">Delete</button>
                </div>
              </div>
            `
                  )
                  .join('')
          }
        </div>
      </div>
    `;
  } else if (adminTab === 'frames') {
    tabContent = `
      <div class="lite-admin-grid">
        <div class="lite-admin-card">
          <h4 style="margin: 0 0 10px 0; font-family: 'JetBrains Mono', monospace; font-size: 12px; color: gold;">UPLOAD CUSTOM PNG EVENT FRAME</h4>
          <form id="lite-frame-form" style="display: flex; flex-direction: column; gap: 9px;">
            <input type="file" id="lite-frame-file" accept="image/png,image/webp" class="lite-admin-input" />
            <input type="text" id="lite-frame-title" class="lite-admin-input" placeholder="Frame Title *" required />
            <input type="text" id="lite-frame-event" class="lite-admin-input" placeholder="Event Name" value="FEU Diliman Tech Event" />
            <input type="text" id="lite-frame-badge" class="lite-admin-input" placeholder="Badge Label" value="EVENT 2026" />
            <input type="text" id="lite-frame-color" class="lite-admin-input" placeholder="Accent Hex Color" value="#FFD700" />
            <button type="submit" id="lite-frame-submit" class="lite-admin-btn">PUBLISH</button>
          </form>
        </div>
        <div class="lite-admin-list">
          ${framesState
            .map(
              (f) => `
            <div class="lite-admin-row">
              <div>
                <strong style="font-size: 13px;">${escapeHtml(f.title)}</strong>
                <div style="font-family: 'JetBrains Mono', monospace; font-size: 11px; color: gold;">${escapeHtml(f.event || '')} • ${escapeHtml(f.badge || '')}</div>
              </div>
              <button type="button" data-del-frame="${escapeHtml(f.id)}" class="lite-admin-btn lite-admin-btn-danger">Delete</button>
            </div>
          `
            )
            .join('')}
        </div>
      </div>
    `;
  } else if (adminTab === 'tracks') {
    const tr = editingTrack || { name: '', description: '' };
    tabContent = `
      <div class="lite-admin-grid">
        <div class="lite-admin-card">
          <h4 style="margin: 0 0 10px 0; font-family: 'JetBrains Mono', monospace; font-size: 12px; color: gold;">
            ${editingTrack ? 'EDIT COMMITTEE / TRACK' : 'ADD COMMITTEE / TRACK'}
          </h4>
          <form id="lite-track-form" style="display: flex; flex-direction: column; gap: 9px;">
            <input type="text" id="lite-track-name" class="lite-admin-input" placeholder="Committee Name *" value="${escapeHtml(tr.name)}" required />
            <textarea id="lite-track-desc" rows="3" class="lite-admin-textarea" placeholder="Committee description...">${escapeHtml(tr.description || '')}</textarea>
            <div style="display: flex; gap: 8px;">
              <button type="submit" class="lite-admin-btn" style="flex: 1;">${editingTrack ? 'UPDATE COMMITTEE' : 'CREATE COMMITTEE'}</button>
              ${editingTrack ? '<button type="button" id="lite-track-cancel" class="lite-admin-btn lite-admin-btn-secondary">CANCEL</button>' : ''}
            </div>
          </form>
        </div>
        <div class="lite-admin-list">
          ${tracksState
            .map(
              (t) => `
            <div class="lite-admin-row">
              <div>
                <strong style="font-size: 13px;">${escapeHtml(t.name)}</strong>
                <div style="font-size: 12px; color: #94a3b8;">${escapeHtml(t.description || '')}</div>
              </div>
              <div style="display: flex; gap: 6px;">
                <button type="button" data-edit-track="${escapeHtml(t.id)}" class="lite-admin-btn lite-admin-btn-secondary">Edit</button>
                <button type="button" data-del-track="${escapeHtml(t.id)}" class="lite-admin-btn lite-admin-btn-danger">Delete</button>
              </div>
            </div>
          `
            )
            .join('')}
        </div>
      </div>
    `;
  } else if (adminTab === 'articles') {
    const ar = editingArticle || {
      title: '',
      category: 'Announcement',
      badge: '@FEUD.CODX',
      date: 'DEC 2026',
      location: '',
      author: 'CODX FEU Diliman',
      facebookUrl: 'https://www.facebook.com/FEUD.CODX',
      linkUrl: '',
      linkLabel: 'VIEW DETAILS',
      excerpt: '',
      content: '',
      tags: ['CODX', 'FEUDiliman'],
      imageUrl: '',
    };
    const tagStr = Array.isArray(ar.tags) ? ar.tags.join(', ') : (ar.tags || '');
    const catOptions = ['Announcement', 'Event', 'Facebook Post', 'Article', 'Workshop', 'Hackathon', 'Community'];
    tabContent = `
      <div class="lite-admin-grid">
        <div style="display: flex; flex-direction: column; gap: 14px;">
          <div class="lite-admin-card">
            <h4 style="margin: 0 0 10px 0; font-family: 'JetBrains Mono', monospace; font-size: 12px; color: gold;">
              ${editingArticle ? 'EDIT ARTICLE / EVENT' : 'PUBLISH NEW ARTICLE / EVENT'}
            </h4>
            <form id="lite-article-form" style="display: flex; flex-direction: column; gap: 9px;">
              <input type="file" id="lite-article-file" accept="image/*" class="lite-admin-input" />
              <input type="text" id="lite-article-img" class="lite-admin-input" placeholder="Or cover image URL (optional)" value="${escapeHtml(pendingArticleImage || ar.imageUrl || '')}" />
              <input type="text" id="lite-article-title" class="lite-admin-input" placeholder="Headline / Event Title *" value="${escapeHtml(ar.title)}" required />
              <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px;">
                <select id="lite-article-cat" class="lite-admin-select">
                  ${catOptions
                    .map(
                      (c) =>
                        `<option value="${escapeHtml(c)}" ${(ar.category || 'Announcement') === c ? 'selected' : ''}>${escapeHtml(c)}</option>`
                    )
                    .join('')}
                </select>
                <input type="text" id="lite-article-date" class="lite-admin-input" placeholder="Date (e.g. DEC 2026) *" value="${escapeHtml(ar.date || 'DEC 2026')}" required />
              </div>
              <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px;">
                <input type="text" id="lite-article-badge" class="lite-admin-input" placeholder="Badge (e.g. @FEUD.CODX)" value="${escapeHtml(ar.badge || '')}" />
                <input type="text" id="lite-article-loc" class="lite-admin-input" placeholder="Venue / Location (optional)" value="${escapeHtml(ar.location || '')}" />
              </div>
              <input type="text" id="lite-article-author" class="lite-admin-input" placeholder="Author / Source" value="${escapeHtml(ar.author || 'CODX FEU Diliman')}" />
              <input type="url" id="lite-article-fb" class="lite-admin-input" placeholder="Facebook Post URL" value="${escapeHtml(ar.facebookUrl || '')}" />
              <input type="text" id="lite-article-link" class="lite-admin-input" placeholder="Optional Action / Registration URL" value="${escapeHtml(ar.linkUrl || '')}" />
              <textarea id="lite-article-excerpt" rows="2" class="lite-admin-textarea" placeholder="Short summary shown on card *" required>${escapeHtml(ar.excerpt || '')}</textarea>
              <textarea id="lite-article-content" rows="4" class="lite-admin-textarea" placeholder="Full post caption / article body">${escapeHtml(ar.content || '')}</textarea>
              <input type="text" id="lite-article-tags" class="lite-admin-input" placeholder="Tags (comma-separated)" value="${escapeHtml(tagStr)}" />
              <div style="display: flex; gap: 8px;">
                <button type="submit" class="lite-admin-btn" style="flex: 1;">${editingArticle ? 'SAVE CHANGES' : 'PUBLISH ARTICLE / EVENT'}</button>
                ${editingArticle ? '<button type="button" id="lite-article-cancel" class="lite-admin-btn lite-admin-btn-secondary">CANCEL</button>' : ''}
              </div>
            </form>
          </div>

          <div class="lite-admin-card" style="border-color: rgba(255, 215, 0, 0.35);">
            <h4 style="margin: 0 0 6px 0; font-family: 'JetBrains Mono', monospace; font-size: 12px; color: gold;">
              BATCH IMPORT @FEUD.CODX FACEBOOK POSTS
            </h4>
            <p style="margin: 0 0 8px 0; font-size: 11px; color: #cbd5e1; line-height: 1.45;">
              Paste one or multiple Facebook post captions separated by <code>---</code> to save them one by one to Firestore.
            </p>
            <form id="lite-fb-batch-form" style="display: flex; flex-direction: column; gap: 8px;">
              <textarea id="lite-fb-batch-text" rows="4" class="lite-admin-textarea" placeholder="Date: DEC 2026&#10;URL: https://www.facebook.com/FEUD.CODX/posts/...&#10;Full post caption here #CODX&#10;---&#10;Next post caption..."></textarea>
              <button type="submit" class="lite-admin-btn">IMPORT POSTS ONE BY ONE</button>
            </form>
          </div>
        </div>

        <div class="lite-admin-list">
          ${articlesState
            .map(
              (a) => `
            <div class="lite-admin-row">
              <div>
                <strong style="font-size: 13px;">${escapeHtml(a.title)}</strong>
                <div style="font-family: 'JetBrains Mono', monospace; font-size: 11px; color: gold;">${escapeHtml(a.category || 'Announcement')} • ${escapeHtml(a.date || '')}</div>
              </div>
              <div style="display: flex; gap: 6px;">
                <button type="button" data-edit-article="${escapeHtml(a.id)}" class="lite-admin-btn lite-admin-btn-secondary">Edit</button>
                <button type="button" data-del-article="${escapeHtml(a.id)}" class="lite-admin-btn lite-admin-btn-danger">Delete</button>
              </div>
            </div>
          `
            )
            .join('')}
        </div>
      </div>
    `;
  }

  adminBody.innerHTML = tabsHtml + tabContent;

  // Bind tab switches & factory reset
  adminBody.querySelectorAll('button[data-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      cyberAudio.playClick();
      adminTab = btn.getAttribute('data-tab') || 'team';
      renderAdminModal();
    });
  });

  const resetFactoryBtn = document.getElementById('lite-admin-reset-btn');
  if (resetFactoryBtn) {
    resetFactoryBtn.addEventListener('click', async () => {
      if (window.confirm('Reset all officers, committees, frames, programs, and applications to official defaults?')) {
        cyberAudio.playClick();
        await firebaseData.resetFactoryData();
        showToast('Official defaults restored.');
      }
    });
  }

  // Bind Officer Tab handlers
  const officerFile = document.getElementById('lite-officer-file');
  if (officerFile) {
    officerFile.addEventListener('change', (e) => {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        pendingOfficerAvatar = ev.target.result;
        const urlInput = document.getElementById('lite-officer-avatar');
        if (urlInput) urlInput.value = pendingOfficerAvatar;
        showToast('Officer photo loaded.');
      };
      reader.readAsDataURL(f);
    });
  }

  const officerForm = document.getElementById('lite-officer-form');
  if (officerForm) {
    officerForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      cyberAudio.playClick();
      const payload = {
        name: document.getElementById('lite-officer-name').value.trim(),
        role: document.getElementById('lite-officer-role').value.trim(),
        division: document.getElementById('lite-officer-div').value.trim(),
        badge: document.getElementById('lite-officer-badge').value.trim() || 'OFFICER',
        courseYear: document.getElementById('lite-officer-course').value.trim(),
        facebook: document.getElementById('lite-officer-fb').value.trim(),
        github: document.getElementById('lite-officer-gh').value.trim(),
        linkedin: document.getElementById('lite-officer-li').value.trim(),
        bio: document.getElementById('lite-officer-bio').value.trim(),
        avatar: document.getElementById('lite-officer-avatar').value.trim() || null,
      };
      if (editingOfficer) {
        await firebaseData.updateTeamMember(editingOfficer.id, payload);
        showToast('Officer updated across Full & Lite sites.');
      } else {
        await firebaseData.addTeamMember(payload);
        showToast('Officer added across Full & Lite sites.');
      }
      editingOfficer = null;
      pendingOfficerAvatar = '';
      renderAdminModal();
    });
  }

  const officerCancel = document.getElementById('lite-officer-cancel');
  if (officerCancel) {
    officerCancel.addEventListener('click', () => {
      editingOfficer = null;
      pendingOfficerAvatar = '';
      renderAdminModal();
    });
  }

  adminBody.querySelectorAll('button[data-edit-officer]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-edit-officer');
      editingOfficer = teamState.find((x) => x.id === id) || null;
      pendingOfficerAvatar = '';
      renderAdminModal();
    });
  });

  adminBody.querySelectorAll('button[data-del-officer]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.getAttribute('data-del-officer');
      const target = teamState.find((x) => x.id === id);
      if (window.confirm(`Remove officer "${target ? target.name : id}"?`)) {
        await firebaseData.deleteTeamMember(id);
        showToast('Officer removed.');
      }
    });
  });

  // Bind Applications Tab handlers
  adminBody.querySelectorAll('button[data-app-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      appFilter = btn.getAttribute('data-app-filter') || 'all';
      renderAdminModal();
    });
  });

  const appSearchInput = document.getElementById('lite-admin-app-search');
  if (appSearchInput) {
    appSearchInput.addEventListener('input', (e) => {
      appSearch = e.target.value || '';
      renderAdminModal();
      const refocused = document.getElementById('lite-admin-app-search');
      if (refocused) {
        refocused.focus();
        refocused.setSelectionRange(appSearch.length, appSearch.length);
      }
    });
  }

  adminBody.querySelectorAll('button[data-approve-app]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await firebaseData.updateApplicationStatus(btn.getAttribute('data-approve-app'), 'approved');
      showToast('Application approved.');
    });
  });

  adminBody.querySelectorAll('button[data-archive-app]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await firebaseData.updateApplicationStatus(btn.getAttribute('data-archive-app'), 'archived');
      showToast('Application archived.');
    });
  });

  adminBody.querySelectorAll('button[data-del-app]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (window.confirm('Delete this application permanently?')) {
        await firebaseData.deleteApplication(btn.getAttribute('data-del-app'));
        showToast('Application deleted.');
      }
    });
  });

  // Bind Event Frames Tab handlers
  const frameFile = document.getElementById('lite-frame-file');
  if (frameFile) {
    frameFile.addEventListener('change', async (e) => {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      const optimized = await firebaseData.optimizeImageDataUrl(f, {
        maxDim: 900,
        maxChars: 680000,
        keepAlpha: true,
      });
      if (optimized) {
        pendingFrameOverlay = optimized;
        showToast('PNG frame overlay loaded.');
      }
    });
  }

  const frameForm = document.getElementById('lite-frame-form');
  if (frameForm) {
    frameForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const submitBtn = document.getElementById('lite-frame-submit');
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = 'PUBLISHING...';
      }
      try {
        await firebaseData.addFrame({
          title: document.getElementById('lite-frame-title').value.trim(),
          event: document.getElementById('lite-frame-event').value.trim(),
          badge: document.getElementById('lite-frame-badge').value.trim(),
          accentColor: document.getElementById('lite-frame-color').value.trim() || '#FFD700',
          styleType: pendingFrameOverlay ? 'custom-png' : 'neon-apex',
          overlayUrl: pendingFrameOverlay || '',
        });
        pendingFrameOverlay = '';
        cyberAudio.playChime(659.25, 0.35);
        showToast('Frame published across Full & Lite PFP Generators.');
        renderAdminModal();
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = 'PUBLISH';
        }
      }
    });
  }

  adminBody.querySelectorAll('button[data-del-frame]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (window.confirm('Delete this PFP frame?')) {
        await firebaseData.deleteFrame(btn.getAttribute('data-del-frame'));
        showToast('Frame deleted.');
      }
    });
  });

  // Bind Committees / Tracks Tab handlers
  const trackForm = document.getElementById('lite-track-form');
  if (trackForm) {
    trackForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const payload = {
        name: document.getElementById('lite-track-name').value.trim(),
        description: document.getElementById('lite-track-desc').value.trim(),
      };
      if (editingTrack) {
        await firebaseData.updateTrack(editingTrack.id, payload);
        showToast('Committee updated across Full & Lite forms.');
      } else {
        await firebaseData.addTrack(payload);
        showToast('Committee added across Full & Lite forms.');
      }
      editingTrack = null;
      renderAdminModal();
    });
  }

  const trackCancel = document.getElementById('lite-track-cancel');
  if (trackCancel) {
    trackCancel.addEventListener('click', () => {
      editingTrack = null;
      renderAdminModal();
    });
  }

  adminBody.querySelectorAll('button[data-edit-track]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-edit-track');
      editingTrack = tracksState.find((x) => x.id === id) || null;
      renderAdminModal();
    });
  });

  adminBody.querySelectorAll('button[data-del-track]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (window.confirm('Delete this committee track?')) {
        await firebaseData.deleteTrack(btn.getAttribute('data-del-track'));
        showToast('Committee deleted.');
      }
    });
  });

  // Bind Articles / Programs Tab handlers
  const articleFile = document.getElementById('lite-article-file');
  if (articleFile) {
    articleFile.addEventListener('change', (e) => {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        pendingArticleImage = ev.target.result;
        const inp = document.getElementById('lite-article-img');
        if (inp) inp.value = pendingArticleImage;
        showToast('Cover image loaded.');
      };
      reader.readAsDataURL(f);
    });
  }

  const articleForm = document.getElementById('lite-article-form');
  if (articleForm) {
    articleForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const excerpt = document.getElementById('lite-article-excerpt').value.trim();
      const content = document.getElementById('lite-article-content').value.trim() || excerpt;
      const rawTags = document.getElementById('lite-article-tags').value || '';
      const payload = {
        title: document.getElementById('lite-article-title').value.trim(),
        category: document.getElementById('lite-article-cat').value || 'Announcement',
        date: document.getElementById('lite-article-date').value.trim() || 'DEC 2026',
        badge: document.getElementById('lite-article-badge').value.trim() || '@FEUD.CODX',
        location: document.getElementById('lite-article-loc').value.trim(),
        author: document.getElementById('lite-article-author').value.trim() || 'CODX FEU Diliman',
        facebookUrl: document.getElementById('lite-article-fb').value.trim(),
        linkUrl: document.getElementById('lite-article-link').value.trim(),
        linkLabel: 'VIEW DETAILS',
        excerpt,
        content,
        tags: rawTags
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
        imageUrl: document.getElementById('lite-article-img').value.trim() || '',
      };
      if (editingArticle) {
        await firebaseData.updateArticle(editingArticle.id, payload);
        showToast('Article / event updated across Full & Lite sites.');
      } else {
        await firebaseData.addArticle(payload);
        showToast('Article / event published across Full & Lite sites.');
      }
      editingArticle = null;
      pendingArticleImage = '';
      renderAdminModal();
    });
  }

  const fbBatchForm = document.getElementById('lite-fb-batch-form');
  if (fbBatchForm) {
    fbBatchForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const textEl = document.getElementById('lite-fb-batch-text');
      const raw = textEl ? textEl.value.trim() : '';
      if (!raw) return;
      cyberAudio.playClick();
      const parsed = firebaseData.parseFacebookPostsText(raw, 'https://www.facebook.com/FEUD.CODX');
      if (parsed.length === 0) {
        showToast('No valid post text found.');
        return;
      }
      await firebaseData.importArticlesBatch(parsed);
      if (textEl) textEl.value = '';
      cyberAudio.playChime(659.25, 0.35);
      showToast(`Imported ${parsed.length} @FEUD.CODX post(s) one by one!`);
      renderAdminModal();
    });
  }

  const articleCancel = document.getElementById('lite-article-cancel');
  if (articleCancel) {
    articleCancel.addEventListener('click', () => {
      editingArticle = null;
      pendingArticleImage = '';
      renderAdminModal();
    });
  }

  adminBody.querySelectorAll('button[data-edit-article]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-edit-article');
      editingArticle = articlesState.find((x) => x.id === id) || null;
      pendingArticleImage = '';
      renderAdminModal();
    });
  });

  adminBody.querySelectorAll('button[data-del-article]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (window.confirm('Delete this program / announcement?')) {
        await firebaseData.deleteArticle(btn.getAttribute('data-del-article'));
        showToast('Deleted.');
      }
    });
  });
}

// ---------------------------------------------------------------------------
// 7. Connect Real-Time Subscriptions (100% Correlated With Main 3D Site)
// ---------------------------------------------------------------------------
firebaseData.subscribeArticles((items) => {
  articlesState = items || [];
  renderArticlesSection();
  if (isAdminOpen && adminTab === 'articles') renderAdminModal();
});

firebaseData.subscribeFrames((items) => {
  framesState = items || [];
  if (!selectedFrame || !framesState.some((f) => f.id === selectedFrame.id)) {
    selectedFrame = framesState[0] || null;
    loadSelectedFrameOverlay();
  }
  renderFramesList();
  schedulePfpRender();
  if (isAdminOpen && adminTab === 'frames') renderAdminModal();
});

firebaseData.subscribeTeam((items) => {
  teamState = items || [];
  renderDirectorySection();
  if (isAdminOpen && adminTab === 'team') renderAdminModal();
});

firebaseData.subscribeTracks((items) => {
  tracksState = items || [];
  renderTrackOptions();
  if (isAdminOpen && adminTab === 'tracks') renderAdminModal();
});

firebaseData.subscribeApplications((items) => {
  applicationsState = items || [];
  if (isAdminOpen && adminTab === 'applications') renderAdminModal();
});
