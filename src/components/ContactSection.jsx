import React, { useState, useEffect } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import {
  Sparkles,
  Crown,
  ArrowUpRight,
  Check,
  Copy,
  ChevronDown,
  MapPin,
  MessageSquare,
  Mail,
  ShieldCheck,
  Terminal
} from 'lucide-react';
import { cyberAudio } from '../utils/audioSynth';
import { firebaseData } from '../services/firebaseService';
import { APPLICATION_FORM_LINKS, copyTextWithFallback } from '../constants/applicationLinks';

const CURRENT_YEAR = new Date().getFullYear();

const HOW_IT_WORKS_STEPS = [
  {
    num: '01',
    title: 'Choose & Submit',
    desc: 'Complete the Google Form for your track'
  },
  {
    num: '02',
    title: 'Review & Screening',
    desc: 'Our team reviews applications carefully'
  },
  {
    num: '03',
    title: 'Welcome to CODX',
    desc: 'Watch your FEU email & socials for updates'
  }
];

export default function ContactSection({ onShowToast }) {
  const prefersReducedMotion = useReducedMotion();
  const [tracks, setTracks] = useState([]);
  const [copiedTrack, setCopiedTrack] = useState('');
  const [showCommittees, setShowCommittees] = useState(false);

  // Read already-cached / manifest-gated committees for optional context (0 extra reads)
  useEffect(() => {
    const unsub = firebaseData.subscribePublicCollection('tracks', (state) => {
      const items = Array.isArray(state?.items) ? state.items : [];
      setTracks(items);
    });
    return () => {
      if (typeof unsub === 'function') unsub();
    };
  }, []);

  const handleCopyFormLink = async (trackKey, url, label) => {
    cyberAudio.playClick();
    const ok = await copyTextWithFallback(url);
    if (!ok) {
      if (onShowToast) onShowToast('Copy failed. Please open the form button directly.');
      return;
    }
    setCopiedTrack(trackKey);
    if (onShowToast) onShowToast(`${label} form link copied!`);
    setTimeout(() => {
      setCopiedTrack((prev) => (prev === trackKey ? '' : prev));
    }, 2200);
  };

  const membership = APPLICATION_FORM_LINKS.membership;
  const officership = APPLICATION_FORM_LINKS.officership;

  return (
    <section
      id="contact"
      className="relative py-28 z-10 border-t border-white/[0.06] overflow-x-clip"
      aria-labelledby="contact-heading"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">

        {/* Editorial Header */}
        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0, y: 15 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-50px' }}
          transition={{ duration: prefersReducedMotion ? 0 : 0.5, ease: [0.16, 1, 0.3, 1] }}
          className="text-center max-w-3xl mx-auto mb-14"
        >
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-[#120726]/85 border border-[#FFD700]/30 text-[#FFD700] text-xs font-mono mb-4 shadow-[0_0_15px_rgba(255,215,0,0.1)]">
            <Terminal className="w-3.5 h-3.5 text-[#FFD700]" aria-hidden="true" />
            <span className="font-bold">RECRUITMENT &amp; COMMUNITY</span>
          </div>
          <h2
            id="contact-heading"
            className="text-3xl sm:text-5xl font-['Space_Grotesk'] font-bold text-white mb-4 text-balance"
          >
            Join the <span className="text-[#FFD700]">Collective</span>
          </h2>
          <p className="text-[#A1A1AA] text-base sm:text-lg leading-relaxed font-light text-balance">
            Pick the pathway that fits your goals at FEU Diliman, whether you want to learn alongside Tamaraw builders or step up to lead CODX committees.
          </p>
        </motion.div>

        {/* Two Balanced Pathway Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-5xl mx-auto">

          {/* Card 1: General Membership (Amethyst / Violet frosted glass) */}
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-40px' }}
            transition={{ duration: prefersReducedMotion ? 0 : 0.45, ease: [0.16, 1, 0.3, 1] }}
            className="relative min-w-0 glass-panel rounded-3xl border border-purple-400/25 hover:border-purple-400/55 p-6 sm:p-8 flex flex-col justify-between overflow-hidden transition-all duration-300 shadow-[0_12px_40px_rgba(109,40,217,0.18)] group"
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-20 inset-x-0 h-44 bg-[radial-gradient(ellipse_at_top,rgba(139,92,246,0.28),transparent_70%)]"
            />

            <div className="relative z-10 space-y-5">
              <div className="flex items-center justify-between gap-3">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-purple-500/15 border border-purple-400/35 text-purple-200 font-mono text-[11px] font-bold tracking-wider">
                  <Sparkles className="w-3.5 h-3.5 text-purple-300" aria-hidden="true" />
                  <span>{membership.eyebrow}</span>
                </span>
                <div className="w-10 h-10 rounded-2xl bg-purple-500/15 border border-purple-400/30 flex items-center justify-center shrink-0">
                  <Sparkles className="w-5 h-5 text-purple-300" aria-hidden="true" />
                </div>
              </div>

              <div>
                <h3 className="text-2xl sm:text-3xl font-['Space_Grotesk'] font-bold text-white mb-2.5">
                  {membership.title}
                </h3>
                <p className="text-sm text-slate-300 leading-relaxed font-light">
                  {membership.pitch}
                </p>
              </div>

              <ul className="space-y-2.5 pt-1 text-xs sm:text-sm text-slate-200">
                {membership.perks.map((perk) => (
                  <li key={perk} className="flex items-start gap-2.5">
                    <span className="mt-0.5 w-5 h-5 rounded-full bg-purple-500/20 border border-purple-400/35 flex items-center justify-center shrink-0">
                      <Check className="w-3 h-3 text-purple-300" aria-hidden="true" />
                    </span>
                    <span className="leading-snug">{perk}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="relative z-10 pt-7 mt-6 border-t border-white/[0.08] space-y-2.5">
              <a
                href={membership.url}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => cyberAudio.playClick()}
                className="w-full min-h-[46px] px-5 py-3 rounded-xl btn-primary-purple text-white font-mono text-xs sm:text-sm font-bold tracking-wider flex items-center justify-center gap-2 transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD700] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0a0414]"
              >
                <span>{membership.cta}</span>
                <ArrowUpRight className="w-4 h-4 shrink-0" aria-hidden="true" />
              </a>

              <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-slate-400">
                <span>{membership.durationNote}</span>
                <button
                  type="button"
                  onClick={() => handleCopyFormLink('membership', membership.url, 'Membership')}
                  aria-label="Copy Membership Google Form link"
                  className="min-h-[44px] px-2.5 rounded-lg hover:bg-white/[0.06] text-slate-300 hover:text-purple-200 flex items-center gap-1.5 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD700]"
                >
                  {copiedTrack === 'membership' ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                      <span className="text-emerald-400 font-semibold">Copied!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Copy link</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </motion.div>

          {/* Card 2: Officership (Champagne / Gold frosted glass) */}
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-40px' }}
            transition={{ duration: prefersReducedMotion ? 0 : 0.45, delay: prefersReducedMotion ? 0 : 0.08, ease: [0.16, 1, 0.3, 1] }}
            className="relative min-w-0 glass-panel rounded-3xl border border-[#FFD700]/30 hover:border-[#FFD700]/65 p-6 sm:p-8 flex flex-col justify-between overflow-hidden transition-all duration-300 shadow-[0_12px_40px_rgba(255,215,0,0.12)] group"
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-20 inset-x-0 h-44 bg-[radial-gradient(ellipse_at_top,rgba(255,215,0,0.22),transparent_70%)]"
            />

            <div className="relative z-10 space-y-5">
              <div className="flex items-center justify-between gap-3">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FFD700]/15 border border-[#FFD700]/40 text-[#FFD700] font-mono text-[11px] font-bold tracking-wider">
                  <Crown className="w-3.5 h-3.5 text-[#FFD700]" aria-hidden="true" />
                  <span>{officership.eyebrow}</span>
                </span>
                <div className="w-10 h-10 rounded-2xl bg-[#FFD700]/15 border border-[#FFD700]/35 flex items-center justify-center shrink-0">
                  <Crown className="w-5 h-5 text-[#FFD700]" aria-hidden="true" />
                </div>
              </div>

              <div>
                <h3 className="text-2xl sm:text-3xl font-['Space_Grotesk'] font-bold text-white mb-2.5">
                  {officership.title}
                </h3>
                <p className="text-sm text-slate-300 leading-relaxed font-light">
                  {officership.pitch}
                </p>
              </div>

              <ul className="space-y-2.5 pt-1 text-xs sm:text-sm text-slate-200">
                {officership.perks.map((perk) => (
                  <li key={perk} className="flex items-start gap-2.5">
                    <span className="mt-0.5 w-5 h-5 rounded-full bg-[#FFD700]/15 border border-[#FFD700]/40 flex items-center justify-center shrink-0">
                      <Check className="w-3 h-3 text-[#FFD700]" aria-hidden="true" />
                    </span>
                    <span className="leading-snug">{perk}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="relative z-10 pt-7 mt-6 border-t border-white/[0.08] space-y-2.5">
              <a
                href={officership.url}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => cyberAudio.playClick()}
                className="w-full min-h-[46px] px-5 py-3 rounded-xl bg-[#FFD700] hover:bg-[#ffe44d] text-[#0a0414] font-mono text-xs sm:text-sm font-extrabold tracking-wider flex items-center justify-center gap-2 shadow-[0_0_24px_rgba(255,215,0,0.3)] transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#0a0414]"
              >
                <span>{officership.cta}</span>
                <ArrowUpRight className="w-4 h-4 shrink-0" aria-hidden="true" />
              </a>

              <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-slate-400">
                <span>{officership.durationNote}</span>
                <button
                  type="button"
                  onClick={() => handleCopyFormLink('officership', officership.url, 'Officership')}
                  aria-label="Copy Officership Google Form link"
                  className="min-h-[44px] px-2.5 rounded-lg hover:bg-white/[0.06] text-slate-300 hover:text-[#FFD700] flex items-center gap-1.5 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD700]"
                >
                  {copiedTrack === 'officership' ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                      <span className="text-emerald-400 font-semibold">Copied!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Copy link</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </motion.div>
        </div>

        {/* Minimal 3-Step How It Works Strip */}
        <div className="max-w-5xl mx-auto mt-6 glass-panel rounded-2xl border border-white/[0.08] p-4 sm:p-5">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {HOW_IT_WORKS_STEPS.map((step) => (
              <div
                key={step.num}
                className="flex items-start gap-3 p-2 rounded-xl bg-white/[0.02] border border-white/[0.04] min-w-0"
              >
                <span className="font-mono text-xs font-extrabold text-[#FFD700] bg-[#FFD700]/10 border border-[#FFD700]/30 px-2.5 py-1 rounded-lg shrink-0">
                  {step.num}
                </span>
                <div className="min-w-0">
                  <div className="font-['Space_Grotesk'] font-bold text-sm text-white">
                    {step.title}
                  </div>
                  <div className="text-xs text-slate-400 leading-snug mt-0.5">
                    {step.desc}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Optional Collapsible Committee Reference (0 extra reads; reuses loaded tracks) */}
        {tracks.length > 0 && (
          <div className="max-w-5xl mx-auto mt-5 text-center">
            <button
              type="button"
              onClick={() => {
                cyberAudio.playClick();
                setShowCommittees((prev) => !prev);
              }}
              aria-expanded={showCommittees}
              className="min-h-[44px] px-4 py-2 rounded-full bg-white/[0.03] hover:bg-white/[0.07] border border-white/10 text-xs font-mono text-slate-300 hover:text-[#FFD700] inline-flex items-center gap-2 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD700]"
            >
              <span>Explore Our Committees ({tracks.length})</span>
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform duration-200 ${showCommittees ? 'rotate-180 text-[#FFD700]' : ''}`}
                aria-hidden="true"
              />
            </button>

            {showCommittees && (
              <div className="mt-3 p-4 rounded-2xl bg-[#0e071c]/80 border border-white/10 flex flex-wrap items-center justify-center gap-2">
                {tracks.map((t) => (
                  <span
                    key={t.id || t.name}
                    title={t.description || t.name}
                    className="px-3 py-1.5 rounded-xl bg-purple-500/15 border border-purple-400/25 text-xs font-mono text-purple-200"
                  >
                    {t.name}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Campus & Contact Info tucked below hairline divider */}
        <div className="max-w-5xl mx-auto mt-14 pt-10 border-t border-white/[0.08]">
          <div className="text-center sm:text-left mb-5">
            <span className="font-['Space_Grotesk'] font-bold text-white text-sm tracking-wider">
              CAMPUS &amp; CONTACT INFO
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 font-mono text-xs">
            <div className="p-3.5 rounded-2xl bg-white/[0.02] border border-white/[0.06] flex items-center gap-3 min-w-0">
              <MapPin className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <div className="text-white font-bold text-xs">FEU Diliman Campus</div>
                <div className="text-[11px] text-slate-400 truncate">Don Fabian St, Quezon City</div>
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-white/[0.02] border border-white/[0.06] flex items-center gap-3 min-w-0">
              <MessageSquare className="w-4 h-4 text-purple-400 shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <div className="text-white font-bold text-xs">CODX Student Discord</div>
                <div className="text-[11px] text-slate-400 truncate">Student builders &amp; officers</div>
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-white/[0.02] border border-white/[0.06] flex items-center gap-3 min-w-0">
              <Mail className="w-4 h-4 text-rose-400 shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <div className="text-white font-bold text-xs">Official Email</div>
                <div className="text-[11px] text-slate-400 truncate">codx@feudiliman.edu.ph</div>
              </div>
            </div>

            <a
              href="https://www.facebook.com/FEUD.CODX"
              target="_blank"
              rel="noopener noreferrer"
              className="p-3.5 rounded-2xl bg-white/[0.02] hover:bg-white/[0.06] border border-white/[0.06] hover:border-[#FFD700]/40 flex items-center gap-3 transition-all min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD700]"
            >
              <ShieldCheck className="w-4 h-4 text-[#FFD700] shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <div className="text-white font-bold text-xs">Official Facebook Page</div>
                <div className="text-[11px] text-[#FFD700] truncate">facebook.com/FEUD.CODX</div>
              </div>
            </a>
          </div>
        </div>

      </div>

      {/* Minimalist Footer */}
      <footer className="mt-16 pt-8 border-t border-white/[0.06] max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 text-xs font-mono text-slate-300">
          <div className="flex items-center gap-3 text-center sm:text-left">
            <div className="w-7 h-7 flex items-center justify-center shrink-0">
              <img
                src="/images/CODX.png"
                alt="CODX Official Emblem"
                loading="lazy"
                decoding="async"
                className="w-full h-full object-contain filter drop-shadow-[0_2px_8px_rgba(109,40,217,0.35)]"
              />
            </div>
            <span>© {CURRENT_YEAR} CODX • COLLECTIVE OF DIGITAL XPLORERS • FEU DILIMAN</span>
          </div>

          <div className="flex flex-wrap items-center justify-center sm:justify-end gap-5 text-[11px] text-slate-400">
            <a href="#hero" className="hover:text-white transition-colors">Home</a>
            <a href="#events" className="hover:text-white transition-colors">Events</a>
            <a href="#about" className="hover:text-white transition-colors">About</a>
            <a href="#tracks" className="hover:text-white transition-colors">Programs</a>
            <a href="#pfp-forge" className="hover:text-white transition-colors">PFP Frame</a>
            <a href="#council" className="hover:text-white transition-colors">Members</a>
            <a href="#contact" className="hover:text-white transition-colors">Join</a>
            <a href="/lite/index.html" className="text-[#FFD700] hover:underline transition-colors">Lite Version</a>
          </div>
        </div>
      </footer>
    </section>
  );
}
