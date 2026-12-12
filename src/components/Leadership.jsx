import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Users, Search, Crown, Award, Sparkles } from 'lucide-react';
import { GithubIcon, LinkedinIcon, FacebookIcon } from './BrandIcons';
import { firebaseData } from '../services/firebaseService';
import { cyberAudio } from '../utils/audioSynth';

const SUFFIXES = new Set(['II', 'III', 'IV', 'JR', 'JR.', 'SR', 'SR.']);

export default function Leadership() {
  const [team, setTeam] = useState([]);
  const [filterType, setFilterType] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    const unsub = firebaseData.subscribeTeam((data) => {
      setTeam(data || []);
    });
    return () => {
      if (typeof unsub === 'function') unsub();
    };
  }, []);

  const getInitials = (name) => {
    if (!name) return 'CX';
    const parts = name
      .trim()
      .split(/\s+/)
      .filter((part) => !SUFFIXES.has(part.toUpperCase()));
    if (parts.length === 0) return 'CX';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  };

  const classifyMember = (member) => {
    if (member.category) return member.category;
    const badge = (member.badge || '').toUpperCase();
    const role = (member.role || '').toUpperCase();
    if (
      badge === 'PRESIDENT' ||
      badge === 'EXEC BOARD' ||
      badge === 'GROUP CREATOR' ||
      badge === 'ADMIN' ||
      role.includes('PRESIDENT') ||
      role === 'SECRETARY'
    ) {
      return 'EXEC';
    }
    if (badge === 'DIRECTOR' || role.startsWith('DIRECTOR')) {
      return 'DIRECTOR';
    }
    return 'COMMITTEE';
  };

  const filteredTeam = team.filter((member) => {
    const cat = classifyMember(member);
    let matchesFilter = true;
    if (filterType === 'EXEC') {
      matchesFilter = cat === 'EXEC';
    } else if (filterType === 'DIRECTOR') {
      matchesFilter = cat === 'DIRECTOR';
    } else if (filterType === 'COMMITTEE') {
      matchesFilter = cat === 'COMMITTEE';
    }

    const query = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !query ||
      member.name?.toLowerCase().includes(query) ||
      member.role?.toLowerCase().includes(query) ||
      member.division?.toLowerCase().includes(query) ||
      member.badge?.toLowerCase().includes(query) ||
      member.courseYear?.toLowerCase().includes(query) ||
      member.course?.toLowerCase().includes(query);

    return matchesFilter && matchesSearch;
  });

  const execCount = team.filter((m) => classifyMember(m) === 'EXEC').length;
  const directorCount = team.filter((m) => classifyMember(m) === 'DIRECTOR').length;
  const committeeCount = team.filter((m) => classifyMember(m) === 'COMMITTEE').length;

  return (
    <section id="council" className="relative py-16 sm:py-24 z-10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Section Header */}
        <motion.div 
          initial={{ opacity: 0, y: 15 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-50px' }}
          transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
          className="text-center max-w-3xl mx-auto mb-8 sm:mb-10"
        >
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-[#120726]/85 border border-[#FFD700]/30 text-[#FFD700] text-xs font-mono mb-3 shadow-[0_0_15px_rgba(255,215,0,0.12)]">
            <Users className="w-3.5 h-3.5 text-[#FFD700]" aria-hidden="true" />
            <span className="font-bold">COLLECTIVE OF DIGITAL XPLORERS // COUNCIL DIRECTORY</span>
          </div>
          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-['Space_Grotesk'] font-bold text-white mb-4">
            OFFICERS & <span className="text-[#FFD700]">LEADERSHIP</span>
          </h2>
          <p className="text-[#A1A1AA] text-sm sm:text-base leading-relaxed font-light max-w-2xl mx-auto">
            Meet the official Executive Board, Directors, and Committee Officers leading technology, creatives, media, and student programs at FEU Diliman.
          </p>
        </motion.div>

        {/* Directory Controls: Filter Tabs & Search */}
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3 mb-6 sm:mb-8 max-w-7xl mx-auto">
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter officers directory">
            <button
              onClick={() => {
                cyberAudio.playClick();
                setFilterType('ALL');
              }}
              className={`min-h-[36px] px-3.5 py-1.5 rounded-full text-xs font-mono transition-all cursor-pointer ${
                filterType === 'ALL'
                  ? 'bg-[#6D28D9] text-white font-bold shadow-[0_0_15px_rgba(109,40,217,0.4)] border border-white/20'
                  : 'bg-[#0c0518]/75 text-[#A1A1AA] hover:text-white border border-white/10'
              }`}
            >
              ALL OFFICERS ({team.length})
            </button>

            <button
              onClick={() => {
                cyberAudio.playClick();
                setFilterType('EXEC');
              }}
              className={`min-h-[36px] px-3.5 py-1.5 rounded-full text-xs font-mono transition-all cursor-pointer flex items-center gap-1.5 ${
                filterType === 'EXEC'
                  ? 'bg-[#6D28D9] text-white font-bold shadow-[0_0_15px_rgba(109,40,217,0.4)] border border-white/20'
                  : 'bg-[#0c0518]/75 text-[#A1A1AA] hover:text-white border border-white/10'
              }`}
            >
              <Crown className="w-3 h-3 text-[#FFD700]" aria-hidden="true" />
              <span>EXECUTIVE BOARD ({execCount})</span>
            </button>

            <button
              onClick={() => {
                cyberAudio.playClick();
                setFilterType('DIRECTOR');
              }}
              className={`min-h-[36px] px-3.5 py-1.5 rounded-full text-xs font-mono transition-all cursor-pointer flex items-center gap-1.5 ${
                filterType === 'DIRECTOR'
                  ? 'bg-[#6D28D9] text-white font-bold shadow-[0_0_15px_rgba(109,40,217,0.4)] border border-white/20'
                  : 'bg-[#0c0518]/75 text-[#A1A1AA] hover:text-white border border-white/10'
              }`}
            >
              <Award className="w-3 h-3 text-purple-300" aria-hidden="true" />
              <span>DIRECTORS ({directorCount})</span>
            </button>

            <button
              onClick={() => {
                cyberAudio.playClick();
                setFilterType('COMMITTEE');
              }}
              className={`min-h-[36px] px-3.5 py-1.5 rounded-full text-xs font-mono transition-all cursor-pointer flex items-center gap-1.5 ${
                filterType === 'COMMITTEE'
                  ? 'bg-[#6D28D9] text-white font-bold shadow-[0_0_15px_rgba(109,40,217,0.4)] border border-white/20'
                  : 'bg-[#0c0518]/75 text-[#A1A1AA] hover:text-white border border-white/10'
              }`}
            >
              <Users className="w-3 h-3 text-slate-300" aria-hidden="true" />
              <span>COMMITTEES ({committeeCount})</span>
            </button>
          </div>

          <div className="relative w-full lg:w-72">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Search officers by name, position, committee, or program"
              placeholder="Search name, role, committee..."
              className="glass-input w-full pl-9 pr-3 py-1.5 rounded-xl text-xs font-mono placeholder-slate-400 min-h-[38px]"
            />
          </div>
        </div>

        {/* Officer Roster Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5 max-w-7xl mx-auto">
          {filteredTeam.map((member, idx) => {
            const cat = classifyMember(member);
            const isPresident = (member.badge || '').toUpperCase() === 'PRESIDENT' || member.role === 'President';
            const isExec = cat === 'EXEC';
            const isDirector = cat === 'DIRECTOR';

            return (
              <motion.div
                key={member.id}
                initial={{ opacity: 0, y: 10 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: '-30px' }}
                transition={{ duration: 0.35, delay: Math.min(idx * 0.02, 0.25), ease: [0.16, 1, 0.3, 1] }}
                className={`glass-card p-3.5 rounded-2xl border transition-all flex items-center gap-3 group relative overflow-hidden ${
                  isPresident
                    ? 'border-[#FFD700]/55 hover:border-[#FFD700] hover:shadow-[0_0_22px_rgba(255,215,0,0.22)]'
                    : isExec
                    ? 'border-[#FFD700]/30 hover:border-[#FFD700]/75 hover:shadow-[0_0_18px_rgba(255,215,0,0.14)]'
                    : isDirector
                    ? 'border-[#8B5CF6]/45 hover:border-[#8B5CF6] hover:shadow-[0_0_18px_rgba(139,92,246,0.18)]'
                    : 'border-white/[0.1] hover:border-[#FFD700]/40 hover:shadow-[0_0_15px_rgba(255,215,0,0.08)]'
                }`}
              >
                {/* Avatar / Initial Monogram */}
                <div className="relative w-11 h-11 rounded-xl overflow-hidden shrink-0 border border-white/10 bg-gradient-to-br from-[#1c0c38] to-[#080312] flex items-center justify-center group-hover:border-[#FFD700]/50 transition-all shadow-inner">
                  {member.avatar ? (
                    <img 
                      src={member.avatar} 
                      alt={member.name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="text-xs font-['Space_Grotesk'] font-bold text-[#FFD700] tracking-wider group-hover:scale-110 transition-transform">
                      {getInitials(member.name)}
                    </span>
                  )}

                  {isPresident && (
                    <span className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-[#FFD700] flex items-center justify-center text-[#0a0414] shadow-sm">
                      <Sparkles className="w-2 h-2" />
                    </span>
                  )}
                  {!isPresident && isExec && (
                    <span className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-[#FFD700]/90 flex items-center justify-center text-[#0a0414] shadow-sm">
                      <Crown className="w-2 h-2" />
                    </span>
                  )}
                  {isDirector && (
                    <span className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-[#8B5CF6] flex items-center justify-center text-white shadow-sm">
                      <Award className="w-2 h-2" />
                    </span>
                  )}
                </div>

                {/* Officer Info: Name, Badge, Official Position, Course & Year */}
                <div className="flex-1 min-w-0 flex flex-col justify-center">
                  <h3
                    className="text-xs sm:text-sm font-['Space_Grotesk'] font-bold text-white group-hover:text-[#FFD700] transition-colors truncate"
                    title={member.name}
                  >
                    {member.name}
                  </h3>

                  <div className="flex items-center gap-1.5 mt-0.5">
                    <span className={`text-[9px] font-mono px-1.5 py-0.5 rounded font-bold uppercase tracking-wider shrink-0 leading-none ${
                      isPresident
                        ? 'bg-[#FFD700]/20 text-[#FFD700] border border-[#FFD700]/50'
                        : isExec
                        ? 'bg-[#FF7A00]/15 text-[#FFD700] border border-[#FFD700]/35'
                        : isDirector
                        ? 'bg-purple-600/25 text-purple-200 border border-purple-400/40'
                        : 'bg-white/[0.06] text-slate-200 border border-white/15'
                    }`}>
                      {member.badge || 'OFFICER'}
                    </span>
                    <span
                      className="text-[11px] font-mono text-slate-200 truncate"
                      title={member.role}
                    >
                      {member.role}
                    </span>
                  </div>

                  {(member.courseYear || member.division) && (
                    <span
                      className="text-[10px] font-mono text-slate-400 truncate mt-0.5"
                      title={`${member.division || ''}${member.courseYear ? ` • ${member.courseYear}` : ''}`}
                    >
                      {member.courseYear || member.division}
                    </span>
                  )}
                </div>

                {/* Social Quick Links */}
                {(member.github || member.linkedin || member.facebook) && (
                  <div className="flex items-center gap-1 shrink-0 opacity-80 group-hover:opacity-100 transition-opacity">
                    {member.github && (
                      <a
                        href={member.github}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`${member.name} GitHub`}
                        className="p-1 rounded-lg text-slate-400 hover:text-[#FFD700] transition-colors"
                      >
                        <GithubIcon className="w-3 h-3" />
                      </a>
                    )}
                    {member.linkedin && (
                      <a
                        href={member.linkedin}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`${member.name} LinkedIn`}
                        className="p-1 rounded-lg text-slate-400 hover:text-[#FFD700] transition-colors"
                      >
                        <LinkedinIcon className="w-3 h-3" />
                      </a>
                    )}
                    {member.facebook && (
                      <a
                        href={member.facebook}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`${member.name} Facebook`}
                        className="p-1 rounded-lg text-slate-400 hover:text-[#FFD700] transition-colors"
                      >
                        <FacebookIcon className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                )}
              </motion.div>
            );
          })}
        </div>

        {/* Empty State */}
        {filteredTeam.length === 0 && (
          <div className="text-center py-12 px-4 rounded-2xl glass-panel max-w-md mx-auto">
            <Users className="w-8 h-8 text-slate-400 mx-auto mb-2" />
            <div className="text-sm font-mono text-slate-200 font-bold">No officers found matching "{searchQuery}"</div>
            <button
              onClick={() => {
                setSearchQuery('');
                setFilterType('ALL');
              }}
              className="mt-3 text-xs font-mono text-[#FFD700] underline cursor-pointer"
            >
              Reset filters
            </button>
          </div>
        )}

        {/* Official Directory Summary Banner */}
        <div className="mt-8 pt-4 border-t border-white/[0.06] flex flex-wrap items-center justify-between gap-3 text-[11px] font-mono text-slate-400 max-w-7xl mx-auto">
          <div className="flex flex-wrap items-center gap-3">
            <span className="flex items-center gap-1.5 text-[#FFD700] font-semibold">
              <span className="w-2 h-2 rounded-full bg-[#FFD700]" />
              <span>OFFICIAL CODX OFFICERS ROSTER</span>
            </span>
            <span>•</span>
            <span>{team.length} ACTIVE OFFICERS</span>
            <span>•</span>
            <span>FEU DILIMAN</span>
          </div>
          <div className="text-slate-400">
            Collective of Digital Xplorers • A.Y. 2026-2027
          </div>
        </div>

      </div>
    </section>
  );
}
