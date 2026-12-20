import React, { useEffect, useRef, useState } from 'react';
import { X, RotateCcw, Gamepad2 } from 'lucide-react';
import { cyberAudio } from '../utils/audioSynth';

const BEST_SCORE_KEY = 'codx_dextron_pong_best_v1';
const W = 240;
const H = 150;
const PADDLE_W = 5;
const PADDLE_H = 34;
const BALL_R = 4;

function readBestScore() {
  try {
    const val = parseInt(localStorage.getItem(BEST_SCORE_KEY) || '0', 10);
    return Number.isFinite(val) && val > 0 ? val : 0;
  } catch {
    return 0;
  }
}

export default function DextronPong({ onClose }) {
  const canvasRef = useRef(null);
  const [scores, setScores] = useState({ you: 0, cpu: 0 });
  const [bestScore, setBestScore] = useState(() => readBestScore());

  // Mutable simulation state inside ref so animation never triggers React re-renders per frame
  const simRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    const state = {
      playerY: (H - PADDLE_H) / 2,
      cpuY: (H - PADDLE_H) / 2,
      ballX: W / 2,
      ballY: H / 2,
      vx: 2.05,
      vy: 1.35,
      you: 0,
      cpu: 0,
      best: readBestScore(),
    };
    simRef.current = state;

    const resetBall = (dirX) => {
      state.ballX = W / 2;
      state.ballY = H / 2;
      state.vx = dirX * 2.05;
      state.vy = (Math.random() > 0.5 ? 1 : -1) * (1.1 + Math.random() * 0.65);
    };

    let rafId = 0;
    const tick = () => {
      // 1. Move Ball
      state.ballX += state.vx;
      state.ballY += state.vy;

      // Top / bottom bounce
      if (state.ballY - BALL_R <= 0) {
        state.ballY = BALL_R;
        state.vy = Math.abs(state.vy);
      } else if (state.ballY + BALL_R >= H) {
        state.ballY = H - BALL_R;
        state.vy = -Math.abs(state.vy);
      }

      // Left paddle collision (Player - Violet)
      const pX = 8;
      if (
        state.vx < 0 &&
        state.ballX - BALL_R <= pX + PADDLE_W &&
        state.ballX + BALL_R >= pX &&
        state.ballY >= state.playerY - 2 &&
        state.ballY <= state.playerY + PADDLE_H + 2
      ) {
        const hitRel = (state.ballY - (state.playerY + PADDLE_H / 2)) / (PADDLE_H / 2);
        const speed = Math.min(3.7, Math.hypot(state.vx, state.vy) * 1.045);
        const angle = hitRel * (Math.PI / 3.2);
        state.vx = Math.abs(speed * Math.cos(angle));
        state.vy = speed * Math.sin(angle);
        state.ballX = pX + PADDLE_W + BALL_R;
        cyberAudio.playClick();
      }

      // Right paddle CPU AI (Gentle so players can rally & win)
      const cpuCenter = state.cpuY + PADDLE_H / 2;
      const diff = state.ballY - cpuCenter;
      state.cpuY += Math.max(-1.65, Math.min(1.65, diff * 0.14));
      state.cpuY = Math.max(2, Math.min(H - PADDLE_H - 2, state.cpuY));

      // Right paddle collision (CPU - Gold)
      const cX = W - 8 - PADDLE_W;
      if (
        state.vx > 0 &&
        state.ballX + BALL_R >= cX &&
        state.ballX - BALL_R <= cX + PADDLE_W &&
        state.ballY >= state.cpuY - 2 &&
        state.ballY <= state.cpuY + PADDLE_H + 2
      ) {
        const hitRel = (state.ballY - (state.cpuY + PADDLE_H / 2)) / (PADDLE_H / 2);
        const speed = Math.min(3.7, Math.hypot(state.vx, state.vy) * 1.04);
        const angle = hitRel * (Math.PI / 3.2);
        state.vx = -Math.abs(speed * Math.cos(angle));
        state.vy = speed * Math.sin(angle);
        state.ballX = cX - BALL_R;
        cyberAudio.playClick();
      }

      // Scoring
      if (state.ballX < -BALL_R) {
        state.cpu += 1;
        setScores({ you: state.you, cpu: state.cpu });
        resetBall(1);
      } else if (state.ballX > W + BALL_R) {
        state.you += 1;
        cyberAudio.playChime(783.99, 0.22);
        if (state.you > state.best) {
          state.best = state.you;
          setBestScore(state.best);
          try {
            localStorage.setItem(BEST_SCORE_KEY, String(state.best));
          } catch {}
        }
        setScores({ you: state.you, cpu: state.cpu });
        resetBall(-1);
      }

      // 2. Render frame onto tiny 240x150 Canvas
      ctx.fillStyle = '#080312';
      ctx.fillRect(0, 0, W, H);

      // Dashed center divider
      ctx.strokeStyle = 'rgba(255, 215, 0, 0.18)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(W / 2, 4);
      ctx.lineTo(W / 2, H - 4);
      ctx.stroke();
      ctx.setLineDash([]);

      // Player Paddle (Violet)
      ctx.fillStyle = '#8B5CF6';
      ctx.fillRect(pX, state.playerY, PADDLE_W, PADDLE_H);

      // CPU Paddle (Gold)
      ctx.fillStyle = '#FFD700';
      ctx.fillRect(cX, state.cpuY, PADDLE_W, PADDLE_H);

      // Ball (Gold/White glow dot)
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(state.ballX, state.ballY, BALL_R, 0, Math.PI * 2);
      ctx.fill();

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      simRef.current = null;
    };
  }, []);

  const updatePaddleFromClientY = (clientY) => {
    const canvas = canvasRef.current;
    const state = simRef.current;
    if (!canvas || !state) return;
    const rect = canvas.getBoundingClientRect();
    if (!rect.height) return;
    const relY = ((clientY - rect.top) / rect.height) * H;
    state.playerY = Math.max(2, Math.min(H - PADDLE_H - 2, relY - PADDLE_H / 2));
  };

  const handleReset = () => {
    cyberAudio.playClick();
    if (simRef.current) {
      simRef.current.you = 0;
      simRef.current.cpu = 0;
      simRef.current.ballX = W / 2;
      simRef.current.ballY = H / 2;
    }
    setScores({ you: 0, cpu: 0 });
  };

  return (
    <div
      className="w-[262px] max-w-[calc(100vw-1.5rem)] p-2.5 rounded-2xl bg-[#0e071c]/95 border border-[#FFD700]/45 shadow-[0_12px_36px_rgba(0,0,0,0.85)] backdrop-blur-xl mb-2.5"
      role="region"
      aria-label="Dextron Pong Minigame"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-white/10 font-mono text-[10px]">
        <div className="flex items-center gap-1.5 text-[#FFD700] font-bold">
          <Gamepad2 className="w-3.5 h-3.5 text-[#FFD700]" aria-hidden="true" />
          <span>DEXTRON PONG</span>
        </div>

        <div className="flex items-center gap-1">
          <span className="px-1.5 py-0.5 rounded bg-purple-500/20 border border-purple-400/30 text-[#c4b5fd]">
            BEST {bestScore}
          </span>
          <button
            type="button"
            onClick={handleReset}
            aria-label="Reset Pong score"
            title="Reset score"
            className="p-1 rounded hover:bg-white/10 text-slate-400 hover:text-white cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={() => {
              cyberAudio.playClick();
              onClose();
            }}
            aria-label="Close Dextron Pong"
            title="Close Pong"
            className="p-1 rounded hover:bg-white/10 text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Live Score Strip */}
      <div className="flex items-center justify-between text-[11px] font-mono mb-1.5 px-1">
        <span className="text-[#c4b5fd] font-bold">YOU: {scores.you}</span>
        <span className="text-slate-500 text-[9px]">MOVE OR DRAG</span>
        <span className="text-[#FFD700] font-bold">CPU: {scores.cpu}</span>
      </div>

      {/* Zero-React-Render 240x150 Canvas */}
      <canvas
        ref={canvasRef}
        width={W}
        height={H}
        onPointerMove={(e) => updatePaddleFromClientY(e.clientY)}
        onPointerDown={(e) => updatePaddleFromClientY(e.clientY)}
        onTouchMove={(e) => {
          if (e.touches && e.touches[0]) {
            updatePaddleFromClientY(e.touches[0].clientY);
          }
        }}
        style={{ touchAction: 'none' }}
        className="w-full h-auto rounded-xl border border-white/15 bg-[#080312] cursor-ns-resize block"
      />
    </div>
  );
}
