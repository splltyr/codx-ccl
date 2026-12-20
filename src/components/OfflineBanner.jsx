import { useState, useEffect } from 'react';
import { WifiOff, RefreshCw } from 'lucide-react';

export default function OfflineBanner({ onReconnect, label = 'You are offline. Cached content is shown where available; pending actions will retry automatically when back online.' }) {
  const [isOffline, setIsOffline] = useState(
    () => (typeof navigator !== 'undefined' ? !navigator.onLine : false)
  );
  const [isRetrying, setIsRetrying] = useState(false);

  useEffect(() => {
    const handleOnline = async () => {
      setIsOffline(false);
      if (typeof onReconnect === 'function') {
        try {
          await onReconnect();
        } catch {}
      }
    };
    const handleOffline = () => setIsOffline(true);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [onReconnect]);

  if (!isOffline) return null;

  const handleManualRetry = async () => {
    if (isRetrying || typeof onReconnect !== 'function') return;
    setIsRetrying(true);
    try {
      await onReconnect();
      if (typeof navigator !== 'undefined' && navigator.onLine) {
        setIsOffline(false);
      }
    } finally {
      setIsRetrying(false);
    }
  };

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[9000] w-[calc(100%-2rem)] max-w-xl px-3.5 py-2.5 rounded-2xl bg-[#160829]/95 border border-amber-400/50 shadow-[0_10px_30px_rgba(0,0,0,0.75)] backdrop-blur-xl flex items-center justify-between gap-3 text-[11px] font-mono text-amber-100"
    >
      <div className="flex items-center gap-2 min-w-0">
        <WifiOff className="w-4 h-4 text-[#FFD700] shrink-0" aria-hidden="true" />
        <span className="leading-snug">{label}</span>
      </div>
      {typeof onReconnect === 'function' && (
        <button
          type="button"
          onClick={handleManualRetry}
          disabled={isRetrying}
          className="px-2.5 py-1 rounded-lg bg-amber-400/20 hover:bg-amber-400/30 border border-amber-300/40 text-[#FFD700] font-bold shrink-0 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3 h-3 ${isRetrying ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span>Retry</span>
        </button>
      )}
    </div>
  );
}
