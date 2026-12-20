// Zero-dependency photo cutout geometry helper shared across /admin, Full PfpGenerator, and /lite
// so live previews and exported codx-pfp.png files match pixel-for-pixel.

export const PHOTO_WINDOW_SHAPES = [
  'none',
  'circle',
  'square',
  'rounded',
  'star',
  'heart',
  'hexagon',
  'diamond',
  'arch'
];

export const DEFAULT_PHOTO_WINDOW = {
  shape: 'none',       // 'none' | 'square' | 'rounded' | 'circle' | 'star' | 'heart' | 'hexagon' | 'diamond' | 'arch'
  x: 0.5,              // center X (0..1)
  y: 0.5,              // center Y (0..1)
  width: 0.8,          // width (0.1..1)
  height: 0.8,         // height (0.1..1)
  lockSquare: true,    // keep width === height (toggle off for ovals / rectangles)
  radius: 0.14,        // corner radius factor for 'rounded' (0..0.5)
  rotation: 0,         // degrees (-180..180)
  points: 5,           // star points (4..12)
  innerRatio: 0.45,    // star inner radius ratio (0.2..0.8)
  bgColor: '#120824'   // subtle fill inside window behind transparent/zoomed-out user photos
};

function clamp(val, min, max) {
  const n = Number(val);
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, n));
}

function normalizeHexColor(raw, fallback = '#120824') {
  const s = String(raw || '').trim();
  if (/^#[0-9a-fA-F]{6}$/.test(s) || /^#[0-9a-fA-F]{3}$/.test(s)) {
    return s;
  }
  return fallback;
}

export function normalizePhotoWindow(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const shape = PHOTO_WINDOW_SHAPES.includes(src.shape) ? src.shape : DEFAULT_PHOTO_WINDOW.shape;
  const lockSquare = src.lockSquare !== undefined ? Boolean(src.lockSquare) : DEFAULT_PHOTO_WINDOW.lockSquare;
  const width = Number(clamp(src.width ?? DEFAULT_PHOTO_WINDOW.width, 0.1, 1).toFixed(4));
  const rawHeight = Number(clamp(src.height ?? width, 0.1, 1).toFixed(4));

  return {
    shape,
    x: Number(clamp(src.x ?? DEFAULT_PHOTO_WINDOW.x, 0, 1).toFixed(4)),
    y: Number(clamp(src.y ?? DEFAULT_PHOTO_WINDOW.y, 0, 1).toFixed(4)),
    width,
    height: lockSquare ? width : rawHeight,
    lockSquare,
    radius: Number(clamp(src.radius ?? DEFAULT_PHOTO_WINDOW.radius, 0, 0.5).toFixed(4)),
    rotation: Number(clamp(src.rotation ?? DEFAULT_PHOTO_WINDOW.rotation, -180, 180).toFixed(1)),
    points: Math.round(clamp(src.points ?? DEFAULT_PHOTO_WINDOW.points, 4, 12)),
    innerRatio: Number(clamp(src.innerRatio ?? DEFAULT_PHOTO_WINDOW.innerRatio, 0.2, 0.8).toFixed(3)),
    bgColor: normalizeHexColor(src.bgColor, DEFAULT_PHOTO_WINDOW.bgColor)
  };
}

/**
 * Resolves the effective window for a published frame.
 * Legacy frames without a photoWindow field preserve the classic 0.8x0.8 centered circle.
 */
export function resolveFramePhotoWindow(frame) {
  if (frame && frame.photoWindow && typeof frame.photoWindow === 'object') {
    return normalizePhotoWindow(frame.photoWindow);
  }
  return {
    ...DEFAULT_PHOTO_WINDOW,
    shape: 'circle',
    x: 0.5,
    y: 0.5,
    width: 0.8,
    height: 0.8,
    lockSquare: true,
    bgColor: '#050508'
  };
}

function traceRoundedRect(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
}

