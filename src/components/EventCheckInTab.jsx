import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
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
  RefreshCw,
  FileSpreadsheet,
  ShieldAlert,
  Plus,
  Edit3,
  Trash2,
  Archive,
  RotateCcw,
  Calendar,
  SlidersHorizontal,
  UserPlus,
  LogOut,
  Undo2,
  ChevronDown,
  ChevronUp,
  Check,
  X,
  Loader2,
  AlertCircle
} from 'lucide-react';
import { Html5Qrcode } from 'html5-qrcode';
import { firebaseData } from '../services/firebaseService';
import { cyberAudio } from '../utils/audioSynth';
import ModalPortal from './ModalPortal';
import {
  parseEventPassQr,
  normalizeStudentId,
  sanitizeQrField,
  sanitizeFirestoreId
} from '../utils/eventPassUtils';
import {
  formatManilaTimestamp,
  exportAttendanceCsv,
  exportAttendanceXlsx
} from '../admin/attendanceExport';

const GATE_NAME_STORAGE_KEY = 'codx_checkin_gate_name_v1';

function sanitizeGateName(value) {
  let out = '';
  for (const ch of String(value || '')) {
    const code = ch.charCodeAt(0);
    if (code >= 32 && code !== 127) {
      out += ch === '|' ? '-' : ch;
    }
    if (out.length >= 40) break;
  }
  return out;
}

