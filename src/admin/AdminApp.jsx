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
    <div className="admin-shell min-h-screen bg-[#090510] text-[#f3f1f7] font-['Outfit',system-ui,sans-serif] selection:bg-violet-600/60 selection:text-white">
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
          className="fixed bottom-5 right-5 z-[9995] flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg bg-[#161024] border border-white/[0.12] shadow-[0_12px_32px_rgba(0,0,0,0.55)]"
        >
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 inline-block shrink-0" aria-hidden="true" />
          <span className="text-xs font-medium text-[#f3f1f7]">{toastMsg}</span>
        </div>
      )}
    </div>
  );
}
