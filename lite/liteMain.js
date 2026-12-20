import { firebaseData } from '../src/services/firebaseService';
import { cyberAudio } from '../src/utils/audioSynth';
import { renderPhotoInWindow } from '../src/utils/frameWindow';

// Manifest-gated state mirrors (never seeded with hardcoded defaults)
let articlesView = { items: [], loading: true, isCachedFallback: false, error: null };
let framesView = { items: [], loading: false, isCachedFallback: false, error: null, requested: false };
let teamView = { items: [], loading: true, isCachedFallback: false, error: null };
let tracksView = { items: [], loading: true, isCachedFallback: false, error: null };
let activeEventState = null;
let activeEventError = null;

// Dynamically measure fixed navbar height so top banners and anchors never sit behind it
const topNavbarEl = document.querySelector('nav.navbar');
function updateLiteNavHeight() {
  if (!topNavbarEl) return;
  const h = Math.ceil(topNavbarEl.getBoundingClientRect().height || 0);
  if (h > 0) {
    document.documentElement.style.setProperty('--lite-nav-height', `${h}px`);
  }
}
updateLiteNavHeight();
window.addEventListener('resize', updateLiteNavHeight, { passive: true });
if (typeof ResizeObserver !== 'undefined' && topNavbarEl) {
  const navObserver = new ResizeObserver(() => updateLiteNavHeight());
  navObserver.observe(topNavbarEl);
}
if (document.fonts && typeof document.fonts.ready?.then === 'function') {
  document.fonts.ready.then(updateLiteNavHeight).catch(() => {});
}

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

function renderCachePill(el, isCached, colKey) {
  if (!el) return;
  if (!isCached) {
    el.hidden = true;
    el.innerHTML = '';
    return;
  }
  el.hidden = false;
  el.innerHTML = `
    <span>Showing cached copy (live server unreachable).</span>
    <button type="button" class="lite-cache-retry-btn">Retry</button>
  `;
  const btn = el.querySelector('.lite-cache-retry-btn');
  if (btn) {
    btn.addEventListener('click', () => {
      firebaseData.loadPublicCollection(colKey, { forceRefresh: true });
    });
  }
}

// ---------------------------------------------------------------------------
// 1. Auto-Switch Banner, Offline Banner & Christmas Music Toggle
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
} catch {}

const offlineBanner = document.getElementById('lite-offline-banner');
const offlineTextEl = document.getElementById('lite-offline-text');
const offlineRetryBtn = document.getElementById('lite-offline-retry');

function syncOfflineBanner() {
  if (!offlineBanner) return;
  const isBrowserOffline = typeof navigator !== 'undefined' && navigator.onLine === false;

  if (isBrowserOffline) {
    if (offlineTextEl) {
      offlineTextEl.textContent =
        'You are offline. Cached content shown where available; auto-retrying when signal returns.';
    }
    offlineBanner.hidden = false;
    return;
  }

  // Only show a subtle retry notice while online if any sync actually errored or fell back
  const hasSyncFailure = [articlesView, teamView, tracksView, framesView].some(
    (view) => Boolean(view && (view.error || view.isCachedFallback))
  ) || Boolean(activeEventError);

  const anyLiveSuccess = [articlesView, teamView, tracksView].some(
    (view) => Boolean(view && !view.loading && !view.error && !view.isCachedFallback)
  );

  if (hasSyncFailure && !anyLiveSuccess) {
    if (offlineTextEl) {
      offlineTextEl.textContent = "Some content couldn't refresh - tap Retry";
    }
    offlineBanner.hidden = false;
    return;
  }

  offlineBanner.hidden = true;
}

