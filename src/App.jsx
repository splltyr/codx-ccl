import React, { useState, useEffect, Suspense, lazy } from 'react';
import { AnimatePresence } from 'framer-motion';
import CyberBackground from './components/CyberBackground';
import ChristmasSpaceBackground from './components/ChristmasSpaceBackground';
import RocketIntroSequence from './components/RocketIntroSequence';
import SkeletalMascot from './components/SkeletalMascot';
import Navbar from './components/Navbar';
import Hero from './components/Hero';
import CommunityEvents from './components/CommunityEvents';
import About from './components/About';
import WhatWeDo from './components/WhatWeDo';
import Leadership from './components/Leadership';
import ContactSection from './components/ContactSection';
import EventPassBannerModal from './components/EventPassBannerModal';
import ErrorBoundary from './components/ErrorBoundary';
import OfflineBanner from './components/OfflineBanner';
import { firebaseData } from './services/firebaseService';
import { cyberAudio } from './utils/audioSynth';

const PfpGenerator = lazy(() => import('./components/PfpGenerator'));

function PfpSectionSkeleton() {
  return (
    <section id="pfp-forge" className="relative py-28 z-10 border-t border-white/[0.06]" aria-busy="true">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="max-w-3xl mx-auto text-center mb-16 space-y-4">
          <div className="h-6 w-56 mx-auto rounded-full bg-purple-900/35 border border-purple-400/20 animate-pulse" />
          <div className="h-11 w-80 max-w-full mx-auto rounded-2xl bg-purple-900/25 animate-pulse" />
          <div className="h-5 w-96 max-w-full mx-auto rounded-xl bg-white/[0.04] animate-pulse" />
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 max-w-6xl mx-auto">
          <div className="lg:col-span-6 h-[500px] rounded-3xl glass-panel border border-white/10 animate-pulse" />
          <div className="lg:col-span-6 h-[500px] rounded-3xl glass-panel border border-white/10 animate-pulse" />
        </div>
      </div>
    </section>
  );
}

export default function App() {
  const [showRocketIntro, setShowRocketIntro] = useState(true);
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

    const startTimer = setTimeout(() => {
      lastTs = performance.now();
      rafId = requestAnimationFrame(measure);
    }, 900);

    return () => {
      clearTimeout(startTimer);
      cancelAnimationFrame(rafId);
    };
  }, []);

  const showToast = (msg) => {
    setToastMessage(msg);
    setToastVisible(true);
    setTimeout(() => {
      setToastVisible(false);
    }, 3500);
  };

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
    <div className="relative min-h-screen overflow-x-clip bg-transparent text-slate-100 font-['Outfit',sans-serif] selection:bg-[#6D28D9] selection:text-white">
      {/* rocket launch intro animation */}
      <AnimatePresence>
        {showRocketIntro && (
          <RocketIntroSequence onComplete={handleIntroComplete} />
        )}
      </AnimatePresence>

      {/* original space-y purple nebula & starfield background (paused behind rocket intro) */}
      <CyberBackground isPaused={showRocketIntro} />

      {/* centered glowing golden 3D WebGL Christmas tree layer with isolated WebGL ErrorBoundary */}
      <ErrorBoundary
        fallback={
          <div
            aria-hidden="true"
            className="fixed inset-0 -z-10 pointer-events-none bg-gradient-to-b from-[#0c0519]/90 via-[#090313]/90 to-[#05010a]/95"
          />
        }
      >
        <ChristmasSpaceBackground />
      </ErrorBoundary>

      {/* navbar */}
      <Navbar onOpenJoinModal={handleOpenJoinModal} />

      {/* dextron mascot fixed in bottom right */}
      <div className="fixed bottom-4 right-3 sm:bottom-6 sm:right-6 z-40 pointer-events-auto max-w-[calc(100%-1.5rem)]">
        <SkeletalMascot />
      </div>

      {/* page sections in exact sequence: Home -> Events -> About -> Programs -> PFP Frame -> Members -> Join */}
      <main id="main-content" className="relative z-10 flex flex-col">
        <EventPassBannerModal onShowToast={showToast} />
        <Hero onOpenJoinModal={handleOpenJoinModal} />
        <ErrorBoundary sectionName="Events & Articles">
          <CommunityEvents />
        </ErrorBoundary>
        <About />
        <ErrorBoundary sectionName="Degree Programs">
          <WhatWeDo />
        </ErrorBoundary>
        <ErrorBoundary sectionName="PFP Frame Studio">
          <Suspense fallback={<PfpSectionSkeleton />}>
            <PfpGenerator onShowToast={showToast} />
          </Suspense>
        </ErrorBoundary>
        <ErrorBoundary sectionName="Members Directory">
          <Leadership />
        </ErrorBoundary>
        <ErrorBoundary sectionName="Student Membership Portal">
          <ContactSection onShowToast={showToast} />
        </ErrorBoundary>
      </main>

      {/* slim offline / reconnect indicator */}
      <OfflineBanner onReconnect={() => firebaseData.retryPublicSync()} />

      {/* low-FPS Lite Mode suggestion banner for borderline devices */}
      {showLiteSuggestion && (
        <div
          role="status"
          className="fixed bottom-4 left-3 sm:bottom-6 sm:left-6 z-[60] w-80 max-w-[calc(100vw-1.5rem)] p-3.5 rounded-2xl bg-[#0e071c]/95 border border-[#FFD700]/45 shadow-[0_8px_30px_rgba(0,0,0,0.75)] backdrop-blur-xl text-xs font-mono space-y-2.5"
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
                } catch {}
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
          className="fixed bottom-28 right-3 sm:right-6 z-50 max-w-[calc(100vw-1.5rem)] flex items-center gap-3 px-4 py-3 rounded-2xl bg-[#0e071c]/95 border border-[#8B5CF6]/50 shadow-[0_0_30px_rgba(139,92,246,0.3)] backdrop-blur-xl animate-bounce-subtle"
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
