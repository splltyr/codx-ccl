import React, { useState, useEffect } from 'react';
import { AnimatePresence } from 'framer-motion';
import CyberBackground from './components/CyberBackground';
import ChristmasSpaceBackground from './components/ChristmasSpaceBackground';
import RocketIntroSequence from './components/RocketIntroSequence';
import SkeletalMascot from './components/SkeletalMascot';
import Navbar from './components/Navbar';
import Hero from './components/Hero';
import About from './components/About';
import WhatWeDo from './components/WhatWeDo';
import CommunityEvents from './components/CommunityEvents';
import PfpGenerator from './components/PfpGenerator';
import Leadership from './components/Leadership';
import ContactSection from './components/ContactSection';
import AdminPortal from './components/AdminPortal';
import { cyberAudio } from './utils/audioSynth';

export default function App() {
  const [showRocketIntro, setShowRocketIntro] = useState(true);
  const [isAdminOpen, setIsAdminOpen] = useState(false);
  const [showLiteSuggestion, setShowLiteSuggestion] = useState(false);
  const [toastMessage, setToastMessage] = useState('');
  const [toastVisible, setToastVisible] = useState(false);

  // Live runtime FPS watchdog: auto-switches severely lagging devices (<24 FPS) to Lite Mode,
  // or gently suggests Lite Mode on borderline devices (24-36 FPS).
  useEffect(() => {
    try {
      if (sessionStorage.getItem('codx_site_mode') === 'full') return undefined;
    } catch {
      // continue monitoring
    }

    let rafId = 0;
    let lastTs = performance.now();
    let sampleCount = 0;
    let totalMs = 0;

    const measure = (now) => {
      const delta = now - lastTs;
      lastTs = now;

      if (document.visibilityState === 'visible' && delta > 0 && delta < 250) {
        sampleCount += 1;
        totalMs += delta;

        if (sampleCount >= 95) {
          const avgFps = 1000 / (totalMs / sampleCount);
          if (avgFps < 24) {
            window.location.replace('/lite/index.html?auto=fps');
            return;
          }
          if (avgFps < 36) {
            setShowLiteSuggestion(true);
          }
          return;
        }
      }

      rafId = requestAnimationFrame(measure);
    };

    // Delay slightly past initial mount spike so measurement reflects steady rendering
    const startTimer = setTimeout(() => {
      lastTs = performance.now();
      rafId = requestAnimationFrame(measure);
    }, 900);

    return () => {
      clearTimeout(startTimer);
      cancelAnimationFrame(rafId);
    };
  }, []);

  // hidden shortcut to open the council admin portal: ctrl+shift+a
  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === 'A' || e.key === 'a')) {
        e.preventDefault();
        cyberAudio.playClick();
        setIsAdminOpen((prev) => !prev);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const showToast = (msg) => {
    setToastMessage(msg);
    setToastVisible(true);
    setTimeout(() => {
      setToastVisible(false);
    }, 3500);
  };

  // warn when a change could not be saved to the shared database
  useEffect(() => {
    const handleSyncError = (e) => {
      setToastMessage((e.detail && e.detail.message) || 'Could not sync to the database.');
      setToastVisible(true);
      setTimeout(() => setToastVisible(false), 6000);
    };
    window.addEventListener('codx:sync-error', handleSyncError);
    return () => window.removeEventListener('codx:sync-error', handleSyncError);
  }, []);

  const handleOpenJoinModal = () => {
    cyberAudio.playClick();
    const contactEl = document.getElementById('contact');
    if (contactEl) {
      contactEl.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const handleIntroComplete = () => {
    setShowRocketIntro(false);
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    requestAnimationFrame(() => {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    });
  };

  return (
    <div className="relative min-h-screen bg-transparent text-slate-100 font-['Outfit',sans-serif] selection:bg-[#6D28D9] selection:text-white">
      
      {/* rocket launch intro animation */}
      <AnimatePresence>
        {showRocketIntro && (
          <RocketIntroSequence onComplete={handleIntroComplete} />
        )}
      </AnimatePresence>

      {/* original space-y purple nebula & starfield background */}
      <CyberBackground />

      {/* centered glowing golden 3D WebGL Christmas tree layer */}
      <ChristmasSpaceBackground />

      {/* navbar */}
      <Navbar 
        onOpenAdmin={() => setIsAdminOpen(true)}
        onOpenJoinModal={handleOpenJoinModal}
      />

      {/* dextron mascot fixed in bottom right */}
      <div className="fixed bottom-6 right-6 z-40 pointer-events-auto">
        <SkeletalMascot />
      </div>

      {/* page sections */}
      <main id="main-content" className="relative z-10 flex flex-col">
        <Hero onOpenJoinModal={handleOpenJoinModal} />
        <About />
        <WhatWeDo />
        <CommunityEvents />
        <PfpGenerator onShowToast={showToast} />
        <Leadership />
        <ContactSection 
          onOpenAdmin={() => setIsAdminOpen(true)}
          onShowToast={showToast}
        />
      </main>

      {/* admin dashboard modal */}
      <AdminPortal 
        isOpen={isAdminOpen}
        onClose={() => setIsAdminOpen(false)}
        onShowToast={showToast}
      />

      {/* low-FPS Lite Mode suggestion banner for borderline devices */}
      {showLiteSuggestion && (
        <div
          role="status"
          className="fixed bottom-6 left-6 z-[60] max-w-xs p-3.5 rounded-2xl bg-[#0e071c]/95 border border-[#FFD700]/45 shadow-[0_8px_30px_rgba(0,0,0,0.75)] backdrop-blur-xl text-xs font-mono space-y-2.5"
        >
          <div className="text-slate-200 leading-relaxed">
            Lower frame rate detected. Switch to <span className="text-[#FFD700] font-bold">CODX Lite</span> for smoother performance?
          </div>
          <div className="flex items-center gap-2">
            <a
              href="/lite/index.html"
              className="flex-1 py-1.5 px-3 rounded-lg bg-[#FFD700] text-[#0a0414] font-bold text-center hover:brightness-110 transition-all"
            >
              Switch to Lite
            </a>
            <button
              type="button"
              onClick={() => {
                try {
                  sessionStorage.setItem('codx_site_mode', 'full');
                } catch {
                  // ignore storage errors
                }
                setShowLiteSuggestion(false);
              }}
              className="py-1.5 px-3 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-slate-300 cursor-pointer"
            >
              Stay in 3D
            </button>
          </div>
        </div>
      )}

      {/* feedback toast */}
      {toastVisible && (
        <div 
          role="status" 
          aria-live="polite"
          className="fixed bottom-28 right-6 z-50 flex items-center gap-3 px-4 py-3 rounded-2xl bg-[#0e071c]/95 border border-[#8B5CF6]/50 shadow-[0_0_30px_rgba(139,92,246,0.3)] backdrop-blur-xl animate-bounce-subtle"
        >
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping inline-block" aria-hidden="true" />
          <span className="text-xs font-mono font-semibold text-slate-200">
            {toastMessage}
          </span>
        </div>
      )}

    </div>
  );
}
