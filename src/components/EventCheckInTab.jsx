import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  QrCode,
  Camera,
  CameraOff,
  Download,
  Search,
  CheckCircle2,
  AlertTriangle,
  Power,
  Keyboard,
  Pause,
  Play,
  Wifi,
  WifiOff,
  RefreshCw,
  FileSpreadsheet,
  ShieldAlert
} from 'lucide-react';
import { Html5Qrcode } from 'html5-qrcode';
import { firebaseData } from '../services/firebaseService';
import { cyberAudio } from '../utils/audioSynth';
import { parseEventPassQr, exportCheckInsToCsv } from '../utils/eventPassUtils';

export default function EventCheckInTab({ session, onShowToast }) {
  const [activeEvent, setActiveEvent] = useState(() => firebaseData.getLocalActiveEvent());
  const [eventForm, setEventForm] = useState(() => firebaseData.getLocalActiveEvent());
  const [isSavingEvent, setIsSavingEvent] = useState(false);

  // Camera Scanner state
  const [isCameraRunning, setIsCameraRunning] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [manualQr, setManualQr] = useState('');
  const [scanResult, setScanResult] = useState(null); // { status: 'checked_in' | 'already_checked_in' | 'queued_offline' | 'error', message, attendee? }

  // Live Attendance List + Pause toggle + Sort controls
  const [isListPaused, setIsListPaused] = useState(false);
  const [checkIns, setCheckIns] = useState([]);
  const [courseFilter, setCourseFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState('newest'); // 'newest' | 'oldest' | 'name-asc' | 'name-desc' | 'student-id'
  const [isLoadingAttendance, setIsLoadingAttendance] = useState(true);

  // Offline persistence, Write-Ahead Log & Google Sheets Mirror
  const [isOnline, setIsOnline] = useState(
    () => (typeof navigator !== 'undefined' ? navigator.onLine : true)
  );
  const [syncMeta, setSyncMeta] = useState({ fromCache: false, hasPendingWrites: false });
  const [walEntries, setWalEntries] = useState(() =>
    firebaseData.getCheckInWal(firebaseData.getLocalActiveEvent().id)
  );
  const [sheetsConfig, setSheetsConfig] = useState(() => firebaseData.getSheetsMirrorConfig());
  const [showSheetsPanel, setShowSheetsPanel] = useState(false);
  const [isPushingSheets, setIsPushingSheets] = useState(false);

  const scannerInstanceRef = useRef(null);
  const lastScanRef = useRef({ raw: '', at: 0 });
  const validCodesCacheRef = useRef(null);
  const scannerRegionId = 'codx-qr-reader-region';

  const refreshWal = (eventId) => {
    setWalEntries(firebaseData.getCheckInWal(eventId));
  };

  // Monitor browser online/offline status & auto-flush pending WAL entries when signal returns
  useEffect(() => {
    const handleOnline = async () => {
      setIsOnline(true);
      const synced = await firebaseData.flushPendingWal(activeEvent?.id);
      refreshWal(activeEvent?.id);
      if (synced > 0 && onShowToast) {
        onShowToast(`Connection restored: synced ${synced} queued check-in(s).`);
      }
    };
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [activeEvent?.id, onShowToast]);

  // Subscribe to single-doc event config & fetch officer Sheets settings + optional valid_codes cache (1 read)
  useEffect(() => {
    const unsub = firebaseData.subscribeActiveEvent((cfg) => {
      setActiveEvent(cfg);
      setEventForm(cfg);
      refreshWal(cfg.id);
    });

    if (session) {
      firebaseData.fetchSheetsMirrorConfig().then((cfg) => setSheetsConfig(cfg));
      firebaseData.fetchValidCodesCache().then((codes) => {
        validCodesCacheRef.current = codes;
      });
    }

    return () => {
      if (typeof unsub === 'function') unsub();
    };
  }, [session]);

  // Unified Live Attendance List subscription (can be paused with Pause Live List button during heavy rush)
  useEffect(() => {
    if (isListPaused || !activeEvent?.id || !session) {
      return undefined;
    }
    const unsub = firebaseData.subscribeEventCheckIns(
      activeEvent.id,
      (rows) => {
        setCheckIns(rows || []);
        setIsLoadingAttendance(false);
      },
      () => {
        setIsLoadingAttendance(false);
      },
      (meta) => {
        setSyncMeta(meta);
      }
    );
    return () => {
      if (typeof unsub === 'function') unsub();
    };
  }, [isListPaused, activeEvent?.id, session]);

  const stopCameraHardware = async () => {
    const instance = scannerInstanceRef.current;
    scannerInstanceRef.current = null;
    if (instance) {
      try {
        if (instance.isScanning) {
          await instance.stop();
        }
        await instance.clear();
      } catch {
        // ignore stop/clear cleanup errors
      }
    }
  };

  const stopCamera = async () => {
    await stopCameraHardware();
    setIsCameraRunning(false);
  };

  useEffect(() => {
    return () => {
      stopCameraHardware();
    };
  }, []);

  const formatTimeSafe = (rawTs) => {
    if (!rawTs) return 'Pending';
    const d = new Date(rawTs);
    if (Number.isNaN(d.getTime())) return 'Saved';
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  const handleQrDecoded = async (decodedText) => {
    try {
      const now = Date.now();
      const raw = String(decodedText || '').trim();
      if (!raw) return;

      // 1.5s cooldown against accidental rapid sweep spam
      if (lastScanRef.current.raw === raw && now - lastScanRef.current.at < 1500) {
        return;
      }
      lastScanRef.current = { raw, at: now };

      const parsed = parseEventPassQr(raw);
      if (!parsed.valid) {
        cyberAudio.playChime(220, 0.18);
        setScanResult({
          status: 'error',
          badgeLabel: 'INVALID QR',
          message: parsed.error || 'Non-CODX or malformed QR code ignored safely.',
        });
        return;
      }

      const validCodes = validCodesCacheRef.current;
      let verifiedTag = null;
      if (validCodes && Array.isArray(validCodes.ids)) {
        verifiedTag = validCodes.ids.includes(parsed.studentId);
      }

      const eventId = eventForm.id || activeEvent.id || 'codx-campus-event-2026';

      const res = await firebaseData.recordEventCheckIn(
        eventId,
        parsed,
        session?.username || session?.email || 'CODXADMIN'
      );
      refreshWal(eventId);

      if (res.status === 'already_checked_in') {
        cyberAudio.playChime(523.25, 0.28);
        setScanResult({
          status: 'already_checked_in',
          badgeLabel: 'ALREADY CHECKED IN',
          message: 'Original check-in timestamp preserved.',
          attendee: { ...parsed, ...res.attendee },
          verifiedTag,
        });
      } else if (res.status === 'queued_offline') {
        cyberAudio.playChime(659.25, 0.3);
        setScanResult({
          status: 'queued_offline',
          badgeLabel: 'VALID (QUEUED OFFLINE)',
          message: 'Saved locally & will sync automatically when signal returns.',
          attendee: res.attendee,
          verifiedTag,
        });
      } else {
        cyberAudio.playChime(783.99, 0.3);
        setScanResult({
          status: 'checked_in',
          badgeLabel: 'VALID',
          message: 'Checked In & Synced!',
          attendee: res.attendee,
          verifiedTag,
        });
      }
    } catch (err) {
      console.error('Check-in decode/write failed safely:', err);
      refreshWal(eventForm.id || activeEvent?.id);
      cyberAudio.playChime(220, 0.18);
      setScanResult({
        status: 'error',
        badgeLabel: 'INVALID QR',
        message: err?.message || 'Could not process QR code. Scanner remains active.',
      });
    }
  };

  const startCamera = async () => {
    setCameraError('');
    await stopCamera();
    try {
      const html5Qr = new Html5Qrcode(scannerRegionId);
      scannerInstanceRef.current = html5Qr;
      await html5Qr.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 230, height: 230 }, aspectRatio: 1.0 },
        (decodedText) => {
          handleQrDecoded(decodedText);
        },
        () => {
          // ignore per-frame miss noise
        }
      );
      setIsCameraRunning(true);
    } catch (err) {
      console.warn('Camera start failed:', err);
      scannerInstanceRef.current = null;
      setIsCameraRunning(false);
      setCameraError(
        'Camera unavailable or permission denied. Allow camera access or use the manual QR paste box below.'
      );
    }
  };

  const handleSaveEventConfig = async (e) => {
    e.preventDefault();
    if (isSavingEvent) return;
    cyberAudio.playClick();
    setIsSavingEvent(true);
    try {
      const saved = await firebaseData.saveActiveEvent(eventForm);
      setActiveEvent(saved);
      setEventForm(saved);
      refreshWal(saved.id);
      if (onShowToast) {
        onShowToast(
          saved.active
            ? 'Event Pass banner is now LIVE on Main & Lite sites!'
            : 'Event settings saved (banner hidden).'
        );
      }
    } finally {
      setIsSavingEvent(false);
    }
  };

  const handleQuickToggleBanner = async () => {
    if (isSavingEvent) return;
    cyberAudio.playClick();
    setIsSavingEvent(true);
    try {
      const saved = await firebaseData.saveActiveEvent({
        ...eventForm,
        active: !activeEvent.active,
      });
      setActiveEvent(saved);
      setEventForm(saved);
      if (onShowToast) {
        onShowToast(
          saved.active
            ? '"GET EVENT PASS" banner enabled on Main & Lite sites!'
            : '"GET EVENT PASS" banner turned off.'
        );
      }
    } finally {
      setIsSavingEvent(false);
    }
  };

  const handleManualSubmit = async (e) => {
    e.preventDefault();
    if (!manualQr.trim()) return;
    await handleQrDecoded(manualQr);
    setManualQr('');
  };

  const handleSaveSheetsConfig = async (e) => {
    e.preventDefault();
    cyberAudio.playClick();
    const saved = await firebaseData.saveSheetsMirrorConfig(sheetsConfig);
    setSheetsConfig(saved);
    if (onShowToast) onShowToast('Google Sheets mirror settings saved.');
  };

  const handlePushAllToSheet = async () => {
    const rowsToPush = checkIns.length > 0 ? checkIns : walEntries;
    if (rowsToPush.length === 0) {
      if (onShowToast) onShowToast('No check-ins to push yet.');
      return;
    }
    cyberAudio.playClick();
    setIsPushingSheets(true);
    try {
      const res = await firebaseData.pushAllCheckInsToSheet(rowsToPush, activeEvent?.id);
      if (onShowToast) {
        onShowToast(`Pushed ${res.count} check-in(s) to Google Sheets mirror!`);
      }
    } catch (err) {
      if (onShowToast) {
        onShowToast(err.message || 'Configure Google Sheets Webhook URL first.');
      }
    } finally {
      setIsPushingSheets(false);
    }
  };

  const courses = useMemo(() => {
    const set = new Set(checkIns.map((c) => String(c.course || '').toUpperCase()).filter(Boolean));
    return ['ALL', ...Array.from(set).sort()];
  }, [checkIns]);

  const displayedCheckIns = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = checkIns.filter((row) => {
      if (courseFilter !== 'ALL' && String(row.course || '').toUpperCase() !== courseFilter) {
        return false;
      }
      if (!q) return true;
      return (
        String(row.name || '').toLowerCase().includes(q) ||
        String(row.studentId || '').toLowerCase().includes(q) ||
        String(row.course || '').toLowerCase().includes(q) ||
        String(row.section || '').toLowerCase().includes(q)
      );
    });

    const sorted = filtered.slice();
    sorted.sort((a, b) => {
      if (sortBy === 'oldest') {
        return String(a.checkedInAt || '').localeCompare(String(b.checkedInAt || ''));
      }
      if (sortBy === 'name-asc') {
        return String(a.name || '').localeCompare(String(b.name || ''));
      }
      if (sortBy === 'name-desc') {
        return String(b.name || '').localeCompare(String(a.name || ''));
      }
      if (sortBy === 'student-id') {
        return String(a.studentId || '').localeCompare(String(b.studentId || ''));
      }
      // Default: 'newest'
      return String(b.checkedInAt || '').localeCompare(String(a.checkedInAt || ''));
    });

    return sorted;
  }, [checkIns, courseFilter, searchQuery, sortBy]);

  const pendingWalCount = useMemo(
    () => walEntries.filter((x) => !x.synced).length,
    [walEntries]
  );

  return (
    <div className="space-y-5">
      {/* Online / Offline & Device Write-Ahead Log Safety Strip */}
      <div className="p-3.5 rounded-2xl bg-white/[0.03] border border-white/10 flex flex-col md:flex-row md:items-center justify-between gap-3 text-[11px] font-mono">
        <div className="flex flex-wrap items-center gap-2.5">
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-bold border ${
              isOnline && !syncMeta.hasPendingWrites && pendingWalCount === 0
                ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'
                : 'bg-amber-500/15 border-amber-400/40 text-amber-200'
            }`}
          >
            {isOnline ? <Wifi className="w-3.5 h-3.5" aria-hidden="true" /> : <WifiOff className="w-3.5 h-3.5" aria-hidden="true" />}
            <span>
              {!isOnline
                ? 'OFFLINE (INDEXEDDB + WAL ACTIVE)'
                : syncMeta.hasPendingWrites || pendingWalCount > 0
                  ? `SYNCING (${pendingWalCount || 'PENDING'})`
                  : 'CLOUD SYNC READY'}
            </span>
          </span>

          <span className="text-slate-300">
            Device Backup Log: <strong className="text-[#FFD700]">{walEntries.length}</strong> saved locally
          </span>

          {pendingWalCount > 0 && isOnline && (
            <button
              type="button"
              onClick={async () => {
                const count = await firebaseData.flushPendingWal(activeEvent?.id);
                refreshWal(activeEvent?.id);
                if (onShowToast) onShowToast(`Flushed ${count} queued WAL check-in(s).`);
              }}
              className="px-2.5 py-1 rounded-lg bg-[#6D28D9]/40 hover:bg-[#6D28D9]/60 border border-[#FFD700]/40 text-white flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" aria-hidden="true" />
              <span>Retry Sync</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 text-amber-200/90">
          <ShieldAlert className="w-3.5 h-3.5 text-[#FFD700] shrink-0" aria-hidden="true" />
          <span>Do not scan in Incognito/private mode so offline backup logs persist.</span>
        </div>
      </div>

      {/* Active Event Config & Banner Toggle */}
      <div className="glass-card p-5 rounded-2xl border border-[#FFD700]/30 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <QrCode className="w-4 h-4 text-[#FFD700]" aria-hidden="true" />
              <h4 className="font-mono text-xs font-bold text-white uppercase">
                ACTIVE CAMPUS EVENT &amp; PUBLIC BANNER TOGGLE
              </h4>
            </div>
            <p className="text-[11px] font-mono text-slate-400 mt-1">
              Controls <code className="text-[#FFD700]">site_config/active_event</code> across both Full &amp; Lite sites.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                cyberAudio.playClick();
                setShowSheetsPanel((prev) => !prev);
              }}
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/15 text-slate-200 hover:text-[#FFD700] font-mono text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-400" aria-hidden="true" />
              <span>{showSheetsPanel ? 'Hide Sheets Mirror' : 'Google Sheets Mirror'}</span>
            </button>

            <button
              type="button"
              disabled={isSavingEvent}
              onClick={handleQuickToggleBanner}
              className={`min-h-[40px] px-4 py-2 rounded-xl font-mono text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer border ${
                activeEvent?.active
                  ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-300 hover:bg-emerald-500/30 shadow-[0_0_20px_rgba(16,185,129,0.2)]'
                  : 'bg-white/[0.04] border-white/15 text-slate-300 hover:border-[#FFD700]/50 hover:text-[#FFD700]'
              }`}
            >
              <Power className="w-4 h-4" aria-hidden="true" />
              <span>
                {activeEvent?.active ? 'EVENT PASS BANNER: ON (LIVE)' : 'EVENT PASS BANNER: OFF'}
              </span>
            </button>
          </div>
        </div>

        <form onSubmit={handleSaveEventConfig} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs font-mono">
          <div>
            <label htmlFor="ev-cfg-id" className="text-slate-300 block mb-1">EVENT ID (DOC SLUG):</label>
            <input
              id="ev-cfg-id"
              type="text"
              required
              value={eventForm.id || ''}
              onChange={(e) => setEventForm({ ...eventForm, id: e.target.value })}
              placeholder="codx-ga-2026"
              className="glass-input w-full px-3 py-2 rounded-xl min-h-[42px]"
            />
          </div>
          <div>
            <label htmlFor="ev-cfg-title" className="text-slate-300 block mb-1">EVENT TITLE:</label>
            <input
              id="ev-cfg-title"
              type="text"
              required
              value={eventForm.title || ''}
              onChange={(e) => setEventForm({ ...eventForm, title: e.target.value })}
              placeholder="CODX General Assembly 2026"
              className="glass-input w-full px-3 py-2 rounded-xl min-h-[42px]"
            />
          </div>
          <div>
            <label htmlFor="ev-cfg-date" className="text-slate-300 block mb-1">DATE / SCHEDULE:</label>
            <input
              id="ev-cfg-date"
              type="text"
              value={eventForm.dateLabel || ''}
              onChange={(e) => setEventForm({ ...eventForm, dateLabel: e.target.value })}
              placeholder="DEC 20, 2026 • 1PM"
              className="glass-input w-full px-3 py-2 rounded-xl min-h-[42px]"
            />
          </div>
          <div>
            <label htmlFor="ev-cfg-venue" className="text-slate-300 block mb-1">VENUE &amp; SAVE:</label>
            <div className="flex gap-2">
              <input
                id="ev-cfg-venue"
                type="text"
                value={eventForm.venue || ''}
                onChange={(e) => setEventForm({ ...eventForm, venue: e.target.value })}
                placeholder="FEU Diliman"
                className="glass-input flex-1 min-w-0 px-3 py-2 rounded-xl min-h-[42px]"
              />
              <button
                type="submit"
                disabled={isSavingEvent}
                className="min-h-[42px] px-4 rounded-xl btn-primary-purple font-bold text-white shrink-0 cursor-pointer"
              >
                SAVE
              </button>
            </div>
          </div>
        </form>

        {/* Collapsible Free Google Sheets Mirror Settings */}
        {showSheetsPanel && (
          <form onSubmit={handleSaveSheetsConfig} className="pt-4 mt-2 border-t border-white/10 grid grid-cols-1 md:grid-cols-12 gap-3 text-xs font-mono items-end">
            <div className="md:col-span-6">
              <label htmlFor="sheets-webhook-url" className="text-slate-300 block mb-1">
                GOOGLE APPS SCRIPT WEB APP URL (<code className="text-emerald-300">google-apps-script/checkinWebhook.gs</code>):
              </label>
              <input
                id="sheets-webhook-url"
                type="url"
                value={sheetsConfig.webhookUrl || ''}
                onChange={(e) => setSheetsConfig({ ...sheetsConfig, webhookUrl: e.target.value })}
                placeholder="https://script.google.com/macros/s/.../exec"
                className="glass-input w-full px-3 py-2 rounded-xl min-h-[40px] text-[11px]"
              />
            </div>
            <div className="md:col-span-3">
              <label htmlFor="sheets-secret" className="text-slate-300 block mb-1">SHARED SECRET (OPTIONAL):</label>
              <input
                id="sheets-secret"
                type="password"
                value={sheetsConfig.secret || ''}
                onChange={(e) => setSheetsConfig({ ...sheetsConfig, secret: e.target.value })}
                placeholder="Optional passphrase"
                className="glass-input w-full px-3 py-2 rounded-xl min-h-[40px] text-[11px]"
              />
            </div>
            <div className="md:col-span-3 flex gap-2">
              <button
                type="submit"
                className="min-h-[40px] px-3.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 text-white font-bold cursor-pointer"
              >
                SAVE URL
              </button>
              <button
                type="button"
                disabled={isPushingSheets || !sheetsConfig.webhookUrl}
                onClick={handlePushAllToSheet}
                className="flex-1 min-h-[40px] px-3 rounded-xl btn-glass-gold font-bold text-[11px] cursor-pointer disabled:opacity-50"
              >
                {isPushingSheets ? 'PUSHING...' : 'PUSH ALL TO SHEET'}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* UNIFIED SIDE-BY-SIDE SCANNER + LIVE ATTENDANCE LIST */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT COLUMN (5 cols): QR Camera Scanner & Instant Scan Feedback */}
        <div className="lg:col-span-5 glass-card p-5 rounded-2xl border border-white/10 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h4 className="font-mono text-xs font-bold text-white">CAMERA QR SCANNER</h4>
              <p className="text-[10px] font-mono text-slate-400">
                1.5s cooldown • preserves original check-in timestamp
              </p>
            </div>
            {!isCameraRunning ? (
              <button
                type="button"
                onClick={startCamera}
                className="min-h-[38px] px-3.5 py-1.5 rounded-xl btn-primary-purple text-xs font-mono font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <Camera className="w-3.5 h-3.5" aria-hidden="true" />
                <span>START CAMERA</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={stopCamera}
                className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-rose-500/20 border border-rose-500/40 text-rose-200 text-xs font-mono font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <CameraOff className="w-3.5 h-3.5" aria-hidden="true" />
                <span>STOP CAMERA</span>
              </button>
            )}
          </div>

          {cameraError && (
            <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-200 text-xs font-mono">
              {cameraError}
            </div>
          )}

          <div className="rounded-2xl overflow-hidden bg-black/85 border border-white/10 min-h-[240px] flex items-center justify-center relative">
            <div id={scannerRegionId} className="w-full" />
            {!isCameraRunning && (
              <div className="absolute inset-0 flex flex-col items-center justify-center p-5 text-center pointer-events-none">
                <QrCode className="w-10 h-10 text-[#FFD700]/70 mb-2" aria-hidden="true" />
                <p className="text-xs font-mono text-slate-300">
                  Tap <strong>START CAMERA</strong> to scan attendee QR passes.
                </p>
              </div>
            )}
          </div>

          {/* Instant Scan Result Feedback */}
          {scanResult && (
            <div
              role="status"
              className={`p-4 rounded-2xl border space-y-2 font-mono ${
                scanResult.status === 'checked_in'
                  ? 'bg-emerald-500/12 border-emerald-400/55'
                  : scanResult.status === 'already_checked_in' || scanResult.status === 'queued_offline'
                    ? 'bg-amber-500/12 border-amber-400/55'
                    : 'bg-rose-500/12 border-rose-400/55'
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-xs font-bold">
                <div className="flex items-center gap-2">
                  {scanResult.status === 'error' ? (
                    <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" aria-hidden="true" />
                  ) : (
                    <CheckCircle2
                      className={`w-4 h-4 shrink-0 ${
                        scanResult.status === 'checked_in' ? 'text-emerald-400' : 'text-amber-300'
                      }`}
                      aria-hidden="true"
                    />
                  )}
                  <span
                    className={
                      scanResult.status === 'checked_in'
                        ? 'text-emerald-300'
                        : scanResult.status === 'error'
                          ? 'text-rose-300'
                          : 'text-amber-200'
                    }
                  >
                    {scanResult.badgeLabel ? `[${scanResult.badgeLabel}] ` : ''}{scanResult.message}
                  </span>
                </div>
                {scanResult.verifiedTag === true && (
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/40">
                    VERIFIED ID
                  </span>
                )}
              </div>

              {scanResult.attendee && (
                <div className="p-3 rounded-xl bg-black/60 border border-white/10 text-xs space-y-1">
                  <div className="font-['Space_Grotesk'] font-bold text-white text-sm">
                    {scanResult.attendee.name}
                  </div>
                  <div className="text-[11px] text-[#FFD700] font-bold">
                    {scanResult.attendee.studentId} • {scanResult.attendee.course} {scanResult.attendee.section}
                  </div>
                  <div className="text-[10px] text-slate-400 flex items-center justify-between">
                    <span>{scanResult.attendee.role || 'Attendee'}</span>
                    {scanResult.attendee.checkedInAt && (
                      <span>
                        Checked in: {new Date(scanResult.attendee.checkedInAt).toLocaleTimeString()}
                      </span>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Manual QR / USB Scanner Input */}
          <form onSubmit={handleManualSubmit} className="space-y-2 pt-2 border-t border-white/10 text-xs font-mono">
            <label htmlFor="manual-qr-input" className="text-slate-400 flex items-center gap-1.5 text-[11px]">
              <Keyboard className="w-3.5 h-3.5 text-[#FFD700]" aria-hidden="true" />
              <span>MANUAL / HARDWARE SCANNER INPUT:</span>
            </label>
            <div className="flex gap-2">
              <input
                id="manual-qr-input"
                type="text"
                value={manualQr}
                onChange={(e) => setManualQr(e.target.value)}
                placeholder="CODX|2024001234|Juan Dela Cruz|BSCS-SE|CS21"
                className="glass-input flex-1 min-w-0 px-3 py-2 rounded-xl min-h-[40px] text-[11px]"
              />
              <button
                type="submit"
                className="min-h-[40px] px-4 rounded-xl btn-glass-gold font-bold cursor-pointer shrink-0"
              >
                CHECK IN
              </button>
            </div>
          </form>
        </div>

        {/* RIGHT COLUMN (7 cols): Live Checked-In Attendees List */}
        <div className="lg:col-span-7 space-y-3">
          <div className="glass-card p-4 rounded-2xl border border-white/10 space-y-3">
            {/* Headcount, Export CSV beside Headcount, and Pause Live List toggle */}
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <div className="px-3.5 py-2 rounded-xl bg-[#6D28D9]/25 border border-[#FFD700]/40 font-mono text-xs">
                  <span className="text-slate-300">CHECKED IN: </span>
                  <strong className="text-[#FFD700] text-sm">{checkIns.length}</strong>
                </div>

                <button
                  type="button"
                  disabled={displayedCheckIns.length === 0 && walEntries.length === 0}
                  onClick={() => {
                    cyberAudio.playClick();
                    const rows = displayedCheckIns.length > 0 ? displayedCheckIns : walEntries;
                    exportCheckInsToCsv(rows, activeEvent?.id || 'attendance');
                    if (onShowToast) onShowToast('Backup CSV downloaded!');
                  }}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-xl btn-glass-gold font-mono text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5 text-[#FFD700]" aria-hidden="true" />
                  <span>EXPORT CSV</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  cyberAudio.playClick();
                  setIsListPaused((prev) => !prev);
                }}
                aria-pressed={isListPaused}
                className={`min-h-[38px] px-3.5 py-1.5 rounded-xl font-mono text-xs font-bold border flex items-center gap-1.5 cursor-pointer transition-all ${
                  isListPaused
                    ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                    : 'bg-white/[0.04] border-white/15 text-slate-300 hover:text-white'
                }`}
                title="Pause live Firestore reads on extra rush-hour scanning phones"
              >
                {isListPaused ? (
                  <>
                    <Play className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                    <span>RESUME LIVE LIST</span>
                  </>
                ) : (
                  <>
                    <Pause className="w-3.5 h-3.5 text-[#FFD700]" aria-hidden="true" />
                    <span>PAUSE LIVE LIST</span>
                  </>
                )}
              </button>
            </div>

            {/* Filter, Client-Side Sort & Search */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 text-xs font-mono">
              <div className="sm:col-span-5 relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  aria-label="Search checked-in attendees"
                  placeholder="Search ID, name, section..."
                  className="glass-input w-full pl-9 pr-3 py-2 rounded-xl min-h-[40px]"
                />
              </div>

              <div className="sm:col-span-3">
                <select
                  value={courseFilter}
                  onChange={(e) => setCourseFilter(e.target.value)}
                  aria-label="Filter by course"
                  className="glass-input w-full px-2.5 py-2 rounded-xl bg-[#120a22] min-h-[40px]"
                >
                  {courses.map((c) => (
                    <option key={c} value={c}>
                      {c === 'ALL' ? 'All Courses' : c}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-4">
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  aria-label="Sort checked-in attendees"
                  className="glass-input w-full px-2.5 py-2 rounded-xl bg-[#120a22] min-h-[40px]"
                >
                  <option value="newest">Sort: Newest First</option>
                  <option value="oldest">Sort: Oldest First</option>
                  <option value="name-asc">Sort: Name A-Z</option>
                  <option value="name-desc">Sort: Name Z-A</option>
                  <option value="student-id">Sort: Student ID</option>
                </select>
              </div>
            </div>
          </div>

          {/* Live Attendance Table */}
          <div className="glass-panel rounded-2xl border border-white/10 overflow-hidden">
            {isListPaused && (
              <div className="px-4 py-2 bg-amber-500/15 border-b border-amber-400/30 text-[11px] font-mono text-amber-200 flex items-center justify-between">
                <span>Live listener paused (0 Firestore list reads while paused).</span>
                <button
                  type="button"
                  onClick={() => setIsListPaused(false)}
                  className="underline font-bold cursor-pointer"
                >
                  Resume
                </button>
              </div>
            )}

            {isLoadingAttendance && checkIns.length === 0 ? (
              <div className="p-8 text-center text-xs font-mono text-slate-400">
                Loading attendance for <strong className="text-[#FFD700]">{activeEvent?.id}</strong>...
              </div>
            ) : displayedCheckIns.length === 0 ? (
              <div className="p-8 text-center text-xs font-mono text-slate-400">
                No checked-in attendees match your filter yet.
              </div>
            ) : (
              <div className="overflow-x-auto max-h-[460px] overflow-y-auto">
                <table className="w-full text-left font-mono text-xs">
                  <thead className="bg-white/[0.04] border-b border-white/10 text-slate-300 sticky top-0">
                    <tr>
                      <th className="px-3.5 py-3">STUDENT ID</th>
                      <th className="px-3.5 py-3">FULL NAME</th>
                      <th className="px-3.5 py-3">COURSE / SEC</th>
                      <th className="px-3.5 py-3">CHECKED IN</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06]">
                    {displayedCheckIns.map((row) => (
                      <tr key={row.id} className="hover:bg-white/[0.02]">
                        <td className="px-3.5 py-2.5 text-[#FFD700] font-bold whitespace-nowrap">
                          {row.studentId}
                        </td>
                        <td className="px-3.5 py-2.5 text-white">
                          <div>{row.name}</div>
                          {row.role && row.role !== 'Attendee / Non-Member' && (
                            <span className="text-[10px] text-purple-300">{row.role}</span>
                          )}
                        </td>
                        <td className="px-3.5 py-2.5 text-slate-200 whitespace-nowrap">
                          {row.course} • {row.section}
                        </td>
                        <td className="px-3.5 py-2.5 text-slate-400 whitespace-nowrap">
                          <span>
                            {formatTimeSafe(row?.checkedInAt)}
                          </span>
                          {row?.hasPendingWrites && (
                            <span className="ml-1.5 text-[10px] text-amber-300">(queued)</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
