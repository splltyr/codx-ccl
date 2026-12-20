import { useState, useEffect, useCallback } from 'react';
import AdminPortal from '../components/AdminPortal.jsx';
import ErrorBoundary from '../components/ErrorBoundary.jsx';
import OfflineBanner from '../components/OfflineBanner.jsx';
import { firebaseData } from '../services/firebaseService.js';

export default function AdminApp() {
  const [toastMsg, setToastMsg] = useState('');
  const [toastVisible, setToastVisible] = useState(false);

  const showToast = useCallback((msg) => {
    setToastMsg(msg);
    setToastVisible(true);
    setTimeout(() => setToastVisible(false), 3800);
  }, []);

  useEffect(() => {
    const handleSyncError = (e) => {
      showToast((e.detail && e.detail.message) || 'Could not sync to the database.');
    };
    window.addEventListener('codx:sync-error', handleSyncError);
    return () => window.removeEventListener('codx:sync-error', handleSyncError);
  }, [showToast]);

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#0c0519] via-[#090313] to-[#05010a] text-slate-100 font-['Outfit',sans-serif] selection:bg-[#6D28D9] selection:text-white">
      <ErrorBoundary>
        <AdminPortal standalone={true} isOpen={true} onShowToast={showToast} />
      </ErrorBoundary>

      <OfflineBanner
        onReconnect={() => firebaseData.flushPendingWal()}
        label="Offline mode active. Scanned check-ins queue safely in IndexedDB + device WAL until signal returns."
      />

      {toastVisible && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-6 right-6 z-[9995] flex items-center gap-3 px-4 py-3 rounded-2xl bg-[#0e071c]/95 border border-[#8B5CF6]/50 shadow-[0_0_30px_rgba(139,92,246,0.3)] backdrop-blur-xl"
        >
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping inline-block" aria-hidden="true" />
          <span className="text-xs font-mono font-semibold text-slate-200">{toastMsg}</span>
        </div>
      )}
    </div>
  );
}
