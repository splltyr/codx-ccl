import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error(`[CODX Error Boundary${this.props.sectionName ? `: ${this.props.sectionName}` : ''}]:`, error, errorInfo);
  }

  handleReload = () => {
    window.location.reload();
  };

  handleRetrySection = () => {
    this.setState({ hasError: false, error: null });
    if (typeof this.props.onRetry === 'function') {
      try {
        this.props.onRetry();
      } catch {}
    }
  };

  handleResetStorage = () => {
    try {
      const preservedWal = localStorage.getItem('codx_checkin_wal_v1');
      const preservedPass = localStorage.getItem('codx_saved_event_pass_v2');
      localStorage.clear();
      if (preservedWal !== null) localStorage.setItem('codx_checkin_wal_v1', preservedWal);
      if (preservedPass !== null) localStorage.setItem('codx_saved_event_pass_v2', preservedPass);
      sessionStorage.clear();
    } catch {}
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      if (this.props.fallback !== undefined) {
        return this.props.fallback;
      }

      if (this.props.sectionName) {
        const isCompact = Boolean(this.props.compact);
        return (
          <div
            role="alert"
            className={
              isCompact
                ? 'w-[262px] max-w-[calc(100vw-2rem)] p-4 rounded-2xl bg-[#0e071c]/95 border border-purple-500/40 shadow-xl backdrop-blur-xl mb-2.5 text-center space-y-2'
                : 'max-w-2xl mx-auto my-8 p-6 sm:p-8 rounded-3xl glass-panel border border-purple-500/35 text-center space-y-3'
            }
          >
            <div className="w-10 h-10 mx-auto rounded-xl bg-purple-950/70 border border-[#FFD700]/35 flex items-center justify-center text-[#FFD700]">
              <AlertTriangle className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="font-['Space_Grotesk'] font-bold text-white text-sm sm:text-base">
              {this.props.sectionName} temporarily unavailable
            </div>
            <p className="text-xs font-mono text-slate-400">
              This module ran into an unexpected error on your device. The rest of the page continues working normally.
            </p>
            <div className="pt-1 flex justify-center gap-2">
              <button
                type="button"
                onClick={this.handleRetrySection}
                className="min-h-[38px] px-4 py-1.5 rounded-xl bg-[#6D28D9] hover:bg-[#5B21B6] text-white font-mono text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5 text-[#FFD700]" aria-hidden="true" />
                <span>Retry {isCompact ? '' : 'Section'}</span>
              </button>
              {!isCompact && (
                <a
                  href="/lite/index.html"
                  className="min-h-[38px] px-4 py-1.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-slate-300 font-mono text-xs inline-flex items-center"
                >
                  Open Lite Mode
                </a>
              )}
            </div>
          </div>
        );
      }

      return (
        <div className="min-h-screen bg-[#0a0414] text-white flex items-center justify-center p-6 font-['Outfit',sans-serif]">
          <div className="max-w-md w-full p-8 rounded-3xl bg-[#0e071c] border border-purple-500/30 shadow-[0_0_50px_rgba(109,40,217,0.3)] text-center">
            <div className="w-16 h-16 mx-auto mb-6 rounded-2xl bg-purple-950/60 border border-purple-500/40 flex items-center justify-center text-[#FFD700]">
              <AlertTriangle className="w-8 h-8" aria-hidden="true" />
            </div>

            <h1 className="text-xl font-['Space_Grotesk'] font-bold text-white mb-2">
              Application Encountered an Error
            </h1>

            <p className="text-xs text-[#A1A1AA] mb-6 leading-relaxed">
              CODX detected an unexpected runtime issue. You can reload the page, clear local cache, or switch to CODX Lite.
            </p>

            {this.state.error && (
              <div className="p-3 mb-6 rounded-xl bg-black/60 border border-white/10 text-left font-mono text-[11px] text-purple-300 overflow-x-auto max-h-32">
                {this.state.error.toString()}
              </div>
            )}

            <div className="flex flex-col gap-2.5">
              <button
                onClick={this.handleReload}
                className="w-full py-3 rounded-xl bg-[#6D28D9] hover:bg-[#5B21B6] text-white font-mono text-xs font-semibold flex items-center justify-center gap-2 transition-all shadow-lg active:scale-95 cursor-pointer"
              >
                <RefreshCw className="w-4 h-4 text-[#FFD700]" aria-hidden="true" />
                <span>Reload Application</span>
              </button>

              <button
                onClick={this.handleResetStorage}
                className="w-full py-2.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-slate-300 hover:text-white font-mono text-xs transition-all active:scale-95 cursor-pointer"
              >
                Reset Local Cache & Reload
              </button>

              <a
                href="/lite/index.html"
                className="w-full py-2.5 rounded-xl bg-white/[0.02] hover:bg-white/[0.06] border border-[#FFD700]/25 text-[#FFD700] font-mono text-xs transition-all"
              >
                Open CODX Lite Edition
              </a>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
