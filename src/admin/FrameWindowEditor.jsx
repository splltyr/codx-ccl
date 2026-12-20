import React, { useEffect, useRef, useState, useCallback } from 'react';
import { RotateCcw, Lock, Unlock, Move } from 'lucide-react';
import {
  DEFAULT_PHOTO_WINDOW,
  PHOTO_WINDOW_SHAPES,
  normalizePhotoWindow,
  getWindowBoxPx,
  renderPhotoInWindow,
  drawPhotoWindowEditorOverlay
} from '../utils/frameWindow';

const SHAPE_LABELS = {
  none: 'None (Full)',
  circle: 'Circle / Oval',
  square: 'Square / Rect',
  rounded: 'Rounded',
  star: 'Star',
  heart: 'Heart',
  hexagon: 'Hexagon',
  diamond: 'Diamond',
  arch: 'Arch'
};

function createSamplePortraitCanvas() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 300;
  c.height = 300;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  const grad = ctx.createLinearGradient(0, 0, 300, 300);
  grad.addColorStop(0, '#3b0764');
  grad.addColorStop(0.55, '#6d28d9');
  grad.addColorStop(1, '#1e1b4b');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 300, 300);

  // Subtle decorative glow behind silhouette
  const glow = ctx.createRadialGradient(150, 120, 15, 150, 125, 125);
  glow.addColorStop(0, 'rgba(255, 215, 0, 0.35)');
  glow.addColorStop(1, 'rgba(255, 215, 0, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 300, 300);

  // Stylized Tamaraw student portrait silhouette
  ctx.fillStyle = '#e2e8f0';
  ctx.beginPath();
  ctx.arc(150, 108, 44, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(64, 286);
  ctx.quadraticCurveTo(72, 184, 150, 184);
  ctx.quadraticCurveTo(228, 184, 236, 286);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = 'rgba(255, 215, 0, 0.85)';
  ctx.font = 'bold 11px JetBrains Mono, monospace';
  ctx.textAlign = 'center';
  ctx.fillText('SAMPLE PHOTO', 150, 272);

  return c;
}

export default function FrameWindowEditor({ value, onChange, overlayUrl = '', accentColor = '#8B5CF6' }) {
  const win = normalizePhotoWindow(value);
  const canvasRef = useRef(null);
  const sampleImgRef = useRef(null);
  const [overlayImg, setOverlayImg] = useState(null);
  const dragStateRef = useRef(null);

  useEffect(() => {
    if (!sampleImgRef.current) {
      sampleImgRef.current = createSamplePortraitCanvas();
    }
  }, []);

  useEffect(() => {
    if (!overlayUrl) {
      const t = setTimeout(() => setOverlayImg(null), 0);
      return () => clearTimeout(t);
    }
    let cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (!cancelled) setOverlayImg(img);
    };
    img.onerror = () => {
      if (!cancelled) setOverlayImg(null);
    };
    img.src = overlayUrl;
    return () => {
      cancelled = true;
    };
  }, [overlayUrl]);

  const drawPreview = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const size = canvas.width;

    // 1. Transparency checker backdrop
    ctx.clearRect(0, 0, size, size);
    const tile = 15;
    for (let y = 0; y < size; y += tile) {
      for (let x = 0; x < size; x += tile) {
        const dark = ((x / tile) + (y / tile)) % 2 === 0;
        ctx.fillStyle = dark ? '#0b0516' : '#140a26';
        ctx.fillRect(x, y, tile, tile);
      }
    }

    // 2. Clipped sample portrait using shared frameWindow renderer
    renderPhotoInWindow(ctx, size, {
      userImage: sampleImgRef.current,
      zoom: 1,
      pan: { x: 0, y: 0 },
      frame: { photoWindow: win },
      placeholderSubtitle: ''
    });

    // 3. Custom frame overlay (or subtle preview ring if no overlay uploaded yet)
    if (overlayImg) {
      ctx.drawImage(overlayImg, 0, 0, size, size);
    } else {
      ctx.save();
      ctx.strokeStyle = accentColor || '#8B5CF6';
      ctx.lineWidth = 3;
      ctx.strokeRect(4, 4, size - 8, size - 8);
      ctx.restore();
    }

    // 4. Dashed editor outline & drag grip
    drawPhotoWindowEditorOverlay(ctx, size, win);
  }, [win, overlayImg, accentColor]);

  useEffect(() => {
    drawPreview();
  }, [drawPreview]);

  const updateWin = (patch) => {
    const next = normalizePhotoWindow({ ...win, ...patch });
    if (onChange) onChange(next);
  };

  const getNormCoords = (clientX, clientY) => {
    const canvas = canvasRef.current;
    if (!canvas) return { nx: 0.5, ny: 0.5 };
    const rect = canvas.getBoundingClientRect();
    const nx = (clientX - rect.left) / Math.max(rect.width, 1);
    const ny = (clientY - rect.top) / Math.max(rect.height, 1);
    return { nx, ny };
  };

  const handlePointerDown = (e) => {
    if (win.shape === 'none') return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;

    const { nx, ny } = getNormCoords(e.clientX, e.clientY);
    const size = 300;
    const px = nx * size;
    const py = ny * size;
    const box = getWindowBoxPx(size, win);

    // Transform pointer into rotated local window frame to hit-test corner resize grip
    const rad = -(win.rotation * Math.PI) / 180;
    const dx = px - box.cx;
    const dy = py - box.cy;
    const lx = dx * Math.cos(rad) - dy * Math.sin(rad);
    const ly = dx * Math.sin(rad) + dy * Math.cos(rad);
    const handleDist = Math.hypot(lx - box.w / 2, ly - box.h / 2);

    const mode = handleDist <= 22 ? 'resize' : 'move';
    dragStateRef.current = {
      mode,
      startNx: nx,
      startNy: ny,
      origX: win.x,
      origY: win.y,
      origW: win.width,
      origH: win.height
    };

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch { }
  };

  const handlePointerMove = (e) => {
    const drag = dragStateRef.current;
    if (!drag) return;
    const { nx, ny } = getNormCoords(e.clientX, e.clientY);

    if (drag.mode === 'move') {
      updateWin({
        x: Math.min(1, Math.max(0, drag.origX + (nx - drag.startNx))),
        y: Math.min(1, Math.max(0, drag.origY + (ny - drag.startNy)))
      });
    } else {
      // Resize symmetrically from window center
      const halfW = Math.max(0.05, Math.abs(nx - drag.origX));
      const halfH = Math.max(0.05, Math.abs(ny - drag.origY));
      if (win.lockSquare) {
        const side = Math.min(1, Math.max(0.1, Math.max(halfW, halfH) * 2));
        updateWin({ width: side, height: side });
      } else {
        updateWin({
          width: Math.min(1, Math.max(0.1, halfW * 2)),
          height: Math.min(1, Math.max(0.1, halfH * 2))
        });
      }
    }
  };

  const handlePointerUp = (e) => {
    dragStateRef.current = null;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch { }
  };

  return (
    <div className="p-3.5 rounded-2xl bg-black/45 border border-purple-500/30 space-y-3 text-xs font-mono">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-bold text-[#FFD700] flex items-center gap-1.5">
          <Move className="w-3.5 h-3.5" aria-hidden="true" />
          <span>PHOTO WINDOW / CUTOUT EDITOR</span>
        </span>
        <button
          type="button"
          onClick={() => onChange && onChange({ ...DEFAULT_PHOTO_WINDOW, shape: win.shape === 'none' ? 'circle' : win.shape })}
          className="px-2 py-1 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-[10px] text-slate-300 hover:text-white flex items-center gap-1 cursor-pointer"
          title="Center & reset size to 80%"
        >
          <RotateCcw className="w-3 h-3" aria-hidden="true" />
          <span>CENTER & FIT</span>
        </button>
      </div>

      {/* Live Interactive Preview Canvas */}
      <div className="flex flex-col items-center gap-1.5">
        <canvas
          ref={canvasRef}
          width={300}
          height={300}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          style={{ touchAction: 'none' }}
          className={`w-full max-w-[250px] aspect-square rounded-xl border border-white/15 block ${
            win.shape === 'none' ? 'cursor-default' : 'cursor-move'
          }`}
        />
        <span className="text-[10px] text-slate-400 text-center">
          {win.shape === 'none'
            ? 'Full canvas behind frame (no cutout clip)'
            : 'Drag window to move, drag gold dot to resize'}
        </span>
      </div>

      {/* Shape Picker Pills */}
      <div>
        <div className="text-[10px] text-slate-400 mb-1.5">CUTOUT SHAPE:</div>
        <div className="flex flex-wrap gap-1.5">
          {PHOTO_WINDOW_SHAPES.map((shapeKey) => {
            const active = win.shape === shapeKey;
            return (
              <button
                key={shapeKey}
                type="button"
                onClick={() => updateWin({ shape: shapeKey })}
                className={`px-2 py-1 rounded-lg text-[10px] border transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#6D28D9] border-[#FFD700] text-white font-bold'
                    : 'bg-white/[0.04] border-white/10 text-slate-300 hover:border-purple-400/50'
                }`}
              >
                {SHAPE_LABELS[shapeKey]}
              </button>
            );
          })}
        </div>
      </div>

      {/* Geometry Controls (hidden when shape === 'none') */}
      {win.shape !== 'none' && (
        <div className="space-y-2.5 pt-2 border-t border-white/10">
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <div className="flex justify-between text-[10px] text-slate-300 mb-0.5">
                <span>CENTER X</span>
                <span className="text-[#FFD700]">{Math.round(win.x * 100)}%</span>
              </div>
              <input
                type="range"
                min="0"
                max="1"
                step="0.01"
                value={win.x}
                onChange={(e) => updateWin({ x: parseFloat(e.target.value) })}
                className="w-full accent-[#FFD700] cursor-pointer"
              />
            </div>
            <div>
              <div className="flex justify-between text-[10px] text-slate-300 mb-0.5">
                <span>CENTER Y</span>
                <span className="text-[#FFD700]">{Math.round(win.y * 100)}%</span>
              </div>
              <input
                type="range"
                min="0"
                max="1"
                step="0.01"
                value={win.y}
                onChange={(e) => updateWin({ y: parseFloat(e.target.value) })}
                className="w-full accent-[#FFD700] cursor-pointer"
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => updateWin({ lockSquare: !win.lockSquare, height: win.width })}
              className={`px-2.5 py-1 rounded-lg border text-[10px] flex items-center gap-1.5 cursor-pointer ${
                win.lockSquare
                  ? 'bg-purple-500/20 border-purple-400/50 text-purple-200'
                  : 'bg-white/[0.04] border-white/15 text-slate-300'
              }`}
            >
              {win.lockSquare ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
              <span>{win.lockSquare ? '1:1 Locked (Square)' : 'Free Width / Height (Oval/Rect)'}</span>
            </button>
          </div>

          {win.lockSquare ? (
            <div>
              <div className="flex justify-between text-[10px] text-slate-300 mb-0.5">
                <span>WINDOW SIZE</span>
                <span className="text-[#FFD700]">{Math.round(win.width * 100)}%</span>
              </div>
              <input
                type="range"
                min="0.1"
                max="1"
                step="0.01"
                value={win.width}
                onChange={(e) => {
                  const s = parseFloat(e.target.value);
                  updateWin({ width: s, height: s });
                }}
                className="w-full accent-[#FFD700] cursor-pointer"
              />
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <div className="flex justify-between text-[10px] text-slate-300 mb-0.5">
                  <span>WIDTH</span>
                  <span className="text-[#FFD700]">{Math.round(win.width * 100)}%</span>
                </div>
                <input
                  type="range"
                  min="0.1"
                  max="1"
                  step="0.01"
                  value={win.width}
                  onChange={(e) => updateWin({ width: parseFloat(e.target.value) })}
                  className="w-full accent-[#FFD700] cursor-pointer"
                />
              </div>
              <div>
                <div className="flex justify-between text-[10px] text-slate-300 mb-0.5">
                  <span>HEIGHT</span>
                  <span className="text-[#FFD700]">{Math.round(win.height * 100)}%</span>
                </div>
                <input
                  type="range"
                  min="0.1"
                  max="1"
                  step="0.01"
                  value={win.height}
                  onChange={(e) => updateWin({ height: parseFloat(e.target.value) })}
                  className="w-full accent-[#FFD700] cursor-pointer"
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <div className="flex justify-between items-center text-[10px] text-slate-300 mb-0.5">
                <span>ROTATION ({win.rotation} deg)</span>
                {win.rotation !== 0 && (
                  <button
                    type="button"
                    onClick={() => updateWin({ rotation: 0 })}
                    className="text-[9px] text-purple-300 underline cursor-pointer"
                  >
                    0 deg
                  </button>
                )}
              </div>
              <input
                type="range"
                min="-180"
                max="180"
                step="1"
                value={win.rotation}
                onChange={(e) => updateWin({ rotation: parseFloat(e.target.value) })}
                className="w-full accent-[#FFD700] cursor-pointer"
              />
            </div>

            <div>
              <div className="text-[10px] text-slate-300 mb-0.5">WINDOW FILL COLOR</div>
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={win.bgColor}
                  onChange={(e) => updateWin({ bgColor: e.target.value })}
                  className="glass-input w-full px-2 py-1 rounded-lg text-[10px] min-h-[30px]"
                />
                <input
                  type="color"
                  value={/^#[0-9a-fA-F]{6}$/.test(win.bgColor) ? win.bgColor : '#120824'}
                  onChange={(e) => updateWin({ bgColor: e.target.value })}
                  className="w-8 h-8 rounded-lg bg-transparent border border-white/20 cursor-pointer shrink-0"
                  aria-label="Window fill color"
                />
              </div>
            </div>
          </div>

          {win.shape === 'rounded' && (
            <div>
              <div className="flex justify-between text-[10px] text-slate-300 mb-0.5">
                <span>CORNER RADIUS</span>
                <span className="text-[#FFD700]">{Math.round(win.radius * 100)}%</span>
              </div>
              <input
                type="range"
                min="0"
                max="0.5"
                step="0.01"
                value={win.radius}
                onChange={(e) => updateWin({ radius: parseFloat(e.target.value) })}
                className="w-full accent-[#FFD700] cursor-pointer"
              />
            </div>
          )}

          {win.shape === 'star' && (
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <div className="flex justify-between text-[10px] text-slate-300 mb-0.5">
                  <span>STAR POINTS</span>
                  <span className="text-[#FFD700]">{win.points}</span>
                </div>
                <input
                  type="range"
                  min="4"
                  max="12"
                  step="1"
                  value={win.points}
                  onChange={(e) => updateWin({ points: parseInt(e.target.value, 10) })}
                  className="w-full accent-[#FFD700] cursor-pointer"
                />
              </div>
              <div>
                <div className="flex justify-between text-[10px] text-slate-300 mb-0.5">
                  <span>INNER RATIO</span>
                  <span className="text-[#FFD700]">{win.innerRatio.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min="0.2"
                  max="0.8"
                  step="0.01"
                  value={win.innerRatio}
                  onChange={(e) => updateWin({ innerRatio: parseFloat(e.target.value) })}
                  className="w-full accent-[#FFD700] cursor-pointer"
                />
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
