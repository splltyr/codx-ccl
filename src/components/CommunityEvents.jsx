import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Calendar,
  Clock,
  ExternalLink,
  MapPin,
  Search,
  X,
  FileText,
  Sparkles,
  RotateCcw,
  Megaphone,
  BookOpen,
  WifiOff
} from 'lucide-react';
import { FacebookIcon } from './BrandIcons';
import { firebaseData } from '../services/firebaseService';
import { cyberAudio } from '../utils/audioSynth';
import ModalPortal from './ModalPortal';

const OFFICIAL_FB_URL = 'https://www.facebook.com/FEUD.CODX';

export default function CommunityEvents() {
  const [articlesState, setArticlesState] = useState({
    items: [],
    loading: true,
    isCachedFallback: false,
    error: null
  });
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeArticleModal, setActiveArticleModal] = useState(null);
  const [showLiveFbFeed, setShowLiveFbFeed] = useState(false);
  const [brokenImages, setBrokenImages] = useState({});

  useEffect(() => {
    const unsub = firebaseData.subscribePublicCollection('articles', (state) => {
      setArticlesState({
        items: Array.isArray(state?.items) ? state.items : [],
        loading: Boolean(state?.loading),
        isCachedFallback: Boolean(state?.isCachedFallback),
        error: state?.error || null
      });
    });
    return () => {
      if (typeof unsub === 'function') unsub();
    };
  }, []);

  const articles = articlesState.items;

  const categories = useMemo(() => {
    const baseOrder = ['Announcement', 'Event', 'Facebook Post', 'Article', 'Workshop', 'Hackathon'];
    const present = new Set(
      articles
        .map((a) => (a.category || '').trim())
        .filter(Boolean)
    );
    const ordered = baseOrder.filter((c) => present.has(c));
    present.forEach((c) => {
      if (!ordered.includes(c)) ordered.push(c);
    });
    return ['ALL', ...ordered];
  }, [articles]);

  const filteredArticles = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return articles.filter((art) => {
      const matchesCategory =
        selectedCategory === 'ALL' ||
        (art.category || '').toLowerCase() === selectedCategory.toLowerCase();

      const matchesSearch =
        !q ||
        (art.title || '').toLowerCase().includes(q) ||
        (art.category || '').toLowerCase().includes(q) ||
        (art.badge || '').toLowerCase().includes(q) ||
        (art.date || '').toLowerCase().includes(q) ||
        (art.location || '').toLowerCase().includes(q) ||
        (art.author || '').toLowerCase().includes(q) ||
        (art.excerpt || '').toLowerCase().includes(q) ||
        (art.content || '').toLowerCase().includes(q) ||
        (Array.isArray(art.tags) && art.tags.some((t) => String(t).toLowerCase().includes(q)));

      return matchesCategory && matchesSearch;
    });
  }, [articles, selectedCategory, searchQuery]);

  const openArticle = (article) => {
    cyberAudio.playClick();
    setActiveArticleModal(article);
  };

  const handleActionLink = (e, url) => {
    if (!url) return;
    if (url.startsWith('#')) {
      e.preventDefault();
      cyberAudio.playClick();
      if (activeArticleModal) setActiveArticleModal(null);
      const target = document.getElementById(url.slice(1));
      if (target) {
        target.scrollIntoView({ behavior: 'smooth' });
      }
    }
  };

  const getCategoryIcon = (category) => {
    const c = String(category || '').toLowerCase();
    if (c.includes('event') || c.includes('hackathon') || c.includes('workshop')) {
      return <Calendar className="w-7 h-7 text-[#FFD700]" aria-hidden="true" />;
    }
    if (c.includes('announce') || c.includes('facebook')) {
      return <Megaphone className="w-7 h-7 text-[#FFD700]" aria-hidden="true" />;
    }
    return <FileText className="w-7 h-7 text-[#FFD700]" aria-hidden="true" />;
  };

  return (
    <section id="events" className="relative py-20 sm:py-28 z-10 overflow-x-clip">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">

        {/* Section Header */}
        <motion.div
          initial={{ opacity: 0, y: 15 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-50px' }}
          transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
          className="text-center max-w-3xl mx-auto mb-12"
        >
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-[#120726]/80 border border-[#FFD700]/30 text-[#FFD700] text-xs font-mono mb-4 shadow-[0_0_15px_rgba(255,215,0,0.12)]">
            <Sparkles className="w-3.5 h-3.5 text-[#FFD700]" aria-hidden="true" />
            <span className="font-bold">DISPATCHES &amp; CAMPUS BULLETIN // @FEUD.CODX</span>
          </div>
          <h2 className="text-3xl sm:text-5xl font-['Space_Grotesk'] font-bold text-white mb-5">
            ARTICLES &amp; <span className="text-[#FFD700]">CAMPUS EVENTS</span>
          </h2>
          <p className="text-[#A1A1AA] text-base sm:text-lg leading-relaxed font-light mb-6">
            Official announcements, tech events, workshops, and community dispatches from the Collective of Digital Xplorers at FEU Diliman.
          </p>

          {/* Official @FEUD.CODX Quick Bar */}
          <div className="flex flex-wrap items-center justify-center gap-3">
            <a
              href={OFFICIAL_FB_URL}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => cyberAudio.playClick()}
              className="min-h-[42px] px-4 py-2 rounded-xl btn-glass-gold text-xs font-mono font-bold flex items-center gap-2 transition-all active:scale-[0.98]"
            >
              <FacebookIcon className="w-4 h-4 text-[#FFD700]" />
              <span>FOLLOW @FEUD.CODX ON FACEBOOK</span>
              <ExternalLink className="w-3.5 h-3.5 text-[#FFD700]" aria-hidden="true" />
            </a>

            <button
              type="button"
              onClick={() => {
                cyberAudio.playClick();
                setShowLiveFbFeed((prev) => !prev);
              }}
              aria-expanded={showLiveFbFeed}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 hover:border-[#FFD700]/40 text-xs font-mono text-slate-200 hover:text-[#FFD700] flex items-center gap-2 transition-all cursor-pointer"
            >
              <FacebookIcon className="w-3.5 h-3.5 text-[#8B5CF6]" />
              <span>{showLiveFbFeed ? 'HIDE LIVE FB TIMELINE' : 'LIVE @FEUD.CODX TIMELINE'}</span>
            </button>
          </div>
        </motion.div>

        {/* Optional On-Demand Live Facebook Timeline Plugin */}
        <AnimatePresence>
          {showLiveFbFeed && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden max-w-xl mx-auto mb-12"
            >
              <div className="glass-panel p-4 sm:p-5 rounded-3xl border border-[#FFD700]/30 text-center space-y-3">
                <div className="flex items-center justify-between text-xs font-mono text-slate-300 px-1">
                  <span className="flex items-center gap-2 font-bold text-[#FFD700]">
                    <FacebookIcon className="w-4 h-4 text-[#FFD700]" />
                    <span>@FEUD.CODX LIVE TIMELINE</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowLiveFbFeed(false)}
                    className="text-slate-400 hover:text-white cursor-pointer"
                  >
                    CLOSE ✕
                  </button>
                </div>
                <div className="rounded-2xl overflow-hidden bg-white mx-auto max-w-[500px]">
                  <iframe
                    title="CODX FEU Diliman Official Facebook Timeline"
                    src="https://www.facebook.com/plugins/page.php?href=https%3A%2F%2Fwww.facebook.com%2FFEUD.CODX&tabs=timeline&width=500&height=560&small_header=true&adapt_container_width=true&hide_cover=false&show_facepile=false"
                    width="500"
                    height="560"
                    style={{ border: 'none', overflow: 'hidden', width: '100%' }}
                    scrolling="no"
                    frameBorder="0"
                    allowFullScreen
                    allow="autoplay; clipboard-write; encrypted-media; picture-in-picture; web-share"
                    loading="lazy"
                  />
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Filter & Search Bar + Cache / Error Status */}
        <div className="flex flex-col md:flex-row items-center justify-between gap-4 mb-6 max-w-6xl mx-auto">
          <div className="flex flex-wrap items-center justify-center md:justify-start gap-2" role="group" aria-label="Filter articles and events by category">
            {categories.map((cat) => {
              const count =
                cat === 'ALL'
                  ? articles.length
                  : articles.filter((a) => String(a?.category || '').toLowerCase() === cat.toLowerCase()).length;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    cyberAudio.playClick();
                    setSelectedCategory(cat);
                  }}
                  aria-pressed={selectedCategory === cat}
                  className={`min-h-[40px] px-4 py-2 rounded-full text-xs font-mono transition-all active:scale-[0.98] cursor-pointer ${
                    selectedCategory === cat
                      ? 'bg-[#6D28D9] text-white font-bold shadow-[0_0_15px_rgba(109,40,217,0.4)] border border-white/20'
                      : 'bg-white/[0.03] text-[#A1A1AA] hover:text-white border border-white/10'
                  }`}
                >
                  {cat} ({count})
                </button>
              );
            })}
          </div>

          <div className="relative w-full md:w-72">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Search articles, events, and Facebook posts"
              placeholder="Search articles, events, tags..."
              className="glass-input w-full pl-9 pr-3 py-2 rounded-xl text-xs font-mono placeholder-slate-500 min-h-[44px]"
            />
          </div>
        </div>

        {articlesState.isCachedFallback && (
          <div className="max-w-6xl mx-auto mb-6 px-4 py-2 rounded-xl bg-amber-500/10 border border-amber-400/35 text-xs font-mono text-amber-200 flex items-center justify-between gap-3">
            <span className="flex items-center gap-2">
              <WifiOff className="w-3.5 h-3.5 text-[#FFD700] shrink-0" aria-hidden="true" />
              <span>Showing cached copy (live server unreachable).</span>
            </span>
            <button
              type="button"
              onClick={() => firebaseData.loadPublicCollection('articles', { forceRefresh: true })}
              className="px-2.5 py-1 rounded-lg bg-amber-400/20 hover:bg-amber-400/30 border border-amber-300/40 text-[#FFD700] font-bold cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}

        {/* Articles & Events Cards Grid (Sleek Frosted Skeletons -> Error Retry -> Empty State -> Live Cards) */}
        {articlesState.loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 max-w-6xl mx-auto" aria-busy="true" aria-label="Loading events and articles">
            {[0, 1, 2].map((idx) => (
              <div
                key={idx}
                className="glass-card rounded-3xl overflow-hidden border border-purple-500/25 h-[430px] flex flex-col justify-between animate-pulse"
              >
                <div>
                  <div className="h-48 bg-purple-950/50 border-b border-white/[0.06]" />
                  <div className="p-6 space-y-3">
                    <div className="h-3 w-32 rounded bg-purple-500/25" />
                    <div className="h-6 w-11/12 rounded-lg bg-white/10" />
                    <div className="h-4 w-3/4 rounded-lg bg-white/[0.06]" />
                    <div className="h-14 w-full rounded-xl bg-white/[0.04]" />
                  </div>
                </div>
                <div className="px-6 pb-6 pt-3 border-t border-white/[0.06] flex gap-2">
                  <div className="h-10 flex-1 rounded-xl bg-purple-900/35" />
                  <div className="h-10 w-16 rounded-xl bg-white/[0.05]" />
                </div>
              </div>
            ))}
          </div>
        ) : articlesState.error && articles.length === 0 ? (
          <div className="glass-panel max-w-xl mx-auto p-10 rounded-3xl border border-amber-400/35 text-center space-y-3">
            <WifiOff className="w-8 h-8 text-[#FFD700] mx-auto" aria-hidden="true" />
            <div className="font-['Space_Grotesk'] font-bold text-white text-lg">
              Could not load events right now
            </div>
            <p className="text-xs font-mono text-slate-300">
              {articlesState.error}
            </p>
            <button
              type="button"
              onClick={() => firebaseData.loadPublicCollection('articles', { forceRefresh: true })}
              className="mt-2 min-h-[42px] px-5 py-2 rounded-xl btn-glass-gold text-xs font-mono font-bold inline-flex items-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5 text-[#FFD700]" aria-hidden="true" />
              <span>Retry</span>
            </button>
          </div>
        ) : articles.length === 0 ? (
          <div className="glass-panel max-w-xl mx-auto p-10 rounded-3xl border border-white/10 text-center space-y-3">
            <FileText className="w-8 h-8 text-[#FFD700] mx-auto opacity-80" aria-hidden="true" />
            <div className="font-['Space_Grotesk'] font-bold text-white text-lg">
              No articles or events published yet.
            </div>
            <p className="text-xs font-mono text-slate-400">
              Check back soon or follow @FEUD.CODX for campus announcements.
            </p>
          </div>
        ) : filteredArticles.length === 0 ? (
          <div className="glass-panel max-w-xl mx-auto p-10 rounded-3xl border border-white/10 text-center space-y-3">
            <FileText className="w-8 h-8 text-[#FFD700] mx-auto opacity-80" aria-hidden="true" />
            <div className="font-['Space_Grotesk'] font-bold text-white text-lg">
              No matching articles or events found
            </div>
            <p className="text-xs font-mono text-slate-400">
              Try clearing your search filter or check @FEUD.CODX for the latest updates.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 max-w-6xl mx-auto">
            {filteredArticles.map((article, idx) => {
              const safeTitle = article?.title || 'CODX Dispatch';
              const safeCategory = article?.category || 'Announcement';
              const hasValidImg = Boolean(article?.imageUrl) && !brokenImages[article.id];
              return (
              <motion.article
                key={article.id || idx}
                initial={{ opacity: 0, y: 15 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: '-50px' }}
                transition={{ duration: 0.45, delay: Math.min(idx * 0.07, 0.28), ease: [0.16, 1, 0.3, 1] }}
                className="glass-card rounded-3xl overflow-hidden border border-white/10 hover:border-[#FFD700]/40 flex flex-col justify-between group transition-all duration-300 shadow-[0_8px_30px_rgba(0,0,0,0.5)]"
              >
                <div>
                  {/* Cover Media */}
                  <div
                    onClick={() => openArticle(article)}
                    className="relative h-48 overflow-hidden bg-gradient-to-br from-[#1b0933]/90 via-[#0a0414] to-[#040108] border-b border-white/[0.08] flex items-center justify-center cursor-pointer"
                  >
                    {hasValidImg ? (
                      <img
                        src={article.imageUrl}
                        alt={safeTitle}
                        loading="lazy"
                        decoding="async"
                        onError={() => setBrokenImages((prev) => ({ ...prev, [article.id]: true }))}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      />
                    ) : (
                      <div className="relative z-10 flex flex-col items-center justify-center p-4 text-center">
                        <div className="w-14 h-14 rounded-2xl bg-black/60 border border-[#FFD700]/30 shadow-[0_0_20px_rgba(255,215,0,0.18)] flex items-center justify-center mb-2 group-hover:scale-110 transition-transform">
                          {getCategoryIcon(safeCategory)}
                        </div>
                        <span className="text-[10px] font-mono text-[#A1A1AA] uppercase tracking-wider font-semibold">
                          {article?.badge || 'CODX FEU DILIMAN'}
                        </span>
                      </div>
                    )}

                    {/* Floating Category & Date Pills */}
                    <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2 text-[10px] font-mono z-20">
                      <span className="px-2.5 py-1 rounded-full bg-black/90 backdrop-blur-md border border-[#FFD700]/40 text-[#FFD700] font-bold">
                        {safeCategory}
                      </span>
                      {article?.date && (
                        <span className="text-slate-200 px-2.5 py-1 rounded-full bg-black/85 backdrop-blur-md border border-white/10 font-semibold">
                          {article.date}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Card Body */}
                  <div className="p-6">
                    <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono text-slate-400 mb-2.5">
                      {article.author && <span>{article.author}</span>}
                      {article.readTime && (
                        <span className="inline-flex items-center gap-1 text-slate-400">
                          <Clock className="w-3 h-3 text-[#FFD700]" aria-hidden="true" />
                          <span>{article.readTime}</span>
                        </span>
                      )}
                    </div>

                    <h3
                      onClick={() => openArticle(article)}
                      className="text-lg sm:text-xl font-['Space_Grotesk'] font-bold text-white mb-2.5 hover:text-[#FFD700] transition-colors cursor-pointer leading-snug line-clamp-2"
                    >
                      {article.title}
                    </h3>

                    {article.location && (
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/[0.04] border border-white/[0.08] text-[11px] font-mono text-[#FFD700] mb-3">
                        <MapPin className="w-3 h-3 text-[#FFD700] shrink-0" aria-hidden="true" />
                        <span className="truncate">{article.location}</span>
                      </div>
                    )}

                    <p className="text-slate-300 text-xs sm:text-sm font-light leading-relaxed mb-4 line-clamp-3">
                      {article.excerpt || article.content}
                    </p>

                    {Array.isArray(article.tags) && article.tags.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {article.tags.slice(0, 4).map((tag, i) => (
                          <span
                            key={i}
                            className="px-2 py-0.5 rounded bg-white/[0.03] border border-white/[0.07] text-[10px] font-mono text-slate-300"
                          >
                            #{String(tag).replace(/^#/, '')}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Card Footer */}
                <div className="px-6 pb-6 pt-3 border-t border-white/[0.06] flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => openArticle(article)}
                    className="flex-1 min-h-[40px] px-3.5 py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 hover:border-[#FFD700]/40 text-xs font-mono text-white hover:text-[#FFD700] flex items-center justify-center gap-1.5 transition-all active:scale-[0.98] cursor-pointer"
                  >
                    <BookOpen className="w-3.5 h-3.5 text-[#FFD700]" aria-hidden="true" />
                    <span>Read Post</span>
                  </button>

                  {article.facebookUrl && (
                    <a
                      href={article.facebookUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => cyberAudio.playClick()}
                      title="View post on Facebook"
                      aria-label={`Open ${article.title} on Facebook`}
                      className="min-h-[40px] px-3 py-2 rounded-xl bg-[#6D28D9]/25 hover:bg-[#6D28D9]/45 border border-[#8B5CF6]/40 text-purple-200 hover:text-white text-xs font-mono flex items-center justify-center gap-1.5 transition-all"
                    >
                      <FacebookIcon className="w-3.5 h-3.5 text-[#FFD700]" />
                      <span>FB</span>
                    </a>
                  )}

                  {article.linkUrl && (
                    <a
                      href={article.linkUrl}
                      target={article.linkUrl.startsWith('#') ? undefined : '_blank'}
                      rel={article.linkUrl.startsWith('#') ? undefined : 'noopener noreferrer'}
                      onClick={(e) => handleActionLink(e, article.linkUrl)}
                      className="min-h-[40px] px-3 py-2 rounded-xl btn-glass-gold text-xs font-mono flex items-center justify-center gap-1 transition-all"
                    >
                      <span>{article.linkLabel || 'Open'}</span>
                      {!article.linkUrl.startsWith('#') && (
                        <ExternalLink className="w-3 h-3 text-[#FFD700]" aria-hidden="true" />
                      )}
                    </a>
                  )}
                </div>
              </motion.article>
              );
            })}
          </div>
        )}

        {/* Full Article / Event Reading Modal rendered via document.body Portal */}
        <ModalPortal
          isOpen={Boolean(activeArticleModal)}
          onClose={() => setActiveArticleModal(null)}
          ariaLabelledBy="article-modal-title"
        >
          {activeArticleModal && (
            <div className="glass-panel max-w-2xl w-full p-6 sm:p-8 rounded-3xl border border-white/15 max-h-[88vh] overflow-y-auto overscroll-contain bg-[#0c0618]/98 shadow-2xl">
              <div className="flex justify-between items-start gap-4 mb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2 mb-2">
                    <span className="text-[10px] font-mono px-2.5 py-0.5 rounded-full bg-[#6D28D9]/40 text-[#FFD700] border border-[#FFD700]/30 uppercase font-bold">
                      {activeArticleModal.category || 'Announcement'}
                    </span>
                    {activeArticleModal.badge && (
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-white/[0.06] text-slate-200 border border-white/10 font-semibold">
                        {activeArticleModal.badge}
                      </span>
                    )}
                    {activeArticleModal.date && (
                      <span className="text-[10px] font-mono text-slate-400">
                        {activeArticleModal.date}
                      </span>
                    )}
                  </div>
                  <h3 id="article-modal-title" className="text-xl sm:text-2xl font-bold font-['Space_Grotesk'] text-white leading-snug">
                    {activeArticleModal.title}
                  </h3>
                  <div className="flex flex-wrap items-center gap-3 text-xs font-mono text-[#A1A1AA] mt-1.5">
                    <span>{activeArticleModal.author || 'CODX FEU Diliman'}</span>
                    {activeArticleModal.location && (
                      <span className="inline-flex items-center gap-1 text-[#FFD700]">
                        <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{activeArticleModal.location}</span>
                      </span>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setActiveArticleModal(null)}
                  aria-label="Close article modal"
                  className="min-h-[40px] min-w-[40px] rounded-full bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-slate-400 hover:text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              {activeArticleModal.imageUrl && !brokenImages[activeArticleModal.id] && (
                <div className="rounded-2xl overflow-hidden mb-5 border border-white/10 bg-black/70 flex items-center justify-center">
                  <img
                    src={activeArticleModal.imageUrl}
                    alt={activeArticleModal.title}
                    loading="lazy"
                    decoding="async"
                    onError={() => setBrokenImages((prev) => ({ ...prev, [activeArticleModal.id]: true }))}
                    className="max-h-80 w-full object-contain"
                  />
                </div>
              )}

              <div className="text-slate-200 text-sm sm:text-base leading-relaxed font-light mb-6 whitespace-pre-line font-sans">
                {activeArticleModal.content || activeArticleModal.excerpt}
              </div>

              {Array.isArray(activeArticleModal.tags) && activeArticleModal.tags.length > 0 && (
                <div className="flex flex-wrap gap-2 mb-6">
                  {activeArticleModal.tags.map((tag, i) => (
                    <span
                      key={i}
                      className="px-2.5 py-1 rounded-lg bg-white/[0.03] border border-white/10 text-xs font-mono text-slate-300"
                    >
                      #{String(tag).replace(/^#/, '')}
                    </span>
                  ))}
                </div>
              )}

              <div className="pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  {activeArticleModal.facebookUrl && (
                    <a
                      href={activeArticleModal.facebookUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[42px] px-4 py-2 rounded-xl bg-[#6D28D9]/30 hover:bg-[#6D28D9]/50 border border-[#8B5CF6]/40 text-white font-mono text-xs font-bold flex items-center gap-2 transition-all"
                    >
                      <FacebookIcon className="w-4 h-4 text-[#FFD700]" />
                      <span>VIEW ON FACEBOOK</span>
                      <ExternalLink className="w-3.5 h-3.5 text-[#FFD700]" aria-hidden="true" />
                    </a>
                  )}
                  {activeArticleModal.linkUrl && (
                    <a
                      href={activeArticleModal.linkUrl}
                      target={activeArticleModal.linkUrl.startsWith('#') ? undefined : '_blank'}
                      rel={activeArticleModal.linkUrl.startsWith('#') ? undefined : 'noopener noreferrer'}
                      onClick={(e) => handleActionLink(e, activeArticleModal.linkUrl)}
                      className="min-h-[42px] px-4 py-2 rounded-xl btn-glass-gold font-mono text-xs font-bold flex items-center gap-2 transition-all"
                    >
                      <span>{activeArticleModal.linkLabel || 'OPEN LINK'}</span>
                      {!activeArticleModal.linkUrl.startsWith('#') && (
                        <ExternalLink className="w-3.5 h-3.5 text-[#FFD700]" aria-hidden="true" />
                      )}
                    </a>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setActiveArticleModal(null)}
                  className="min-h-[42px] px-6 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs font-mono text-slate-200 hover:text-white transition-all cursor-pointer"
                >
                  CLOSE
                </button>
              </div>
            </div>
          )}
        </ModalPortal>

      </div>
    </section>
  );
}
