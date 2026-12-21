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
  Wifi,
  WifiOff,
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

  // Scanner & Check-In Entry Mode ('manual' default | 'raw')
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

    try {
      const res = await firebaseData.recordEventCheckIn(
        selectedEventId,
        attendee,
        session?.username || session?.email || 'CODXADMIN',
        { source, knownCheckIns: checkInsRef.current }
      );
      refreshWal(selectedEventId);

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

  const isDestructiveLocked = Boolean(isMutatingEvent || isLoadingEvents || isManualSyncing || syncError);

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

  const coursesFilterOptions = useMemo(() => {
    const set = new Set([
      ...(checkinOptions.courses || []).map((c) => String(c || '').toUpperCase()),
      ...checkIns.map((c) => String(c.course || '').toUpperCase())
    ].filter(Boolean));
    return ['ALL', ...Array.from(set).sort()];
  }, [checkinOptions.courses, checkIns]);

  const displayedCheckIns = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = checkIns.filter((row) => {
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
  }, [checkIns, courseFilter, searchQuery, sortBy]);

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
    <div className="space-y-5">
      {/* Honest Sync Diagnostics & Device Write-Ahead Log Strip */}
      <div className="p-3.5 rounded-2xl bg-white/[0.03] border border-white/10 flex flex-col md:flex-row md:items-center justify-between gap-3 text-[11px] font-mono">
        <div className="flex flex-wrap items-center gap-2.5">
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-bold border ${
              syncBadge.tone === 'live'
                ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'
                : syncBadge.tone === 'error'
                  ? 'bg-rose-500/15 border-rose-400/50 text-rose-200'
                  : 'bg-amber-500/15 border-amber-400/40 text-amber-200'
            }`}
            title={syncError || undefined}
          >
            {isOnline && syncBadge.tone !== 'error' ? (
              <Wifi className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <WifiOff className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>{syncBadge.label}</span>
          </span>

          <span className="text-slate-300 flex items-center gap-2">
            <span>
              Device Backup Log: <strong className="text-[#FFD700]">{walEntries.length}</strong> saved locally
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
                className="underline text-[#FFD700] hover:text-white cursor-pointer"
                title="Download local device WAL backup CSV with Asia/Manila timestamps"
              >
                Backup CSV
              </button>
            )}
          </span>

          <button
            type="button"
            disabled={isManualSyncing}
            onClick={() => {
              cyberAudio.playClick();
              handleForceServerSync({ isAutoWake: false });
            }}
            className="px-2.5 py-1 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 text-slate-200 hover:text-[#FFD700] flex items-center gap-1 cursor-pointer disabled:opacity-50"
            title="Force fresh server sync from Cloud Firestore"
          >
            <RefreshCw className={`w-3 h-3 text-[#FFD700] ${isManualSyncing ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>{isManualSyncing ? 'Syncing...' : 'Sync Now'}</span>
          </button>

          {pendingWalCount > 0 && isOnline && (
            <button
              type="button"
              onClick={async () => {
                const count = await firebaseData.flushPendingWal(selectedEventId);
                refreshWal(selectedEventId);
                if (onShowToast) onShowToast(`Flushed ${count} queued WAL check-in(s).`);
              }}
              className="px-2.5 py-1 rounded-lg bg-[#6D28D9]/40 hover:bg-[#6D28D9]/60 border border-[#FFD700]/40 text-white flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" aria-hidden="true" />
              <span>Retry Upload</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 text-amber-200/90">
          <ShieldAlert className="w-3.5 h-3.5 text-[#FFD700] shrink-0" aria-hidden="true" />
          <span>Do not scan in Incognito/private mode so offline backup logs persist.</span>
        </div>
      </div>

      {syncError && (
        <div role="alert" className="p-3.5 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-200 text-xs font-mono space-y-2.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2 min-w-0">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="min-w-0 space-y-1">
                <div className="break-words">{syncError}</div>
                {syncError.includes('permission-denied') && (
                  <div className="text-[11px] text-rose-200/80">
                    Signed in as: <strong>{session?.email || 'none'}</strong>. Firestore requires UID <code>NvFkQjnn7MPEJT5rXUjUvpF9Fhb2</code> or email <code>codxadmin@codx-fb513.web.app</code>.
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
                  className="px-2.5 py-1 rounded-lg bg-black/35 hover:bg-black/55 border border-white/15 text-slate-200 font-bold cursor-pointer"
                >
                  {showSyncDiag ? 'Hide Diagnostics' : 'Diagnostics'}
                </button>
              )}
              {syncError.includes('permission-denied') && onForceReauth && (
                <button
                  type="button"
                  onClick={onForceReauth}
                  className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white font-bold cursor-pointer"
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
                className="px-2.5 py-1 rounded-lg bg-rose-500/25 hover:bg-rose-500/35 text-white font-bold cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
              >
                <RefreshCw className={`w-3 h-3 ${isManualSyncing ? 'animate-spin' : ''}`} aria-hidden="true" />
                <span>{isManualSyncing ? 'Syncing...' : 'Retry Sync'}</span>
              </button>
            </div>
          </div>

          {showSyncDiag && syncDiag && (
            <div className="p-3 rounded-xl bg-black/55 border border-white/10 text-[11px] text-slate-200 space-y-1 break-all">
              <div><span className="text-slate-400">Failing Path &amp; Op:</span> <span className="text-[#FFD700]">{syncDiag.path} ({syncDiag.operation})</span></div>
              <div><span className="text-slate-400">Error Code &amp; Message:</span> <span className="text-rose-200">{syncDiag.code}: {syncDiag.message}</span></div>
              <div><span className="text-slate-400">Auth UID:</span> <span>{syncDiag.uid}</span></div>
              <div><span className="text-slate-400">Token Claim Email:</span> <span>{syncDiag.claimEmail}</span></div>
              <div><span className="text-slate-400">Token email_verified:</span> <span>{String(syncDiag.emailVerified)}</span></div>
              <div><span className="text-slate-400">Firebase Project ID:</span> <span>{syncDiag.projectId}</span></div>
            </div>
          )}
        </div>
      )}

      {/* 1. MULTI-EVENT LIST MANAGER */}
      <div className="glass-card p-5 rounded-2xl border border-[#FFD700]/30 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <QrCode className="w-4 h-4 text-[#FFD700]" aria-hidden="true" />
              <h4 className="font-mono text-xs font-bold text-white uppercase">
                EVENT CHECK-IN MANAGER
              </h4>
              {activeEventBanner?.active ? (
                <span className="text-[10px] font-mono px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/50 text-emerald-300 font-bold">
                  LIVE PUBLIC BANNER: {activeEventBanner.title}
                </span>
              ) : (
                <span className="text-[10px] font-mono px-2.5 py-0.5 rounded-full bg-white/[0.05] border border-white/15 text-slate-400">
                  PUBLIC BANNER: OFF
                </span>
              )}
            </div>
            <p className="text-[11px] font-mono text-slate-400 mt-1">
              Select any active or archived event to scan check-ins, monitor headcount, or export CSV. Only 1 event can be live on the public banner.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                cyberAudio.playClick();
                setShowSheetsPanel((prev) => !prev);
              }}
              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/15 text-slate-200 hover:text-[#FFD700] font-mono text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
              <span>{showSheetsPanel ? 'Hide Sheets Mirror' : 'Google Sheets Mirror'}</span>
            </button>

            <button
              type="button"
              onClick={openNewEventModal}
              className="min-h-[38px] px-4 py-1.5 rounded-xl btn-primary-purple font-mono text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 text-[#FFD700]" aria-hidden="true" />
              <span>+ New Event</span>
            </button>
          </div>
        </div>

        {/* Active & Draft vs Archived Filter Pills */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-white/[0.08]">
          <div className="flex items-center gap-2" role="tablist" aria-label="Filter events by status">
            <button
              type="button"
              role="tab"
              aria-selected={eventsFilter === 'active'}
              onClick={() => {
                cyberAudio.playClick();
                setEventsFilter('active');
              }}
              className={`min-h-[34px] px-3.5 py-1 rounded-xl font-mono text-xs transition-all cursor-pointer ${
                eventsFilter === 'active'
                  ? 'bg-[#6D28D9] text-white font-bold shadow-[0_0_12px_rgba(109,40,217,0.4)]'
                  : 'bg-white/[0.04] text-slate-300 hover:text-white border border-white/10'
              }`}
            >
              Active &amp; Draft ({activeEvents.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={eventsFilter === 'archived'}
              onClick={() => {
                cyberAudio.playClick();
                setEventsFilter('archived');
              }}
              className={`min-h-[34px] px-3.5 py-1 rounded-xl font-mono text-xs transition-all cursor-pointer ${
                eventsFilter === 'archived'
                  ? 'bg-[#6D28D9] text-white font-bold shadow-[0_0_12px_rgba(109,40,217,0.4)]'
                  : 'bg-white/[0.04] text-slate-300 hover:text-white border border-white/10'
              }`}
            >
              Archived ({archivedEvents.length})
            </button>
          </div>
        </div>

        {/* Events Strip / Cards */}
        {isLoadingEvents && eventsList.length === 0 ? (
          <div className="p-4 rounded-xl bg-black/30 border border-white/10 text-xs font-mono text-slate-400">
            Loading events from Firestore...
          </div>
        ) : visibleEvents.length === 0 ? (
          <div className="p-5 rounded-xl bg-black/30 border border-white/10 text-center space-y-2">
            <Calendar className="w-6 h-6 text-[#FFD700]/70 mx-auto" aria-hidden="true" />
            <div className="text-xs font-mono text-slate-300">
              {eventsFilter === 'archived'
                ? 'No archived events yet.'
                : 'No active events yet. Click "+ New Event" to create one.'}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-[260px] overflow-y-auto pr-1">
            {visibleEvents.map((ev) => {
              const isSelected = selectedEventId === ev.id;
              const isLiveBanner = Boolean(activeEventBanner?.active && activeEventBanner?.id === ev.id);
              const isArchived = ev.status === 'archived';

              return (
                <div
                  key={ev.id}
                  className={`p-3.5 rounded-2xl border transition-all flex flex-col justify-between gap-2.5 ${
                    isSelected
                      ? 'bg-[#170932]/90 border-[#FFD700] shadow-[0_0_18px_rgba(255,215,0,0.16)]'
                      : 'bg-white/[0.02] border-white/10 hover:border-white/25'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <div className="font-['Space_Grotesk'] font-bold text-white text-sm leading-snug">
                        {ev.title}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {isLiveBanner && (
                          <span className="text-[9px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/50 text-emerald-300 font-bold">
                            LIVE BANNER
                          </span>
                        )}
                        {isSelected && (
                          <span className="text-[9px] font-mono px-2 py-0.5 rounded-full bg-[#FFD700]/20 border border-[#FFD700]/50 text-[#FFD700] font-bold">
                            SELECTED
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="text-[11px] font-mono text-purple-300">
                      ID: <code className="text-[#FFD700]">{ev.id}</code>
                    </div>
                    {(ev.dateLabel || ev.venue) && (
                      <div className="text-[11px] font-mono text-slate-400">
                        {[ev.dateLabel, ev.venue].filter(Boolean).join(' • ')}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-white/[0.06] font-mono text-[11px]">
                    <button
                      type="button"
                      onClick={() => {
                        cyberAudio.playClick();
                        setSelectedEventId(ev.id);
                      }}
                      className={`min-h-[32px] px-2.5 py-1 rounded-lg font-bold flex items-center gap-1 cursor-pointer ${
                        isSelected
                          ? 'bg-[#FFD700] text-[#0a0414]'
                          : 'bg-white/[0.06] hover:bg-white/[0.12] text-white border border-white/15'
                      }`}
                    >
                      {isSelected ? <Check className="w-3 h-3" aria-hidden="true" /> : null}
                      <span>{isSelected ? 'Selected' : 'Select'}</span>
                    </button>

                    {!isArchived && (
                      <button
                        type="button"
                        disabled={isDestructiveLocked}
                        title={syncError ? 'Resolve Sync Error before changing banner status' : undefined}
                        onClick={() => handleToggleBannerLive(ev)}
                        className={`min-h-[32px] px-2.5 py-1 rounded-lg font-bold border flex items-center gap-1 cursor-pointer disabled:opacity-50 ${
                          isLiveBanner
                            ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200 hover:bg-emerald-500/30'
                            : 'bg-white/[0.04] border-white/15 text-slate-200 hover:border-[#FFD700]/50 hover:text-[#FFD700]'
                        }`}
                      >
                        <Power className="w-3 h-3" aria-hidden="true" />
                        <span>{isLiveBanner ? 'Banner: ON' : 'Set Live on Banner'}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => openEditEventModal(ev)}
                      className="min-h-[32px] px-2.5 py-1 rounded-lg bg-white/[0.04] hover:bg-white/[0.1] border border-white/10 text-slate-200 flex items-center gap-1 cursor-pointer"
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
                          className="min-h-[32px] px-2.5 py-1 rounded-lg bg-white/[0.04] hover:bg-white/[0.1] border border-white/10 text-slate-300 hover:text-amber-200 flex items-center gap-1 cursor-pointer disabled:opacity-50"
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
                          className="min-h-[32px] px-2.5 py-1 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 border border-amber-400/35 text-amber-200 flex items-center gap-1 cursor-pointer ml-auto disabled:opacity-50"
                        >
                          <Archive className="w-3 h-3" aria-hidden="true" />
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
                          className="min-h-[32px] px-2.5 py-1 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-400/35 text-emerald-200 flex items-center gap-1 cursor-pointer disabled:opacity-50"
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
                          className="min-h-[32px] px-2.5 py-1 rounded-lg bg-rose-500/10 hover:bg-rose-500/25 border border-rose-500/35 text-rose-300 flex items-center gap-1 cursor-pointer ml-auto disabled:opacity-50"
                        >
                          <Trash2 className="w-3 h-3" aria-hidden="true" />
                          <span>Delete Permanently</span>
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
          <form onSubmit={handleSaveSheetsConfig} className="pt-4 mt-2 border-t border-white/10 grid grid-cols-1 md:grid-cols-12 gap-3 text-xs font-mono items-end">
            <div className="md:col-span-6">
              <label htmlFor="sheets-webhook-url" className="text-slate-300 block mb-1">
                GOOGLE APPS SCRIPT WEB APP URL (OPTIONAL - <code className="text-emerald-300">google-apps-script/checkinWebhook.gs</code>):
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

      {/* UNIFIED SIDE-BY-SIDE SCANNER + MANUAL ENTRY + LIVE ATTENDANCE LIST */}
      {!selectedEvent ? (
        <div className="glass-panel p-8 rounded-2xl border border-white/10 text-center space-y-3 font-mono">
          <Calendar className="w-8 h-8 text-[#FFD700] mx-auto" aria-hidden="true" />
          <div className="text-sm font-bold text-white">No Event Selected</div>
          <p className="text-xs text-slate-400 max-w-md mx-auto">
            Create or select an event in the manager above to enable QR scanning, fast manual check-in, and CSV export.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* LEFT COLUMN (5 cols): QR Camera Scanner + Toggleable Manual Entry / Raw QR */}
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
                  disabled={!selectedEventId}
                  onClick={startCamera}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-xl btn-primary-purple text-xs font-mono font-bold flex items-center gap-1.5 cursor-pointer shrink-0 disabled:opacity-50"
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

            <div className="rounded-2xl overflow-hidden bg-black/85 border border-white/10 min-h-[210px] flex items-center justify-center relative">
              <div id={scannerRegionId} className="w-full" />
              {!isCameraRunning && (
                <div className="absolute inset-0 flex flex-col items-center justify-center p-5 text-center pointer-events-none">
                  <QrCode className="w-9 h-9 text-[#FFD700]/70 mb-2" aria-hidden="true" />
                  <p className="text-xs font-mono text-slate-300">
                    Tap <strong>START CAMERA</strong> to scan passes for{' '}
                    <span className="text-[#FFD700]">{selectedEvent.title}</span>.
                  </p>
                </div>
              )}
            </div>

            {/* Instant Confirmation Feedback Card */}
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
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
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
                      [{scanResult.badgeLabel}] {scanResult.message}
                    </span>
                  </div>
                  {scanResult.verifiedTag === true && (
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/40">
                      VERIFIED ID
                    </span>
                  )}
                </div>

                {scanResult.syncLabel && (
                  <div
                    className={`text-[10px] flex items-center gap-1.5 ${
                      scanResult.syncFailed
                        ? 'text-rose-300'
                        : scanResult.cloudSynced
                          ? 'text-emerald-300'
                          : 'text-amber-200'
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
                    <div className="text-[10px] text-slate-400 flex items-center justify-between">
                      <span>{scanResult.attendee.role || 'Attendee'}</span>
                      {scanResult.attendee.checkedInAt && (
                        <span>
                          Checked in: {formatTimeSafe(scanResult.attendee.checkedInAt)}
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Toggleable Manual Entry vs Raw QR / Hardware Scanner */}
            <div className="pt-2 border-t border-white/10 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="inline-flex rounded-xl p-1 bg-black/45 border border-white/10 text-[11px] font-mono">
                  <button
                    type="button"
                    onClick={() => {
                      cyberAudio.playClick();
                      setEntryMode('manual');
                    }}
                    className={`px-3 py-1.5 rounded-lg font-bold flex items-center gap-1.5 cursor-pointer transition-all ${
                      entryMode === 'manual'
                        ? 'bg-[#6D28D9] text-white shadow'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <UserPlus className="w-3.5 h-3.5 text-[#FFD700]" aria-hidden="true" />
                    <span>Manual Entry</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      cyberAudio.playClick();
                      setEntryMode('raw');
                    }}
                    className={`px-3 py-1.5 rounded-lg font-bold flex items-center gap-1.5 cursor-pointer transition-all ${
                      entryMode === 'raw'
                        ? 'bg-[#6D28D9] text-white shadow'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <Keyboard className="w-3.5 h-3.5 text-[#FFD700]" aria-hidden="true" />
                    <span>Raw QR / Scanner</span>
                  </button>
                </div>

                {entryMode === 'manual' && (
                  <button
                    type="button"
                    onClick={openOptionsModal}
                    className="px-2.5 py-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.1] border border-white/15 text-[#FFD700] font-mono text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <SlidersHorizontal className="w-3 h-3" aria-hidden="true" />
                    <span>Edit Courses &amp; Blocks</span>
                  </button>
                )}
              </div>

              {entryMode === 'manual' ? (
                <form onSubmit={handleManualEntrySubmit} className="space-y-2.5 text-xs font-mono">
                  {manualFormError && (
                    <div role="alert" className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/35 text-rose-200 text-[11px]">
                      {manualFormError}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label htmlFor="m-student-id" className="text-slate-300 block mb-1">
                        STUDENT ID *
                      </label>
                      <input
                        id="m-student-id"
                        type="text"
                        required
                        maxLength={32}
                        value={manualStudentId}
                        onChange={(e) => setManualStudentId(e.target.value)}
                        placeholder="e.g. 2024001234"
                        className="glass-input w-full px-3 py-2 rounded-xl min-h-[40px]"
                      />
                      {manualStudentId.trim() && (
                        <span className="text-[10px] text-slate-400 block mt-0.5">
                          ID: <strong className="text-[#FFD700]">{normalizeStudentId(manualStudentId) || '...'}</strong>
                        </span>
                      )}
                    </div>

                    <div>
                      <label htmlFor="m-full-name" className="text-slate-300 block mb-1">
                        FULL NAME (OPTIONAL)
                      </label>
                      <input
                        id="m-full-name"
                        type="text"
                        maxLength={80}
                        value={manualFullName}
                        onChange={(e) => setManualFullName(e.target.value)}
                        placeholder="Leave blank for Walk-in"
                        className="glass-input w-full px-3 py-2 rounded-xl min-h-[40px]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label htmlFor="m-course" className="text-slate-300 block mb-1">COURSE</label>
                      <select
                        id="m-course"
                        value={manualCourse}
                        onChange={(e) => setManualCourse(e.target.value)}
                        className="glass-input w-full px-2.5 py-2 rounded-xl bg-[#120a22] min-h-[40px]"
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
                          className="glass-input w-full px-3 py-1.5 rounded-xl mt-1.5 text-[11px]"
                        />
                      )}
                    </div>

                    <div>
                      <label htmlFor="m-block" className="text-slate-300 block mb-1">BLOCK / SECTION</label>
                      <select
                        id="m-block"
                        value={manualBlock}
                        onChange={(e) => setManualBlock(e.target.value)}
                        className="glass-input w-full px-2.5 py-2 rounded-xl bg-[#120a22] min-h-[40px]"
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
                          placeholder="Type block/section..."
                          aria-label="Custom block or section"
                          className="glass-input w-full px-3 py-1.5 rounded-xl mt-1.5 text-[11px]"
                        />
                      )}
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmittingManual || !selectedEventId}
                    className="w-full min-h-[42px] py-2 rounded-xl btn-glass-gold font-bold cursor-pointer disabled:opacity-50"
                  >
                    {isSubmittingManual ? 'SAVING CHECK-IN...' : 'CHECK IN'}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleRawQrSubmit} className="space-y-2 text-xs font-mono">
                  <label htmlFor="manual-qr-input" className="text-slate-400 block text-[11px]">
                    PASTE QR STRING OR HARDWARE SCANNER INPUT:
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
                      disabled={!selectedEventId}
                      className="min-h-[40px] px-4 rounded-xl btn-glass-gold font-bold cursor-pointer shrink-0 disabled:opacity-50"
                    >
                      CHECK IN
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>

          {/* RIGHT COLUMN (7 cols): Live Checked-In Attendees List + Sync Recovery */}
          <div className="lg:col-span-7 space-y-3">
            <div className="glass-card p-4 rounded-2xl border border-white/10 space-y-3">
              {/* Active Event ID & Last Server Sync bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-white/[0.06] text-[11px] font-mono">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-slate-400">
                    Event ID: <code className="text-[#FFD700] font-bold">{selectedEvent.id}</code>
                  </span>
                  <span className="text-slate-600">•</span>
                  <span className="text-slate-300">
                    Last server sync: <strong className="text-emerald-300">{formatSyncClock(lastServerSyncAt)}</strong>
                  </span>
                </div>
                <span className="text-[10px] text-purple-300 truncate max-w-[260px]" title={selectedEvent.title}>
                  {selectedEvent.title}
                </span>
              </div>

              {/* Headcount, Sync Now, Export Excel / CSV, and Pause Live List */}
              {(() => {
                const isFilteredView = searchQuery.trim() !== '' || courseFilter !== 'ALL';
                const exportRows = displayedCheckIns.length > 0
                  ? displayedCheckIns
                  : (isFilteredView ? [] : walEntries);
                const eventExportMeta = selectedEvent || { id: selectedEventId || 'attendance', title: selectedEventId || 'CODX Event' };
                const scopeNote = isFilteredView
                  ? `Filtered view (${exportRows.length})`
                  : `All attendees (${exportRows.length})`;

                return (
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <div className="px-3.5 py-2 rounded-xl bg-[#6D28D9]/25 border border-[#FFD700]/40 font-mono text-xs">
                          <span className="text-slate-300">CHECKED IN: </span>
                          <strong className="text-[#FFD700] text-sm">{checkIns.length}</strong>
                        </div>

                        <button
                          type="button"
                          disabled={isManualSyncing}
                          onClick={() => {
                            cyberAudio.playClick();
                            handleForceServerSync({ isAutoWake: false });
                          }}
                          className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.1] border border-white/15 text-slate-200 hover:text-[#FFD700] font-mono text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 text-[#FFD700] ${isManualSyncing ? 'animate-spin' : ''}`} aria-hidden="true" />
                          <span>{isManualSyncing ? 'SYNCING...' : 'SYNC NOW'}</span>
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
                          className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#FFD700] hover:bg-[#ffe44d] text-[#0a0414] font-mono text-xs font-extrabold flex items-center gap-1.5 shadow-[0_0_16px_rgba(255,215,0,0.28)] transition-all active:scale-[0.98] cursor-pointer disabled:opacity-50"
                        >
                          {isExportingXlsx ? (
                            <>
                              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                              <span>Generating...</span>
                            </>
                          ) : (
                            <>
                              <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Export Excel (.xlsx)</span>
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
                          className="min-h-[38px] px-3 py-1.5 rounded-xl btn-glass-gold font-mono text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <Download className="w-3.5 h-3.5 text-[#FFD700]" aria-hidden="true" />
                          <span>CSV</span>
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          cyberAudio.playClick();
                          setIsListPaused((prev) => !prev);
                        }}
                        aria-pressed={isListPaused}
                        className={`min-h-[38px] px-3 py-1.5 rounded-xl font-mono text-xs font-bold border flex items-center gap-1.5 cursor-pointer transition-all ${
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

                    <div className="text-[10px] font-mono text-slate-400">
                      Export scope: <strong className="text-slate-200">{scopeNote}</strong> • Timezone: Asia/Manila (12h)
                    </div>
                  </div>
                );
              })()}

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
                    {coursesFilterOptions.map((c) => (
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
                  Loading attendance for <strong className="text-[#FFD700]">{selectedEvent.id}</strong>...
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
                            <div className="flex items-center gap-1.5">
                              <span>{row.name || 'Walk-in'}</span>
                              {row.source === 'manual' && (
                                <span className="text-[9px] px-1.5 py-0.2 rounded bg-purple-500/20 border border-purple-400/35 text-purple-200">
                                  MANUAL
                                </span>
                              )}
                            </div>
                            {row.role && row.role !== 'Attendee / Non-Member' && (
                              <span className="text-[10px] text-purple-300">{row.role}</span>
                            )}
                          </td>
                          <td className="px-3.5 py-2.5 text-slate-200 whitespace-nowrap">
                            {row.course} • {row.section}
                          </td>
                          <td
                            className="px-3.5 py-2.5 text-slate-300 whitespace-nowrap"
                            title={`${formatTimeSafe(row?.checkedInAt || row?.clientCheckedInAt, !row?.checkedInAt && !row?.clientCheckedInAt && row?.hasPendingWrites)} (${formatDateSafe(row?.checkedInAt || row?.clientCheckedInAt, !row?.checkedInAt && !row?.clientCheckedInAt && row?.hasPendingWrites)})`}
                          >
                            <div className="leading-tight">
                              <span>{formatTimeSafe(row?.checkedInAt || row?.clientCheckedInAt, !row?.checkedInAt && !row?.clientCheckedInAt && row?.hasPendingWrites)}</span>
                              {row?.hasPendingWrites && (
                                <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-200 border border-amber-400/35">
                                  Syncing...
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] text-slate-500">
                              {formatDateSafe(row?.checkedInAt || row?.clientCheckedInAt, !row?.checkedInAt && !row?.clientCheckedInAt && row?.hasPendingWrites)}
                            </div>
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
      )}

      {/* MODAL 1: CREATE / EDIT EVENT */}
      <ModalPortal
        isOpen={eventModalState.open}
        onClose={() => setEventModalState({ open: false, mode: 'create', originalId: '' })}
        ariaLabelledBy="event-modal-heading"
      >
        <div className="glass-panel max-w-lg w-full p-6 rounded-3xl border border-[#FFD700]/35 bg-[#0c0618]/98 shadow-2xl space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-white/10">
            <h3 id="event-modal-heading" className="font-['Space_Grotesk'] font-bold text-lg text-white">
              {eventModalState.mode === 'create' ? 'CREATE NEW EVENT' : 'EDIT EVENT DETAILS'}
            </h3>
            <button
              type="button"
              onClick={() => setEventModalState({ open: false, mode: 'create', originalId: '' })}
              aria-label="Close event dialog"
              className="w-9 h-9 rounded-full bg-white/[0.05] border border-white/10 text-slate-400 hover:text-white flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          {eventModalError && (
            <div role="alert" className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/35 text-rose-200 text-xs font-mono">
              {eventModalError}
            </div>
          )}

          <form onSubmit={handleSaveEventModal} className="space-y-3.5 text-xs font-mono">
            <div>
              <label htmlFor="modal-ev-title" className="text-slate-300 block mb-1">EVENT TITLE *</label>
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
                className="glass-input w-full px-3.5 py-2.5 rounded-xl min-h-[42px]"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="modal-ev-id" className="text-slate-300">EVENT ID (DOC SLUG) *</label>
                {eventModalState.mode === 'edit' && (
                  <span className="text-[10px] text-purple-300 font-semibold">LOCKED</span>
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
                className="glass-input w-full px-3.5 py-2.5 rounded-xl min-h-[42px] disabled:opacity-60"
              />
              {eventModalState.mode === 'edit' && (
                <p className="text-[10px] text-slate-400 mt-1">
                  Event ID slug is locked after creation so recorded check-ins are never orphaned.
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="modal-ev-date" className="text-slate-300 block mb-1">DATE / SCHEDULE</label>
                <input
                  id="modal-ev-date"
                  type="text"
                  maxLength={80}
                  value={eventModalForm.dateLabel}
                  onChange={(e) => setEventModalForm((prev) => ({ ...prev, dateLabel: e.target.value }))}
                  placeholder="DEC 20, 2026 • 1PM"
                  className="glass-input w-full px-3.5 py-2.5 rounded-xl min-h-[42px]"
                />
              </div>

              <div>
                <label htmlFor="modal-ev-venue" className="text-slate-300 block mb-1">VENUE:</label>
                <input
                  id="modal-ev-venue"
                  type="text"
                  maxLength={120}
                  value={eventModalForm.venue}
                  onChange={(e) => setEventModalForm((prev) => ({ ...prev, venue: e.target.value }))}
                  placeholder="FEU Diliman"
                  className="glass-input w-full px-3.5 py-2.5 rounded-xl min-h-[42px]"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-white/10">
              <button
                type="button"
                onClick={() => setEventModalState({ open: false, mode: 'create', originalId: '' })}
                className="min-h-[42px] px-4 rounded-xl bg-white/[0.05] border border-white/15 text-slate-300 hover:text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isMutatingEvent}
                className="min-h-[42px] px-5 rounded-xl btn-primary-purple font-bold text-white cursor-pointer disabled:opacity-50"
              >
                {isMutatingEvent ? 'SAVING...' : eventModalState.mode === 'create' ? 'CREATE EVENT' : 'SAVE CHANGES'}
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
          <div className="glass-panel max-w-md w-full p-6 rounded-3xl border border-amber-400/45 bg-[#0c0618]/98 shadow-2xl space-y-4 font-mono">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center text-[#FFD700] shrink-0">
                  <Archive className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <h3 id="archive-event-heading" className="font-['Space_Grotesk'] font-bold text-base text-white">
                    {archiveConfirmEvent.viaDelete ? 'Step 1 of 2: Move to Archived?' : 'Archive This Event?'}
                  </h3>
                  <div className="text-[11px] text-amber-300">{archiveConfirmEvent.event.id}</div>
                </div>
              </div>
              <button
                type="button"
                disabled={isMutatingEvent}
                onClick={() => setArchiveConfirmEvent(null)}
                aria-label="Cancel archive"
                className="w-9 h-9 rounded-full bg-white/[0.05] border border-white/10 text-slate-400 hover:text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="p-3.5 rounded-xl bg-black/50 border border-white/10 text-xs text-slate-200 space-y-2">
              <div>
                Event: <strong className="text-[#FFD700]">{archiveConfirmEvent.event.title}</strong>
              </div>
              <p className="text-[11px] text-slate-300 leading-relaxed">
                This moves the event to Archived on the server (it will NOT be permanently deleted). If it is live on the public banner, the banner turns off. All attendance check-ins remain untouched.
              </p>
              {archiveConfirmEvent.viaDelete && (
                <p className="text-[11px] text-amber-200 leading-relaxed">
                  To permanently delete an event listing later, open the <strong>Archived</strong> tab and click <strong>Delete Permanently</strong>.
                </p>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={isMutatingEvent}
                onClick={() => setArchiveConfirmEvent(null)}
                className="min-h-[40px] px-4 rounded-xl bg-white/[0.05] border border-white/15 text-slate-300 hover:text-white text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDestructiveLocked}
                onClick={handleConfirmArchiveEvent}
                className="min-h-[40px] px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#0a0414] font-bold text-xs cursor-pointer disabled:opacity-50"
              >
                {isMutatingEvent ? 'ARCHIVING...' : 'MOVE TO ARCHIVED'}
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
          <div className="glass-panel max-w-md w-full p-6 rounded-3xl border border-rose-500/45 bg-[#0c0618]/98 shadow-2xl space-y-4 font-mono">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-rose-500/20 border border-rose-400/40 flex items-center justify-center text-rose-300 shrink-0">
                  <Trash2 className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <h3 id="delete-event-heading" className="font-['Space_Grotesk'] font-bold text-base text-white">
                    Step 2 of 2: Delete Permanently?
                  </h3>
                  <div className="text-[11px] text-rose-300">Archived Event Removal</div>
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
                className="w-9 h-9 rounded-full bg-white/[0.05] border border-white/10 text-slate-400 hover:text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="p-3.5 rounded-xl bg-black/50 border border-white/10 text-xs text-slate-200 space-y-2.5">
              <div>
                Event: <strong className="text-[#FFD700]">{deleteTargetEvent.title}</strong>
              </div>
              <div className="flex items-center justify-between gap-2 p-2 rounded-lg bg-white/[0.04] border border-white/10">
                <code className="text-rose-200 break-all">{deleteTargetEvent.id}</code>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(deleteTargetEvent.id).then(
                      () => { if (onShowToast) onShowToast(`Copied Event ID: ${deleteTargetEvent.id}`); },
                      () => {}
                    );
                  }}
                  className="px-2 py-1 rounded bg-white/10 hover:bg-white/20 text-[10px] text-white shrink-0 cursor-pointer"
                >
                  Copy ID
                </button>
              </div>
              <div className="text-[11px] text-slate-300">
                Loaded attendance:{' '}
                <strong className="text-[#FFD700]">
                  {selectedEventId === deleteTargetEvent.id
                    ? `${checkIns.length} loaded check-in(s)`
                    : 'Not currently selected (0 extra reads)'}
                </strong>
              </div>
              <p className="text-[11px] text-slate-300 leading-relaxed">
                Deleting removes this event listing from <code className="text-[#FFD700]">/admin</code> only. All recorded <code className="text-[#FFD700]">events/{deleteTargetEvent.id}/checkins</code> attendance rows remain locked by Firestore rules (<code>allow delete: if false</code>) unless purged manually in the Firebase Console.
              </p>
            </div>

            <div className="space-y-1.5 text-xs">
              <label htmlFor="confirm-delete-event-id" className="text-slate-300 block">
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
                className="glass-input w-full px-3 py-2.5 rounded-xl min-h-[42px]"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={isMutatingEvent}
                onClick={() => {
                  setDeleteTargetEvent(null);
                  setDeleteConfirmInput('');
                }}
                className="min-h-[40px] px-4 rounded-xl bg-white/[0.05] border border-white/15 text-slate-300 hover:text-white text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDestructiveLocked || deleteConfirmInput.trim() !== deleteTargetEvent.id}
                onClick={handleConfirmDeleteEvent}
                className="min-h-[40px] px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs cursor-pointer disabled:opacity-40"
              >
                {isMutatingEvent ? 'DELETING...' : 'DELETE PERMANENTLY'}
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
        <div className="glass-panel max-w-xl w-full p-6 rounded-3xl border border-[#FFD700]/35 bg-[#0c0618]/98 shadow-2xl space-y-4 font-mono">
          <div className="flex items-center justify-between pb-3 border-b border-white/10">
            <div>
              <h3 id="options-modal-heading" className="font-['Space_Grotesk'] font-bold text-lg text-white">
                EDIT COURSES &amp; BLOCKS
              </h3>
              <p className="text-[11px] text-slate-400">
                Saved once in <code className="text-[#FFD700]">site_config/checkin_options</code> for quick manual check-in.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsOptionsModalOpen(false)}
              aria-label="Close courses and blocks editor"
              className="w-9 h-9 rounded-full bg-white/[0.05] border border-white/10 text-slate-400 hover:text-white flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          {optionsError && (
            <div role="alert" className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/35 text-rose-200 text-xs">
              {optionsError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            {/* Courses */}
            <div className="space-y-2.5">
              <div className="font-bold text-[#FFD700]">COURSES ({draftCourses.length})</div>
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
                  className="glass-input flex-1 min-w-0 px-3 py-2 rounded-xl text-[11px]"
                />
                <button
                  type="button"
                  onClick={() => handleAddDraftOption('course')}
                  className="px-3 rounded-xl btn-glass-gold font-bold cursor-pointer"
                >
                  Add
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5 max-h-48 overflow-y-auto p-2 rounded-xl bg-black/40 border border-white/10">
                {draftCourses.map((c) => (
                  <span
                    key={c}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#6D28D9]/25 border border-purple-400/35 text-white text-[11px]"
                  >
                    <span>{c}</span>
                    <button
                      type="button"
                      onClick={() => setDraftCourses((prev) => prev.filter((x) => x !== c))}
                      aria-label={`Remove course ${c}`}
                      className="text-slate-300 hover:text-rose-300 cursor-pointer"
                    >
                      <X className="w-3 h-3" aria-hidden="true" />
                    </button>
                  </span>
                ))}
              </div>
            </div>

            {/* Blocks */}
            <div className="space-y-2.5">
              <div className="font-bold text-[#FFD700]">BLOCKS / SECTIONS ({draftBlocks.length})</div>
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
                  className="glass-input flex-1 min-w-0 px-3 py-2 rounded-xl text-[11px]"
                />
                <button
                  type="button"
                  onClick={() => handleAddDraftOption('block')}
                  className="px-3 rounded-xl btn-glass-gold font-bold cursor-pointer"
                >
                  Add
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5 max-h-48 overflow-y-auto p-2 rounded-xl bg-black/40 border border-white/10">
                {draftBlocks.map((b) => (
                  <span
                    key={b}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#6D28D9]/25 border border-purple-400/35 text-white text-[11px]"
                  >
                    <span>{b}</span>
                    <button
                      type="button"
                      onClick={() => setDraftBlocks((prev) => prev.filter((x) => x !== b))}
                      aria-label={`Remove block ${b}`}
                      className="text-slate-300 hover:text-rose-300 cursor-pointer"
                    >
                      <X className="w-3 h-3" aria-hidden="true" />
                    </button>
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-white/10 text-xs">
            <button
              type="button"
              onClick={() => setIsOptionsModalOpen(false)}
              className="min-h-[40px] px-4 rounded-xl bg-white/[0.05] border border-white/15 text-slate-300 hover:text-white cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={isSavingOptions}
              onClick={handleSaveOptions}
              className="min-h-[40px] px-5 rounded-xl btn-primary-purple font-bold text-white cursor-pointer disabled:opacity-50"
            >
              {isSavingOptions ? 'SAVING...' : 'SAVE PRESETS'}
            </button>
          </div>
        </div>
      </ModalPortal>
    </div>
  );
}
