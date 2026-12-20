import { useState, useEffect } from 'react';
import { QrCode, Sparkles } from 'lucide-react';
import { firebaseData } from '../services/firebaseService';
import { cyberAudio } from '../utils/audioSynth';

export default function EventPassBannerModal() {
  const [activeEvent, setActiveEvent] = useState(null);

  useEffect(() => {
    const unsub = firebaseData.subscribePublicActiveEvent((state) => {
      if (state && !state.loading) {
        setActiveEvent(state.data || null);
      }
    });
    return () => {
      if (typeof unsub === 'function') unsub();
    };
  }, []);

  if (!activeEvent || !activeEvent.active) {
    return null;
  }

  const eventTitle = activeEvent.title || 'CODX Official Event Pass';
  const passHref = `/pass?event=${encodeURIComponent(eventTitle)}`;

  return (
    <div className="relative z-20 pt-24 px-4 sm:px-6 lg:px-8 max-w-5xl mx-auto w-full">
      <div className="p-3.5 sm:px-5 sm:py-3.5 rounded-2xl bg-[#130728]/90 border border-[#FFD700]/45 shadow-[0_8px_32px_rgba(109,40,217,0.3)] backdrop-blur-xl flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="flex items-center gap-3 text-center sm:text-left min-w-0">
          <div className="w-9 h-9 rounded-xl bg-[#FFD700]/15 border border-[#FFD700]/40 flex items-center justify-center shrink-0">
            <QrCode className="w-4 h-4 text-[#FFD700]" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center justify-center sm:justify-start gap-2 text-[10px] font-mono text-[#FFD700] font-bold">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" aria-hidden="true" />
              <span>ACTIVE CAMPUS EVENT • OPEN TO ALL STUDENTS</span>
            </div>
            <div className="text-sm sm:text-base font-['Space_Grotesk'] font-bold text-white leading-tight">
              {eventTitle}
            </div>
            {(activeEvent.dateLabel || activeEvent.venue) && (
              <div className="text-[11px] font-mono text-slate-300">
                {[activeEvent.dateLabel, activeEvent.venue].filter(Boolean).join(' • ')}
              </div>
            )}
          </div>
        </div>

        <a
          href={passHref}
          onClick={() => cyberAudio.playClick()}
          className="w-full sm:w-auto min-h-[42px] px-5 py-2 rounded-xl bg-[#FFD700] hover:bg-[#ffe44d] text-[#0a0414] font-mono text-xs font-extrabold tracking-wider flex items-center justify-center gap-2 shadow-[0_0_20px_rgba(255,215,0,0.35)] transition-all active:scale-[0.98] shrink-0"
        >
          <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
          <span>GET EVENT PASS</span>
        </a>
      </div>
    </div>
  );
}