syncOfflineBanner();
window.addEventListener('offline', syncOfflineBanner);
window.addEventListener('online', async () => {
  syncOfflineBanner();
  await firebaseData.retryPublicSync();
  syncOfflineBanner();
});
if (offlineRetryBtn) {
  offlineRetryBtn.addEventListener('click', async () => {
    offlineRetryBtn.disabled = true;
    try {
      await firebaseData.retryPublicSync();
    } finally {
      offlineRetryBtn.disabled = false;
      syncOfflineBanner();
    }
  });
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
const eventsCacheNoteEl = document.getElementById('lite-events-cache-note');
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

let liteSavedScrollY = 0;
let liteScrollLocked = false;

function lockLiteBodyScroll(lock) {
  if (lock && !liteScrollLocked) {
    liteSavedScrollY = window.scrollY || window.pageYOffset || 0;
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
    document.body.style.position = 'fixed';
    document.body.style.top = `-${liteSavedScrollY}px`;
    document.body.style.left = '0';
    document.body.style.right = '0';
    document.body.style.width = '100%';
    liteScrollLocked = true;
  } else if (!lock && liteScrollLocked) {
    document.documentElement.style.overflow = '';
    document.body.style.overflow = '';
    document.body.style.position = '';
    document.body.style.top = '';
    document.body.style.left = '';
    document.body.style.right = '';
    document.body.style.width = '';
    const prevBehavior = document.documentElement.style.scrollBehavior;
    document.documentElement.style.scrollBehavior = 'auto';
    window.scrollTo(0, liteSavedScrollY);
    document.documentElement.style.scrollBehavior = prevBehavior;
    liteScrollLocked = false;
  }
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
    ${art.imageUrl ? `<img src="${escapeHtml(art.imageUrl)}" alt="${escapeHtml(art.title || '')}" class="lite-article-reader-img" loading="lazy" decoding="async" onerror="this.style.display='none'">` : ''}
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
  lockLiteBodyScroll(true);
}

function closeLiteArticleReader() {
  if (readerBackdrop) readerBackdrop.hidden = true;
  lockLiteBodyScroll(false);
}

if (readerCloseBtn) readerCloseBtn.addEventListener('click', closeLiteArticleReader);
if (readerBackdrop) {
  readerBackdrop.addEventListener('click', (e) => {
    if (e.target === readerBackdrop) closeLiteArticleReader();
  });
}

function renderArticlesSection() {
  if (!eventsGridEl) return;

  renderCachePill(eventsCacheNoteEl, articlesView.isCachedFallback, 'articles');

  const articlesState = articlesView.items || [];
  const baseOrder = ['Announcement', 'Event', 'Facebook Post', 'Article', 'Workshop', 'Hackathon'];
  const present = new Set(articlesState.map((a) => String(a?.category || '').trim()).filter(Boolean));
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
            : articlesState.filter((a) => String(a?.category || '').toLowerCase() === cat.toLowerCase()).length;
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

  if (articlesView.loading) {
    eventsGridEl.innerHTML = [0, 1, 2]
      .map(() => `<div class="lite-skeleton-card" style="height: 330px;"></div>`)
      .join('');
    return;
  }

  if (articlesView.error && articlesState.length === 0) {
    eventsGridEl.innerHTML = `
      <div style="grid-column: 1 / -1; text-align: center; padding: 28px; border-radius: 16px; border: 1px solid rgba(255,215,0,0.3); background: rgba(14,7,28,0.8);">
        <p class="page-text" style="margin-bottom: 12px;">${escapeHtml(articlesView.error)}</p>
        <button type="button" id="lite-events-retry-btn" class="lite-cache-retry-btn" style="padding: 8px 18px; font-size: 12px;">Retry</button>
      </div>
    `;
    const rBtn = document.getElementById('lite-events-retry-btn');
    if (rBtn) rBtn.addEventListener('click', () => firebaseData.loadPublicCollection('articles', { forceRefresh: true }));
    return;
  }

  if (articlesState.length === 0) {
    eventsGridEl.innerHTML = `<p class="page-text" style="grid-column: 1 / -1;">No articles or events published yet.</p>`;
    return;
  }

  const q = eventsQuery.trim().toLowerCase();
  const filtered = articlesState.filter((art) => {
    if (eventsCategory !== 'ALL' && String(art?.category || '').toLowerCase() !== eventsCategory.toLowerCase()) {
      return false;
    }
    if (!q) return true;
    return (
      String(art?.title || '').toLowerCase().includes(q) ||
      String(art?.category || '').toLowerCase().includes(q) ||
      String(art?.badge || '').toLowerCase().includes(q) ||
      String(art?.date || '').toLowerCase().includes(q) ||
      String(art?.location || '').toLowerCase().includes(q) ||
      String(art?.excerpt || '').toLowerCase().includes(q) ||
      String(art?.content || '').toLowerCase().includes(q) ||
      (Array.isArray(art?.tags) && art.tags.some((t) => String(t).toLowerCase().includes(q)))
    );
  });

  if (filtered.length === 0) {
    eventsGridEl.innerHTML = `<p class="page-text" style="grid-column: 1 / -1;">No matching articles or events found.</p>`;
    return;
  }

  eventsGridEl.innerHTML = filtered
    .map((art) => {
      const title = escapeHtml(art?.title || 'CODX Dispatch');
      const cat = escapeHtml(art?.category || 'Announcement');
      const date = escapeHtml(art?.date || '');
      const excerpt = escapeHtml(art?.excerpt || art?.content || '');
      const tags = Array.isArray(art?.tags) ? art.tags.slice(0, 4) : [];
      const mappedLink = mapLiteLinkUrl(art?.linkUrl || '');
      const isAnchor = mappedLink.startsWith('#');

      const thumbHtml = art?.imageUrl
        ? `<div class="lite-event-thumb"><img src="${escapeHtml(art.imageUrl)}" alt="${title}" loading="lazy" decoding="async" onerror="this.parentElement.innerHTML='<span style=&quot;color: gold; font-family: JetBrains Mono, monospace; font-size: 12px; font-weight: 700;&quot;>@FEUD.CODX</span>'"></div>`
        : `<div class="lite-event-thumb"><span style="color: gold; font-family: 'JetBrains Mono', monospace; font-size: 12px; font-weight: 700;">${escapeHtml(art?.badge || '@FEUD.CODX')}</span></div>`;

      return `
        <article class="lite-event-card">
          <div>
            ${thumbHtml}
            <div class="lite-event-body">
              <div class="lite-event-meta-top">
                <span class="lite-event-cat">${cat}</span>
                ${date ? `<span class="lite-event-date">${date}</span>` : ''}
              </div>
              <h3 class="lite-event-title" data-read-art="${escapeHtml(art?.id || '')}">${title}</h3>
              ${art?.location ? `<div class="lite-event-location">${escapeHtml(art.location)}</div>` : ''}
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
            <button type="button" class="lite-event-btn" data-read-art="${escapeHtml(art?.id || '')}">Read Post</button>
            ${
              art?.facebookUrl
                ? `<a href="${escapeHtml(art.facebookUrl)}" target="_blank" rel="noopener noreferrer" class="lite-event-btn lite-event-btn-fb">FB ↗</a>`
                : ''
            }
            ${
              mappedLink
                ? `<a href="${escapeHtml(mappedLink)}" ${isAnchor ? '' : 'target="_blank" rel="noopener noreferrer"'} class="lite-event-btn">${escapeHtml(art?.linkLabel || 'Open')}</a>`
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
// 3. Lazy-Loaded PFP Frame Generator Foundation (#pfp)
// ---------------------------------------------------------------------------
const pfpSectionEl = document.getElementById('pfp');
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
const framesCacheNoteEl = document.getElementById('pfp-lite-frames-cache-note');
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

  renderPhotoInWindow(ctx, size, {
    userImage,
    zoom,
    pan,
    frame: selectedFrame,
    placeholderSubtitle: 'Click here or button below to choose photo'
  });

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
  renderCachePill(framesCacheNoteEl, framesView.isCachedFallback, 'frames');

  const framesState = framesView.items || [];
  if (framesCountEl) {
    framesCountEl.textContent =
      framesView.loading || !framesView.requested ? 'LOADING...' : `${framesState.length} AVAILABLE`;
  }

  framesListEl.innerHTML = '';

  if (framesView.loading || !framesView.requested) {
    framesListEl.innerHTML = [0, 1, 2]
      .map(() => `<div class="lite-skeleton-card" style="height: 58px;"></div>`)
      .join('');
    return;
  }

  if (framesView.error && framesState.length === 0) {
    framesListEl.innerHTML = `
      <div style="text-align: center; padding: 20px; border-radius: 12px; border: 1px solid rgba(255,215,0,0.3);">
        <p class="page-text" style="margin-bottom: 10px; font-size: 12px;">${escapeHtml(framesView.error)}</p>
        <button type="button" id="lite-frames-retry-btn" class="lite-cache-retry-btn">Retry</button>
      </div>
    `;
    const rBtn = document.getElementById('lite-frames-retry-btn');
    if (rBtn) rBtn.addEventListener('click', () => firebaseData.loadPublicCollection('frames', { forceRefresh: true }));
    return;
  }

  if (framesState.length === 0) {
    framesListEl.innerHTML = `<p class="page-text" style="padding: 18px 8px; text-align: center;">No frames published yet.</p>`;
    return;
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
          <span class="pfp-lite-frame-name">${escapeHtml(frame?.title || 'CODX Frame')}</span>
          <span class="pfp-lite-frame-dot" style="background-color: ${escapeHtml(frame?.accentColor || '#FFD700')};"></span>
        </div>
        <div class="pfp-lite-frame-meta">
          ${escapeHtml(frame?.event || 'CODX Event')} • <span class="pfp-lite-frame-badge">${escapeHtml(frame?.badge || 'OFFICIAL')}</span>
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

// Lazy-load frames when scrolling near or clicking into #pfp
function setupLazyFramesLoader() {
  const triggerLoad = () => {
    firebaseData.loadPublicCollection('frames');
  };
  if (pfpSectionEl && typeof IntersectionObserver !== 'undefined') {
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          triggerLoad();
          observer.disconnect();
        }
      },
      { rootMargin: '360px 0px' }
    );
    observer.observe(pfpSectionEl);
  } else {
    triggerLoad();
  }
  const navPfpLink = document.querySelector('a[href="#pfp"]');
  if (navPfpLink) navPfpLink.addEventListener('click', triggerLoad, { once: true });
}
setupLazyFramesLoader();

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
    try {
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
    } catch {
      setPfpStatus('Export blocked: frame image host lacks CORS permission.');
      showToast('Could not export PNG (image host blocks CORS export).');
    }
  });
}

// ---------------------------------------------------------------------------
// 4. Live-Synced Members Roster Directory (#leadership)
// ---------------------------------------------------------------------------
const execClusterEl = document.getElementById('lite-exec-cluster');
const commClusterEl = document.getElementById('lite-comm-cluster');
const dirFiltersEl = document.getElementById('lite-dir-filters');
const dirSearchEl = document.getElementById('lite-dir-search');
const dirCacheNoteEl = document.getElementById('lite-dir-cache-note');

let dirFilter = 'ALL';
let dirQuery = '';

function classifyOfficer(member) {
  if (member?.category) return member.category;
  const badge = String(member?.badge || '').toUpperCase();
  const role = String(member?.role || '').toUpperCase();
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
  const hay = `${member?.badge || ''} ${member?.division || ''} ${member?.role || ''}`.toUpperCase();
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
  const safeName = m?.name || 'CODX Member';
  const cls = getOfficerBorderClass(m);
  const avatarHtml = m?.avatar
    ? `<img src="${escapeHtml(m.avatar)}" alt="${escapeHtml(safeName)}" class="officer-avatar-thumb" loading="lazy" decoding="async" onerror="this.style.display='none'">`
    : '';
  const courseLine = m?.courseYear || m?.division || '';
  const links = [];
  if (m?.facebook) links.push(`<a href="${escapeHtml(m.facebook)}" target="_blank" rel="noopener noreferrer">FB</a>`);
  if (m?.github) links.push(`<a href="${escapeHtml(m.github)}" target="_blank" rel="noopener noreferrer">GitHub</a>`);
  if (m?.linkedin) links.push(`<a href="${escapeHtml(m.linkedin)}" target="_blank" rel="noopener noreferrer">LinkedIn</a>`);
  if (m?.website) links.push(`<a href="${escapeHtml(m.website)}" target="_blank" rel="noopener noreferrer">Web</a>`);

  return `
    <div class="officer-box ${cls}">
      <div class="officer-avatar-row">
        ${avatarHtml}
        <h3 class="box-header-small" style="margin: 0;">${escapeHtml(safeName)}</h3>
      </div>
      <p class="box-text-small" style="margin: 4px 0 0 0;">${escapeHtml(m?.role || 'Member')}</p>
      ${courseLine ? `<p class="officer-course-tag">${escapeHtml(courseLine)}</p>` : ''}
      ${links.length > 0 ? `<div class="officer-links-row">${links.join('')}</div>` : ''}
    </div>
  `;
}

function renderDirectorySection() {
  if (!execClusterEl || !commClusterEl) return;

  renderCachePill(dirCacheNoteEl, teamView.isCachedFallback, 'team');

  const teamState = teamView.items || [];
  const execCount = teamState.filter((m) => classifyOfficer(m) === 'EXEC').length;
  const dirCount = teamState.filter((m) => classifyOfficer(m) === 'DIRECTOR').length;
  const commCount = teamState.filter((m) => classifyOfficer(m) === 'COMMITTEE').length;

  if (dirFiltersEl) {
    const pills = [
      { id: 'ALL', label: `ALL MEMBERS (${teamState.length})` },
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

  if (teamView.loading) {
    execClusterEl.innerHTML = '';
    commClusterEl.innerHTML = [0, 1, 2, 3]
      .map(() => `<div class="lite-skeleton-card" style="height: 92px; width: 250px;"></div>`)
      .join('');
    return;
  }

  if (teamView.error && teamState.length === 0) {
    execClusterEl.innerHTML = '';
    commClusterEl.innerHTML = `
      <div style="width: 100%; text-align: center; padding: 24px; border-radius: 14px; border: 1px solid rgba(255,215,0,0.3);">
        <p class="page-text" style="margin-bottom: 10px;">${escapeHtml(teamView.error)}</p>
        <button type="button" id="lite-dir-retry-btn" class="lite-cache-retry-btn" style="padding: 8px 16px;">Retry</button>
      </div>
    `;
    const rBtn = document.getElementById('lite-dir-retry-btn');
    if (rBtn) rBtn.addEventListener('click', () => firebaseData.loadPublicCollection('team', { forceRefresh: true }));
    return;
  }

  if (teamState.length === 0) {
    execClusterEl.innerHTML = '';
    commClusterEl.innerHTML = `<p class="page-text" style="width: 100%;">No members listed yet.</p>`;
    return;
  }

  const q = dirQuery.trim().toLowerCase();
  const filtered = teamState.filter((m) => {
    const cat = classifyOfficer(m);
    if (dirFilter !== 'ALL' && cat !== dirFilter) return false;
    if (!q) return true;
    return (
      String(m?.name || '').toLowerCase().includes(q) ||
      String(m?.role || '').toLowerCase().includes(q) ||
      String(m?.division || '').toLowerCase().includes(q) ||
      String(m?.badge || '').toLowerCase().includes(q) ||
      String(m?.courseYear || '').toLowerCase().includes(q)
    );
  });

  const execItems = filtered.filter((m) => classifyOfficer(m) === 'EXEC');
  const otherItems = filtered.filter((m) => classifyOfficer(m) !== 'EXEC');

  execClusterEl.innerHTML = execItems.map(renderOfficerCard).join('');
  commClusterEl.innerHTML = otherItems.map(renderOfficerCard).join('');

  if (filtered.length === 0) {
    commClusterEl.innerHTML = `<p class="page-text" style="width: 100%;">No members found matching "${escapeHtml(dirQuery)}".</p>`;
  }
}

if (dirSearchEl) {
  dirSearchEl.addEventListener('input', (e) => {
    dirQuery = e.target.value || '';
    renderDirectorySection();
  });
}

// ---------------------------------------------------------------------------
// 5. Student Membership Application (#apply) with Double-Submit Lock & Error Retention
// ---------------------------------------------------------------------------
const appTrackSelect = document.getElementById('lite-app-track');
const applyForm = document.getElementById('lite-apply-form');
const applyErrorEl = document.getElementById('lite-apply-error');
const applyFormWrap = document.getElementById('lite-apply-form-wrap');
const passWrap = document.getElementById('lite-pass-wrap');
const applySubmitBtn = document.getElementById('lite-apply-submit');
let isLiteApplying = false;

function renderTrackOptions() {
  if (!appTrackSelect) return;
  const prevValue = appTrackSelect.value;
  const tracksList = tracksView.items || [];
  const options =
    tracksList.length > 0
      ? tracksList.map((t) => t?.name).filter(Boolean)
      : ['General Membership'];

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
    if (isLiteApplying) return;
    cyberAudio.playClick();

    const fullName = (document.getElementById('lite-app-name').value || '').trim();
    const email = (document.getElementById('lite-app-email').value || '').trim();
    const nickname = (document.getElementById('lite-app-nickname').value || '').trim();
    const year = document.getElementById('lite-app-year').value;
    const track = appTrackSelect ? appTrackSelect.value : 'General Membership';
    const interest = (document.getElementById('lite-app-interest').value || '').trim();
    const emailPermission = document.getElementById('lite-app-consent').checked;

    if (!fullName || !email || !nickname || !emailPermission) return;

    isLiteApplying = true;
    if (applyErrorEl) {
      applyErrorEl.hidden = true;
      applyErrorEl.textContent = '';
    }
    if (applySubmitBtn) {
      applySubmitBtn.disabled = true;
      applySubmitBtn.textContent = 'SUBMITTING APPLICATION...';
    }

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

      const passId = 'CODX-' + Math.floor(100000 + Math.random() * 900000);
      const issuedDate = new Date().toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });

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
    } catch (err) {
      const msg = err?.message || 'Could not submit application. Check connection and retry.';
      if (applyErrorEl) {
        applyErrorEl.textContent = msg;
        applyErrorEl.hidden = false;
      }
      showToast(msg);
      if (applySubmitBtn) applySubmitBtn.textContent = 'RETRY SUBMISSION';
    } finally {
      isLiteApplying = false;
      if (applySubmitBtn) {
        applySubmitBtn.disabled = false;
        if (applySubmitBtn.textContent === 'SUBMITTING APPLICATION...') {
          applySubmitBtn.textContent = 'SUBMIT APPLICATION';
        }
      }
    }
  });
}

// ---------------------------------------------------------------------------
// 6. Active Event Banner (links to standalone /pass?event=... MPA with 0 QR bundle bytes)
// ---------------------------------------------------------------------------
const eventBannerEl = document.getElementById('lite-event-banner');
const eventBannerTitleEl = document.getElementById('lite-event-banner-title');
const eventBannerSubEl = document.getElementById('lite-event-banner-sub');
const eventPassOpenBtn = document.getElementById('lite-event-pass-open-btn');

function renderEventBanner() {
  if (!eventBannerEl) return;
  if (!activeEventState || !activeEventState.active) {
    eventBannerEl.hidden = true;
    return;
  }
  const eventTitle = activeEventState.title || 'CODX Official Event Pass';
  if (eventBannerTitleEl) {
    eventBannerTitleEl.textContent = eventTitle;
  }
  if (eventBannerSubEl) {
    eventBannerSubEl.textContent = [activeEventState.dateLabel, activeEventState.venue]
      .filter(Boolean)
      .join(' • ');
  }
  if (eventPassOpenBtn) {
    eventPassOpenBtn.setAttribute('href', `/pass?event=${encodeURIComponent(eventTitle)}`);
  }
  eventBannerEl.hidden = false;
}

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && readerBackdrop && !readerBackdrop.hidden) {
    closeLiteArticleReader();
  }
});

// ---------------------------------------------------------------------------
// 7. Connect Manifest-Gated Public Data Fetchers (Zero onSnapshot Push Storms)
// ---------------------------------------------------------------------------
firebaseData.subscribePublicCollection('articles', (state) => {
  articlesView = state;
  renderArticlesSection();
  syncOfflineBanner();
});

firebaseData.subscribePublicCollection(
  'frames',
  (state) => {
    framesView = state;
    const list = state.items || [];
    if (!selectedFrame || !list.some((f) => f.id === selectedFrame.id)) {
      selectedFrame = list[0] || null;
      loadSelectedFrameOverlay();
    }
    renderFramesList();
    schedulePfpRender();
    syncOfflineBanner();
  },
  { autoFetch: false }
);

firebaseData.subscribePublicCollection('team', (state) => {
  teamView = state;
  renderDirectorySection();
  syncOfflineBanner();
});

firebaseData.subscribePublicCollection('tracks', (state) => {
  tracksView = state;
  renderTrackOptions();
  syncOfflineBanner();
});

firebaseData.subscribePublicActiveEvent((state) => {
  if (state && !state.loading) {
    activeEventState = state.data || null;
    activeEventError = state.error || null;
    renderEventBanner();
    syncOfflineBanner();
  }
});