export default function EventCheckInTab({ session, onShowToast, onForceReauth }) {
  // Multi-event manager & public banner state
  const [eventsList, setEventsList] = useState(() => firebaseData.getLocalEventsList());
  const [activeEventBanner, setActiveEventBanner] = useState(() => firebaseData.getLocalActiveEvent());
  const [selectedEventId, setSelectedEventId] = useState(() => firebaseData.getLocalActiveEvent()?.id || '');
  const [eventsFilter, setEventsFilter] = useState('active'); // 'active' | 'archived'
  const [isLoadingEvents, setIsLoadingEvents] = useState(true);
  const [isMutatingEvent, setIsMutatingEvent] = useState(false);

  // Create / Edit Event Modal state
  const [eventModalState, setEventModalState] = useState({ open: false, mode: 'create', originalId: '' });
  const [eventModalForm, setEventModalForm] = useState({
    id: '',
    title: '',
    dateLabel: '',
    venue: '',
    status: 'active'
  });
  const [idTouchedManually, setIdTouchedManually] = useState(false);
  const [eventModalError, setEventModalError] = useState('');

  // Two-step Event Delete Modal states (Step 1: Archive confirm, Step 2: Typed Event ID permanent delete)
  const [archiveConfirmEvent, setArchiveConfirmEvent] = useState(null); // { event, viaDelete: boolean }
  const [deleteTargetEvent, setDeleteTargetEvent] = useState(null);
  const [deleteConfirmInput, setDeleteConfirmInput] = useState('');

  // Separate Check-Out (fast 1-click) vs Two-Step Delete (Archive / Trash -> Delete Permanently)
  const [archiveAttendeeTarget, setArchiveAttendeeTarget] = useState(null);
  const [deleteAttendeeTarget, setDeleteAttendeeTarget] = useState(null);
  const [deleteAttendeeInput, setDeleteAttendeeInput] = useState('');
  const [isMutatingCheckIn, setIsMutatingCheckIn] = useState(false);
  const [showTrashSection, setShowTrashSection] = useState(false);
  const [undoBanner, setUndoBanner] = useState(null); // { row, timeLabel }
  const undoTimerRef = useRef(null);

  // Scanner & Check-In Entry Mode ('manual' default | 'raw')
  const [gateName, setGateName] = useState(() => {
    try {
      return sanitizeGateName(localStorage.getItem(GATE_NAME_STORAGE_KEY) || '');
    } catch {
      return '';
    }
  });
  const [entryMode, setEntryMode] = useState('manual');
  const [isCameraRunning, setIsCameraRunning] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [manualQr, setManualQr] = useState('');
  const [scanResult, setScanResult] = useState(null);

  // Manual Entry form state (Course & Block sticky across check-ins)
  const [checkinOptions, setCheckinOptions] = useState(() => firebaseData.getLocalCheckInOptions());
  const [manualStudentId, setManualStudentId] = useState('');
  const [manualFullName, setManualFullName] = useState('');
  const [manualCourse, setManualCourse] = useState(
    () => firebaseData.getLocalCheckInOptions().courses[0] || '__OTHER__'
  );
  const [manualCustomCourse, setManualCustomCourse] = useState('');
  const [manualBlock, setManualBlock] = useState(
    () => firebaseData.getLocalCheckInOptions().blocks[0] || '__OTHER__'
  );
  const [manualCustomBlock, setManualCustomBlock] = useState('');
  const [manualFormError, setManualFormError] = useState('');
  const [isSubmittingManual, setIsSubmittingManual] = useState(false);

  // Edit Courses & Blocks Modal
  const [isOptionsModalOpen, setIsOptionsModalOpen] = useState(false);
  const [draftCourses, setDraftCourses] = useState([]);
  const [draftBlocks, setDraftBlocks] = useState([]);
  const [newCourseInput, setNewCourseInput] = useState('');
  const [newBlockInput, setNewBlockInput] = useState('');
  const [optionsError, setOptionsError] = useState('');
  const [isSavingOptions, setIsSavingOptions] = useState(false);

  // Live Attendance List + Honest Metadata Sync + Pause + Sort
  const [isListPaused, setIsListPaused] = useState(false);
  const [checkIns, setCheckIns] = useState([]);
  const [courseFilter, setCourseFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL'); // 'ALL' | 'checked_in' | 'checked_out'
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState('newest');
  const [isLoadingAttendance, setIsLoadingAttendance] = useState(true);
  const [isManualSyncing, setIsManualSyncing] = useState(false);
  const [syncError, setSyncError] = useState('');
  const [syncDiag, setSyncDiag] = useState(null);
  const [showSyncDiag, setShowSyncDiag] = useState(false);
  const [lastServerSyncAt, setLastServerSyncAt] = useState(null);
  const [listenerEpoch, setListenerEpoch] = useState(0);

  const [isOnline, setIsOnline] = useState(
    () => (typeof navigator !== 'undefined' ? navigator.onLine : true)
  );
  const [syncMeta, setSyncMeta] = useState({ fromCache: true, hasPendingWrites: false, pendingCount: 0 });
  const [walEntries, setWalEntries] = useState(() =>
    firebaseData.getCheckInWal(firebaseData.getLocalActiveEvent()?.id || '')
  );
  const [sheetsConfig, setSheetsConfig] = useState(() => firebaseData.getSheetsMirrorConfig());
  const [showSheetsPanel, setShowSheetsPanel] = useState(false);
  const [isPushingSheets, setIsPushingSheets] = useState(false);
  const [isExportingXlsx, setIsExportingXlsx] = useState(false);

  const scannerInstanceRef = useRef(null);
  const lastScanRef = useRef({ raw: '', at: 0 });
  const scanTokenRef = useRef(0);
  const validCodesCacheRef = useRef(null);
  const checkInsRef = useRef([]);
  const isPausedRef = useRef(isListPaused);
  const selectedEventIdRef = useRef(selectedEventId);
  const isSyncingRef = useRef(false);
  const lastManualSyncAtRef = useRef(0);
  const syncErrorRef = useRef('');
  const scannerRegionId = 'codx-qr-reader-region';

  useEffect(() => {
    syncErrorRef.current = syncError;
  }, [syncError]);

  useEffect(() => {
    checkInsRef.current = checkIns;
  }, [checkIns]);

  useEffect(() => {
    isPausedRef.current = isListPaused;
  }, [isListPaused]);

  useEffect(() => {
    selectedEventIdRef.current = selectedEventId;
  }, [selectedEventId]);

  const refreshWal = useCallback((eventId) => {
    setWalEntries(firebaseData.getCheckInWal(eventId || ''));
  }, []);

  const selectedEvent = useMemo(
    () => eventsList.find((ev) => ev.id === selectedEventId) || null,
    [eventsList, selectedEventId]
  );

  // Initial server load of events list, active banner, courses/blocks, Sheets config & valid_codes cache
  const loadEventsFromServer = useCallback(async (keepExistingSelection = true) => {
    setIsLoadingEvents(true);
    try {
      const res = await firebaseData.fetchEventsAndActiveBannerFromServer();
      const loadedEvents = res.events || [];
      setEventsList(loadedEvents);
      if (res.activeEvent) setActiveEventBanner(res.activeEvent);

      setSelectedEventId((prev) => {
        if (keepExistingSelection && prev && loadedEvents.some((ev) => ev.id === prev)) {
          return prev;
        }
        if (res.activeEvent?.active && loadedEvents.some((ev) => ev.id === res.activeEvent.id)) {
          return res.activeEvent.id;
        }
        const firstActive = loadedEvents.find((ev) => ev.status !== 'archived');
        return (firstActive || loadedEvents[0])?.id || '';
      });

      if (res.error) {
        setSyncError(`${res.error.code || 'sync-error'}: ${res.error.message || 'Could not refresh event list.'}`);
        setSyncDiag(
          res.diagnostics || res.error?.diagnostics || (await firebaseData.buildSafeAuthDiagnostics({
            path: 'events',
            operation: 'getDocsFromServer (list)',
            error: res.error
          }))
        );
      } else if (!res.fromCache) {
        setSyncError('');
        setSyncDiag(null);
        setShowSyncDiag(false);
        setLastServerSyncAt(Date.now());
      }
    } catch (err) {
      setSyncError(`${err?.code || 'sync-error'}: ${err?.message || 'Failed to load events.'}`);
      setSyncDiag(
        err?.diagnostics || (await firebaseData.buildSafeAuthDiagnostics({
          path: 'events',
          operation: 'loadEventsFromServer',
          error: err
        }))
      );
    } finally {
      setIsLoadingEvents(false);
    }
  }, []);

  useEffect(() => {
    if (!session?.email || !firebaseData.isAuthorizedAdmin()) return undefined;
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) loadEventsFromServer(false);
    });
    firebaseData.fetchCheckInOptions().then((opts) => {
      if (cancelled) return;
      setCheckinOptions(opts);
      setManualCourse((prev) => (prev && (prev === '__OTHER__' || opts.courses.includes(prev)) ? prev : opts.courses[0] || '__OTHER__'));
      setManualBlock((prev) => (prev && (prev === '__OTHER__' || opts.blocks.includes(prev)) ? prev : opts.blocks[0] || '__OTHER__'));
    });
    firebaseData.fetchSheetsMirrorConfig().then((cfg) => {
      if (!cancelled) setSheetsConfig(cfg);
    });
    firebaseData.fetchValidCodesCache().then((codes) => {
      if (!cancelled) validCodesCacheRef.current = codes;
    });
    return () => {
      cancelled = true;
    };
  }, [session, loadEventsFromServer]);

  // Unified server-first sync for Sync Now, Retry Sync, reconnect & wake-up events.
  // Works even when selectedEventId is empty and always resets isManualSyncing in finally.
  const handleForceServerSync = useCallback(async ({ isAutoWake = false } = {}) => {
    if (!session?.email || !firebaseData.isAuthorizedAdmin()) {
      setSyncError('unauthenticated: Auth expired or unauthorized - click Re-Login to sign in as CODXADMIN.');
      return;
    }
    if (isSyncingRef.current) return;
    if (!isAutoWake && Date.now() - lastManualSyncAtRef.current < 2000) {
      if (onShowToast) onShowToast('Already synced a moment ago - please wait 2 seconds.');
      return;
    }

    isSyncingRef.current = true;
    if (!isAutoWake) lastManualSyncAtRef.current = Date.now();
    setIsManualSyncing(true);

    try {
      const hadAuthErr = /permission-denied|unauthenticated/i.test(syncErrorRef.current);
      const res = await firebaseData.forceSyncFromServer({
        selectedEventId: selectedEventIdRef.current,
        forceTokenRefresh: hadAuthErr
      });
      setEventsList(res.events || []);
      if (res.activeEvent) setActiveEventBanner(res.activeEvent);
      if (res.checkinOptions) {
        setCheckinOptions(res.checkinOptions);
        setManualCourse((prev) => (prev && (prev === '__OTHER__' || res.checkinOptions.courses.includes(prev)) ? prev : res.checkinOptions.courses[0] || '__OTHER__'));
        setManualBlock((prev) => (prev && (prev === '__OTHER__' || res.checkinOptions.blocks.includes(prev)) ? prev : res.checkinOptions.blocks[0] || '__OTHER__'));
      }
      setSelectedEventId(res.resolvedEventId || '');
      setCheckIns(res.checkIns || []);
      setLastServerSyncAt(res.syncedAt);
      setSyncMeta({
        fromCache: false,
        hasPendingWrites: false,
        pendingCount: 0
      });
      refreshWal(res.resolvedEventId || '');
      setSyncError('');
      setSyncDiag(null);
      setShowSyncDiag(false);
      setListenerEpoch((n) => n + 1);
      if (!isAutoWake && onShowToast) {
        onShowToast(
          res.resolvedEventId
            ? `Synced just now - ${(res.checkIns || []).length} attendee(s) loaded from server.`
            : `Synced just now - ${(res.events || []).length} event(s) loaded from server.`
        );
      }
    } catch (err) {
      const code = err?.code || 'sync-error';
      const msg = err?.message || 'Could not reach Cloud Firestore server.';
      setSyncError(`${code}: ${msg}`);
      setSyncDiag(
        err?.diagnostics || (await firebaseData.buildSafeAuthDiagnostics({
          path: selectedEventIdRef.current ? `events/${selectedEventIdRef.current}/checkins` : 'events',
          operation: 'forceSyncFromServer',
          error: err
        }))
      );
    } finally {
      isSyncingRef.current = false;
      setIsManualSyncing(false);
    }
  }, [session, refreshWal, onShowToast]);

  useEffect(() => {
    const handleOnline = async () => {
      setIsOnline(true);
      const synced = await firebaseData.flushPendingWal(selectedEventIdRef.current);
      refreshWal(selectedEventIdRef.current);
      if (!isPausedRef.current) {
        await handleForceServerSync({ isAutoWake: true });
      }
      if (synced > 0 && onShowToast) {
        onShowToast(`Connection restored: synced ${synced} queued check-in(s).`);
      }
    };
    const handleOffline = () => setIsOnline(false);

    const handleVisibility = () => {
      if (
        document.visibilityState === 'visible' &&
        navigator.onLine &&
        !isPausedRef.current
      ) {
        handleForceServerSync({ isAutoWake: true });
      }
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [refreshWal, handleForceServerSync, onShowToast]);

  // Real-time Attendance Listener strictly bound to saved selectedEventId
  useEffect(() => {
    const walTimer = setTimeout(() => {
      refreshWal(selectedEventId);
      setScanResult(null);
      setCourseFilter('ALL');
    }, 0);

    if (!selectedEventId || !session?.email || !firebaseData.isAuthorizedAdmin() || isListPaused) {
      const resetTimer = setTimeout(() => {
        if (!selectedEventId || !session?.email || !firebaseData.isAuthorizedAdmin()) setCheckIns([]);
        setIsLoadingAttendance(false);
      }, 0);
      return () => {
        clearTimeout(walTimer);
        clearTimeout(resetTimer);
      };
    }

    const loadStartTimer = setTimeout(() => {
      setIsLoadingAttendance(true);
      setSyncError('');
      setSyncDiag(null);
      setShowSyncDiag(false);
    }, 0);

    const unsub = firebaseData.subscribeEventCheckIns(
      selectedEventId,
      (rows) => {
        setCheckIns(rows || []);
        setIsLoadingAttendance(false);
      },
      (err, diag) => {
        setIsLoadingAttendance(false);
        setSyncError(`${err?.code || 'listener-error'}: ${err?.message || 'Live listener disconnected.'}`);
        setSyncDiag(diag || err?.diagnostics || null);
      },
      (meta) => {
        setSyncMeta(meta);
        if (meta?.syncedAt) {
          setLastServerSyncAt(meta.syncedAt);
        }
      }
    );

    return () => {
      clearTimeout(walTimer);
      clearTimeout(loadStartTimer);
      if (typeof unsub === 'function') unsub();
    };
  }, [isListPaused, selectedEventId, session, refreshWal, listenerEpoch]);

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
        // ignore cleanup errors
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
      if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    };
  }, []);

  const formatTimeSafe = (rawTs, isPending = false) => {
    return formatManilaTimestamp(rawTs, isPending).time;
  };

  const formatDateSafe = (rawTs, isPending = false) => {
    return formatManilaTimestamp(rawTs, isPending).date;
  };

  const formatSyncClock = (ms) => {
    if (!ms) return 'Never';
    const ts = formatManilaTimestamp(ms);
    return ts.valid ? ts.time : 'Never';
  };

  // Persist ticketer's Gate / Staff label locally per device
  useEffect(() => {
    try {
      const cleaned = sanitizeGateName(gateName).trim();
      if (cleaned) {
        localStorage.setItem(GATE_NAME_STORAGE_KEY, cleaned);
      } else {
        localStorage.removeItem(GATE_NAME_STORAGE_KEY);
      }
    } catch {
      // Ignore storage errors (private browsing / quota)
    }
  }, [gateName]);

  // Shared check-in pipeline used by Camera QR, Raw QR, and Quick Manual Entry
  const executeCheckIn = async (attendee, source = 'qr') => {
    if (!selectedEventId) {
      setScanResult({
        status: 'error',
        badgeLabel: 'NO EVENT SELECTED',
        message: 'Create or select an event above before checking in students.'
      });
      return false;
    }

    const token = scanTokenRef.current + 1;
    scanTokenRef.current = token;
    setSyncError('');

    const validCodes = validCodesCacheRef.current;
    let verifiedTag = null;
    if (validCodes && Array.isArray(validCodes.ids)) {
      verifiedTag = validCodes.ids.includes(attendee.studentId);
    }

    const effectiveScannedBy =
      sanitizeGateName(gateName).trim() ||
      session?.username ||
      session?.email ||
      'CODXADMIN';

    try {
      const res = await firebaseData.recordEventCheckIn(
        selectedEventId,
        attendee,
        effectiveScannedBy,
        { source, knownCheckIns: checkInsRef.current }
      );
      refreshWal(selectedEventId);

      if (res.status === 'previously_archived') {
        cyberAudio.playChime(392, 0.28);
        setScanResult({
          token,
          status: 'previously_archived',
          badgeLabel: 'PREVIOUSLY DELETED',
          syncLabel: 'Located in Archive / Trash -- restore without losing timestamps',
          cloudSynced: true,
          message: 'Student record is in Archive / Trash.',
          attendee: { ...attendee, ...res.attendee },
          verifiedTag
        });
        return true;
      }

      if (res.status === 'previously_checked_out') {
        const outTimeStr = res.attendee?.checkedOutAt
          ? formatTimeSafe(res.attendee.checkedOutAt)
          : '';
        cyberAudio.playChime(440, 0.28);
        setScanResult({
          token,
          status: 'previously_checked_out',
          badgeLabel: 'ALREADY CHECKED IN',
          syncLabel: 'Original check-in time preserved',
          cloudSynced: true,
          message: outTimeStr
            ? `Checked Out at ${outTimeStr}`
            : 'Checked Out from this event',
          attendee: { ...attendee, ...res.attendee },
          verifiedTag
        });
        return true;
      }

      if (res.status === 'already_checked_in') {
        cyberAudio.playChime(523.25, 0.28);
        setScanResult({
          token,
          status: 'already_checked_in',
          badgeLabel: 'ALREADY CHECKED IN',
          syncLabel: 'Original timestamp preserved',
          cloudSynced: true,
          message: 'Student is already checked in for this event.',
          attendee: { ...attendee, ...res.attendee },
          verifiedTag
        });
        return true;
      }

      cyberAudio.playChime(783.99, 0.3);
      setScanResult({
        token,
        status: res.status === 'queued_offline' ? 'queued_offline' : 'checked_in',
        badgeLabel: 'VALID',
        syncLabel: res.status === 'queued_offline' ? 'Saved offline - waiting for signal' : 'Saved locally - syncing...',
        cloudSynced: false,
        message: source === 'manual' ? 'Manual check-in recorded!' : 'QR pass validated!',
        attendee: res.attendee,
        verifiedTag
      });

      if (res.syncPromise) {
        res.syncPromise
          .then(() => {
            refreshWal(selectedEventId);
            setLastServerSyncAt(Date.now());
            setScanResult((prev) => {
              if (!prev || prev.token !== token) return prev;
              return {
                ...prev,
                status: 'checked_in',
                cloudSynced: true,
                syncLabel: 'Synced to Cloud'
              };
            });
          })
          .catch((err) => {
            refreshWal(selectedEventId);
            const errMsg = `${err?.code || 'write-error'}: ${err?.message || 'Cloud upload failed.'}`;
            setSyncError(errMsg);
            setScanResult((prev) => {
              if (!prev || prev.token !== token) return prev;
              return {
                ...prev,
                syncLabel: `Sync failed (${err?.code || 'offline'})`,
                syncFailed: true
              };
            });
          });
      }
      return true;
    } catch (err) {
      refreshWal(selectedEventId);
      const errMsg = `${err?.code || 'write-error'}: ${err?.message || 'Could not save check-in.'}`;
      setSyncError(errMsg);
      cyberAudio.playChime(220, 0.18);
      setScanResult({
        token,
        status: 'error',
        badgeLabel: 'SYNC ERROR',
        message: errMsg,
        attendee
      });
      return false;
    }
  };

  const handleQrDecoded = async (decodedText) => {
    try {
      const now = Date.now();
      const raw = String(decodedText || '').trim();
      if (!raw) return;

      if (lastScanRef.current.raw === raw && now - lastScanRef.current.at < 1500) {
        return;
      }
      lastScanRef.current = { raw, at: now };

      const parsed = parseEventPassQr(raw);
      if (!parsed.valid) {
        cyberAudio.playChime(220, 0.18);
        setScanResult({
          token: scanTokenRef.current + 1,
          status: 'error',
          badgeLabel: 'INVALID QR',
          message: parsed.error || 'Non-CODX or malformed QR code ignored safely.'
        });
        return;
      }

      await executeCheckIn(parsed, 'qr');
    } catch (err) {
      console.error('Check-in decode error:', err);
      cyberAudio.playChime(220, 0.18);
      setScanResult({
        token: scanTokenRef.current + 1,
        status: 'error',
        badgeLabel: 'INVALID QR',
        message: err?.message || 'Could not read QR code. Scanner remains active.'
      });
    }
  };

  const startCamera = async () => {
    if (!selectedEventId) return;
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
        () => {}
      );
      setIsCameraRunning(true);
    } catch (err) {
      console.warn('Camera start failed:', err);
      scannerInstanceRef.current = null;
      setIsCameraRunning(false);
      setCameraError(
        'Camera unavailable or permission denied. Allow camera access or use Manual Entry below.'
      );
    }
  };

  // Manual Entry submit (Student ID normalized identically to QR; Course & Block stay sticky!)
  const handleManualEntrySubmit = async (e) => {
    e.preventDefault();
    if (!selectedEventId || isSubmittingManual) return;
    setManualFormError('');

    const normId = normalizeStudentId(manualStudentId);
    if (normId.length < 3) {
      setManualFormError('Enter a valid Student ID (at least 3 letters/numbers).');
      return;
    }

    const chosenCourse =
      manualCourse === '__OTHER__'
        ? sanitizeQrField(manualCustomCourse, 24).toUpperCase()
        : sanitizeQrField(manualCourse, 24).toUpperCase();
    const chosenBlock =
      manualBlock === '__OTHER__'
        ? sanitizeQrField(manualCustomBlock, 20).toUpperCase()
        : sanitizeQrField(manualBlock, 20).toUpperCase();

    if (!chosenCourse || !chosenBlock) {
      setManualFormError('Select or type both Course and Block/Section.');
      return;
    }

    const cleanName = sanitizeQrField(manualFullName, 80);
    const attendee = {
      docId: sanitizeFirestoreId(normId),
      studentId: normId,
      name: cleanName,
      course: chosenCourse,
      section: chosenBlock,
      role: 'Attendee / Non-Member',
      raw: ''
    };

    cyberAudio.playClick();
    setIsSubmittingManual(true);
    try {
      const ok = await executeCheckIn(attendee, 'manual');
      if (ok) {
        setManualStudentId('');
        setManualFullName('');
      }
    } finally {
      setIsSubmittingManual(false);
    }
  };

  const handleRawQrSubmit = async (e) => {
    e.preventDefault();
    if (!manualQr.trim() || !selectedEventId) return;
    await handleQrDecoded(manualQr);
    setManualQr('');
  };

  // Event List CRUD handlers
  const openNewEventModal = () => {
    cyberAudio.playClick();
    setIdTouchedManually(false);
    setEventModalError('');
    setEventModalForm({
      id: '',
      title: '',
      dateLabel: '',
      venue: '',
      status: 'active'
    });
    setEventModalState({ open: true, mode: 'create', originalId: '' });
  };

  const openEditEventModal = (ev) => {
    cyberAudio.playClick();
    setIdTouchedManually(true);
    setEventModalError('');
    setEventModalForm({
      id: ev.id,
      title: ev.title || '',
      dateLabel: ev.dateLabel || '',
      venue: ev.venue || '',
      status: ev.status || 'active'
    });
    setEventModalState({ open: true, mode: 'edit', originalId: ev.id });
  };

  const handleSaveEventModal = async (e) => {
    e.preventDefault();
    if (isMutatingEvent) return;
    setEventModalError('');
    const titleTrimmed = (eventModalForm.title || '').trim();
    if (!titleTrimmed) {
      setEventModalError('Event Title is required.');
      return;
    }

    const finalId = firebaseData.sanitizeEventSlug(eventModalForm.id, titleTrimmed);
    if (
      eventModalState.mode === 'create' &&
      eventsList.some((x) => x.id === finalId)
    ) {
      setEventModalError(`An event with Event ID "${finalId}" already exists. Choose a unique slug.`);
      return;
    }

    cyberAudio.playClick();
    setIsMutatingEvent(true);
    try {
      const { item, list } = await firebaseData.saveEventMetadata(
        {
          id: finalId,
          title: titleTrimmed,
          dateLabel: eventModalForm.dateLabel,
          venue: eventModalForm.venue,
          status: eventModalForm.status
        },
        eventModalState.originalId
      );
      setEventsList(list);
      setSelectedEventId(item.id);
      if (item.status === 'archived') {
        setEventsFilter('archived');
      } else {
        setEventsFilter('active');
      }
      setEventModalState({ open: false, mode: 'create', originalId: '' });
      if (onShowToast) {
        onShowToast(
          eventModalState.mode === 'create'
            ? `Created event "${item.title}"!`
            : `Updated event "${item.title}".`
        );
      }
    } catch (err) {
      setEventModalError(err?.message || 'Could not save event.');
    } finally {
      setIsMutatingEvent(false);
    }
  };

  const handleToggleBannerLive = async (ev) => {
    if (isMutatingEvent || !ev) return;
    const isCurrentlyLive = Boolean(activeEventBanner?.active && activeEventBanner?.id === ev.id);
    cyberAudio.playClick();
    setIsMutatingEvent(true);
    try {
      const updatedBanner = await firebaseData.setBannerLiveEvent(ev, !isCurrentlyLive);
      setActiveEventBanner(updatedBanner);
      if (onShowToast) {
        onShowToast(
          !isCurrentlyLive
            ? `"${ev.title}" is now LIVE on the public GET EVENT PASS banner!`
            : 'Public Event Pass banner turned OFF.'
        );
      }
    } catch (err) {
      setSyncError(`${err?.code || 'banner-error'}: ${err?.message || 'Could not update public banner.'}`);
      setSyncDiag(
        err?.diagnostics || (await firebaseData.buildSafeAuthDiagnostics({
          path: 'site_config/active_event',
          operation: 'setDoc (merge)',
          error: err
        }))
      );
    } finally {
      setIsMutatingEvent(false);
    }
  };

  const isDestructiveLocked = Boolean(
    isMutatingEvent || isMutatingCheckIn || isLoadingEvents || isManualSyncing || syncError
  );

  // Fast 1-click Check-Out (non-destructive) & Undo Check-Out handlers
  const handleQuickCheckOut = async (row) => {
    if (isDestructiveLocked || !row || !selectedEventId) return;
    const targetId = row.id || row.studentId;
    cyberAudio.playClick();
    setIsMutatingCheckIn(true);
    try {
      const res = await firebaseData.checkOutAttendee(selectedEventId, targetId);
      refreshWal(selectedEventId);
      const timeLabel = formatTimeSafe(res.checkedOutAt);
      if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
      setUndoBanner({ row, timeLabel });
      undoTimerRef.current = setTimeout(() => setUndoBanner(null), 7000);
      if (onShowToast) {
        onShowToast(`Checked out ${row.name || row.studentId} at ${timeLabel}.`);
      }
    } catch (err) {
      setSyncError(`${err?.code || 'checkout-error'}: ${err?.message || 'Could not check out attendee.'}`);
      setSyncDiag(
        err?.diagnostics || (await firebaseData.buildSafeAuthDiagnostics({
          path: `events/${selectedEventId}/checkins/${targetId}`,
          operation: 'setDoc (check out)',
          error: err
        }))
      );
    } finally {
      setIsMutatingCheckIn(false);
    }
  };

  const handleUndoCheckOut = async (row) => {
    if (isDestructiveLocked || !row || !selectedEventId) return;
    const targetId = row.id || row.studentId;
    cyberAudio.playClick();
    setIsMutatingCheckIn(true);
    try {
      await firebaseData.undoCheckOutAttendee(selectedEventId, targetId);
      refreshWal(selectedEventId);
      setUndoBanner((prev) => (prev && (prev.row.id || prev.row.studentId) === targetId ? null : prev));
      setScanResult((prev) => {
        if (!prev || prev.attendee?.studentId !== row.studentId) return prev;
        return {
          ...prev,
          status: 'already_checked_in',
          badgeLabel: 'CHECK-OUT UNDONE',
          syncLabel: 'Original check-in time preserved',
          message: 'Attendee marked as still checked in.',
          attendee: { ...prev.attendee, status: 'checked_in', checkedOutAt: '' }
        };
      });
      if (onShowToast) {
        onShowToast(`Check-out undone for ${row.name || row.studentId}.`);
      }
    } catch (err) {
      setSyncError(`${err?.code || 'undo-checkout-error'}: ${err?.message || 'Could not undo check-out.'}`);
      setSyncDiag(
        err?.diagnostics || (await firebaseData.buildSafeAuthDiagnostics({
          path: `events/${selectedEventId}/checkins/${targetId}`,
          operation: 'setDoc (undo check out)',
          error: err
        }))
      );
    } finally {
      setIsMutatingCheckIn(false);
    }
  };

  // Two-step Delete handlers: Step 1 -> Archive / Trash, Step 2 -> Typed Student ID Permanent Delete
  const handleConfirmArchiveAttendee = async () => {
    if (isDestructiveLocked || !archiveAttendeeTarget || !selectedEventId) return;
    const target = archiveAttendeeTarget;
    const targetId = target.id || target.studentId;
    cyberAudio.playClick();
    setIsMutatingCheckIn(true);
    try {
      await firebaseData.archiveAttendee(selectedEventId, targetId, target.status);
      refreshWal(selectedEventId);
      setArchiveAttendeeTarget(null);
      setUndoBanner((prev) => (prev && (prev.row.id || prev.row.studentId) === targetId ? null : prev));
      if (onShowToast) {
        onShowToast(`Moved ${target.name || target.studentId} to Archive / Trash.`);
      }
    } catch (err) {
      setSyncError(`${err?.code || 'archive-attendee-error'}: ${err?.message || 'Could not move attendee to trash.'}`);
      setSyncDiag(
        err?.diagnostics || (await firebaseData.buildSafeAuthDiagnostics({
          path: `events/${selectedEventId}/checkins/${targetId}`,
          operation: 'setDoc (archive)',
          error: err
        }))
      );
    } finally {
      setIsMutatingCheckIn(false);
    }
  };

  const handleRestoreArchivedAttendee = async (row) => {
    if (isDestructiveLocked || !row || !selectedEventId) return;
    const targetId = row.id || row.studentId;
    const fromStatus = row.archivedFromStatus === 'checked_out' ? 'checked_out' : 'checked_in';
    cyberAudio.playClick();
    setIsMutatingCheckIn(true);
    try {
      await firebaseData.restoreArchivedAttendee(selectedEventId, targetId, fromStatus);
      refreshWal(selectedEventId);
      setScanResult((prev) => {
        if (!prev || prev.attendee?.studentId !== row.studentId) return prev;
        return {
          ...prev,
          status: fromStatus === 'checked_out' ? 'previously_checked_out' : 'already_checked_in',
          badgeLabel: 'RESTORED',
          syncLabel: 'Original timestamps preserved',
          message: fromStatus === 'checked_out'
            ? 'Restored to main roster as Checked Out.'
            : 'Restored to main roster as Checked In.',
          attendee: { ...prev.attendee, status: fromStatus, archivedAt: '' }
        };
      });
      if (onShowToast) {
        onShowToast(`Restored ${row.name || row.studentId} to the main roster.`);
      }
    } catch (err) {
      setSyncError(`${err?.code || 'restore-error'}: ${err?.message || 'Could not restore attendee.'}`);
      setSyncDiag(
        err?.diagnostics || (await firebaseData.buildSafeAuthDiagnostics({
          path: `events/${selectedEventId}/checkins/${targetId}`,
          operation: 'setDoc (restore)',
          error: err
        }))
      );
    } finally {
      setIsMutatingCheckIn(false);
    }
  };

  const handleConfirmDeleteAttendee = async () => {
    if (isDestructiveLocked || !deleteAttendeeTarget || !selectedEventId) return;
    const expectedNorm = normalizeStudentId(deleteAttendeeTarget.studentId || deleteAttendeeTarget.id);
    if (normalizeStudentId(deleteAttendeeInput) !== expectedNorm) return;

    const target = deleteAttendeeTarget;
    cyberAudio.playClick();
    setIsMutatingCheckIn(true);
    try {
      await firebaseData.deleteArchivedAttendee(selectedEventId, target.id || target.studentId);
      refreshWal(selectedEventId);
      setDeleteAttendeeTarget(null);
      setDeleteAttendeeInput('');
      if (onShowToast) {
        onShowToast(`Permanently deleted record for ${target.studentId}.`);
      }
    } catch (err) {
      setSyncError(`${err?.code || 'delete-error'}: ${err?.message || 'Could not delete archived record.'}`);
      setSyncDiag(
        err?.diagnostics || (await firebaseData.buildSafeAuthDiagnostics({
          path: `events/${selectedEventId}/checkins/${target.id || target.studentId}`,
          operation: 'deleteDoc',
          error: err
        }))
      );
    } finally {
      setIsMutatingCheckIn(false);
    }
  };

  const handleConfirmArchiveEvent = async () => {
    if (isDestructiveLocked || !archiveConfirmEvent?.event) return;
    const { event: ev, viaDelete } = archiveConfirmEvent;
    cyberAudio.playClick();
    setIsMutatingEvent(true);
    try {
      const updatedList = await firebaseData.setEventArchiveStatus(ev, 'archived', { viaDelete });
      setEventsList(updatedList);
      if (activeEventBanner?.id === ev.id && activeEventBanner?.active) {
        setActiveEventBanner((prev) => ({ ...prev, active: false }));
      }
      setArchiveConfirmEvent(null);
      if (onShowToast) {
        onShowToast(`Moved "${ev.title}" to Archived. All check-ins remain untouched.`);
      }
    } catch (err) {
      setSyncError(`${err?.code || 'archive-error'}: ${err?.message || 'Could not archive event.'}`);
      setSyncDiag(
        err?.diagnostics || (await firebaseData.buildSafeAuthDiagnostics({
          path: `events/${ev.id}`,
          operation: 'setDoc (archive)',
          error: err
        }))
      );
    } finally {
      setIsMutatingEvent(false);
    }
  };

  const handleRestoreArchivedEvent = async (ev) => {
    if (isDestructiveLocked || !ev) return;
    cyberAudio.playClick();
    setIsMutatingEvent(true);
    try {
      const updatedList = await firebaseData.setEventArchiveStatus(ev, 'active');
      setEventsList(updatedList);
      setEventsFilter('active');
      if (onShowToast) {
        onShowToast(`Restored "${ev.title}" to Active & Draft events.`);
      }
    } catch (err) {
      setSyncError(`${err?.code || 'restore-error'}: ${err?.message || 'Could not restore event.'}`);
      setSyncDiag(
        err?.diagnostics || (await firebaseData.buildSafeAuthDiagnostics({
          path: `events/${ev.id}`,
          operation: 'setDoc (restore)',
          error: err
        }))
      );
    } finally {
      setIsMutatingEvent(false);
    }
  };

  const handleConfirmDeleteEvent = async () => {
    if (isDestructiveLocked || !deleteTargetEvent) return;
    if (deleteConfirmInput.trim() !== deleteTargetEvent.id) return;
    const target = deleteTargetEvent;
    cyberAudio.playClick();
    setIsMutatingEvent(true);
    try {
      const nextList = await firebaseData.deleteEventMetadata(target.id);
      setEventsList(nextList);
      if (activeEventBanner?.id === target.id && activeEventBanner?.active) {
        setActiveEventBanner((prev) => ({ ...prev, active: false }));
      }
      if (selectedEventId === target.id) {
        const nextEv = nextList.find((x) => x.status !== 'archived') || nextList[0] || null;
        setSelectedEventId(nextEv ? nextEv.id : '');
        if (!nextEv) stopCamera();
      }
      setDeleteTargetEvent(null);
      setDeleteConfirmInput('');
      if (onShowToast) {
        onShowToast(`Permanently removed "${target.title}" from the dashboard list.`);
      }
    } catch (err) {
      setSyncError(`${err?.code || 'delete-error'}: ${err?.message || 'Could not delete event.'}`);
      setSyncDiag(
        err?.diagnostics || (await firebaseData.buildSafeAuthDiagnostics({
          path: `events/${target.id}`,
          operation: 'deleteDoc',
          error: err
        }))
      );
    } finally {
      setIsMutatingEvent(false);
    }
  };

  // Courses & Blocks Options Modal handlers
  const openOptionsModal = () => {
    cyberAudio.playClick();
    setDraftCourses([...checkinOptions.courses]);
    setDraftBlocks([...checkinOptions.blocks]);
    setNewCourseInput('');
    setNewBlockInput('');
    setOptionsError('');
    setIsOptionsModalOpen(true);
  };

  const handleAddDraftOption = (type) => {
    setOptionsError('');
    if (type === 'course') {
      const val = sanitizeQrField(newCourseInput, 32).toUpperCase();
      if (!val) {
        setOptionsError('Enter a course code first (e.g., BSCS-SE).');
        return;
      }
      if (draftCourses.includes(val)) {
        setOptionsError(`"${val}" is already in Courses.`);
        return;
      }
      setDraftCourses((prev) => [...prev, val]);
      setNewCourseInput('');
    } else {
      const val = sanitizeQrField(newBlockInput, 24).toUpperCase();
      if (!val) {
        setOptionsError('Enter a block/section code first (e.g., CS21).');
        return;
      }
      if (draftBlocks.includes(val)) {
        setOptionsError(`"${val}" is already in Blocks.`);
        return;
      }
      setDraftBlocks((prev) => [...prev, val]);
      setNewBlockInput('');
    }
  };

  const handleSaveOptions = async () => {
    if (isSavingOptions) return;
    if (draftCourses.length === 0 || draftBlocks.length === 0) {
      setOptionsError('Keep at least 1 Course and 1 Block.');
      return;
    }
    cyberAudio.playClick();
    setIsSavingOptions(true);
    try {
      const saved = await firebaseData.saveCheckInOptions({
        courses: draftCourses,
        blocks: draftBlocks
      });
      setCheckinOptions(saved);
      if (manualCourse !== '__OTHER__' && !saved.courses.includes(manualCourse)) {
        setManualCourse(saved.courses[0] || '__OTHER__');
      }
      if (manualBlock !== '__OTHER__' && !saved.blocks.includes(manualBlock)) {
        setManualBlock(saved.blocks[0] || '__OTHER__');
      }
      setIsOptionsModalOpen(false);
      if (onShowToast) onShowToast('Saved Courses & Blocks presets to Firestore!');
    } catch (err) {
      setOptionsError(err?.message || 'Could not save presets.');
    } finally {
      setIsSavingOptions(false);
    }
  };

  // Sheets handlers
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
      const res = await firebaseData.pushAllCheckInsToSheet(rowsToPush, selectedEventId);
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

  // Computed lists & honest sync state
  const activeEvents = useMemo(
    () => eventsList.filter((ev) => ev.status !== 'archived'),
    [eventsList]
  );
  const archivedEvents = useMemo(
    () => eventsList.filter((ev) => ev.status === 'archived'),
    [eventsList]
  );
  const visibleEvents = eventsFilter === 'archived' ? archivedEvents : activeEvents;

  // Separate roster attendees (checked_in + checked_out stay together) from Archive / Trash (archived only)
  const rosterCheckIns = useMemo(
    () => checkIns.filter((row) => row.status !== 'archived'),
    [checkIns]
  );
  const archivedCheckIns = useMemo(
    () => checkIns.filter((row) => row.status === 'archived'),
    [checkIns]
  );
  const stillInCount = useMemo(
    () => rosterCheckIns.filter((row) => row.status !== 'checked_out').length,
    [rosterCheckIns]
  );
  const checkedOutCount = useMemo(
    () => rosterCheckIns.filter((row) => row.status === 'checked_out').length,
    [rosterCheckIns]
  );

  const coursesFilterOptions = useMemo(() => {
    const set = new Set([
      ...(checkinOptions.courses || []).map((c) => String(c || '').toUpperCase()),
      ...rosterCheckIns.map((c) => String(c.course || '').toUpperCase())
    ].filter(Boolean));
    return ['ALL', ...Array.from(set).sort()];
  }, [checkinOptions.courses, rosterCheckIns]);

  const displayedCheckIns = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = rosterCheckIns.filter((row) => {
      if (statusFilter === 'checked_in' && row.status === 'checked_out') {
        return false;
      }
      if (statusFilter === 'checked_out' && row.status !== 'checked_out') {
        return false;
      }
      if (courseFilter !== 'ALL' && String(row.course || '').toUpperCase() !== courseFilter) {
        return false;
      }
      if (!q) return true;
      return (
        String(row.name || 'Walk-in').toLowerCase().includes(q) ||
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
        return String(a.name || 'Walk-in').localeCompare(String(b.name || 'Walk-in'));
      }
      if (sortBy === 'name-desc') {
        return String(b.name || 'Walk-in').localeCompare(String(a.name || 'Walk-in'));
      }
      if (sortBy === 'student-id') {
        return String(a.studentId || '').localeCompare(String(b.studentId || ''));
      }
      return String(b.checkedInAt || '').localeCompare(String(a.checkedInAt || ''));
    });

    return sorted;
  }, [rosterCheckIns, statusFilter, courseFilter, searchQuery, sortBy]);

  const pendingWalCount = useMemo(
    () => walEntries.filter((x) => !x.synced).length,
    [walEntries]
  );

  const pendingWritesTotal = Math.max(syncMeta.pendingCount || 0, pendingWalCount);

  const syncBadge = useMemo(() => {
    if (syncError) {
      return { tone: 'error', label: 'SYNC ERROR' };
    }
    if (!isOnline) {
      return { tone: 'warn', label: pendingWritesTotal > 0 ? `OFFLINE - PENDING UPLOAD (${pendingWritesTotal})` : 'OFFLINE (CACHE)' };
    }
    if (isListPaused) {
      return { tone: 'warn', label: 'PAUSED' };
    }
    if (pendingWritesTotal > 0 || syncMeta.hasPendingWrites) {
      return { tone: 'warn', label: `PENDING UPLOAD (${pendingWritesTotal || 1})` };
    }
    if (syncMeta.fromCache) {
      return { tone: 'warn', label: 'CACHED / CONNECTING...' };
    }
    return { tone: 'live', label: 'LIVE (SERVER)' };
  }, [syncError, isOnline, isListPaused, pendingWritesTotal, syncMeta]);

  return (
    <div className="space-y-6">
      {/* Quiet Status Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-white/[0.06] text-xs text-[#a8a0b8]">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
          <span
            className="inline-flex items-center gap-1.5 font-medium text-[#f3f1f7]"
            title={syncError || undefined}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                syncBadge.tone === 'live'
                  ? 'bg-emerald-400'
                  : syncBadge.tone === 'error'
                    ? 'bg-rose-400'
                    : 'bg-amber-400'
              }`}
              aria-hidden="true"
            />
            <span
              className={
                syncBadge.tone === 'live'
                  ? 'text-emerald-300/90'
                  : syncBadge.tone === 'error'
                    ? 'text-rose-300'
                    : 'text-amber-200'
              }
            >
              {syncBadge.tone === 'live'
                ? 'Live'
                : syncBadge.tone === 'error'
                  ? 'Sync error'
                  : isListPaused
                    ? 'Paused'
                    : !isOnline
                      ? 'Offline'
                      : 'Syncing'}
            </span>
          </span>

          <span className="text-[#766e88]" aria-hidden="true">&middot;</span>

          <span className="inline-flex items-center gap-2">
            <span>
              <span className="admin-mono text-[#f3f1f7] font-medium">{walEntries.length}</span> local backup{walEntries.length === 1 ? '' : 's'}
            </span>
            {walEntries.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  cyberAudio.playClick();
                  const file = exportAttendanceCsv(walEntries, {
                    id: `${selectedEventId || 'attendance'}-device-backup`,
                    title: selectedEvent?.title || 'CODX Device Backup'
                  });
                  if (onShowToast) onShowToast(`Device backup CSV saved (${file}).`);
                }}
                className="underline underline-offset-2 text-[#d9b85b] hover:text-[#e5c870] cursor-pointer"
                title="Download local device WAL backup CSV with Asia/Manila timestamps"
              >
                Download backup CSV
              </button>
            )}
          </span>

          <span className="text-[#766e88]" aria-hidden="true">&middot;</span>

          <button
            type="button"
            disabled={isManualSyncing}
            onClick={() => {
              cyberAudio.playClick();
              handleForceServerSync({ isAutoWake: false });
            }}
            className="inline-flex items-center gap-1 text-[#a8a0b8] hover:text-[#f3f1f7] cursor-pointer disabled:opacity-50 transition-colors"
            title="Force fresh server sync from Cloud Firestore"
          >
            <RefreshCw className={`w-3 h-3 ${isManualSyncing ? 'animate-spin text-[#d9b85b]' : ''}`} aria-hidden="true" />
            <span>{isManualSyncing ? 'Syncing...' : 'Sync'}</span>
          </button>

          {pendingWalCount > 0 && isOnline && (
            <button
              type="button"
              onClick={async () => {
                const count = await firebaseData.flushPendingWal(selectedEventId);
                refreshWal(selectedEventId);
                if (onShowToast) onShowToast(`Flushed ${count} queued WAL check-in(s).`);
              }}
              className="px-2 py-0.5 rounded-md bg-violet-500/20 hover:bg-violet-500/30 border border-violet-400/30 text-violet-200 inline-flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" aria-hidden="true" />
              <span>Retry upload</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 text-[#766e88] shrink-0">
          <ShieldAlert className="w-3.5 h-3.5 shrink-0 opacity-75" aria-hidden="true" />
          <span>Avoid Incognito to keep local backups</span>
        </div>
      </div>

      {syncError && (
        <div role="alert" className="p-3.5 rounded-lg bg-rose-500/[0.08] border border-rose-500/25 text-rose-100 text-xs space-y-2.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2 min-w-0">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="min-w-0 space-y-1">
                <div className="break-words">{syncError}</div>
                {syncError.includes('permission-denied') && (
                  <div className="text-[11px] text-rose-200/80">
                    Signed in as: <strong>{session?.email || 'none'}</strong>. Firestore requires UID <code className="admin-mono">NvFkQjnn7MPEJT5rXUjUvpF9Fhb2</code> or email <code className="admin-mono">codxadmin@codx-fb513.web.app</code>.
                  </div>
                )}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {syncDiag && (
                <button
                  type="button"
                  aria-expanded={showSyncDiag}
                  onClick={() => setShowSyncDiag((prev) => !prev)}
                  className="h-8 px-2.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.1] text-[#f3f1f7] font-medium cursor-pointer"
                >
                  {showSyncDiag ? 'Hide diagnostics' : 'Diagnostics'}
                </button>
              )}
              {syncError.includes('permission-denied') && onForceReauth && (
                <button
                  type="button"
                  onClick={onForceReauth}
                  className="h-8 px-2.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.1] border border-white/[0.1] text-[#f3f1f7] font-medium cursor-pointer"
                >
                  Re-Login
                </button>
              )}
              <button
                type="button"
                disabled={isManualSyncing}
                onClick={() => {
                  cyberAudio.playClick();
                  handleForceServerSync({ isAutoWake: false });
                }}
                className="h-8 px-2.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/35 text-rose-100 font-medium cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
              >
                <RefreshCw className={`w-3 h-3 ${isManualSyncing ? 'animate-spin' : ''}`} aria-hidden="true" />
                <span>{isManualSyncing ? 'Syncing...' : 'Retry Sync'}</span>
              </button>
            </div>
          </div>

          {showSyncDiag && syncDiag && (
            <div className="p-3 rounded-lg bg-black/45 border border-white/[0.08] text-[11px] admin-mono text-[#e8e4f0] space-y-1 break-all">
              <div><span className="text-[#766e88]">Failing Path &amp; Op:</span> <span className="text-[#d9b85b]">{syncDiag.path} ({syncDiag.operation})</span></div>
              <div><span className="text-[#766e88]">Error Code &amp; Message:</span> <span className="text-rose-200">{syncDiag.code}: {syncDiag.message}</span></div>
              <div><span className="text-[#766e88]">Auth UID:</span> <span>{syncDiag.uid}</span></div>
              <div><span className="text-[#766e88]">Token Claim Email:</span> <span>{syncDiag.claimEmail}</span></div>
              <div><span className="text-[#766e88]">Token email_verified:</span> <span>{String(syncDiag.emailVerified)}</span></div>
              <div><span className="text-[#766e88]">Firebase Project ID:</span> <span>{syncDiag.projectId}</span></div>
            </div>
          )}
        </div>
      )}

      {/* 1. EVENTS SECTION (flattened, zero card-ception) */}
      <section aria-label="Events manager" className="space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 min-w-0">
            <h2 className="font-['Space_Grotesk'] text-[15px] font-semibold text-[#f3f1f7]">
              Events
            </h2>
            {activeEventBanner?.active ? (
              <span className="inline-flex items-center gap-1.5 text-[11px] px-2 py-0.5 rounded-full bg-emerald-500/[0.1] border border-emerald-400/25 text-emerald-300 font-medium max-w-full">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" aria-hidden="true" />
                <span className="truncate">Live: {activeEventBanner.title}</span>
              </span>
            ) : (
              <span className="text-[11px] px-2 py-0.5 rounded-full bg-white/[0.04] border border-white/[0.07] text-[#766e88]">
                Banner off
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="inline-flex p-0.5 rounded-lg bg-white/[0.04] border border-white/[0.06]" role="tablist" aria-label="Filter events by status">
              <button
                type="button"
                role="tab"
                aria-selected={eventsFilter === 'active'}
                onClick={() => {
                  cyberAudio.playClick();
                  setEventsFilter('active');
                }}
                className={`h-7 px-2.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  eventsFilter === 'active'
                    ? 'bg-[#231936] text-[#f3f1f7]'
                    : 'text-[#a8a0b8] hover:text-[#f3f1f7]'
                }`}
              >
                Active &amp; Draft <span className="admin-mono text-[#766e88] ml-0.5">{activeEvents.length}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={eventsFilter === 'archived'}
                onClick={() => {
                  cyberAudio.playClick();
                  setEventsFilter('archived');
                }}
                className={`h-7 px-2.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  eventsFilter === 'archived'
                    ? 'bg-[#231936] text-[#f3f1f7]'
                    : 'text-[#a8a0b8] hover:text-[#f3f1f7]'
                }`}
              >
                Archived <span className="admin-mono text-[#766e88] ml-0.5">{archivedEvents.length}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                cyberAudio.playClick();
                setShowSheetsPanel((prev) => !prev);
              }}
              className="h-8 px-3 rounded-lg bg-white/[0.03] hover:bg-white/[0.07] border border-white/[0.08] text-[#e8e4f0] text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400/80" aria-hidden="true" />
              <span>{showSheetsPanel ? 'Hide Sheets Mirror' : 'Sheets Mirror'}</span>
            </button>

            <button
              type="button"
              onClick={openNewEventModal}
              className="h-8 px-3 rounded-lg btn-primary-purple text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>New Event</span>
            </button>
          </div>
        </div>

        {/* Events Cards Grid */}
        {isLoadingEvents && eventsList.length === 0 ? (
          <div className="p-4 rounded-xl bg-[#110b1c] border border-white/[0.07] text-xs text-[#766e88]">
            Loading events from Firestore...
          </div>
        ) : visibleEvents.length === 0 ? (
          <div className="p-6 rounded-xl bg-[#110b1c] border border-white/[0.07] text-center space-y-2">
            <Calendar className="w-5 h-5 text-[#766e88] mx-auto" aria-hidden="true" />
            <div className="text-xs text-[#a8a0b8]">
              {eventsFilter === 'archived'
                ? 'No archived events yet.'
                : 'No active events yet. Click New Event to create one.'}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 max-h-[260px] overflow-y-auto pr-1">
            {visibleEvents.map((ev) => {
              const isSelected = selectedEventId === ev.id;
              const isLiveBanner = Boolean(activeEventBanner?.active && activeEventBanner?.id === ev.id);
              const isArchived = ev.status === 'archived';

              return (
                <div
                  key={ev.id}
                  className={`p-3.5 rounded-lg border transition-colors flex flex-col justify-between gap-3 ${
                    isSelected
                      ? 'bg-violet-500/[0.06] border-violet-400/50'
                      : 'bg-[#110b1c] border-white/[0.07] hover:border-white/[0.14]'
                  }`}
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <div className="font-['Space_Grotesk'] font-semibold text-[#f3f1f7] text-sm leading-snug truncate">
                        {ev.title}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {isLiveBanner && (
                          <span className="inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded-full bg-emerald-500/[0.12] border border-emerald-400/30 text-emerald-300 font-medium">
                            <span className="w-1 h-1 rounded-full bg-emerald-400" aria-hidden="true" />
                            Live
                          </span>
                        )}
                        {isSelected && (
                          <span className="inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded-full bg-violet-500/20 border border-violet-400/40 text-violet-200 font-medium">
                            <Check className="w-2.5 h-2.5" aria-hidden="true" />
                            Selected
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="text-[11px] admin-mono text-[#a8a0b8] truncate">
                      {ev.id}
                    </div>
                    {(ev.dateLabel || ev.venue) && (
                      <div className="text-xs text-[#766e88] truncate">
                        {[ev.dateLabel, ev.venue].filter(Boolean).join(' · ')}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 pt-2.5 border-t border-white/[0.06] text-[11px]">
                    {!isSelected && (
                      <button
                        type="button"
                        onClick={() => {
                          cyberAudio.playClick();
                          setSelectedEventId(ev.id);
                        }}
                        className="h-7 px-2.5 rounded-md bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.1] text-[#f3f1f7] font-medium cursor-pointer transition-colors"
                      >
                        Select
                      </button>
                    )}

                    {!isArchived && (
                      <button
                        type="button"
                        disabled={isDestructiveLocked}
                        title={syncError ? 'Resolve Sync Error before changing banner status' : undefined}
                        onClick={() => handleToggleBannerLive(ev)}
                        className={`h-7 px-2.5 rounded-md font-medium border flex items-center gap-1 cursor-pointer disabled:opacity-50 transition-colors ${
                          isLiveBanner
                            ? 'bg-emerald-500/[0.12] border-emerald-400/30 text-emerald-300 hover:bg-emerald-500/[0.2]'
                            : 'bg-white/[0.03] border-white/[0.08] text-[#a8a0b8] hover:text-[#f3f1f7] hover:bg-white/[0.07]'
                        }`}
                      >
                        <Power className="w-3 h-3" aria-hidden="true" />
                        <span>{isLiveBanner ? 'Live on banner' : 'Set live'}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => openEditEventModal(ev)}
                      className="h-7 px-2 rounded-md bg-white/[0.03] hover:bg-white/[0.07] border border-white/[0.08] text-[#a8a0b8] hover:text-[#f3f1f7] flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      <Edit3 className="w-3 h-3" aria-hidden="true" />
                      <span>Edit</span>
                    </button>

                    {!isArchived ? (
                      <>
                        <button
                          type="button"
                          disabled={isDestructiveLocked}
                          title={syncError ? 'Resolve Sync Error before archiving' : undefined}
                          onClick={() => {
                            cyberAudio.playClick();
                            setArchiveConfirmEvent({ event: ev, viaDelete: false });
                          }}
                          className="h-7 px-2 rounded-md bg-white/[0.03] hover:bg-white/[0.07] border border-white/[0.08] text-[#a8a0b8] hover:text-[#f3f1f7] flex items-center gap-1 cursor-pointer disabled:opacity-50 transition-colors"
                        >
                          <Archive className="w-3 h-3" aria-hidden="true" />
                          <span>Archive</span>
                        </button>

                        <button
                          type="button"
                          disabled={isDestructiveLocked}
                          title={syncError ? 'Resolve Sync Error before archiving/deleting' : 'Step 1 of 2: Moves event to Archived (does not permanently delete)'}
                          onClick={() => {
                            cyberAudio.playClick();
                            setArchiveConfirmEvent({ event: ev, viaDelete: true });
                          }}
                          aria-label={`Archive and prepare delete for ${ev.title}`}
                          className="h-7 px-2 rounded-md text-[#766e88] hover:text-rose-300 hover:bg-rose-500/[0.1] border border-transparent hover:border-rose-500/25 flex items-center gap-1 cursor-pointer ml-auto disabled:opacity-50 transition-colors"
                        >
                          <Trash2 className="w-3 h-3" aria-hidden="true" />
                          <span>Delete</span>
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          disabled={isDestructiveLocked}
                          title={syncError ? 'Resolve Sync Error before restoring' : undefined}
                          onClick={() => handleRestoreArchivedEvent(ev)}
                          className="h-7 px-2.5 rounded-md bg-emerald-500/[0.1] hover:bg-emerald-500/[0.2] border border-emerald-400/30 text-emerald-300 flex items-center gap-1 cursor-pointer disabled:opacity-50 transition-colors"
                        >
                          <RotateCcw className="w-3 h-3" aria-hidden="true" />
                          <span>Restore</span>
                        </button>

                        <button
                          type="button"
                          disabled={isDestructiveLocked}
                          title={syncError ? 'Resolve Sync Error before deleting permanently' : 'Step 2 of 2: Permanently remove archived event listing'}
                          onClick={() => {
                            cyberAudio.playClick();
                            setDeleteConfirmInput('');
                            setDeleteTargetEvent(ev);
                          }}
                          aria-label={`Delete permanently ${ev.title}`}
                          className="h-7 px-2.5 rounded-md text-[#766e88] hover:text-rose-300 hover:bg-rose-500/[0.1] border border-transparent hover:border-rose-500/25 flex items-center gap-1 cursor-pointer ml-auto disabled:opacity-50 transition-colors"
                        >
                          <Trash2 className="w-3 h-3" aria-hidden="true" />
                          <span>Delete permanently</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Collapsible Optional Google Sheets Mirror Settings */}
        {showSheetsPanel && (
          <form onSubmit={handleSaveSheetsConfig} className="p-4 rounded-xl bg-[#110b1c] border border-white/[0.07] grid grid-cols-1 md:grid-cols-12 gap-3 text-xs items-end">
            <div className="md:col-span-6">
              <label htmlFor="sheets-webhook-url" className="text-[#a8a0b8] font-medium block mb-1.5">
                Apps Script Web App URL (optional, <code className="admin-mono text-emerald-300/85">google-apps-script/checkinWebhook.gs</code>)
              </label>
              <input
                id="sheets-webhook-url"
                type="url"
                value={sheetsConfig.webhookUrl || ''}
                onChange={(e) => setSheetsConfig({ ...sheetsConfig, webhookUrl: e.target.value })}
                placeholder="https://script.google.com/macros/s/.../exec"
                className="glass-input w-full px-3 h-9"
              />
            </div>
            <div className="md:col-span-3">
              <label htmlFor="sheets-secret" className="text-[#a8a0b8] font-medium block mb-1.5">Shared secret (optional)</label>
              <input
                id="sheets-secret"
                type="password"
                value={sheetsConfig.secret || ''}
                onChange={(e) => setSheetsConfig({ ...sheetsConfig, secret: e.target.value })}
                placeholder="Optional passphrase"
                className="glass-input w-full px-3 h-9"
              />
            </div>
            <div className="md:col-span-3 flex gap-2">
              <button
                type="submit"
                className="h-9 px-3.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.1] text-[#f3f1f7] font-medium cursor-pointer"
              >
                Save URL
              </button>
              <button
                type="button"
                disabled={isPushingSheets || !sheetsConfig.webhookUrl}
                onClick={handlePushAllToSheet}
                className="flex-1 h-9 px-3 rounded-lg btn-glass-gold font-medium cursor-pointer disabled:opacity-50"
              >
                {isPushingSheets ? 'Pushing...' : 'Push all'}
              </button>
            </div>
          </form>
        )}
      </section>

      {/* 2. UNIFIED SPLIT WORKSPACE: Scanner (340-360px) + Attendance Roster (fluid) */}
      {!selectedEvent ? (
        <div className="p-10 rounded-xl bg-[#110b1c] border border-white/[0.07] text-center space-y-2">
          <Calendar className="w-6 h-6 text-[#766e88] mx-auto" aria-hidden="true" />
          <div className="text-sm font-semibold text-[#f3f1f7]">No event selected</div>
          <p className="text-xs text-[#766e88] max-w-md mx-auto">
            Create or select an event above to enable QR scanning, manual check-in, and exports.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[340px_minmax(0,1fr)] xl:grid-cols-[360px_minmax(0,1fr)] gap-5 items-start">
          {/* LEFT PANEL: QR Scanner & Manual Check-In */}
          <div className="bg-[#110b1c] p-4 sm:p-5 rounded-xl border border-white/[0.07] space-y-4 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="font-['Space_Grotesk'] text-sm font-semibold text-[#f3f1f7]">QR Scanner</h3>
                <p className="text-[11px] text-[#766e88]">1.5s scan cooldown</p>
              </div>
              {!isCameraRunning ? (
                <button
                  type="button"
                  disabled={!selectedEventId}
                  onClick={startCamera}
                  className="h-8 px-3 rounded-lg btn-primary-purple text-xs font-medium flex items-center gap-1.5 cursor-pointer shrink-0 disabled:opacity-50"
                >
                  <Camera className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Start Camera</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={stopCamera}
                  className="h-8 px-3 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/35 text-rose-200 text-xs font-medium flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <CameraOff className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Stop Camera</span>
                </button>
              )}
            </div>

            {cameraError && (
              <div className="p-2.5 rounded-lg bg-rose-500/[0.08] border border-rose-500/25 text-rose-200 text-xs">
                {cameraError}
              </div>
            )}

            {/* Per-device Gate / Staff label recorded as scannedBy */}
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="codx-gate-name-input"
                  className="text-[11px] font-medium text-[#a8a0b8]"
                >
                  Gate / Staff name
                </label>
                <span className="text-[10px] text-[#766e88]">
                  {sanitizeGateName(gateName).trim() ? 'Saved on this device' : 'Defaults to CODXADMIN'}
                </span>
              </div>
              <div className="relative flex items-center">
                <input
                  id="codx-gate-name-input"
                  type="text"
                  value={gateName}
                  onChange={(e) => setGateName(sanitizeGateName(e.target.value))}
                  placeholder="e.g. Gate 1 - Juan"
                  maxLength={40}
                  autoComplete="nickname"
                  className="w-full h-8 rounded-lg glass-input px-2.5 pr-7 text-xs text-[#f3f1f7] placeholder:text-[#766e88]/70"
                />
                {gateName && (
                  <button
                    type="button"
                    onClick={() => setGateName('')}
                    aria-label="Clear gate or staff name"
                    title="Clear"
                    className="absolute right-1.5 w-5 h-5 rounded flex items-center justify-center text-[#766e88] hover:text-[#f3f1f7] cursor-pointer"
                  >
                    <X className="w-3 h-3" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>

            <div className="rounded-lg overflow-hidden bg-black/45 border border-white/[0.07] min-h-[190px] flex items-center justify-center relative">
              <div id={scannerRegionId} className="w-full" />
              {!isCameraRunning && (
                <div className="absolute inset-0 flex flex-col items-center justify-center p-5 text-center pointer-events-none">
                  <QrCode className="w-7 h-7 text-[#766e88] mb-2" aria-hidden="true" />
                  <p className="text-xs text-[#a8a0b8]">
                    Tap <span className="text-[#f3f1f7] font-medium">Start Camera</span> to scan
                  </p>
                </div>
              )}
            </div>

            {/* Instant Confirmation Feedback Card */}
            {scanResult && (
              <div
                role="status"
                className={`p-3.5 rounded-lg border space-y-2 text-xs ${
                  scanResult.status === 'checked_in'
                    ? 'bg-emerald-500/[0.08] border-emerald-400/30'
                    : scanResult.status === 'already_checked_in' || scanResult.status === 'queued_offline' || scanResult.status === 'previously_checked_out'
                      ? 'bg-amber-500/[0.08] border-amber-400/30'
                      : 'bg-rose-500/[0.08] border-rose-400/30'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 font-medium">
                  <div className="flex items-center gap-2 min-w-0">
                    {scanResult.status === 'error' ? (
                      <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" aria-hidden="true" />
                    ) : (
                      <CheckCircle2
                        className={`w-4 h-4 shrink-0 ${
                          scanResult.status === 'checked_in' ? 'text-emerald-400' : 'text-[#d9b85b]'
                        }`}
                        aria-hidden="true"
                      />
                    )}
                    <span
                      className={`truncate ${
                        scanResult.status === 'checked_in'
                          ? 'text-emerald-300'
                          : scanResult.status === 'error'
                            ? 'text-rose-300'
                            : 'text-amber-200'
                      }`}
                    >
                      {scanResult.badgeLabel}: {scanResult.message}
                    </span>
                  </div>
                  {scanResult.verifiedTag === true && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-400/30">
                      Verified
                    </span>
                  )}
                </div>

                {scanResult.syncLabel && (
                  <div
                    className={`text-[11px] flex items-center gap-1.5 ${
                      scanResult.syncFailed
                        ? 'text-rose-300'
                        : scanResult.cloudSynced
                          ? 'text-emerald-300/90'
                          : 'text-[#a8a0b8]'
                    }`}
                  >
                    {!scanResult.cloudSynced && !scanResult.syncFailed ? (
                      <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
                    ) : null}
                    <span>{scanResult.syncLabel}</span>
                  </div>
                )}

                {scanResult.attendee && (
                  <div className="p-3 rounded-xl bg-black/60 border border-white/10 text-xs space-y-1">
                    <div className="font-['Space_Grotesk'] font-bold text-white text-sm">
                      {scanResult.attendee.name || 'Walk-in'}
                    </div>
                    <div className="text-[11px] text-[#FFD700] font-bold">
                      {scanResult.attendee.studentId} • {scanResult.attendee.course} {scanResult.attendee.section}
                    </div>
                    <div className="text-[10px] text-slate-400 flex flex-wrap items-center justify-between gap-2">
                      <span>{scanResult.attendee.role || 'Attendee'}</span>
                      <span className="flex flex-wrap gap-x-2">
                        {scanResult.attendee.checkedInAt && (
                          <span>In: {formatTimeSafe(scanResult.attendee.checkedInAt)}</span>
                        )}
                        {scanResult.attendee.checkedOutAt && (
                          <span className="text-amber-300">Out: {formatTimeSafe(scanResult.attendee.checkedOutAt)}</span>
                        )}
                      </span>
                    </div>
                    {scanResult.status === 'previously_checked_out' && (
                      <div className="pt-2 flex justify-end">
                        <button
                          type="button"
                          disabled={isDestructiveLocked}
                          onClick={() => handleUndoCheckOut(scanResult.attendee)}
                          className="min-h-[34px] px-3 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/45 text-emerald-200 font-bold text-[11px] flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <Undo2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Undo Check-Out</span>
                        </button>
                      </div>
                    )}
                    {scanResult.status === 'previously_archived' && (
                      <div className="pt-2 flex justify-end">
                        <button
                          type="button"
                          disabled={isDestructiveLocked}
                          onClick={() => handleRestoreArchivedAttendee(scanResult.attendee)}
                          className="min-h-[34px] px-3 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/45 text-emerald-200 font-bold text-[11px] flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Restore</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Clean Single-Line Mode Switcher + Manual Form */}
            <div className="pt-3 border-t border-white/[0.06] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="inline-flex p-0.5 rounded-lg bg-white/[0.04] border border-white/[0.06] shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      cyberAudio.playClick();
                      setEntryMode('manual');
                    }}
                    className={`h-7 px-2.5 rounded-md text-xs font-medium whitespace-nowrap flex items-center gap-1.5 cursor-pointer transition-colors ${
                      entryMode === 'manual'
                        ? 'bg-[#231936] text-[#f3f1f7]'
                        : 'text-[#a8a0b8] hover:text-[#f3f1f7]'
                    }`}
                  >
                    <UserPlus className="w-3.5 h-3.5 opacity-80" aria-hidden="true" />
                    <span>Manual</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      cyberAudio.playClick();
                      setEntryMode('raw');
                    }}
                    className={`h-7 px-2.5 rounded-md text-xs font-medium whitespace-nowrap flex items-center gap-1.5 cursor-pointer transition-colors ${
                      entryMode === 'raw'
                        ? 'bg-[#231936] text-[#f3f1f7]'
                        : 'text-[#a8a0b8] hover:text-[#f3f1f7]'
                    }`}
                  >
                    <Keyboard className="w-3.5 h-3.5 opacity-80" aria-hidden="true" />
                    <span>QR / Code</span>
                  </button>
                </div>

                {entryMode === 'manual' && (
                  <button
                    type="button"
                    onClick={openOptionsModal}
                    className="h-7 px-2 rounded-md text-[11px] font-medium text-[#a8a0b8] hover:text-[#d9b85b] flex items-center gap-1 cursor-pointer whitespace-nowrap transition-colors"
                  >
                    <SlidersHorizontal className="w-3 h-3" aria-hidden="true" />
                    <span>Courses &amp; blocks</span>
                  </button>
                )}
              </div>

              {entryMode === 'manual' ? (
                <form onSubmit={handleManualEntrySubmit} className="space-y-3 text-xs">
                  {manualFormError && (
                    <div role="alert" className="p-2.5 rounded-lg bg-rose-500/[0.08] border border-rose-500/25 text-rose-200 text-[11px]">
                      {manualFormError}
                    </div>
                  )}

                  <div className="space-y-2.5">
                    <div>
                      <label htmlFor="m-student-id" className="text-[#a8a0b8] font-medium block mb-1">
                        Student ID <span className="text-rose-400">*</span>
                      </label>
                      <input
                        id="m-student-id"
                        type="text"
                        required
                        maxLength={32}
                        value={manualStudentId}
                        onChange={(e) => setManualStudentId(e.target.value)}
                        placeholder="e.g. 2024001234"
                        className="glass-input admin-mono w-full px-3 h-9"
                      />
                      {manualStudentId.trim() && (
                        <span className="text-[11px] text-[#766e88] block mt-1">
                          Normalized: <strong className="admin-mono text-[#d9b85b]">{normalizeStudentId(manualStudentId) || '...'}</strong>
                        </span>
                      )}
                    </div>

                    <div>
                      <label htmlFor="m-full-name" className="text-[#a8a0b8] font-medium block mb-1">
                        Full name
                      </label>
                      <input
                        id="m-full-name"
                        type="text"
                        maxLength={80}
                        value={manualFullName}
                        onChange={(e) => setManualFullName(e.target.value)}
                        placeholder="Leave blank for Walk-in"
                        className="glass-input w-full px-3 h-9"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="min-w-0">
                      <label htmlFor="m-course" className="text-[#a8a0b8] font-medium block mb-1">Course</label>
                      <select
                        id="m-course"
                        value={manualCourse}
                        onChange={(e) => setManualCourse(e.target.value)}
                        className="glass-input w-full px-2.5 h-9 bg-[#090510]"
                      >
                        {checkinOptions.courses.map((c) => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                        <option value="__OTHER__">Other (type manually)</option>
                      </select>
                      {manualCourse === '__OTHER__' && (
                        <input
                          type="text"
                          required
                          maxLength={24}
                          value={manualCustomCourse}
                          onChange={(e) => setManualCustomCourse(e.target.value)}
                          placeholder="Type course..."
                          aria-label="Custom course"
                          className="glass-input w-full px-3 h-8 mt-1.5 text-[11px]"
                        />
                      )}
                    </div>

                    <div className="min-w-0">
                      <label htmlFor="m-block" className="text-[#a8a0b8] font-medium block mb-1">Block / section</label>
                      <select
                        id="m-block"
                        value={manualBlock}
                        onChange={(e) => setManualBlock(e.target.value)}
                        className="glass-input w-full px-2.5 h-9 bg-[#090510]"
                      >
                        {checkinOptions.blocks.map((b) => (
                          <option key={b} value={b}>{b}</option>
                        ))}
                        <option value="__OTHER__">Other (type manually)</option>
                      </select>
                      {manualBlock === '__OTHER__' && (
                        <input
                          type="text"
                          required
                          maxLength={20}
                          value={manualCustomBlock}
                          onChange={(e) => setManualCustomBlock(e.target.value)}
                          placeholder="Type block..."
                          aria-label="Custom block or section"
                          className="glass-input w-full px-3 h-8 mt-1.5 text-[11px]"
                        />
                      )}
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmittingManual || !selectedEventId}
                    className="w-full h-9 rounded-lg btn-glass-gold font-medium cursor-pointer disabled:opacity-50"
                  >
                    {isSubmittingManual ? 'Saving check-in...' : 'Check in attendee'}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleRawQrSubmit} className="space-y-2 text-xs">
                  <label htmlFor="manual-qr-input" className="text-[#a8a0b8] font-medium block">
                    Paste QR string or hardware scanner input
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="manual-qr-input"
                      type="text"
                      value={manualQr}
                      onChange={(e) => setManualQr(e.target.value)}
                      placeholder="CODX|2024001234|Juan Dela Cruz|BSCS-SE|CS21"
                      className="glass-input admin-mono flex-1 min-w-0 px-3 h-9 text-[11px]"
                    />
                    <button
                      type="submit"
                      disabled={!selectedEventId}
                      className="h-9 px-3 rounded-lg btn-glass-gold font-medium cursor-pointer shrink-0 disabled:opacity-50"
                    >
                      Check in
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>

          {/* RIGHT PANEL: Attendance Table (generous width, single hairline border) */}
          <div className="bg-[#110b1c] rounded-xl border border-white/[0.07] overflow-hidden min-w-0">
            <div className="p-4 border-b border-white/[0.06] space-y-3">
              {/* Single-Row Toolbar on Desktop */}
              {(() => {
                const isFilteredView = searchQuery.trim() !== '' || courseFilter !== 'ALL' || statusFilter !== 'ALL';
                const rosterWalFallback = walEntries.filter((x) => x.status !== 'archived');
                const exportRows = displayedCheckIns.length > 0
                  ? displayedCheckIns
                  : (isFilteredView ? [] : rosterWalFallback);
                const expInCount = exportRows.filter((r) => r.status !== 'checked_out').length;
                const expOutCount = exportRows.filter((r) => r.status === 'checked_out').length;
                const eventExportMeta = selectedEvent || { id: selectedEventId || 'attendance', title: selectedEventId || 'CODX Event' };
                const scopeNote = isFilteredView
                  ? `Filtered view (${exportRows.length}) -- ${expInCount} in, ${expOutCount} checked out`
                  : `All attendees (${exportRows.length}) -- ${expInCount} in, ${expOutCount} checked out`;

                return (
                  <div className="space-y-2.5">
                    <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-2.5">
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-['Space_Grotesk'] text-sm font-semibold text-[#f3f1f7]">
                            Attendance
                          </h3>
                          <span className="text-xs font-medium text-[#f3f1f7] admin-mono">
                            {rosterCheckIns.length} attendee{rosterCheckIns.length === 1 ? '' : 's'}
                          </span>
                          <span className="inline-flex items-center gap-1.5 text-[11px]">
                            <span className="px-1.5 py-0.5 rounded-full bg-white/[0.05] text-[#a8a0b8] admin-mono">
                              {stillInCount} in
                            </span>
                            <span className="text-[#766e88]" aria-hidden="true">&middot;</span>
                            <span className="px-1.5 py-0.5 rounded-full bg-emerald-500/[0.1] text-emerald-300/90 admin-mono">
                              {checkedOutCount} out
                            </span>
                          </span>
                        </div>
                        <div className="text-[11px] text-[#766e88] flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className="admin-mono text-[#a8a0b8]">{selectedEvent.id}</span>
                          <span aria-hidden="true">&middot;</span>
                          <span>Last sync <span className="admin-mono text-[#a8a0b8]">{formatSyncClock(lastServerSyncAt)}</span></span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={isManualSyncing}
                          onClick={() => {
                            cyberAudio.playClick();
                            handleForceServerSync({ isAutoWake: false });
                          }}
                          className="h-8 px-2.5 rounded-lg bg-white/[0.03] hover:bg-white/[0.07] border border-white/[0.08] text-[#e8e4f0] text-xs font-medium flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap transition-colors"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${isManualSyncing ? 'animate-spin text-[#d9b85b]' : 'text-[#a8a0b8]'}`} aria-hidden="true" />
                          <span>{isManualSyncing ? 'Syncing...' : 'Sync'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            cyberAudio.playClick();
                            setIsListPaused((prev) => !prev);
                          }}
                          aria-pressed={isListPaused}
                          className={`h-8 px-2.5 rounded-lg text-xs font-medium border flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
                            isListPaused
                              ? 'bg-amber-500/[0.12] border-amber-400/35 text-amber-200'
                              : 'bg-white/[0.03] hover:bg-white/[0.07] border-white/[0.08] text-[#e8e4f0]'
                          }`}
                          title="Pause live Firestore reads on extra rush-hour scanning phones"
                        >
                          {isListPaused ? (
                            <>
                              <Play className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                              <span>Resume</span>
                            </>
                          ) : (
                            <>
                              <Pause className="w-3.5 h-3.5 text-[#a8a0b8]" aria-hidden="true" />
                              <span>Pause</span>
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          disabled={exportRows.length === 0}
                          onClick={() => {
                            cyberAudio.playClick();
                            const file = exportAttendanceCsv(exportRows, eventExportMeta);
                            if (onShowToast) onShowToast(`CSV exported: ${file}`);
                          }}
                          title={`Download UTF-8 CSV (${scopeNote})`}
                          className="h-8 px-2.5 rounded-lg bg-white/[0.03] hover:bg-white/[0.07] border border-white/[0.08] text-[#e8e4f0] text-xs font-medium flex items-center gap-1.5 cursor-pointer disabled:opacity-40 whitespace-nowrap transition-colors"
                        >
                          <Download className="w-3.5 h-3.5 text-[#a8a0b8]" aria-hidden="true" />
                          <span>CSV</span>
                        </button>

                        <button
                          type="button"
                          disabled={isExportingXlsx || exportRows.length === 0}
                          onClick={async () => {
                            if (isExportingXlsx || exportRows.length === 0) return;
                            cyberAudio.playClick();
                            setIsExportingXlsx(true);
                            try {
                              const file = await exportAttendanceXlsx(exportRows, eventExportMeta);
                              cyberAudio.playChime(659, 0.25);
                              if (onShowToast) onShowToast(`Excel exported: ${file}`);
                            } catch (err) {
                              console.error('[CODX XLSX Export]', err);
                              if (onShowToast) onShowToast(err?.message || 'Excel export failed. Try CSV fallback.');
                            } finally {
                              setIsExportingXlsx(false);
                            }
                          }}
                          title={`Export styled 2-sheet Excel workbook (${scopeNote})`}
                          className="h-8 px-3 rounded-lg bg-[#d9b85b]/15 hover:bg-[#d9b85b]/25 border border-[#d9b85b]/45 text-[#e5c870] text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap"
                        >
                          {isExportingXlsx ? (
                            <>
                              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                              <span>Generating...</span>
                            </>
                          ) : (
                            <>
                              <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Export .xlsx</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    <div className="text-[11px] text-[#766e88]">
                      Export scope: <span className="text-[#a8a0b8]">{scopeNote}</span> &middot; Asia/Manila (12h)
                    </div>
                  </div>
                );
              })()}

              {/* Filter, Status, Client-Side Sort & Search */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 text-xs">
                <div className="sm:col-span-5 relative">
                  <Search className="w-3.5 h-3.5 text-[#766e88] absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    aria-label="Search attendees"
                    placeholder="Search ID, name, section..."
                    className="glass-input w-full pl-8 pr-3 h-9"
                  />
                </div>

                <div className="sm:col-span-2">
                  <select
                    value={courseFilter}
                    onChange={(e) => setCourseFilter(e.target.value)}
                    aria-label="Filter by course"
                    className="glass-input w-full px-2 h-9 bg-[#090510]"
                  >
                    {coursesFilterOptions.map((c) => (
                      <option key={c} value={c}>
                        {c === 'ALL' ? 'All courses' : c}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    aria-label="Filter by attendance status"
                    className="glass-input w-full px-2 h-9 bg-[#090510]"
                  >
                    <option value="ALL">All status</option>
                    <option value="checked_in">Still in</option>
                    <option value="checked_out">Checked out</option>
                  </select>
                </div>

                <div className="sm:col-span-3">
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value)}
                    aria-label="Sort attendees"
                    className="glass-input w-full px-2 h-9 bg-[#090510]"
                  >
                    <option value="newest">Newest first</option>
                    <option value="oldest">Oldest first</option>
                    <option value="name-asc">Name A-Z</option>
                    <option value="name-desc">Name Z-A</option>
                    <option value="student-id">Student ID</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Inline Quick-Undo Check-Out Bar */}
            {undoBanner && (
              <div
                role="status"
                aria-live="polite"
                className="mx-4 mt-3 px-3.5 py-2 rounded-lg bg-emerald-500/[0.08] border border-emerald-400/30 text-emerald-200 text-xs flex flex-wrap items-center justify-between gap-2"
              >
                <span className="min-w-0 break-words">
                  Checked out <strong className="text-[#f3f1f7]">{undoBanner.row.name || undoBanner.row.studentId}</strong> at <span className="admin-mono">{undoBanner.timeLabel}</span>.
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={isDestructiveLocked}
                    onClick={() => handleUndoCheckOut(undoBanner.row)}
                    className="h-7 px-2.5 rounded-md bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/35 text-emerald-100 font-medium text-xs flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    <Undo2 className="w-3 h-3" aria-hidden="true" />
                    <span>Undo</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setUndoBanner(null)}
                    aria-label="Dismiss undo notice"
                    className="p-1 text-emerald-200/70 hover:text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}

            {/* Live Attendance Table (Desktop Table + Mobile Stacked Cards) */}
            <div>
              {isListPaused && (
                <div className="px-4 py-2 bg-amber-500/[0.08] border-b border-amber-400/20 text-xs text-amber-200 flex items-center justify-between">
                  <span>Live listener paused (0 Firestore list reads while paused).</span>
                  <button
                    type="button"
                    onClick={() => setIsListPaused(false)}
                    className="underline font-medium cursor-pointer"
                  >
                    Resume
                  </button>
                </div>
              )}

              {isLoadingAttendance && checkIns.length === 0 ? (
                <div className="p-10 text-center text-xs text-[#766e88]">
                  Loading attendance for <span className="admin-mono text-[#a8a0b8]">{selectedEvent.id}</span>...
                </div>
              ) : displayedCheckIns.length === 0 ? (
                <div className="p-10 text-center text-xs text-[#766e88]">
                  No attendees match your filter yet.
                </div>
              ) : (
                <>
                  {/* Desktop Table */}
                  <div className="hidden md:block overflow-x-auto max-h-[500px] overflow-y-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead className="bg-[#0d0816] border-b border-white/[0.06] text-[11px] uppercase tracking-wider font-medium text-[#766e88] sticky top-0 z-10">
                        <tr>
                          <th className="px-4 py-2.5 font-medium whitespace-nowrap">Student ID</th>
                          <th className="px-3 py-2.5 font-medium">Name</th>
                          <th className="px-3 py-2.5 font-medium whitespace-nowrap">Course / Sec</th>
                          <th className="px-3 py-2.5 font-medium whitespace-nowrap">Checked In</th>
                          <th className="px-3 py-2.5 font-medium whitespace-nowrap">Checked Out</th>
                          <th className="px-4 py-2.5 font-medium text-right whitespace-nowrap">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/[0.05]">
                        {displayedCheckIns.map((row) => {
                          const isOut = row.status === 'checked_out';
                          return (
                            <tr
                              key={row.id}
                              className={
                                isOut
                                  ? 'bg-emerald-500/[0.06] border-l-2 border-l-emerald-400/70 hover:bg-emerald-500/[0.09] transition-colors'
                                  : 'hover:bg-white/[0.025] transition-colors'
                              }
                            >
                              <td className="px-4 py-2.5 admin-mono text-[#d9b85b] font-medium whitespace-nowrap">
                                {row.studentId}
                              </td>
                              <td className="px-3 py-2.5 text-[#f3f1f7]">
                                <div className="flex flex-wrap items-center gap-1.5 font-medium">
                                  <span>{row.name || 'Walk-in'}</span>
                                  {row.source === 'manual' && (
                                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-white/[0.05] border border-white/[0.08] text-[#a8a0b8] font-normal">
                                      Manual
                                    </span>
                                  )}
                                </div>
                                {((row.role && row.role !== 'Attendee / Non-Member') ||
                                  (row.scannedBy && row.scannedBy !== 'CODXADMIN')) && (
                                  <div className="text-[11px] text-[#766e88] flex flex-wrap items-center gap-x-1.5">
                                    {row.role && row.role !== 'Attendee / Non-Member' && (
                                      <span>{row.role}</span>
                                    )}
                                    {row.role && row.role !== 'Attendee / Non-Member' && row.scannedBy && row.scannedBy !== 'CODXADMIN' && (
                                      <span aria-hidden="true">&middot;</span>
                                    )}
                                    {row.scannedBy && row.scannedBy !== 'CODXADMIN' && (
                                      <span>by {row.scannedBy}</span>
                                    )}
                                  </div>
                                )}
                              </td>
                              <td className="px-3 py-2.5 text-[#a8a0b8] whitespace-nowrap">
                                {row.course} &middot; {row.section}
                              </td>
                              <td
                                className="px-3 py-2.5 whitespace-nowrap"
                                title={`${formatTimeSafe(row?.checkedInAt || row?.clientCheckedInAt, !row?.checkedInAt && !row?.clientCheckedInAt && row?.hasPendingWrites)} (${formatDateSafe(row?.checkedInAt || row?.clientCheckedInAt, !row?.checkedInAt && !row?.clientCheckedInAt && row?.hasPendingWrites)})${row?.scannedBy ? ` | by ${row.scannedBy}` : ''}`}
                              >
                                <div className="leading-tight admin-mono text-[#e8e4f0]">
                                  <span>{formatTimeSafe(row?.checkedInAt || row?.clientCheckedInAt, !row?.checkedInAt && !row?.clientCheckedInAt && row?.hasPendingWrites)}</span>
                                  {row?.hasPendingWrites && (
                                    <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-200 font-sans">
                                      Syncing
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] text-[#766e88]">
                                  {formatDateSafe(row?.checkedInAt || row?.clientCheckedInAt, !row?.checkedInAt && !row?.clientCheckedInAt && row?.hasPendingWrites)}
                                </div>
                              </td>
                              <td className="px-3 py-2.5 whitespace-nowrap">
                                {isOut ? (
                                  <div className="leading-tight space-y-0.5">
                                    <div className="flex items-center gap-1.5 admin-mono text-[#6ee7b7] font-medium">
                                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400/80 shrink-0" aria-hidden="true" />
                                      <span>{formatTimeSafe(row?.checkedOutAt || row?.checkedOutAtIso)}</span>
                                    </div>
                                    <div className="text-[11px] text-emerald-300/65">
                                      {formatDateSafe(row?.checkedOutAt || row?.checkedOutAtIso)}
                                    </div>
                                  </div>
                                ) : (
                                  <span className="text-[#766e88] admin-mono">--</span>
                                )}
                              </td>
                              <td className="px-4 py-2.5 text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-1">
                                  {!isOut ? (
                                    <button
                                      type="button"
                                      disabled={isDestructiveLocked}
                                      onClick={() => handleQuickCheckOut(row)}
                                      title="Stamp check-out time (stays in roster & exports)"
                                      aria-label={`Check out ${row.name || row.studentId}`}
                                      className="inline-flex items-center justify-center gap-1 h-7 px-2.5 rounded-md bg-white/[0.04] hover:bg-emerald-500/[0.15] border border-white/[0.09] hover:border-emerald-400/35 text-[#e8e4f0] hover:text-[#6ee7b7] text-[11px] font-medium cursor-pointer disabled:opacity-40 transition-colors"
                                    >
                                      <LogOut className="w-3 h-3 shrink-0" aria-hidden="true" />
                                      <span>Check Out</span>
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      disabled={isDestructiveLocked}
                                      onClick={() => handleUndoCheckOut(row)}
                                      title="Clear accidental check-out (preserves check-in time)"
                                      aria-label={`Undo check out for ${row.name || row.studentId}`}
                                      className="inline-flex items-center justify-center gap-1 h-7 px-2.5 rounded-md bg-white/[0.04] hover:bg-amber-500/[0.15] border border-white/[0.09] hover:border-amber-400/35 text-[#a8a0b8] hover:text-amber-200 text-[11px] font-medium cursor-pointer disabled:opacity-40 transition-colors"
                                    >
                                      <Undo2 className="w-3 h-3 shrink-0" aria-hidden="true" />
                                      <span>Undo Out</span>
                                    </button>
                                  )}

                                  <button
                                    type="button"
                                    disabled={isDestructiveLocked}
                                    onClick={() => {
                                      cyberAudio.playClick();
                                      setArchiveAttendeeTarget(row);
                                    }}
                                    title="Step 1 of 2: Move attendee to Archive / Trash"
                                    aria-label={`Delete ${row.name || row.studentId}`}
                                    className="inline-flex items-center justify-center gap-1 h-7 px-2 rounded-md text-[#766e88] hover:text-rose-300 hover:bg-rose-500/[0.12] border border-transparent hover:border-rose-500/25 text-[11px] font-medium cursor-pointer disabled:opacity-40 transition-colors"
                                  >
                                    <Trash2 className="w-3 h-3 shrink-0" aria-hidden="true" />
                                    <span>Delete</span>
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile Stacked Cards (zero horizontal overflow at 320px-440px) */}
                  <div className="md:hidden divide-y divide-white/[0.05] max-h-[500px] overflow-y-auto">
                    {displayedCheckIns.map((row) => {
                      const isOut = row.status === 'checked_out';
                      return (
                        <div
                          key={row.id}
                          className={`p-3.5 text-xs space-y-2.5 min-w-0 ${
                            isOut ? 'bg-emerald-500/[0.06] border-l-2 border-l-emerald-400/70' : ''
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2 min-w-0">
                            <div className="min-w-0 space-y-0.5">
                              <div className="text-[#f3f1f7] font-medium break-words flex flex-wrap items-center gap-1.5">
                                <span>{row.name || 'Walk-in'}</span>
                                {row.source === 'manual' && (
                                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-white/[0.05] border border-white/[0.08] text-[#a8a0b8] font-normal">
                                    Manual
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] admin-mono text-[#d9b85b] font-medium break-all">
                                {row.studentId}
                              </div>
                              <div className="text-[11px] text-[#766e88]">
                                {row.course} &middot; {row.section}
                                {row.scannedBy && row.scannedBy !== 'CODXADMIN' && (
                                  <span> &middot; by {row.scannedBy}</span>
                                )}
                              </div>
                            </div>
                            {isOut && (
                              <span className="shrink-0 inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded-full bg-emerald-500/[0.12] border border-emerald-400/30 text-[#6ee7b7] font-medium">
                                <span className="w-1 h-1 rounded-full bg-emerald-400" aria-hidden="true" />
                                Out
                              </span>
                            )}
                          </div>

                          <div className="grid grid-cols-2 gap-2 text-[11px] bg-black/25 rounded-lg p-2 border border-white/[0.05]">
                            <div className="min-w-0">
                              <span className="text-[#766e88] block text-[10px] uppercase tracking-wider">In</span>
                              <span className="admin-mono text-[#e8e4f0] block">
                                {formatTimeSafe(row?.checkedInAt || row?.clientCheckedInAt, !row?.checkedInAt && !row?.clientCheckedInAt && row?.hasPendingWrites)}
                              </span>
                              <span className="text-[#766e88] block text-[10px]">
                                {formatDateSafe(row?.checkedInAt || row?.clientCheckedInAt, !row?.checkedInAt && !row?.clientCheckedInAt && row?.hasPendingWrites)}
                              </span>
                            </div>
                            <div className="min-w-0">
                              <span className="text-[#766e88] block text-[10px] uppercase tracking-wider">Out</span>
                              {isOut ? (
                                <>
                                  <span className="admin-mono text-[#6ee7b7] block">
                                    {formatTimeSafe(row?.checkedOutAt || row?.checkedOutAtIso)}
                                  </span>
                                  <span className="text-emerald-300/65 block text-[10px]">
                                    {formatDateSafe(row?.checkedOutAt || row?.checkedOutAtIso)}
                                  </span>
                                </>
                              ) : (
                                <span className="admin-mono text-[#766e88] block">--</span>
                              )}
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-2">
                            {!isOut ? (
                              <button
                                type="button"
                                disabled={isDestructiveLocked}
                                onClick={() => handleQuickCheckOut(row)}
                                className="h-9 px-2.5 rounded-lg bg-white/[0.04] hover:bg-emerald-500/[0.15] border border-white/[0.09] text-[#e8e4f0] text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40"
                              >
                                <LogOut className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                <span>Check Out</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={isDestructiveLocked}
                                onClick={() => handleUndoCheckOut(row)}
                                className="h-9 px-2.5 rounded-lg bg-white/[0.04] hover:bg-amber-500/[0.15] border border-white/[0.09] text-[#a8a0b8] text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40"
                              >
                                <Undo2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                <span>Undo Out</span>
                              </button>
                            )}

                            <button
                              type="button"
                              disabled={isDestructiveLocked}
                              onClick={() => {
                                cyberAudio.playClick();
                                setArchiveAttendeeTarget(row);
                              }}
                              className="h-9 px-2.5 rounded-lg bg-transparent hover:bg-rose-500/[0.12] border border-white/[0.08] text-[#a8a0b8] hover:text-rose-300 text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40"
                            >
                              <Trash2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              <span>Delete</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>

            {/* Quiet Collapsible Archive / Trash Drawer (ONLY status === 'archived' rows) */}
            <div className="border-t border-white/[0.06] text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-[#0d0816]">
                <button
                  type="button"
                  aria-expanded={showTrashSection}
                  onClick={() => {
                    cyberAudio.playClick();
                    setShowTrashSection((prev) => !prev);
                  }}
                  className="flex items-center gap-2 text-[#a8a0b8] hover:text-[#f3f1f7] font-medium cursor-pointer transition-colors"
                >
                  {showTrashSection ? (
                    <ChevronUp className="w-3.5 h-3.5 text-[#a8a0b8]" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5 text-[#766e88]" aria-hidden="true" />
                  )}
                  <span>Archive / Trash ({archivedCheckIns.length})</span>
                </button>
                <span className="text-[11px] text-[#766e88]">
                  Excluded from roster &amp; exports
                </span>
              </div>

              {showTrashSection && (
                <div className="border-t border-white/[0.06]">
                  {archivedCheckIns.length === 0 ? (
                    <div className="p-5 text-center text-xs text-[#766e88]">
                      Archive / Trash is empty for this event.
                    </div>
                  ) : (
                    <div className="overflow-x-auto max-h-[300px] overflow-y-auto divide-y divide-white/[0.05]">
                      {archivedCheckIns.map((row) => (
                        <div
                          key={row.id}
                          className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 hover:bg-white/[0.02] min-w-0"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <div className="text-[#f3f1f7] font-medium break-words">
                              {row.name || 'Walk-in'}
                            </div>
                            <div className="text-[11px] text-[#766e88] break-all">
                              <span className="admin-mono text-[#d9b85b]">{row.studentId}</span> &middot; {row.course} {row.section}
                            </div>
                            <div className="text-[11px] text-[#766e88] flex flex-wrap gap-x-3 gap-y-0.5 admin-mono">
                              <span>In {formatTimeSafe(row?.checkedInAt || row?.clientCheckedInAt)}</span>
                              {(row?.checkedOutAt || row?.checkedOutAtIso) && (
                                <span className="text-[#6ee7b7]">
                                  Out {formatTimeSafe(row?.checkedOutAt || row?.checkedOutAtIso)}
                                </span>
                              )}
                              <span className="text-rose-300/80">
                                Trashed {formatTimeSafe(row?.archivedAt || row?.archivedAtIso)}
                              </span>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              disabled={isDestructiveLocked}
                              onClick={() => handleRestoreArchivedAttendee(row)}
                              className="h-7 px-2.5 rounded-md bg-white/[0.04] hover:bg-emerald-500/[0.15] border border-white/[0.09] hover:border-emerald-400/35 text-[#e8e4f0] hover:text-[#6ee7b7] font-medium text-[11px] inline-flex items-center gap-1 cursor-pointer disabled:opacity-40 transition-colors"
                            >
                              <RotateCcw className="w-3 h-3" aria-hidden="true" />
                              <span>Restore</span>
                            </button>
                            <button
                              type="button"
                              disabled={isDestructiveLocked}
                              onClick={() => {
                                cyberAudio.playClick();
                                setDeleteAttendeeInput('');
                                setDeleteAttendeeTarget(row);
                              }}
                              className="h-7 px-2.5 rounded-md text-[#766e88] hover:text-rose-300 hover:bg-rose-500/[0.12] border border-transparent hover:border-rose-500/25 font-medium text-[11px] inline-flex items-center gap-1 cursor-pointer disabled:opacity-40 transition-colors"
                            >
                              <Trash2 className="w-3 h-3" aria-hidden="true" />
                              <span>Delete permanently</span>
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL 1: CREATE / EDIT EVENT */}
      <ModalPortal
        isOpen={eventModalState.open}
        onClose={() => setEventModalState({ open: false, mode: 'create', originalId: '' })}
        ariaLabelledBy="event-modal-heading"
      >
        <div className="admin-modal admin-modal-card max-w-lg w-full p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-white/[0.07]">
            <h3 id="event-modal-heading" className="font-['Space_Grotesk'] font-semibold text-base text-[#f3f1f7]">
              {eventModalState.mode === 'create' ? 'New event' : 'Edit event'}
            </h3>
            <button
              type="button"
              onClick={() => setEventModalState({ open: false, mode: 'create', originalId: '' })}
              aria-label="Close event dialog"
              className="w-7 h-7 rounded-md hover:bg-white/[0.07] text-[#a8a0b8] hover:text-[#f3f1f7] flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          {eventModalError && (
            <div role="alert" className="p-3 rounded-lg bg-rose-500/[0.08] border border-rose-500/25 text-rose-200 text-xs">
              {eventModalError}
            </div>
          )}

          <form onSubmit={handleSaveEventModal} className="space-y-3.5 text-xs">
            <div>
              <label htmlFor="modal-ev-title" className="text-[#a8a0b8] font-medium block mb-1.5">Event title <span className="text-rose-400">*</span></label>
              <input
                id="modal-ev-title"
                type="text"
                required
                maxLength={120}
                value={eventModalForm.title}
                onChange={(e) => {
                  const nextTitle = e.target.value;
                  setEventModalForm((prev) => ({
                    ...prev,
                    title: nextTitle,
                    id:
                      eventModalState.mode === 'create' && !idTouchedManually
                        ? nextTitle.trim().toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 64)
                        : prev.id
                  }));
                }}
                placeholder="e.g. CODX General Assembly 2026"
                className="glass-input w-full px-3 h-10"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="modal-ev-id" className="text-[#a8a0b8] font-medium">Event ID slug <span className="text-rose-400">*</span></label>
                {eventModalState.mode === 'edit' && (
                  <span className="text-[11px] text-[#766e88]">Locked</span>
                )}
              </div>
              <input
                id="modal-ev-id"
                type="text"
                required
                disabled={eventModalState.mode === 'edit'}
                value={eventModalForm.id}
                onChange={(e) => {
                  setIdTouchedManually(true);
                  setEventModalForm((prev) => ({ ...prev, id: e.target.value }));
                }}
                placeholder="codx-general-assembly-2026"
                className="glass-input admin-mono w-full px-3 h-10 disabled:opacity-60"
              />
              {eventModalState.mode === 'edit' && (
                <p className="text-[11px] text-[#766e88] mt-1">
                  Event ID slug is locked after creation so recorded check-ins are never orphaned.
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="modal-ev-date" className="text-[#a8a0b8] font-medium block mb-1.5">Date / schedule</label>
                <input
                  id="modal-ev-date"
                  type="text"
                  maxLength={80}
                  value={eventModalForm.dateLabel}
                  onChange={(e) => setEventModalForm((prev) => ({ ...prev, dateLabel: e.target.value }))}
                  placeholder="Dec 20, 2026 · 1pm"
                  className="glass-input w-full px-3 h-10"
                />
              </div>

              <div>
                <label htmlFor="modal-ev-venue" className="text-[#a8a0b8] font-medium block mb-1.5">Venue</label>
                <input
                  id="modal-ev-venue"
                  type="text"
                  maxLength={120}
                  value={eventModalForm.venue}
                  onChange={(e) => setEventModalForm((prev) => ({ ...prev, venue: e.target.value }))}
                  placeholder="FEU Diliman"
                  className="glass-input w-full px-3 h-10"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-white/[0.07]">
              <button
                type="button"
                onClick={() => setEventModalState({ open: false, mode: 'create', originalId: '' })}
                className="h-9 px-3.5 rounded-lg bg-white/[0.03] hover:bg-white/[0.07] border border-white/[0.1] text-[#e8e4f0] font-medium cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isMutatingEvent}
                className="h-9 px-4 rounded-lg btn-primary-purple font-medium cursor-pointer disabled:opacity-50"
              >
                {isMutatingEvent ? 'Saving...' : eventModalState.mode === 'create' ? 'Create event' : 'Save changes'}
              </button>
            </div>
          </form>
        </div>
      </ModalPortal>

      {/* MODAL 2A: STEP 1 ARCHIVE EVENT CONFIRMATION (Active -> Archived, never deletes) */}
      <ModalPortal
        isOpen={Boolean(archiveConfirmEvent)}
        onClose={() => { if (!isMutatingEvent) setArchiveConfirmEvent(null); }}
        ariaLabelledBy="archive-event-heading"
      >
        {archiveConfirmEvent?.event && (
          <div className="admin-modal admin-modal-card max-w-md w-full p-5 sm:p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-amber-500/[0.12] border border-amber-400/25 flex items-center justify-center text-[#d9b85b] shrink-0">
                  <Archive className="w-4 h-4" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h3 id="archive-event-heading" className="font-['Space_Grotesk'] font-semibold text-sm text-[#f3f1f7]">
                    {archiveConfirmEvent.viaDelete ? 'Step 1 of 2: Move to archived?' : 'Archive this event?'}
                  </h3>
                  <div className="text-[11px] admin-mono text-[#766e88] truncate">{archiveConfirmEvent.event.id}</div>
                </div>
              </div>
              <button
                type="button"
                disabled={isMutatingEvent}
                onClick={() => setArchiveConfirmEvent(null)}
                aria-label="Cancel archive"
                className="w-7 h-7 rounded-md hover:bg-white/[0.07] text-[#a8a0b8] hover:text-[#f3f1f7] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="p-3.5 rounded-lg bg-black/35 border border-white/[0.07] text-xs text-[#a8a0b8] space-y-2 leading-relaxed">
              <div>
                Event: <strong className="text-[#f3f1f7]">{archiveConfirmEvent.event.title}</strong>
              </div>
              <p>
                This moves the event to Archived on the server (it will NOT be permanently deleted). If it is live on the public banner, the banner turns off. All attendance check-ins remain untouched.
              </p>
              {archiveConfirmEvent.viaDelete && (
                <p className="text-amber-200/85">
                  To permanently delete an event listing later, open the <strong>Archived</strong> tab and click <strong>Delete permanently</strong>.
                </p>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={isMutatingEvent}
                onClick={() => setArchiveConfirmEvent(null)}
                className="h-9 px-3.5 rounded-lg bg-white/[0.03] hover:bg-white/[0.07] border border-white/[0.1] text-[#e8e4f0] font-medium text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDestructiveLocked}
                onClick={handleConfirmArchiveEvent}
                className="h-9 px-3.5 rounded-lg bg-[#d9b85b] hover:bg-[#e5c870] text-[#090510] font-semibold text-xs cursor-pointer disabled:opacity-50"
              >
                {isMutatingEvent ? 'Archiving...' : 'Move to archived'}
              </button>
            </div>
          </div>
        )}
      </ModalPortal>

      {/* MODAL 2B: STEP 2 PERMANENT DELETE CONFIRMATION (Archived only, requires exact Event ID) */}
      <ModalPortal
        isOpen={Boolean(deleteTargetEvent)}
        onClose={() => {
          if (!isMutatingEvent) {
            setDeleteTargetEvent(null);
            setDeleteConfirmInput('');
          }
        }}
        ariaLabelledBy="delete-event-heading"
      >
        {deleteTargetEvent && (
          <div className="admin-modal admin-modal-card max-w-md w-full p-5 sm:p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-rose-500/[0.12] border border-rose-500/25 flex items-center justify-center text-rose-300 shrink-0">
                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                </div>
                <div>
                  <h3 id="delete-event-heading" className="font-['Space_Grotesk'] font-semibold text-sm text-[#f3f1f7]">
                    Step 2 of 2: Delete permanently?
                  </h3>
                  <div className="text-[11px] text-rose-300/80">Archived event removal</div>
                </div>
              </div>
              <button
                type="button"
                disabled={isMutatingEvent}
                onClick={() => {
                  setDeleteTargetEvent(null);
                  setDeleteConfirmInput('');
                }}
                aria-label="Cancel delete"
                className="w-7 h-7 rounded-md hover:bg-white/[0.07] text-[#a8a0b8] hover:text-[#f3f1f7] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="p-3.5 rounded-lg bg-black/35 border border-white/[0.07] text-xs text-[#a8a0b8] space-y-2.5 leading-relaxed">
              <div>
                Event: <strong className="text-[#f3f1f7]">{deleteTargetEvent.title}</strong>
              </div>
              <div className="flex items-center justify-between gap-2 p-2 rounded-md bg-white/[0.03] border border-white/[0.08]">
                <code className="admin-mono text-rose-200 break-all">{deleteTargetEvent.id}</code>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(deleteTargetEvent.id).then(
                      () => { if (onShowToast) onShowToast(`Copied Event ID: ${deleteTargetEvent.id}`); },
                      () => {}
                    );
                  }}
                  className="px-2 py-1 rounded bg-white/[0.07] hover:bg-white/[0.12] text-[11px] text-[#f3f1f7] shrink-0 cursor-pointer"
                >
                  Copy ID
                </button>
              </div>
              <div>
                Loaded attendance:{' '}
                <strong className="text-[#f3f1f7]">
                  {selectedEventId === deleteTargetEvent.id
                    ? `${checkIns.length} loaded check-in(s)`
                    : 'Not currently selected (0 extra reads)'}
                </strong>
              </div>
              <p>
                Deleting removes this event listing from <code className="admin-mono text-[#d9b85b]">/admin</code> only. Active and checked-out <code className="admin-mono text-[#d9b85b]">events/{deleteTargetEvent.id}/checkins</code> rows stay locked by Firestore rules (only rows moved to Archive / Trash can be deleted permanently) unless purged manually in the Firebase Console.
              </p>
            </div>

            <div className="space-y-1.5 text-xs">
              <label htmlFor="confirm-delete-event-id" className="text-[#a8a0b8] block">
                Type exact Event ID to confirm:
              </label>
              <input
                id="confirm-delete-event-id"
                type="text"
                autoComplete="off"
                value={deleteConfirmInput}
                onChange={(e) => setDeleteConfirmInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') e.preventDefault();
                }}
                placeholder={deleteTargetEvent.id}
                className="glass-input admin-mono w-full px-3 h-10"
              />
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={isMutatingEvent}
                onClick={() => {
                  setDeleteTargetEvent(null);
                  setDeleteConfirmInput('');
                }}
                className="h-9 px-3.5 rounded-lg bg-white/[0.03] hover:bg-white/[0.07] border border-white/[0.1] text-[#e8e4f0] font-medium text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDestructiveLocked || deleteConfirmInput.trim() !== deleteTargetEvent.id}
                onClick={handleConfirmDeleteEvent}
                className="h-9 px-3.5 rounded-lg bg-rose-600/90 hover:bg-rose-500 text-white font-medium text-xs cursor-pointer disabled:opacity-40"
              >
                {isMutatingEvent ? 'Deleting...' : 'Delete permanently'}
              </button>
            </div>
          </div>
        )}
      </ModalPortal>

      {/* MODAL 4A: STEP 1 MOVE ATTENDEE TO ARCHIVE / TRASH */}
      <ModalPortal
        isOpen={Boolean(archiveAttendeeTarget)}
        onClose={() => { if (!isMutatingCheckIn) setArchiveAttendeeTarget(null); }}
        ariaLabelledBy="archive-attendee-heading"
      >
        {archiveAttendeeTarget && (
          <div className="admin-modal admin-modal-card max-w-md w-full p-5 sm:p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-amber-500/[0.12] border border-amber-400/25 flex items-center justify-center text-[#d9b85b] shrink-0">
                  <Archive className="w-4 h-4" aria-hidden="true" />
                </div>
                <div>
                  <h3 id="archive-attendee-heading" className="font-['Space_Grotesk'] font-semibold text-sm text-[#f3f1f7]">
                    Move to Archive / Trash? -- Step 1 of 2
                  </h3>
                  <div className="text-[11px] text-[#766e88]">Not permanently deleted yet</div>
                </div>
              </div>
              <button
                type="button"
                disabled={isMutatingCheckIn}
                onClick={() => setArchiveAttendeeTarget(null)}
                aria-label="Cancel move to trash"
                className="w-7 h-7 rounded-md hover:bg-white/[0.07] text-[#a8a0b8] hover:text-[#f3f1f7] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="p-3.5 rounded-lg bg-black/35 border border-white/[0.07] text-xs text-[#a8a0b8] space-y-2 leading-relaxed">
              <div className="font-['Space_Grotesk'] font-semibold text-sm text-[#f3f1f7]">
                {archiveAttendeeTarget.name || 'Walk-in'}
              </div>
              <div className="text-[11px]">
                <span className="admin-mono text-[#d9b85b]">{archiveAttendeeTarget.studentId}</span> &middot; {archiveAttendeeTarget.course} {archiveAttendeeTarget.section}
              </div>
              <div className="text-[11px] text-[#766e88] space-y-0.5">
                <div>
                  Checked in: <span className="admin-mono text-[#e8e4f0]">{formatTimeSafe(archiveAttendeeTarget.checkedInAt || archiveAttendeeTarget.clientCheckedInAt)}</span> ({formatDateSafe(archiveAttendeeTarget.checkedInAt || archiveAttendeeTarget.clientCheckedInAt)})
                </div>
                {(archiveAttendeeTarget.checkedOutAt || archiveAttendeeTarget.checkedOutAtIso) && (
                  <div className="text-[#6ee7b7]">
                    Checked out: <span className="admin-mono">{formatTimeSafe(archiveAttendeeTarget.checkedOutAt || archiveAttendeeTarget.checkedOutAtIso)}</span> ({formatDateSafe(archiveAttendeeTarget.checkedOutAt || archiveAttendeeTarget.checkedOutAtIso)})
                  </div>
                )}
              </div>
              <p className="pt-2 border-t border-white/[0.06]">
                This removes the attendee from the main roster and exports and moves them to Archive / Trash (NOT permanently deleted yet). You can restore them anytime or permanently delete them from Archive / Trash.
              </p>
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={isMutatingCheckIn}
                onClick={() => setArchiveAttendeeTarget(null)}
                className="h-9 px-3.5 rounded-lg bg-white/[0.03] hover:bg-white/[0.07] border border-white/[0.1] text-[#e8e4f0] font-medium text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDestructiveLocked}
                onClick={handleConfirmArchiveAttendee}
                className="h-9 px-3.5 rounded-lg bg-[#d9b85b] hover:bg-[#e5c870] text-[#090510] font-semibold text-xs cursor-pointer disabled:opacity-50"
              >
                {isMutatingCheckIn ? 'Moving...' : 'Move to Trash'}
              </button>
            </div>
          </div>
        )}
      </ModalPortal>

      {/* MODAL 4B: STEP 2 PERMANENT DELETE CHECKED-OUT ATTENDEE */}
      <ModalPortal
        isOpen={Boolean(deleteAttendeeTarget)}
        onClose={() => {
          if (!isMutatingCheckIn) {
            setDeleteAttendeeTarget(null);
            setDeleteAttendeeInput('');
          }
        }}
        ariaLabelledBy="delete-attendee-heading"
      >
        {deleteAttendeeTarget && (
          <div className="admin-modal admin-modal-card max-w-md w-full p-5 sm:p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-rose-500/[0.12] border border-rose-500/25 flex items-center justify-center text-rose-300 shrink-0">
                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                </div>
                <div>
                  <h3 id="delete-attendee-heading" className="font-['Space_Grotesk'] font-semibold text-sm text-[#f3f1f7]">
                    Delete attendee permanently?
                  </h3>
                  <div className="text-[11px] text-rose-300/80">Step 2 of 2 (cannot be undone)</div>
                </div>
              </div>
              <button
                type="button"
                disabled={isMutatingCheckIn}
                onClick={() => {
                  setDeleteAttendeeTarget(null);
                  setDeleteAttendeeInput('');
                }}
                aria-label="Cancel permanent delete"
                className="w-7 h-7 rounded-md hover:bg-white/[0.07] text-[#a8a0b8] hover:text-[#f3f1f7] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="p-3.5 rounded-lg bg-black/35 border border-white/[0.07] text-xs text-[#a8a0b8] space-y-2.5 leading-relaxed">
              <div>
                Attendee: <strong className="text-[#f3f1f7]">{deleteAttendeeTarget.name || 'Walk-in'}</strong>
              </div>
              <div className="text-[11px]">
                Event ID: <code className="admin-mono text-[#d9b85b]">{selectedEventId}</code>
              </div>
              <div className="flex items-center justify-between gap-2 p-2 rounded-md bg-white/[0.03] border border-white/[0.08]">
                <code className="admin-mono text-rose-200 break-all">{normalizeStudentId(deleteAttendeeTarget.studentId || deleteAttendeeTarget.id)}</code>
                <button
                  type="button"
                  onClick={() => {
                    const idStr = normalizeStudentId(deleteAttendeeTarget.studentId || deleteAttendeeTarget.id);
                    navigator.clipboard?.writeText(idStr).then(
                      () => { if (onShowToast) onShowToast(`Copied Student ID: ${idStr}`); },
                      () => {}
                    );
                  }}
                  className="px-2 py-1 rounded bg-white/[0.07] hover:bg-white/[0.12] text-[11px] text-[#f3f1f7] shrink-0 cursor-pointer"
                >
                  Copy ID
                </button>
              </div>
              <p>
                This permanently deletes the archived record from Firestore and removes its local WAL backup entry so Sync Now will not restore it.
              </p>
            </div>

            <div className="space-y-1.5 text-xs">
              <label htmlFor="confirm-delete-student-id" className="text-[#a8a0b8] block">
                Type exact Student ID to confirm:
              </label>
              <input
                id="confirm-delete-student-id"
                type="text"
                autoComplete="off"
                value={deleteAttendeeInput}
                onChange={(e) => setDeleteAttendeeInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') e.preventDefault();
                }}
                placeholder={normalizeStudentId(deleteAttendeeTarget.studentId || deleteAttendeeTarget.id)}
                className="glass-input admin-mono w-full px-3 h-10"
              />
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={isMutatingCheckIn}
                onClick={() => {
                  setDeleteAttendeeTarget(null);
                  setDeleteAttendeeInput('');
                }}
                className="h-9 px-3.5 rounded-lg bg-white/[0.03] hover:bg-white/[0.07] border border-white/[0.1] text-[#e8e4f0] font-medium text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={
                  isDestructiveLocked ||
                  normalizeStudentId(deleteAttendeeInput) !== normalizeStudentId(deleteAttendeeTarget.studentId || deleteAttendeeTarget.id)
                }
                onClick={handleConfirmDeleteAttendee}
                className="h-9 px-3.5 rounded-lg bg-rose-600/90 hover:bg-rose-500 text-white font-medium text-xs cursor-pointer disabled:opacity-40"
              >
                {isMutatingCheckIn ? 'Deleting...' : 'Delete permanently'}
              </button>
            </div>
          </div>
        )}
      </ModalPortal>

      {/* MODAL 3: EDIT COURSES & BLOCKS PRESETS */}
      <ModalPortal
        isOpen={isOptionsModalOpen}
        onClose={() => setIsOptionsModalOpen(false)}
        ariaLabelledBy="options-modal-heading"
      >
        <div className="admin-modal admin-modal-card max-w-xl w-full p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-white/[0.07]">
            <div>
              <h3 id="options-modal-heading" className="font-['Space_Grotesk'] font-semibold text-base text-[#f3f1f7]">
                Courses &amp; blocks
              </h3>
              <p className="text-xs text-[#766e88]">
                Saved once in <code className="admin-mono text-[#a8a0b8]">site_config/checkin_options</code> for quick manual check-in.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsOptionsModalOpen(false)}
              aria-label="Close courses and blocks editor"
              className="w-7 h-7 rounded-md hover:bg-white/[0.07] text-[#a8a0b8] hover:text-[#f3f1f7] flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          {optionsError && (
            <div role="alert" className="p-2.5 rounded-lg bg-rose-500/[0.08] border border-rose-500/25 text-rose-200 text-xs">
              {optionsError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            {/* Courses */}
            <div className="space-y-2.5">
              <div className="text-[11px] uppercase tracking-wider font-medium text-[#766e88]">
                Courses ({draftCourses.length})
              </div>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  maxLength={24}
                  value={newCourseInput}
                  onChange={(e) => setNewCourseInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddDraftOption('course');
                    }
                  }}
                  placeholder="Add course (e.g. BSCS-SE)"
                  className="glass-input flex-1 min-w-0 px-3 h-9"
                />
                <button
                  type="button"
                  onClick={() => handleAddDraftOption('course')}
                  className="h-9 px-3 rounded-lg btn-glass-gold font-medium cursor-pointer"
                >
                  Add
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5 max-h-48 overflow-y-auto p-2.5 rounded-lg bg-black/30 border border-white/[0.07]">
                {draftCourses.map((c) => (
                  <span
                    key={c}
                    className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md bg-white/[0.05] border border-white/[0.09] text-[#e8e4f0] text-[11px]"
                  >
                    <span>{c}</span>
                    <button
                      type="button"
                      onClick={() => setDraftCourses((prev) => prev.filter((x) => x !== c))}
                      aria-label={`Remove course ${c}`}
                      className="text-[#766e88] hover:text-rose-300 cursor-pointer"
                    >
                      <X className="w-3 h-3" aria-hidden="true" />
                    </button>
                  </span>
                ))}
              </div>
            </div>

            {/* Blocks */}
            <div className="space-y-2.5">
              <div className="text-[11px] uppercase tracking-wider font-medium text-[#766e88]">
                Blocks / sections ({draftBlocks.length})
              </div>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  maxLength={20}
                  value={newBlockInput}
                  onChange={(e) => setNewBlockInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddDraftOption('block');
                    }
                  }}
                  placeholder="Add block (e.g. CS21)"
                  className="glass-input flex-1 min-w-0 px-3 h-9"
                />
                <button
                  type="button"
                  onClick={() => handleAddDraftOption('block')}
                  className="h-9 px-3 rounded-lg btn-glass-gold font-medium cursor-pointer"
                >
                  Add
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5 max-h-48 overflow-y-auto p-2.5 rounded-lg bg-black/30 border border-white/[0.07]">
                {draftBlocks.map((b) => (
                  <span
                    key={b}
                    className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md bg-white/[0.05] border border-white/[0.09] text-[#e8e4f0] text-[11px]"
                  >
                    <span>{b}</span>
                    <button
                      type="button"
                      onClick={() => setDraftBlocks((prev) => prev.filter((x) => x !== b))}
                      aria-label={`Remove block ${b}`}
                      className="text-[#766e88] hover:text-rose-300 cursor-pointer"
                    >
                      <X className="w-3 h-3" aria-hidden="true" />
                    </button>
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-white/[0.07] text-xs">
            <button
              type="button"
              onClick={() => setIsOptionsModalOpen(false)}
              className="h-9 px-3.5 rounded-lg bg-white/[0.03] hover:bg-white/[0.07] border border-white/[0.1] text-[#e8e4f0] font-medium cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={isSavingOptions}
              onClick={handleSaveOptions}
              className="h-9 px-4 rounded-lg btn-primary-purple font-medium cursor-pointer disabled:opacity-50"
            >
              {isSavingOptions ? 'Saving...' : 'Save presets'}
            </button>
          </div>
        </div>
      </ModalPortal>
    </div>
  );
}