function traceShapeInLocalBox(ctx, win, size) {
  if (win.shape === 'none') {
    ctx.rect(-size / 2, -size / 2, size, size);
    return;
  }

  const w = win.width * size;
  const h = (win.lockSquare ? win.width : win.height) * size;
  const hw = w / 2;
  const hh = h / 2;

  switch (win.shape) {
    case 'square': {
      ctx.rect(-hw, -hh, w, h);
      break;
    }
    case 'rounded': {
      const r = Math.min(hw, hh) * clamp(win.radius, 0, 0.5) * 2;
      traceRoundedRect(ctx, -hw, -hh, w, h, r);
      break;
    }
    case 'diamond': {
      ctx.moveTo(0, -hh);
      ctx.lineTo(hw, 0);
      ctx.lineTo(0, hh);
      ctx.lineTo(-hw, 0);
      break;
    }
    case 'hexagon': {
      for (let i = 0; i < 6; i += 1) {
        const angle = -Math.PI / 2 + (i * Math.PI) / 3;
        const px = Math.cos(angle) * hw;
        const py = Math.sin(angle) * hh;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      break;
    }
    case 'star': {
      const pts = Math.round(clamp(win.points, 4, 12));
      const innerRatio = clamp(win.innerRatio, 0.2, 0.8);
      const total = pts * 2;
      for (let i = 0; i < total; i += 1) {
        const angle = -Math.PI / 2 + (i * Math.PI) / pts;
        const scale = i % 2 === 0 ? 1 : innerRatio;
        const px = Math.cos(angle) * hw * scale;
        const py = Math.sin(angle) * hh * scale;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      break;
    }
    case 'heart': {
      // Smooth cubic Bezier heart normalized strictly within [-hw, hw] x [-hh, hh]
      ctx.moveTo(0, -hh * 0.42);
      ctx.bezierCurveTo(hw * 0.14, -hh * 0.98, hw * 0.96, -hh * 0.98, hw * 0.96, -hh * 0.28);
      ctx.bezierCurveTo(hw * 0.96, hh * 0.26, hw * 0.36, hh * 0.62, 0, hh * 0.96);
      ctx.bezierCurveTo(-hw * 0.36, hh * 0.62, -hw * 0.96, hh * 0.26, -hw * 0.96, -hh * 0.28);
      ctx.bezierCurveTo(-hw * 0.96, -hh * 0.98, -hw * 0.14, -hh * 0.98, 0, -hh * 0.42);
      break;
    }
    case 'arch': {
      const archH = Math.min(hh * 1.12, hw * 1.04);
      const springY = -hh + archH;
      ctx.moveTo(-hw, hh);
      ctx.lineTo(hw, hh);
      ctx.lineTo(hw, springY);
      ctx.ellipse(0, springY, hw, archH, 0, 0, Math.PI, true);
      ctx.lineTo(-hw, hh);
      break;
    }
    case 'circle':
    default: {
      ctx.ellipse(0, 0, hw, hh, 0, 0, Math.PI * 2);
      break;
    }
  }
}

/**
 * Traces the normalized cutout path in exact canvas pixel coordinates.
 * Transformation is applied ONLY while recording path vertices, then restored before
 * clipping so the student's uploaded portrait stays upright.
 */
export function tracePhotoWindowPath(ctx, size, rawWin) {
  const win = normalizePhotoWindow(rawWin);
  const cx = win.shape === 'none' ? size / 2 : win.x * size;
  const cy = win.shape === 'none' ? size / 2 : win.y * size;
  const rotRad = win.shape === 'none' ? 0 : (win.rotation * Math.PI) / 180;

  ctx.save();
  ctx.translate(cx, cy);
  if (rotRad !== 0) {
    ctx.rotate(rotRad);
  }
  ctx.beginPath();
  traceShapeInLocalBox(ctx, win, size);
  ctx.closePath();
  ctx.restore();
}

export function getWindowBoxPx(size, rawWin) {
  const win = normalizePhotoWindow(rawWin);
  if (win.shape === 'none') {
    return { cx: size / 2, cy: size / 2, w: size, h: size };
  }
  return {
    cx: win.x * size,
    cy: win.y * size,
    w: win.width * size,
    h: (win.lockSquare ? win.width : win.height) * size
  };
}

/**
 * Renders the clipped user portrait inside the frame's normalized photoWindow.
 * Shared across /admin editor preview, Full PfpGenerator, and /lite so outputs match pixel-for-pixel.
 */
export function renderPhotoInWindow(
  ctx,
  size,
  {
    userImage = null,
    zoom = 1,
    pan = { x: 0, y: 0 },
    frame = null,
    placeholderSubtitle = 'Click below to select photo'
  } = {}
) {
  const win = resolveFramePhotoWindow(frame);
  const box = getWindowBoxPx(size, win);

  ctx.save();
  tracePhotoWindowPath(ctx, size, win);
  ctx.clip();

  ctx.fillStyle = win.bgColor || '#120824';
  ctx.fillRect(0, 0, size, size);

  if (userImage) {
    const imgW = Math.max(userImage.width || 1, 1);
    const imgH = Math.max(userImage.height || 1, 1);
    const imgAspect = imgW / imgH;
    const winAspect = box.w / Math.max(box.h, 1);

    // Cover-fit the window bounds with a small 6% bleed margin for clean edges
    let baseW;
    let baseH;
    if (imgAspect > winAspect) {
      baseH = box.h * 1.06;
      baseW = baseH * imgAspect;
    } else {
      baseW = box.w * 1.06;
      baseH = baseW / imgAspect;
    }

    const drawW = baseW * zoom;
    const drawH = baseH * zoom;
    const drawX = box.cx - drawW / 2 + (pan?.x || 0);
    const drawY = box.cy - drawH / 2 + (pan?.y || 0);
    ctx.drawImage(userImage, drawX, drawY, drawW, drawH);
  } else {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
    ctx.lineWidth = 2;
    ctx.stroke();

    const fontScale = clamp(box.w / (size * 0.8), 0.55, 1.15);
    ctx.fillStyle = '#FFD700';
    ctx.font = `bold ${Math.round(13 * fontScale)}px JetBrains Mono, monospace`;
    ctx.textAlign = 'center';
    ctx.fillText('[UPLOAD PHOTO]', box.cx, box.cy - Math.round(6 * fontScale));

    if (placeholderSubtitle) {
      ctx.fillStyle = '#A1A1AA';
      ctx.font = `${Math.round(11 * fontScale)}px Outfit, sans-serif`;
      ctx.fillText(placeholderSubtitle, box.cx, box.cy + Math.round(14 * fontScale));
    }
  }

  ctx.restore();
  return win;
}

/**
 * Draws the dashed gold editor wireframe & resize handle inside /admin only.
 */
export function drawPhotoWindowEditorOverlay(ctx, size, rawWin) {
  const win = normalizePhotoWindow(rawWin);
  if (win.shape === 'none') return;

  const box = getWindowBoxPx(size, win);

  // Dashed shape contour
  ctx.save();
  tracePhotoWindowPath(ctx, size, win);
  ctx.setLineDash([6, 4]);
  ctx.strokeStyle = '#FFD700';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();

  // Subtle bounding box + corner resize handle
  ctx.save();
  ctx.translate(box.cx, box.cy);
  ctx.rotate((win.rotation * Math.PI) / 180);

  const hw = box.w / 2;
  const hh = box.h / 2;
  ctx.setLineDash([3, 4]);
  ctx.strokeStyle = 'rgba(139, 92, 246, 0.75)';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(-hw, -hh, box.w, box.h);

  // Center crosshair
  ctx.setLineDash([]);
  ctx.strokeStyle = 'rgba(255, 215, 0, 0.8)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-6, 0);
  ctx.lineTo(6, 0);
  ctx.moveTo(0, -6);
  ctx.lineTo(0, 6);
  ctx.stroke();

  // Bottom-right corner resize grip
  ctx.fillStyle = '#FFD700';
  ctx.strokeStyle = '#0a0414';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(hw, hh, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}
