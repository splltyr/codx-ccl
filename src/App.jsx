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
import PfpGenerator from './components/PfpGenerator';
import Leadership from './components/Leadership';
import ContactSection from './components/ContactSection';
import AdminPortal from './components/AdminPortal';
import { cyberAudio } from './utils/audioSynth';

export default function App() {
  const [showRocketIntro, setShowRocketIntro] = useState(true);
  const [isAdminOpen, setIsAdminOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState('');
  const [toastVisible, setToastVisible] = useState(false);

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
