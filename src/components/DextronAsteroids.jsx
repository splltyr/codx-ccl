import React, { useEffect, useRef, useState } from 'react';
import {
  RotateCcw,
  Gamepad2,
  ChevronLeft,
  ChevronRight,
  Flame,
  Crosshair
} from 'lucide-react';
import { cyberAudio } from '../utils/audioSynth';

const BEST_SCORE_KEY = 'codx_asteroids_best';
const W = 248;
const H = 176;
const MAX_BULLETS = 6;
const MAX_ASTEROIDS = 18;
const MAX_PARTICLES = 24;
const SHIP_RADIUS = 7;

const ASTEROID_RADII = { 3: 18, 2: 11, 1: 6 };
const ASTEROID_SCORES = { 3: 20, 2: 50, 1: 100 };

function readBestScore() {
  try {
    const val = parseInt(localStorage.getItem(BEST_SCORE_KEY) || '0', 10);
    return Number.isFinite(val) && val > 0 ? val : 0;
  } catch {
    return 0;
  }
}

function saveBestScore(score) {
  try {
    localStorage.setItem(BEST_SCORE_KEY, String(score));
  } catch {
    // ignore storage errors
  }
}

// Tiny procedural Web Audio pip/pop respecting cyberAudio.isMuted (zero external files)
function playVectorSfx(kind) {
  try {
    if (cyberAudio.isMuted || !cyberAudio.ctx || cyberAudio.ctx.state !== 'running') return;
    const ctx = cyberAudio.ctx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    if (kind === 'fire') {
      osc.type = 'square';
      osc.frequency.setValueAtTime(880, now);
      osc.frequency.exponentialRampToValueAtTime(240, now + 0.065);
      gain.gain.setValueAtTime(0.018, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.07);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.075);
    } else if (kind === 'pop') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(190, now);
      osc.frequency.exponentialRampToValueAtTime(52, now + 0.13);
      gain.gain.setValueAtTime(0.032, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.145);
    } else if (kind === 'hit') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(150, now);
      osc.frequency.exponentialRampToValueAtTime(38, now + 0.28);
      gain.gain.setValueAtTime(0.03, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.29);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.3);
    }
  } catch {
    // ignore audio policy issues
  }
}

function createAsteroid(sizeTier, x, y, wave) {
  const radius = ASTEROID_RADII[sizeTier] || 11;
  const sides = sizeTier === 3 ? 9 : sizeTier === 2 ? 7 : 6;
  const verts = [];
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2;
    const jitter = 0.72 + Math.random() * 0.44;
    verts.push({
      x: Math.cos(a) * radius * jitter,
      y: Math.sin(a) * radius * jitter
    });
  }
  const angle = Math.random() * Math.PI * 2;
  const speedBase = sizeTier === 3 ? 22 : sizeTier === 2 ? 36 : 52;
  const speedBoost = Math.min(26, (wave - 1) * 4);
  const speed = speedBase + Math.random() * 14 + speedBoost;

  return {
    x,
    y,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    rot: Math.random() * Math.PI * 2,
    vRot: (Math.random() - 0.5) * 1.9,
    size: sizeTier,
    r: radius,
    verts
  };
}

function wrapCoord(val, max) {
  if (val < 0) return val + max;
  if (val >= max) return val - max;
  return val;
}

function isEditableElement(el) {
  if (!el) return false;
  const tag = el.tagName ? el.tagName.toUpperCase() : '';
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || Boolean(el.isContentEditable);
}

