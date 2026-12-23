import React, { useState, useEffect, useRef, Suspense, lazy } from 'react';
import { motion, AnimatePresence, useSpring, useMotionValue, useTransform } from 'framer-motion';
import { Minus, X, Gamepad2, ArrowUpRight, MessageCircle, Mail } from 'lucide-react';
import { cyberAudio } from '../utils/audioSynth';
import { firebaseData } from '../services/firebaseService';
import {
  DEFAULT_DEX_GREETING,
  DEFAULT_DEX_QA_ITEMS,
  sanitizeDexActionTarget
} from '../utils/dexQa';
import ErrorBoundary from './ErrorBoundary';

const DextronAsteroids = lazy(() => import('./DextronAsteroids'));

function scrollToSection(sectionId) {
  const safeId = sanitizeDexActionTarget('scroll', sectionId);
  if (!safeId) return;
  const el = document.getElementById(safeId);
  if (el) {
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

export default function SkeletalMascot() {
  const [isOpen, setIsOpen] = useState(false);
  const [isGameOpen, setIsGameOpen] = useState(false);
  const [qaState, setQaState] = useState(() => {
    const cached = firebaseData.getCachedDexQa();
    if (cached) {
      return { greeting: cached.greeting, items: cached.items };
    }
    return {
      greeting: DEFAULT_DEX_GREETING,
      items: DEFAULT_DEX_QA_ITEMS
    };
  });
  const [hasLoadedRemote, setHasLoadedRemote] = useState(false);
  const [messages, setMessages] = useState([]);
  const [isBouncing, setIsBouncing] = useState(false);
  const containerRef = useRef(null);
  const threadEndRef = useRef(null);
  const bounceTimeoutRef = useRef(null);

  useEffect(() => {
    return () => {
      if (bounceTimeoutRef.current) clearTimeout(bounceTimeoutRef.current);
    };
  }, []);

  // Lazy-fetch site_config/dex_qa ONLY when Dex is opened (0 reads for visitors who never click Dex)
  useEffect(() => {
    if (!isOpen || hasLoadedRemote) return undefined;
    let cancelled = false;
    (async () => {
      const next = await firebaseData.fetchDexQaIfNeeded();
      if (cancelled) return;
      setQaState({
        greeting: next?.greeting || DEFAULT_DEX_GREETING,
        items: Array.isArray(next?.items) ? next.items : DEFAULT_DEX_QA_ITEMS
      });
      setHasLoadedRemote(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [isOpen, hasLoadedRemote]);

  // Close popup on Escape key
  useEffect(() => {
    if (!isOpen && !isGameOpen) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (isGameOpen) {
          setIsGameOpen(false);
        } else {
          setIsOpen(false);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isGameOpen]);

  // Auto-scroll Q&A thread when a new message is added
  useEffect(() => {
    if (isOpen && !isGameOpen && messages.length > 0 && threadEndRef.current) {
      threadEndRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [messages, isOpen, isGameOpen]);

  // Gentle cursor tracking only when popup is open on desktop (0% CPU when closed)
  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);
  const smoothX = useSpring(mouseX, { damping: 25, stiffness: 120, mass: 0.5 });
  const bodyRotate = useTransform(smoothX, [-300, 300], [-4, 4]);
  const bodyTranslateX = useTransform(smoothX, [-300, 300], [-4, 4]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleGlobalMouseMove = (e) => {
      if (!containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      const dx = Math.max(-300, Math.min(300, e.clientX - (rect.left + rect.width / 2)));
      const dy = Math.max(-300, Math.min(300, e.clientY - (rect.top + rect.height / 2)));
      mouseX.set(dx);
      mouseY.set(dy);
    };
    window.addEventListener('mousemove', handleGlobalMouseMove);
    return () => window.removeEventListener('mousemove', handleGlobalMouseMove);
  }, [isOpen, mouseX, mouseY]);

  const triggerBounce = () => {
    if (bounceTimeoutRef.current) clearTimeout(bounceTimeoutRef.current);
    setIsBouncing(true);
    bounceTimeoutRef.current = setTimeout(() => setIsBouncing(false), 380);
  };

  const handleToggleOpen = (e) => {
    if (e) e.stopPropagation();
    cyberAudio.playClick();
    if (isOpen) {
      setIsGameOpen(false);
      setIsOpen(false);
    } else {
      setIsOpen(true);
      triggerBounce();
    }
  };

  const handleAskQuestion = (item) => {
    cyberAudio.playClick();
    setMessages((prev) => [
      ...prev,
      { id: `${item.id}-${Date.now()}`, faq: item }
    ]);
    if (item.actionType === 'asteroids') {
      setIsGameOpen(true);
      return;
    }
    triggerBounce();
  };

  const handleClearThread = () => {
    cyberAudio.playClick();
    setMessages([]);
  };

  const visibleItems = (qaState.items || []).filter((item) => item && item.enabled !== false);

  const renderActionControl = (faq) => {
    const type = faq?.actionType || 'none';
    if (type === 'none') return null;

    if (type === 'scroll') {
      const targetId = sanitizeDexActionTarget('scroll', faq.actionTarget);
      if (!targetId) return null;
      return (
        <button
          type="button"
          onClick={() => {
            cyberAudio.playClick();
            scrollToSection(targetId);
          }}
          className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg bg-violet-500/20 hover:bg-violet-500/30 border border-violet-400/30 text-[#e9d5ff] text-[11px] font-medium cursor-pointer transition-colors"
        >
          <span>{faq.actionLabel || 'Jump to section'}</span>
          <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
        </button>
      );
    }

    if (type === 'route') {
      const href = sanitizeDexActionTarget('route', faq.actionTarget);
      if (!href) return null;
      return (
        <a
          href={href}
          onClick={() => cyberAudio.playClick()}
          className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg bg-[#d9b85b]/15 hover:bg-[#d9b85b]/25 border border-[#d9b85b]/35 text-[#e5c870] text-[11px] font-medium transition-colors"
        >
          <span>{faq.actionLabel || 'Open page'}</span>
          <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
        </a>
      );
    }

    if (type === 'asteroids') {
      return (
        <button
          type="button"
          onClick={() => {
            cyberAudio.playClick();
            setIsGameOpen(true);
          }}
          className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg bg-[#d9b85b]/15 hover:bg-[#d9b85b]/25 border border-[#d9b85b]/35 text-[#e5c870] text-[11px] font-medium cursor-pointer transition-colors"
        >
          <Gamepad2 className="w-3 h-3" aria-hidden="true" />
          <span>{faq.actionLabel || 'Play Asteroids'}</span>
        </button>
      );
    }

    if (type === 'url') {
      const safeUrl = sanitizeDexActionTarget('url', faq.actionTarget);
      if (!safeUrl) return null;
      const isMail = /^mailto:/i.test(safeUrl);
      return (
        <a
          href={safeUrl}
          target={isMail ? undefined : '_blank'}
          rel={isMail ? undefined : 'noopener noreferrer'}
          onClick={() => cyberAudio.playClick()}
          className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.09] text-[#f3f1f7] text-[11px] font-medium transition-colors"
        >
          {isMail && <Mail className="w-3 h-3 text-[#d9b85b]" aria-hidden="true" />}
          <span>{faq.actionLabel || (isMail ? 'Send email' : 'Open link')}</span>
          {!isMail && <ArrowUpRight className="w-3 h-3 text-[#a8a0b8]" aria-hidden="true" />}
        </a>
      );
    }

    return null;
  };

  return (
    <div
      ref={containerRef}
      className="relative flex flex-col items-end select-none pointer-events-auto"
    >
      <AnimatePresence mode="wait">
        {!isOpen ? (
          <motion.button
            key="dex-launcher"
            type="button"
            initial={{ opacity: 0, scale: 0.9, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9, y: 8 }}
            transition={{ duration: 0.2 }}
            onClick={handleToggleOpen}
            aria-label="Open Dex site guide"
            title="Ask Dex"
            className="group flex items-center gap-2 h-10 pl-1.5 pr-3.5 rounded-full bg-[#110b1c]/95 border border-white/[0.12] hover:border-[#d9b85b]/60 shadow-[0_8px_28px_rgba(0,0,0,0.65)] backdrop-blur-xl transition-colors cursor-pointer"
          >
            <span className="relative w-7 h-7 rounded-full bg-white/[0.05] border border-white/[0.08] flex items-center justify-center overflow-hidden shrink-0">
              <img
                src="/assets/mascot-default.webp?v=cutout3"
                alt="Dex mascot"
                decoding="async"
                className="w-6 h-6 object-contain"
                draggable="false"
              />
            </span>
            <span className="text-xs font-medium text-[#f3f1f7] font-['Space_Grotesk'] tracking-tight">
              Dex
            </span>
            <MessageCircle className="w-3.5 h-3.5 text-[#d9b85b]/85 group-hover:text-[#d9b85b] transition-colors" aria-hidden="true" />
          </motion.button>
        ) : (
          <motion.div
            key="dex-panel"
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 12 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="flex flex-col items-end"
          >
            {isGameOpen ? (
              <ErrorBoundary
                sectionName="Dex Asteroids"
                compact
                onRetry={() => setIsGameOpen(true)}
              >
                <Suspense
                  fallback={
                    <div className="w-[272px] max-w-[calc(100vw-1.5rem)] h-[244px] p-4 rounded-2xl bg-[#110b1c]/95 border border-white/[0.1] mb-2.5 flex items-center justify-center text-xs text-[#a8a0b8]">
                      Loading Asteroids...
                    </div>
                  }
                >
                  <DextronAsteroids onClose={() => setIsGameOpen(false)} />
                </Suspense>
              </ErrorBoundary>
            ) : (
              <div
                role="dialog"
                aria-label="Dex site guide"
                className="w-[304px] sm:w-[320px] max-w-[calc(100vw-24px)] rounded-2xl bg-[#110b1c]/95 border border-white/[0.1] shadow-[0_18px_48px_rgba(0,0,0,0.75)] backdrop-blur-xl overflow-hidden mb-2.5 text-left"
              >
                {/* Compact Header */}
                <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 border-b border-white/[0.08]">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-7 h-7 rounded-full bg-white/[0.05] border border-white/[0.1] flex items-center justify-center shrink-0 overflow-hidden">
                      <img
                        src="/assets/mascot-default.webp?v=cutout3"
                        alt="Dex"
                        decoding="async"
                        className="w-6 h-6 object-contain"
                        draggable="false"
                      />
                    </div>
                    <div className="min-w-0 leading-tight">
                      <div className="flex items-center gap-1.5">
                        <span className="font-['Space_Grotesk'] text-[13px] font-semibold text-[#f3f1f7]">
                          Dex
                        </span>
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400/90" aria-hidden="true" />
                      </div>
                      <span className="text-[11px] text-[#766e88]">Site guide</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        cyberAudio.playClick();
                        setIsGameOpen(true);
                      }}
                      title="Open Asteroids minigame"
                      aria-label="Play Asteroids"
                      className="h-7 px-2 rounded-lg bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.08] text-[#e8e4f0] hover:text-[#d9b85b] text-[11px] font-medium flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      <Gamepad2 className="w-3 h-3 shrink-0" aria-hidden="true" />
                      <span>Arcade</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleToggleOpen}
                      title="Close Dex"
                      aria-label="Close Dex"
                      className="w-7 h-7 rounded-lg hover:bg-white/[0.08] text-[#a8a0b8] hover:text-[#f3f1f7] flex items-center justify-center cursor-pointer transition-colors"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {/* Chat Thread */}
                <div className="max-h-[225px] overflow-y-auto px-3.5 py-3 space-y-2.5 text-xs">
                  <div className="max-w-[92%] rounded-xl rounded-tl-sm bg-white/[0.04] border border-white/[0.07] px-3 py-2 text-[#e8e4f0] leading-relaxed">
                    {qaState.greeting}
                  </div>

                  {messages.map((entry) => {
                    const { faq } = entry;
                    const actionEl = renderActionControl(faq);
                    return (
                      <div key={entry.id} className="space-y-2">
                        <div className="flex justify-end">
                          <div className="max-w-[88%] rounded-xl rounded-tr-sm bg-violet-600/30 border border-violet-400/25 px-3 py-1.5 text-[#f3f1f7] leading-snug">
                            {faq.question}
                          </div>
                        </div>

                        <div className="max-w-[92%] rounded-xl rounded-tl-sm bg-white/[0.04] border border-white/[0.07] px-3 py-2 text-[#d8d2e6] leading-relaxed space-y-2">
                          <p>{faq.answer}</p>
                          {actionEl}
                        </div>
                      </div>
                    );
                  })}
                  <div ref={threadEndRef} />
                </div>

                {/* Clickable Question Pills */}
                <div className="px-3.5 py-2.5 border-t border-white/[0.07] bg-[#0b0712]/70 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-[#766e88]">
                      Quick questions
                    </span>
                    {messages.length > 0 && (
                      <button
                        type="button"
                        onClick={handleClearThread}
                        className="text-[11px] text-[#a8a0b8] hover:text-[#f3f1f7] cursor-pointer transition-colors"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                  {visibleItems.length === 0 ? (
                    <p className="text-[11px] text-[#766e88]">
                      No questions available right now.
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5 max-h-[116px] overflow-y-auto pr-0.5">
                      {visibleItems.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleAskQuestion(item)}
                          className="text-left text-[11px] leading-snug px-2.5 py-1.5 rounded-lg bg-white/[0.035] hover:bg-violet-500/[0.18] border border-white/[0.08] hover:border-violet-400/35 text-[#d8d2e6] hover:text-[#f3f1f7] transition-colors cursor-pointer"
                        >
                          {item.question}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Compact anchored Dex avatar when expanded (hidden on very small widths so popup stays roomy) */}
            <div className="hidden sm:flex items-end gap-1.5">
              <button
                type="button"
                onClick={handleToggleOpen}
                title="Minimize Dex"
                aria-label="Minimize Dex"
                className="h-6 px-2 rounded-full bg-[#110b1c]/90 border border-white/[0.1] text-[10px] font-medium text-[#a8a0b8] hover:text-[#f3f1f7] flex items-center gap-1 cursor-pointer transition-colors"
              >
                <Minus className="w-2.5 h-2.5" aria-hidden="true" />
                <span>Hide</span>
              </button>
              <motion.button
                type="button"
                onClick={() => {
                  cyberAudio.playClick();
                  triggerBounce();
                }}
                animate={isBouncing ? { scale: [1, 1.08, 0.96, 1], y: [0, -8, 0] } : { scale: 1, y: 0 }}
                transition={{ duration: 0.36, ease: 'easeOut' }}
                style={{ rotate: bodyRotate, x: bodyTranslateX }}
                title="Dex"
                aria-label="Dex mascot"
                className="w-16 h-20 flex items-center justify-center cursor-pointer"
              >
                <img
                  src="/assets/mascot-default.webp?v=cutout3"
                  alt="CODX Dex mascot"
                  decoding="async"
                  className="w-full h-full object-contain filter drop-shadow-[0_8px_16px_rgba(0,0,0,0.65)] select-none"
                  draggable="false"
                />
              </motion.button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