export default function DextronAsteroids({ onClose }) {
  const canvasRef = useRef(null);
  const [hud, setHud] = useState(() => ({
    score: 0,
    wave: 1,
    lives: 3,
    best: readBestScore(),
    gameOver: false
  }));

  const inputRef = useRef({
    left: false,
    right: false,
    thrust: false,
    fire: false
  });
  const resetActionRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const state = {
      ship: { x: W / 2, y: H / 2, vx: 0, vy: 0, angle: -Math.PI / 2, invuln: 2.0 },
      bullets: [],
      asteroids: [],
      particles: [],
      score: 0,
      wave: 1,
      lives: 3,
      best: readBestScore(),
      fireCooldown: 0,
      flickerTime: 0,
      gameOver: false
    };

    const syncHud = () => {
      setHud({
        score: state.score,
        wave: state.wave,
        lives: state.lives,
        best: state.best,
        gameOver: state.gameOver
      });
    };

    const spawnSparks = (x, y, count, color) => {
      for (let i = 0; i < count; i++) {
        if (state.particles.length >= MAX_PARTICLES) {
          state.particles.shift();
        }
        const a = Math.random() * Math.PI * 2;
        const spd = 24 + Math.random() * 68;
        state.particles.push({
          x,
          y,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          life: 0.25 + Math.random() * 0.25,
          maxLife: 0.5,
          color
        });
      }
    };

    const spawnWave = (waveNum) => {
      state.asteroids.length = 0;
      const count = Math.min(8, 3 + waveNum);
      for (let i = 0; i < count; i++) {
        let ax = Math.random() * W;
        let ay = Math.random() * H;
        let tries = 0;
        while (Math.hypot(ax - state.ship.x, ay - state.ship.y) < 58 && tries < 10) {
          ax = Math.random() * W;
          ay = Math.random() * H;
          tries += 1;
        }
        state.asteroids.push(createAsteroid(3, ax, ay, waveNum));
      }
    };

    const resetGame = () => {
      state.ship = { x: W / 2, y: H / 2, vx: 0, vy: 0, angle: -Math.PI / 2, invuln: 2.0 };
      state.bullets.length = 0;
      state.particles.length = 0;
      state.score = 0;
      state.wave = 1;
      state.lives = 3;
      state.fireCooldown = 0;
      state.gameOver = false;
      spawnWave(1);
      syncHud();
    };
    resetActionRef.current = resetGame;

    spawnWave(1);
    syncHud();

    const tryFire = () => {
      if (state.gameOver || state.fireCooldown > 0 || state.bullets.length >= MAX_BULLETS) return;
      const s = state.ship;
      const cos = Math.cos(s.angle);
      const sin = Math.sin(s.angle);
      state.bullets.push({
        x: wrapCoord(s.x + cos * 9, W),
        y: wrapCoord(s.y + sin * 9, H),
        vx: cos * 195 + s.vx * 0.25,
        vy: sin * 195 + s.vy * 0.25,
        life: 0.9
      });
      state.fireCooldown = 0.2;
      playVectorSfx('fire');
    };

    const onKeyDown = (e) => {
      if (isEditableElement(document.activeElement)) return;
      const k = e.key;
      if (k === 'ArrowLeft' || k === 'a' || k === 'A') {
        inputRef.current.left = true;
        e.preventDefault();
      } else if (k === 'ArrowRight' || k === 'd' || k === 'D') {
        inputRef.current.right = true;
        e.preventDefault();
      } else if (k === 'ArrowUp' || k === 'w' || k === 'W') {
        inputRef.current.thrust = true;
        e.preventDefault();
      } else if (k === ' ' || k === 'Spacebar') {
        e.preventDefault();
        if (state.gameOver) {
          resetGame();
        } else {
          inputRef.current.fire = true;
        }
      } else if (k === 'Enter' && state.gameOver) {
        e.preventDefault();
        resetGame();
      }
    };

    const onKeyUp = (e) => {
      const k = e.key;
      if (k === 'ArrowLeft' || k === 'a' || k === 'A') inputRef.current.left = false;
      else if (k === 'ArrowRight' || k === 'd' || k === 'D') inputRef.current.right = false;
      else if (k === 'ArrowUp' || k === 'w' || k === 'W') inputRef.current.thrust = false;
      else if (k === ' ' || k === 'Spacebar') inputRef.current.fire = false;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    let rafId = 0;
    let lastTime = performance.now();
    let isDisposed = false;
    let isPausedByVisibility = document.visibilityState === 'hidden';

    const update = (dt) => {
      state.flickerTime += dt;
      if (state.fireCooldown > 0) state.fireCooldown -= dt;

      // Update particles (micro line sparks)
      for (let i = state.particles.length - 1; i >= 0; i--) {
        const p = state.particles[i];
        p.x = wrapCoord(p.x + p.vx * dt, W);
        p.y = wrapCoord(p.y + p.vy * dt, H);
        p.life -= dt;
        if (p.life <= 0) state.particles.splice(i, 1);
      }

      // Move asteroids
      for (let i = 0; i < state.asteroids.length; i++) {
        const a = state.asteroids[i];
        a.x = wrapCoord(a.x + a.vx * dt, W);
        a.y = wrapCoord(a.y + a.vy * dt, H);
        a.rot += a.vRot * dt;
      }

      if (state.gameOver) return;

      const s = state.ship;
      if (s.invuln > 0) s.invuln = Math.max(0, s.invuln - dt);

      const ctrl = inputRef.current;
      const turnRate = 3.9;
      if (ctrl.left) s.angle -= turnRate * dt;
      if (ctrl.right) s.angle += turnRate * dt;

      if (ctrl.thrust) {
        const accel = 155;
        s.vx += Math.cos(s.angle) * accel * dt;
        s.vy += Math.sin(s.angle) * accel * dt;
      }

      // Gentle space drag & speed cap
      const drag = Math.pow(0.45, dt);
      s.vx *= drag;
      s.vy *= drag;
      const spd = Math.hypot(s.vx, s.vy);
      if (spd > 135) {
        s.vx = (s.vx / spd) * 135;
        s.vy = (s.vy / spd) * 135;
      }

      s.x = wrapCoord(s.x + s.vx * dt, W);
      s.y = wrapCoord(s.y + s.vy * dt, H);

      if (ctrl.fire) tryFire();

      // Update bullets & bullet-asteroid collisions
      for (let i = state.bullets.length - 1; i >= 0; i--) {
        const b = state.bullets[i];
        b.x = wrapCoord(b.x + b.vx * dt, W);
        b.y = wrapCoord(b.y + b.vy * dt, H);
        b.life -= dt;
        if (b.life <= 0) {
          state.bullets.splice(i, 1);
          continue;
        }

        let hit = false;
        for (let j = state.asteroids.length - 1; j >= 0; j--) {
          const a = state.asteroids[j];
          if (Math.hypot(b.x - a.x, b.y - a.y) <= a.r + 2) {
            hit = true;
            state.asteroids.splice(j, 1);
            spawnSparks(a.x, a.y, a.size === 3 ? 6 : 4, a.size === 1 ? '#FFD700' : '#c4b5fd');
            playVectorSfx('pop');

            state.score += ASTEROID_SCORES[a.size] || 20;
            if (state.score > state.best) {
              state.best = state.score;
              saveBestScore(state.best);
            }

            if (a.size > 1 && state.asteroids.length < MAX_ASTEROIDS) {
              const nextSize = a.size - 1;
              state.asteroids.push(createAsteroid(nextSize, a.x, a.y, state.wave));
              if (state.asteroids.length < MAX_ASTEROIDS) {
                state.asteroids.push(createAsteroid(nextSize, a.x, a.y, state.wave));
              }
            }

            syncHud();
            break;
          }
        }
        if (hit) state.bullets.splice(i, 1);
      }

      // Ship-asteroid collision
      if (s.invuln <= 0) {
        for (let i = 0; i < state.asteroids.length; i++) {
          const a = state.asteroids[i];
          if (Math.hypot(s.x - a.x, s.y - a.y) < a.r + SHIP_RADIUS - 3) {
            spawnSparks(s.x, s.y, 10, '#FFD700');
            playVectorSfx('hit');
            state.lives -= 1;
            if (state.lives <= 0) {
              state.lives = 0;
              state.gameOver = true;
            } else {
              state.ship = { x: W / 2, y: H / 2, vx: 0, vy: 0, angle: -Math.PI / 2, invuln: 2.2 };
            }
            syncHud();
            break;
          }
        }
      }

      // Wave cleared
      if (state.asteroids.length === 0) {
        state.wave += 1;
        state.ship.invuln = Math.max(state.ship.invuln, 1.2);
        spawnWave(state.wave);
        syncHud();
      }
    };

    const render = () => {
      // Deep space background (no shadowBlur for crisp 60/120Hz iOS WebKit performance)
      ctx.fillStyle = '#0a0414';
      ctx.fillRect(0, 0, W, H);

      // Subtle static hairline grid border dots
      ctx.fillStyle = 'rgba(139, 92, 246, 0.22)';
      ctx.fillRect(14, 18, 1, 1);
      ctx.fillRect(W - 22, 26, 1, 1);
      ctx.fillRect(58, H - 30, 1, 1);
      ctx.fillRect(W - 64, H - 20, 1, 1);
      ctx.fillRect(128, 42, 1, 1);
      ctx.fillRect(34, 96, 1, 1);
      ctx.fillRect(204, 112, 1, 1);

      // Asteroids (thin violet/lilac wireframe polygons)
      ctx.strokeStyle = '#8B5CF6';
      ctx.lineWidth = 1.5;
      for (let i = 0; i < state.asteroids.length; i++) {
        const a = state.asteroids[i];
        ctx.save();
        ctx.translate(a.x, a.y);
        ctx.rotate(a.rot);
        ctx.beginPath();
        const v0 = a.verts[0];
        ctx.moveTo(v0.x, v0.y);
        for (let k = 1; k < a.verts.length; k++) {
          ctx.lineTo(a.verts[k].x, a.verts[k].y);
        }
        ctx.closePath();
        ctx.stroke();
        ctx.restore();
      }

      // Micro line-spark bursts
      ctx.lineWidth = 1.2;
      for (let i = 0; i < state.particles.length; i++) {
        const p = state.particles[i];
        ctx.globalAlpha = Math.max(0.15, p.life / p.maxLife);
        ctx.strokeStyle = p.color;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 0.04, p.y - p.vy * 0.04);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;

      // Crisp white/gold projectiles
      ctx.fillStyle = '#FFFFFF';
      for (let i = 0; i < state.bullets.length; i++) {
        const b = state.bullets[i];
        ctx.fillRect(b.x - 1.25, b.y - 1.25, 2.5, 2.5);
      }

      // Player triangle ship (champagne gold wireframe)
      const s = state.ship;
      const blinkSkip = s.invuln > 0 && Math.floor(s.invuln * 10) % 2 === 0;
      if (!state.gameOver && !blinkSkip) {
        ctx.save();
        ctx.translate(s.x, s.y);
        ctx.rotate(s.angle);

        ctx.strokeStyle = '#FFD700';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(9, 0);
        ctx.lineTo(-7, -5.5);
        ctx.lineTo(-4, 0);
        ctx.lineTo(-7, 5.5);
        ctx.closePath();
        ctx.stroke();

        // Tiny thruster flicker
        if (inputRef.current.thrust && Math.floor(state.flickerTime * 28) % 2 === 0) {
          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(-5.5, -2.5);
          ctx.lineTo(-10.5, 0);
          ctx.lineTo(-5.5, 2.5);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Clean vector GAME OVER overlay inside canvas
      if (state.gameOver) {
        ctx.fillStyle = 'rgba(10, 4, 20, 0.72)';
        ctx.fillRect(0, 0, W, H);
        ctx.textAlign = 'center';
        ctx.font = 'bold 14px "JetBrains Mono", monospace';
        ctx.fillStyle = '#FFD700';
        ctx.fillText('GAME OVER', W / 2, H / 2 - 12);
        ctx.font = '10px "JetBrains Mono", monospace';
        ctx.fillStyle = '#e2e8f0';
        ctx.fillText(`SCORE ${state.score}  •  HI ${state.best}`, W / 2, H / 2 + 6);
        ctx.fillStyle = '#c4b5fd';
        ctx.fillText('TAP RETRY OR PRESS SPACE', W / 2, H / 2 + 24);
      }
    };

    const tick = (now) => {
      if (isDisposed || isPausedByVisibility) return;
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      update(dt);
      render();
      rafId = requestAnimationFrame(tick);
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        isPausedByVisibility = true;
        cancelAnimationFrame(rafId);
        inputRef.current.left = false;
        inputRef.current.right = false;
        inputRef.current.thrust = false;
        inputRef.current.fire = false;
      } else if (isPausedByVisibility && !isDisposed) {
        isPausedByVisibility = false;
        lastTime = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    if (!isPausedByVisibility) {
      rafId = requestAnimationFrame(tick);
    } else {
      render();
    }

    return () => {
      isDisposed = true;
      cancelAnimationFrame(rafId);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      resetActionRef.current = null;
    };
  }, []);

  const setControl = (key, active) => {
    inputRef.current[key] = active;
  };

  const makeHoldHandlers = (key) => ({
    onPointerDown: (e) => {
      e.preventDefault();
      e.stopPropagation();
      setControl(key, true);
    },
    onPointerUp: () => setControl(key, false),
    onPointerCancel: () => setControl(key, false),
    onPointerLeave: () => setControl(key, false)
  });

  const handleRestart = () => {
    cyberAudio.playClick();
    if (resetActionRef.current) resetActionRef.current();
  };

  return (
    <div
      className="w-[272px] max-w-[calc(100vw-1.5rem)] p-2.5 rounded-2xl bg-[#110b1c]/95 border border-white/[0.1] shadow-[0_12px_36px_rgba(0,0,0,0.85)] backdrop-blur-xl mb-2.5 select-none"
      role="region"
      aria-label="Dex Asteroids vector space shooter"
    >
      {/* Compact Header */}
      <div className="flex items-center justify-between gap-1.5 pb-1.5 mb-1.5 border-b border-white/[0.08] text-[11px]">
        <div className="flex items-center gap-1.5 text-[#f3f1f7] font-semibold min-w-0">
          <Gamepad2 className="w-3.5 h-3.5 text-[#d9b85b] shrink-0" aria-hidden="true" />
          <span className="truncate">Asteroids</span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <span className="px-1.5 py-0.5 rounded bg-white/[0.05] border border-white/[0.08] text-[#a8a0b8] font-mono text-[10px]">
            HI {hud.best}
          </span>
          <button
            type="button"
            onClick={handleRestart}
            aria-label="Restart Asteroids"
            title="Restart"
            className="p-1 rounded hover:bg-white/10 text-slate-400 hover:text-white cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => {
              cyberAudio.playClick();
              onClose();
            }}
            aria-label="Back to Q&A"
            title="Back to Q&A"
            className="px-1.5 py-0.5 rounded hover:bg-white/10 text-[#a8a0b8] hover:text-white text-[10px] font-medium cursor-pointer whitespace-nowrap"
          >
            Back to Q&amp;A
          </button>
        </div>
      </div>

      {/* Score / Wave / Lives Strip */}
      <div className="flex items-center justify-between text-[10px] font-mono mb-1.5 px-0.5">
        <span className="text-[#FFD700] font-bold tabular-nums">SCR {hud.score}</span>
        <span className="text-[#c4b5fd]">W{hud.wave}</span>
        <span className="flex items-center gap-1" aria-label={`Lives remaining: ${hud.lives}`}>
          {[0, 1, 2].map((idx) => (
            <span
              key={idx}
              className={`w-1.5 h-1.5 rounded-full ${
                idx < hud.lives ? 'bg-[#FFD700]' : 'bg-white/15'
              }`}
              aria-hidden="true"
            />
          ))}
        </span>
      </div>

      {/* Pure Vector 248x176 Canvas */}
      <div className="relative rounded-xl border border-violet-500/35 overflow-hidden bg-[#0a0414]">
        <canvas
          ref={canvasRef}
          onClick={() => {
            if (hud.gameOver) handleRestart();
          }}
          style={{ touchAction: 'none', width: '100%', height: 'auto', display: 'block' }}
          aria-label="Asteroids game canvas"
        />
        {hud.gameOver && (
          <button
            type="button"
            onClick={handleRestart}
            className="absolute bottom-2.5 left-1/2 -translate-x-1/2 px-3 py-1 rounded-lg bg-[#FFD700] text-[#0a0414] font-mono text-[10px] font-bold cursor-pointer hover:bg-[#ffe44d] active:scale-95"
          >
            RETRY
          </button>
        )}
      </div>

      {/* Compact Non-Overlapping Touch / Mouse Controls */}
      <div className="grid grid-cols-4 gap-1.5 mt-2 font-mono text-[9px]">
        <button
          type="button"
          {...makeHoldHandlers('left')}
          style={{ touchAction: 'none' }}
          aria-label="Rotate Left"
          className="h-8 rounded-lg bg-white/[0.06] active:bg-violet-500/40 border border-white/15 text-slate-200 flex items-center justify-center gap-0.5 cursor-pointer select-none"
        >
          <ChevronLeft className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>ROT</span>
        </button>
        <button
          type="button"
          {...makeHoldHandlers('right')}
          style={{ touchAction: 'none' }}
          aria-label="Rotate Right"
          className="h-8 rounded-lg bg-white/[0.06] active:bg-violet-500/40 border border-white/15 text-slate-200 flex items-center justify-center gap-0.5 cursor-pointer select-none"
        >
          <span>ROT</span>
          <ChevronRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        </button>
        <button
          type="button"
          {...makeHoldHandlers('thrust')}
          style={{ touchAction: 'none' }}
          aria-label="Thrust"
          className="h-8 rounded-lg bg-violet-500/20 active:bg-violet-500/50 border border-violet-400/35 text-[#ddd6fe] flex items-center justify-center gap-0.5 cursor-pointer select-none"
        >
          <Flame className="w-3 h-3 shrink-0" aria-hidden="true" />
          <span>THR</span>
        </button>
        <button
          type="button"
          {...makeHoldHandlers('fire')}
          style={{ touchAction: 'none' }}
          aria-label="Fire Laser"
          className="h-8 rounded-lg bg-[#FFD700]/20 active:bg-[#FFD700]/45 border border-[#FFD700]/50 text-[#FFD700] font-bold flex items-center justify-center gap-0.5 cursor-pointer select-none"
        >
          <Crosshair className="w-3 h-3 shrink-0" aria-hidden="true" />
          <span>FIRE</span>
        </button>
      </div>
    </div>
  );
}
