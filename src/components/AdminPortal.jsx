import React, { useState, useEffect, useRef, Suspense, lazy } from 'react';
import {
  Lock,
  Trash2,
  Edit3,
  X,
  Database,
  Users,
  FileText,
  Layers,
  AlertCircle,
  Plus,
  Upload,
  ExternalLink,
  Globe,
  UserCheck,
  Archive,
  Inbox,
  Mail,
  MessageSquare,
  Search,
  Eye,
  EyeOff,
  QrCode,
  ArrowLeft,
  Settings,
  Link,
  CheckCircle,
  Loader2,
  RefreshCw
} from 'lucide-react';
import { GithubIcon, LinkedinIcon, FacebookIcon } from './BrandIcons';
import { firebaseData } from '../services/firebaseService';
import {
  DEFAULT_MEDIA_CONFIG,
  extractCloudName,
  fetchOrAutoInitMediaConfig,
  saveMediaConfig,
  testCloudinaryConnection,
  uploadAdminImage,
  migrateLegacyBase64Images
} from '../admin/cloudinaryService';
import FrameWindowEditor from '../admin/FrameWindowEditor';
import { DEFAULT_PHOTO_WINDOW, normalizePhotoWindow } from '../utils/frameWindow';
import { cyberAudio } from '../utils/audioSynth';
import ModalPortal from './ModalPortal';

const EventCheckInTab = lazy(() => import('./EventCheckInTab'));

export default function AdminPortal({ isOpen = true, onClose, onShowToast, standalone = false }) {
  const [session, setSession] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authMismatchEmail, setAuthMismatchEmail] = useState('');
  const [protectedSyncError, setProtectedSyncError] = useState('');
  const [protectedSyncDiag, setProtectedSyncDiag] = useState(null);
  const [showProtectedDiag, setShowProtectedDiag] = useState(false);
  const [isRetryingSync, setIsRetryingSync] = useState(false);
  const [adminListenerEpoch, setAdminListenerEpoch] = useState(0);
  const lastAdminSyncAtRef = useRef(0);
  const [itemToDelete, setItemToDelete] = useState(null); // { kind: 'article' | 'member' | 'track', id, title, cloudinaryNote }
  const [isDeletingItem, setIsDeletingItem] = useState(false);
  const [maintenanceOpen, setMaintenanceOpen] = useState(false);
  const [seedModalOpen, setSeedModalOpen] = useState(false);
  const [seedConfirmWord, setSeedConfirmWord] = useState('');
  const [overwritePublicCollections, setOverwritePublicCollections] = useState(false);
  const [isSeedingFactory, setIsSeedingFactory] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [activeTab, setActiveTab] = useState('event-checkin'); // 'event-checkin' | 'articles' | 'team' | 'frames' | 'applications' | 'tracks'

  // Data collections
  const [frames, setFrames] = useState([]);
  const [articles, setArticles] = useState([]);
  const [team, setTeam] = useState([]);
  const [applications, setApplications] = useState([]);
  const [tracks, setTracks] = useState([]);

  // Applications Filter & Search
  const [appFilter, setAppFilter] = useState('all'); // 'all' | 'pending' | 'approved' | 'archived'
  const [appSearch, setAppSearch] = useState('');

  // Committee / Track Form State
  const [editingTrack, setEditingTrack] = useState(null);
  const [trackForm, setTrackForm] = useState({
    name: '',
    description: ''
  });

  // File input refs
  const frameFileInputRef = useRef(null);
  const articleFileInputRef = useRef(null);
  const memberFileInputRef = useRef(null);

  // Tab 1: Event Frame Form + Cloudinary Settings State
  const [isPublishingFrame, setIsPublishingFrame] = useState(false);
  const [isUploadingFrame, setIsUploadingFrame] = useState(false);
  const [frameUploadInfo, setFrameUploadInfo] = useState(null);
  const [frameInputMode, setFrameInputMode] = useState('upload'); // 'upload' | 'url'
  const [editingFrame, setEditingFrame] = useState(null);
  const [frameToDelete, setFrameToDelete] = useState(null);
  const [isDeletingFrame, setIsDeletingFrame] = useState(false);
  const [mediaConfig, setMediaConfig] = useState(() => ({
    cloudName: extractCloudName(DEFAULT_MEDIA_CONFIG.cloudName),
    uploadPreset: DEFAULT_MEDIA_CONFIG.uploadPreset
  }));
  const [mediaInputCloudName, setMediaInputCloudName] = useState(DEFAULT_MEDIA_CONFIG.cloudName);
  const [mediaInputPreset, setMediaInputPreset] = useState(DEFAULT_MEDIA_CONFIG.uploadPreset);
  const [mediaDrawerOpen, setMediaDrawerOpen] = useState(false);
  const [mediaBusy, setMediaBusy] = useState(''); // '' | 'loading' | 'saving' | 'testing' | 'migrating'
  const [mediaFeedback, setMediaFeedback] = useState(null);
  const [migrationProgress, setMigrationProgress] = useState(null);
  const [isUploadingArticleImg, setIsUploadingArticleImg] = useState(false);
  const [articleUploadNote, setArticleUploadNote] = useState(null);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [memberUploadNote, setMemberUploadNote] = useState(null);
  const [frameForm, setFrameForm] = useState({
    title: '',
    event: 'FEU Diliman Tech Fest',
    badge: 'EVENT 2026',
    accentColor: '#8B5CF6',
    styleType: 'custom-png',
    overlayUrl: '',
    public_id: '',
    description: '',
    photoWindow: { ...DEFAULT_PHOTO_WINDOW }
  });

  // Tab 2: Article & Event Form State + @FEUD.CODX Batch Importer
  const DEFAULT_ARTICLE_FORM = {
    title: '',
    category: 'Announcement',
    badge: '@FEUD.CODX',
    date: 'DEC 2026',
    location: '',
    author: 'CODX FEU Diliman',
    readTime: '2 min read',
    excerpt: '',
    content: '',
    imageUrl: '',
    tags: 'CODX, FEUDiliman',
    linkUrl: '',
    linkLabel: 'VIEW DETAILS',
    facebookUrl: 'https://www.facebook.com/FEUD.CODX'
  };
  const [editingArticle, setEditingArticle] = useState(null);
  const [articleForm, setArticleForm] = useState(DEFAULT_ARTICLE_FORM);
  const [fbBatchText, setFbBatchText] = useState('');
  const [isImportingFb, setIsImportingFb] = useState(false);

  // Tab 3: Officer / Team Form State
  const [editingMember, setEditingMember] = useState(null);
  const [memberForm, setMemberForm] = useState({
    name: '',
    role: '',
    division: 'Executive Board',
    badge: 'EXEC BOARD',
    courseYear: '',
    bio: '',
    github: '',
    linkedin: '',
    facebook: '',
    website: '',
    avatar: '',
    tags: 'CODX, Officer'
  });

  // Keep session synchronized strictly with verified Firebase Auth officer account
  useEffect(() => {
    const unsubAuth = firebaseData.subscribeAdminAuth(
      (authUser) => {
        setSession(authUser);
        setAuthLoading(false);
        setProtectedSyncError('');
        setProtectedSyncDiag(null);
        setShowProtectedDiag(false);
        if (!authUser) {
          setFrames([]);
          setArticles([]);
          setTeam([]);
          setApplications([]);
          setTracks([]);
        }
      },
      (mismatchEmail) => {
        setAuthMismatchEmail(mismatchEmail || '');
        setAuthLoading(false);
      }
    );
    return () => {
      if (typeof unsubAuth === 'function') unsubAuth();
    };
  }, []);

  // Only subscribe to protected Firestore collections once Firebase Auth session is verified
  useEffect(() => {
    if (authLoading || !session || (!isOpen && !standalone)) {
      return undefined;
    }

    const unsubFrames = firebaseData.subscribeFrames(setFrames);
    const unsubArticles = firebaseData.subscribeArticles(setArticles);
    const unsubTeam = firebaseData.subscribeTeam(setTeam);
    const unsubApps = firebaseData.subscribeApplications(setApplications, (err, diag) => {
      const code = err?.code || 'sync-error';
      if (code === 'permission-denied' || code === 'unauthenticated') {
        setProtectedSyncError(
          `Firestore denied officer access (${code}: ${err?.message || 'Missing or insufficient permissions.'}). Signed in as "${session.email || 'none'}"; Firestore rules require UID "NvFkQjnn7MPEJT5rXUjUvpF9Fhb2" or email "codxadmin@codx-fb513.web.app".`
        );
        setProtectedSyncDiag(diag || err?.diagnostics || null);
      }
    });
    const unsubTracks = firebaseData.subscribeTracks(setTracks);

    return () => {
      if (typeof unsubFrames === 'function') unsubFrames();
      if (typeof unsubArticles === 'function') unsubArticles();
      if (typeof unsubTeam === 'function') unsubTeam();
      if (typeof unsubApps === 'function') unsubApps();
      if (typeof unsubTracks === 'function') unsubTracks();
    };
  }, [authLoading, session, isOpen, standalone, adminListenerEpoch]);

  // Auto-load & auto-initialize Cloudinary media_config when authenticated officer opens /admin
  useEffect(() => {
    if (authLoading || !session || (!isOpen && !standalone)) {
      return undefined;
    }
    let cancelled = false;
    (async () => {
      try {
        const cfg = await fetchOrAutoInitMediaConfig({
          onPermissionDiagnostic: (err, diag) => {
            if (cancelled) return;
            const code = err?.code || 'permission-denied';
            setProtectedSyncError(
              `Firestore denied access to site_config/media_config (${code}: ${err?.message || 'Missing or insufficient permissions.'}).`
            );
            setProtectedSyncDiag(diag || err?.diagnostics || null);
          }
        });
        if (cancelled) return;
        const resolvedName = extractCloudName(cfg?.cloudName || '');
        const resolvedPreset = cfg?.uploadPreset || DEFAULT_MEDIA_CONFIG.uploadPreset;
        setMediaConfig({ cloudName: resolvedName, uploadPreset: resolvedPreset });
        setMediaInputCloudName(resolvedName);
        setMediaInputPreset(resolvedPreset);
        if (!resolvedName) {
          setMediaDrawerOpen(true);
        }
      } catch {
        // fallback already handled cleanly inside fetchOrAutoInitMediaConfig
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [authLoading, session, isOpen, standalone]);

  // auth
  const handleLogin = async (e) => {
    e.preventDefault();
    cyberAudio.playClick();
    setLoginError('');

    const res = await firebaseData.loginAdmin(username, password);
    if (res.success) {
      setSession(res.user);
      setAuthMismatchEmail('');
      setProtectedSyncError('');
      setProtectedSyncDiag(null);
      setShowProtectedDiag(false);
      setPassword('');
      cyberAudio.playChime(659, 0.3);
      if (onShowToast) onShowToast('Signed in to CODX Admin Dashboard.');
    } else {
      setLoginError(res.error || 'Invalid username or password.');
    }
  };

  const handleLogout = () => {
    cyberAudio.playClick();
    firebaseData.logoutAdmin();
    setSession(null);
    setAuthMismatchEmail('');
    setProtectedSyncError('');
    setProtectedSyncDiag(null);
    setShowProtectedDiag(false);
    setUsername('');
    setPassword('');
    if (onShowToast) onShowToast('Signed out of Admin Dashboard.');
  };

  const handleRetryProtectedSync = async () => {
    if (isRetryingSync) return;
    if (Date.now() - lastAdminSyncAtRef.current < 2000) {
      if (onShowToast) onShowToast('Already synced a moment ago - please wait 2 seconds.');
      return;
    }
    cyberAudio.playClick();
    lastAdminSyncAtRef.current = Date.now();
    setIsRetryingSync(true);
    try {
      await firebaseData.forceSyncFromServer({
        forceTokenRefresh: true,
        includeApplications: true
      });
      setProtectedSyncError('');
      setProtectedSyncDiag(null);
      setShowProtectedDiag(false);
      setAdminListenerEpoch((n) => n + 1);
      if (onShowToast) onShowToast('Synced with Cloud Firestore server.');
    } catch (err) {
      setProtectedSyncError(err?.message || 'Could not reach Cloud Firestore. Please check connection or re-login.');
      setProtectedSyncDiag(
        err?.diagnostics || (await firebaseData.buildSafeAuthDiagnostics({
          path: 'applications / events',
          operation: 'forceSyncFromServer',
          error: err
        }))
      );
    } finally {
      setIsRetryingSync(false);
    }
  };

  const isAdminDestructiveLocked = Boolean(
    authLoading || protectedSyncError || isDeletingItem || isDeletingFrame || isSeedingFactory
  );

  // frame upload & crud (Cloudinary unsigned preset + 600x600 transparent WebP <= 150 KB)
  const handleSaveMediaSettings = async (e) => {
    if (e) e.preventDefault();
    cyberAudio.playClick();
    setMediaFeedback(null);
    setMediaBusy('saving');
    try {
      const saved = await saveMediaConfig({
        cloudName: mediaInputCloudName,
        uploadPreset: mediaInputPreset
      });
      setMediaConfig(saved);
      setMediaInputCloudName(saved.cloudName);
      setMediaInputPreset(saved.uploadPreset);
      setMediaFeedback({ ok: true, text: `Saved ${saved.cloudName} / ${saved.uploadPreset} to Firestore.` });
      cyberAudio.playChime(659, 0.25);
      if (onShowToast) onShowToast(`Cloudinary configured: ${saved.cloudName}`);
    } catch (err) {
      setMediaFeedback({ ok: false, text: err?.message || 'Could not save Cloudinary settings.' });
    } finally {
      setMediaBusy('');
    }
  };

  const handleTestMediaSettings = async () => {
    cyberAudio.playClick();
    setMediaFeedback(null);
    setMediaBusy('testing');
    try {
      const candidateName = extractCloudName(mediaInputCloudName) || mediaConfig.cloudName;
      const candidatePreset = String(mediaInputPreset || mediaConfig.uploadPreset || DEFAULT_MEDIA_CONFIG.uploadPreset).trim();
      const res = await testCloudinaryConnection({
        cloudName: candidateName,
        uploadPreset: candidatePreset
      });
      setMediaFeedback({
        ok: true,
        text: `Connected! Unsigned preset "${candidatePreset}" accepted test upload (${res.publicId}).`
      });
      cyberAudio.playChime(784, 0.25);
    } catch (err) {
      setMediaFeedback({
        ok: false,
        text: err?.message || 'Cloudinary preset test failed.'
      });
    } finally {
      setMediaBusy('');
    }
  };

  const legacyBase64Count =
    frames.filter((f) => String(f?.overlayUrl || '').startsWith('data:image/')).length +
    articles.filter((a) => String(a?.imageUrl || '').startsWith('data:image/')).length +
    team.filter((m) => String(m?.avatar || '').startsWith('data:image/')).length;

  const handleMigrateLegacyImages = async () => {
    cyberAudio.playClick();
    setMediaFeedback(null);
    setMigrationProgress(null);
    setMediaBusy('migrating');
    try {
      const result = await migrateLegacyBase64Images(mediaConfig, (prog) => {
        setMigrationProgress(prog);
      });
      setMigrationProgress(null);
      if (result.totalFound === 0) {
        setMediaFeedback({ ok: true, text: 'All frames, articles, and avatars are already clean (0 legacy base64 strings found).' });
        if (onShowToast) onShowToast('0 legacy base64 images left to migrate.');
      } else {
        const mbFreed = (result.freedBytes / (1024 * 1024)).toFixed(2);
        const kbFreed = Math.round(result.freedBytes / 1024);
        const freedLabel = result.freedBytes >= 1024 * 1024 ? `~${mbFreed} MB` : `~${kbFreed} KB`;
        const summary = `Migrated ${result.migrated}/${result.totalFound} images - freed ${freedLabel} from Firestore.${result.failed > 0 ? ` (${result.failed} failed)` : ''}`;
        setMediaFeedback({
          ok: result.failed === 0,
          text: result.errors.length > 0 ? `${summary} First error: ${result.errors[0]}` : summary
        });
        cyberAudio.playChime(659, 0.35);
        if (onShowToast) onShowToast(summary);
      }
    } catch (err) {
      setMigrationProgress(null);
      setMediaFeedback({ ok: false, text: err?.message || 'Legacy base64 migration failed.' });
    } finally {
      setMediaBusy('');
    }
  };

  const handleFrameFileUpload = async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;

    cyberAudio.playClick();
    setIsUploadingFrame(true);
    setFrameUploadInfo(null);
    try {
      const res = await uploadAdminImage(file, 'frame', mediaConfig, file.name);
      const kb = Math.max(1, Math.round(res.byteSize / 1024));
      setFrameForm((prev) => ({
        ...prev,
        overlayUrl: res.url,
        public_id: res.publicId || '',
        styleType: 'custom-png'
      }));
      setFrameUploadInfo({
        source: res.source === 'cloudinary' ? 'cloudinary' : 'base64',
        kb,
        dims: `${res.width}x${res.height}`,
        publicId: res.publicId || '',
        warning: res.warning || ''
      });
      if (res.source === 'cloudinary') {
        cyberAudio.playChime(659, 0.25);
        if (onShowToast) onShowToast(`Uploaded transparent WebP to Cloudinary (~${kb} KB)!`);
      } else if (onShowToast) {
        onShowToast(res.warning || `Loaded compressed WebP (~${kb} KB).`);
      }
    } catch (err) {
      console.error('[CODX Frame Upload]', err);
      if (onShowToast) onShowToast(err?.message || 'Could not process frame image.');
    } finally {
      e.target.value = '';
      setIsUploadingFrame(false);
    }
  };

  const handleAddFrame = async (e) => {
    e.preventDefault();
    if (isPublishingFrame || isUploadingFrame) return;
    cyberAudio.playClick();

    if (!frameForm.title.trim()) {
      if (onShowToast) onShowToast('Please enter a frame title.');
      return;
    }

    const trimmedOverlay = String(frameForm.overlayUrl || '').trim();
    if (frameInputMode === 'url' && trimmedOverlay && !/^https?:\/\//i.test(trimmedOverlay)) {
      if (onShowToast) onShowToast('Image URL must start with https:// or http://.');
      return;
    }

    setIsPublishingFrame(true);
    try {
      const framePayload = {
        ...frameForm,
        overlayUrl: trimmedOverlay,
        title: frameForm.title.trim(),
        event: frameForm.event.trim() || 'FEU Diliman Event',
        badge: frameForm.badge.trim() || 'EVENT 2026',
        accentColor: frameForm.accentColor || '#8B5CF6',
        photoWindow: normalizePhotoWindow(frameForm.photoWindow)
      };

      if (editingFrame) {
        await firebaseData.updateFrame(editingFrame.id, framePayload);
        if (onShowToast) onShowToast('Frame & photo window updated!');
      } else {
        await firebaseData.addFrame(framePayload);
        if (onShowToast) onShowToast('Event frame published to PFP Generator!');
      }

      cyberAudio.playChime(659.25, 0.35);
      if (frameFileInputRef.current) {
        frameFileInputRef.current.value = '';
      }
      setEditingFrame(null);
      setFrameUploadInfo(null);
      setFrameForm({
        title: '',
        event: 'FEU Diliman Tech Fest',
        badge: 'EVENT 2026',
        accentColor: '#a855f7',
        styleType: 'custom-png',
        overlayUrl: '',
        public_id: '',
        description: '',
        photoWindow: { ...DEFAULT_PHOTO_WINDOW }
      });
    } catch (err) {
      console.error('Publish frame error:', err);
      if (onShowToast) onShowToast(err?.message || 'Failed to publish frame.');
    } finally {
      setIsPublishingFrame(false);
    }
  };

  const confirmDeleteFrame = async () => {
    if (!frameToDelete || isDeletingFrame) return;
    setIsDeletingFrame(true);
    cyberAudio.playClick();
    try {
      await firebaseData.deleteFrame(frameToDelete.id);
      setFrameToDelete(null);
      if (onShowToast) onShowToast('Frame removed from CODX website.');
    } catch (err) {
      if (onShowToast) onShowToast(err?.message || 'Failed to delete frame.');
    } finally {
      setIsDeletingFrame(false);
    }
  };

  // articles & dispatches (960px max width WebP <= 130 KB via Cloudinary)
  const handleArticleImageUpload = async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;

    cyberAudio.playClick();
    setIsUploadingArticleImg(true);
    setArticleUploadNote(null);
    try {
      const res = await uploadAdminImage(file, 'article', mediaConfig, file.name);
      const kb = Math.max(1, Math.round(res.byteSize / 1024));
      setArticleForm((prev) => ({
        ...prev,
        imageUrl: res.url,
        imagePublicId: res.publicId || ''
      }));
      setArticleUploadNote({
        ok: res.source === 'cloudinary',
        text:
          res.source === 'cloudinary'
            ? `Hosted on Cloudinary (${res.width}x${res.height} WebP, ~${kb} KB)`
            : res.warning || `Using compressed base64 fallback (~${kb} KB)`
      });
      if (res.source === 'cloudinary') {
        cyberAudio.playChime(659, 0.25);
        if (onShowToast) onShowToast(`Cover pubmat uploaded to Cloudinary (~${kb} KB WebP)!`);
      } else if (onShowToast) {
        onShowToast(res.warning || 'Saved compressed base64 fallback.');
      }
    } catch (err) {
      console.error('[CODX Article Image Upload]', err);
      setArticleUploadNote({ ok: false, text: err?.message || 'Failed to upload cover image.' });
      if (onShowToast) onShowToast(err?.message || 'Could not process cover image.');
    } finally {
      e.target.value = '';
      setIsUploadingArticleImg(false);
    }
  };

  const handleSaveArticle = async (e) => {
    e.preventDefault();
    if (isUploadingArticleImg) return;
    cyberAudio.playClick();

    let resolvedImageUrl = String(articleForm.imageUrl || '').trim();
    let resolvedPublicId = articleForm.imagePublicId || '';
    if (resolvedImageUrl.startsWith('data:image/') && extractCloudName(mediaConfig.cloudName)) {
      const uploaded = await uploadAdminImage(resolvedImageUrl, 'article', mediaConfig, 'pasted-cover.webp');
      resolvedImageUrl = uploaded.url;
      resolvedPublicId = uploaded.publicId || '';
    }

    const payload = {
      ...articleForm,
      imageUrl: resolvedImageUrl,
      imagePublicId: resolvedPublicId,
      tags: typeof articleForm.tags === 'string'
        ? articleForm.tags.split(',').map(t => t.trim()).filter(Boolean)
        : articleForm.tags
    };

    if (editingArticle) {
      await firebaseData.updateArticle(editingArticle.id, payload);
      if (onShowToast) onShowToast('Article / Event updated and public manifest bumped.');
    } else {
      await firebaseData.addArticle(payload);
      if (onShowToast) onShowToast('New article / event published to Main & Lite sites!');
    }

    setEditingArticle(null);
    setArticleUploadNote(null);
    setArticleForm(DEFAULT_ARTICLE_FORM);
  };

  const handleBatchImportFacebook = async (e) => {
    e.preventDefault();
    const raw = fbBatchText.trim();
    if (!raw) return;
    cyberAudio.playClick();
    setIsImportingFb(true);
    try {
      const parsed = firebaseData.parseFacebookPostsText(raw, 'https://www.facebook.com/FEUD.CODX');
      if (parsed.length === 0) {
        if (onShowToast) onShowToast('No valid post text found to import.');
        return;
      }
      await firebaseData.importArticlesBatch(parsed);
      setFbBatchText('');
      cyberAudio.playChime(659.25, 0.35);
      if (onShowToast) {
        onShowToast(`Imported ${parsed.length} @FEUD.CODX post(s) one by one into Firestore!`);
      }
    } finally {
      setIsImportingFb(false);
    }
  };

  const handleDeleteArticle = (id, title) => {
    if (isAdminDestructiveLocked) return;
    cyberAudio.playClick();
    setItemToDelete({
      kind: 'article',
      id,
      title: title || 'Untitled Article',
      cloudinaryNote: true
    });
  };

  // team roster (240x240 center-cropped square WebP <= 25 KB via Cloudinary)
  const handleMemberAvatarUpload = async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;

    cyberAudio.playClick();
    setIsUploadingAvatar(true);
    setMemberUploadNote(null);
    try {
      const res = await uploadAdminImage(file, 'avatar', mediaConfig, file.name);
      const kb = Math.max(1, Math.round(res.byteSize / 1024));
      setMemberForm((prev) => ({
        ...prev,
        avatar: res.url,
        avatarPublicId: res.publicId || ''
      }));
      setMemberUploadNote({
        ok: res.source === 'cloudinary',
        text:
          res.source === 'cloudinary'
            ? `Hosted on Cloudinary (240x240 square WebP, ~${kb} KB)`
            : res.warning || `Using compressed base64 fallback (~${kb} KB)`
      });
      if (res.source === 'cloudinary') {
        cyberAudio.playChime(659, 0.25);
        if (onShowToast) onShowToast(`Avatar uploaded to Cloudinary (240x240 WebP, ~${kb} KB)!`);
      } else if (onShowToast) {
        onShowToast(res.warning || 'Saved compressed base64 fallback.');
      }
    } catch (err) {
      console.error('[CODX Avatar Upload]', err);
      setMemberUploadNote({ ok: false, text: err?.message || 'Failed to upload avatar.' });
      if (onShowToast) onShowToast(err?.message || 'Could not process avatar image.');
    } finally {
      e.target.value = '';
      setIsUploadingAvatar(false);
    }
  };

  const handleSaveMember = async (e) => {
    e.preventDefault();
    if (isUploadingAvatar) return;
    cyberAudio.playClick();

    let resolvedAvatar = String(memberForm.avatar || '').trim();
    let resolvedAvatarPublicId = memberForm.avatarPublicId || '';
    if (resolvedAvatar.startsWith('data:image/') && extractCloudName(mediaConfig.cloudName)) {
      const uploaded = await uploadAdminImage(resolvedAvatar, 'avatar', mediaConfig, 'pasted-avatar.webp');
      resolvedAvatar = uploaded.url;
      resolvedAvatarPublicId = uploaded.publicId || '';
    }

    const payload = {
      ...memberForm,
      avatar: resolvedAvatar,
      avatarPublicId: resolvedAvatarPublicId,
      tags: typeof memberForm.tags === 'string'
        ? memberForm.tags.split(',').map(t => t.trim()).filter(Boolean)
        : memberForm.tags
    };

    if (editingMember) {
      await firebaseData.updateTeamMember(editingMember.id, payload);
      if (onShowToast) onShowToast('Officer profile updated.');
    } else {
      await firebaseData.addTeamMember(payload);
      if (onShowToast) onShowToast('New officer added to FEU Diliman roster.');
    }

    setEditingMember(null);
    setMemberUploadNote(null);
    setMemberForm({
      name: '',
      role: '',
      division: 'Executive Board',
      badge: 'EXEC BOARD',
      courseYear: '',
      bio: '',
      github: '',
      linkedin: '',
      facebook: '',
      website: '',
      avatar: '',
      avatarPublicId: '',
      tags: 'CODX, Officer'
    });
  };

  const handleDeleteMember = (id, name) => {
    if (isAdminDestructiveLocked) return;
    cyberAudio.playClick();
    setItemToDelete({
      kind: 'member',
      id,
      title: name || 'Officer',
      cloudinaryNote: true
    });
  };

  // applications (client deletion disabled by firestore.rules to preserve legacy archive)
  const handleApproveApp = async (id) => {
    cyberAudio.playClick();
    await firebaseData.updateApplicationStatus(id, 'approved');
    if (onShowToast) onShowToast('Application approved.');
  };

  const handleArchiveApp = async (id) => {
    cyberAudio.playClick();
    await firebaseData.updateApplicationStatus(id, 'archived');
    if (onShowToast) onShowToast('Application archived.');
  };

  // committee tracks
  const handleSaveTrack = async (e) => {
    e.preventDefault();
    if (!trackForm.name.trim()) return;
    cyberAudio.playClick();

    if (editingTrack) {
      await firebaseData.updateTrack(editingTrack.id, trackForm);
      setEditingTrack(null);
      if (onShowToast) onShowToast('Committee track updated!');
    } else {
      await firebaseData.addTrack(trackForm);
      if (onShowToast) onShowToast('New committee track added!');
    }
    setTrackForm({ name: '', description: '' });
  };

  const handleDeleteTrack = (id, name) => {
    if (isAdminDestructiveLocked) return;
    cyberAudio.playClick();
    setItemToDelete({
      kind: 'track',
      id,
      title: name || 'Committee Track',
      cloudinaryNote: false
    });
  };

  const confirmDeleteItem = async () => {
    if (!itemToDelete || isDeletingItem) return;
    const target = itemToDelete;
    cyberAudio.playClick();
    setIsDeletingItem(true);
    try {
      if (target.kind === 'article') {
        await firebaseData.deleteArticle(target.id);
        if (onShowToast) onShowToast('Article deleted.');
      } else if (target.kind === 'member') {
        await firebaseData.deleteTeamMember(target.id);
        if (onShowToast) onShowToast('Officer removed from directory.');
      } else if (target.kind === 'track') {
        await firebaseData.deleteTrack(target.id);
        if (onShowToast) onShowToast('Committee track deleted.');
      }
      setItemToDelete(null);
    } catch (err) {
      if (onShowToast) onShowToast(err?.message || 'Failed to delete item.');
    } finally {
      setIsDeletingItem(false);
    }
  };

  const requiredSeedWord = overwritePublicCollections ? 'RESET' : 'SEED';

  const handleConfirmFactorySeed = async () => {
    if (isSeedingFactory || isAdminDestructiveLocked) return;
    if (seedConfirmWord.trim().toUpperCase() !== requiredSeedWord) return;
    cyberAudio.playClick();
    setIsSeedingFactory(true);
    try {
      const mode = overwritePublicCollections ? 'overwrite_public' : 'missing_only';
      const res = await firebaseData.resetFactoryData({ mode });
      setSeedModalOpen(false);
      setSeedConfirmWord('');
      setOverwritePublicCollections(false);
      if (onShowToast) {
        onShowToast(
          mode === 'overwrite_public'
            ? `Public factory collections reset (${res.addedCount} items written). Events/check-ins/applications untouched.`
            : `Safe seed complete: added ${res.addedCount} missing factory item(s). Existing records untouched.`
        );
      }
    } catch (err) {
      if (onShowToast) onShowToast(err?.message || 'Could not seed factory data.');
    } finally {
      setIsSeedingFactory(false);
    }
  };

  if (!standalone && !isOpen) return null;

  const panelContent = (
    <div className={`glass-panel w-full flex flex-col rounded-3xl border border-white/15 overflow-hidden shadow-2xl ${standalone ? 'max-w-6xl min-h-[calc(100vh-3rem)] my-4 mx-auto' : 'max-w-5xl max-h-[92vh]'}`}>

      {/* Header Bar */}
      <div className="px-6 py-4 bg-white/[0.02] border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 flex items-center justify-center shrink-0">
            <img
              src="/images/CODX.png"
              alt="CODX Logo"
              className="w-full h-full object-contain filter drop-shadow-[0_2px_12px_rgba(255,215,0,0.35)]"
            />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 id="admin-modal-title" className="font-['Space_Grotesk'] font-bold text-white text-base">
                CODX ADMIN DASHBOARD
              </h1>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#FF7A00]/15 text-[#FFD700] border border-[#FFD700]/30 font-semibold">
                FEU DILIMAN
              </span>
            </div>
            <div className="text-[11px] font-mono text-slate-400">
              {authLoading
                ? 'Checking Officer Session...'
                : session
                  ? `Signed in as: ${session.username} (${session.email})`
                  : 'Officer Authentication Required'}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {standalone && (
            <a
              href="/"
              className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 text-slate-300 hover:text-white text-xs font-mono flex items-center gap-1.5 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-[#FFD700]" aria-hidden="true" />
              <span>CODX Site</span>
            </a>
          )}
          {session && (
            <button
              onClick={handleLogout}
              className="min-h-[38px] px-4 py-1.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 hover:text-white text-xs font-mono hover:bg-rose-500/25 transition-colors cursor-pointer"
            >
              LOGOUT
            </button>
          )}
          {!standalone && onClose && (
            <button
              onClick={onClose}
              aria-label="Close Admin Portal"
              className="w-10 h-10 rounded-full bg-white/[0.04] border border-white/10 text-slate-400 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Modal Body */}
      <div className="flex-1 overflow-y-auto p-6">
        {authLoading ? (
          <div className="max-w-md mx-auto py-16 text-center space-y-3">
            <Loader2 className="w-8 h-8 mx-auto text-[#FFD700] animate-spin" aria-hidden="true" />
            <div className="text-xs font-mono text-slate-300">
              Verifying Firebase Auth officer session...
            </div>
          </div>
        ) : !session ? (
          /* Secure Admin Login Screen */
          <div className="max-w-md mx-auto py-10 text-center">
            <div className="w-14 h-14 mx-auto mb-4 rounded-2xl bg-[#120726]/80 border border-[#FFD700]/30 flex items-center justify-center text-[#FFD700] shadow-[0_0_20px_rgba(255,215,0,0.25)]">
              <Lock className="w-6 h-6 text-[#FFD700]" aria-hidden="true" />
            </div>
            <h4 className="text-xl font-bold font-['Space_Grotesk'] text-white mb-2">
              CODX OFFICER PORTAL
            </h4>
            <p className="text-xs text-slate-300 font-mono mb-6">
              Sign in with your administrator credentials to manage officers, committees, frames, and applications.
            </p>

            {authMismatchEmail && (
              <div className="mb-4 p-3.5 rounded-xl bg-amber-500/15 border border-amber-400/40 text-amber-200 text-xs font-mono space-y-2 text-left" role="alert">
                <div className="flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-[#FFD700] shrink-0 mt-0.5" aria-hidden="true" />
                  <span>
                    Currently signed in as <strong>{authMismatchEmail}</strong>, which does not match the Firestore admin rule (<code>codxadmin@codx-fb513.web.app</code>). Sign out and log in with <code>CODXADMIN</code>.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-white font-bold cursor-pointer"
                >
                  Sign Out ({authMismatchEmail})
                </button>
              </div>
            )}

            {loginError && (
              <div className="mb-4 p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs font-mono flex items-center gap-2 text-left" role="alert">
                <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{loginError}</span>
              </div>
            )}

            <form onSubmit={handleLogin} className="space-y-4 text-left">
              <div>
                <label htmlFor="admin-username" className="text-xs font-mono text-slate-300 block mb-1 font-medium">
                  ADMIN USERNAME
                </label>
                <input
                  id="admin-username"
                  type="text"
                  required
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Enter admin username"
                  className="glass-input w-full px-3.5 py-2.5 rounded-xl text-xs font-mono min-h-[44px]"
                />
              </div>
              <div>
                <label htmlFor="admin-password" className="text-xs font-mono text-slate-300 block mb-1 font-medium">
                  PASSWORD
                </label>
                <div className="relative">
                  <input
                    id="admin-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password"
                    className="glass-input w-full pl-3.5 pr-11 py-2.5 rounded-xl text-xs font-mono min-h-[44px]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-white transition-colors cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                className="w-full min-h-[46px] py-2.5 rounded-xl btn-primary-purple font-mono text-xs font-bold transition-all active:scale-[0.98] cursor-pointer"
              >
                SIGN IN
              </button>
            </form>
          </div>
        ) : (
          /* Logged In Admin Dashboard */
          <div>
            {protectedSyncError && (
              <div
                role="alert"
                className="mb-5 p-4 rounded-2xl bg-rose-500/15 border border-rose-500/40 text-rose-100 text-xs font-mono space-y-3"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" aria-hidden="true" />
                    <div className="space-y-1 min-w-0">
                      <div className="font-bold text-rose-200">OFFICER PERMISSION / AUTH MISMATCH</div>
                      <div className="break-words text-rose-200/90">{protectedSyncError}</div>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {protectedSyncDiag && (
                      <button
                        type="button"
                        aria-expanded={showProtectedDiag}
                        onClick={() => setShowProtectedDiag((prev) => !prev)}
                        className="min-h-[36px] px-3 py-1.5 rounded-xl bg-black/35 hover:bg-black/55 border border-white/15 text-slate-200 font-bold cursor-pointer"
                      >
                        {showProtectedDiag ? 'Hide Diagnostics' : 'Diagnostics'}
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={isRetryingSync}
                      onClick={handleRetryProtectedSync}
                      className="min-h-[36px] px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isRetryingSync ? 'animate-spin' : ''}`} aria-hidden="true" />
                      <span>{isRetryingSync ? 'Syncing...' : 'Retry Sync'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="min-h-[36px] px-3 py-1.5 rounded-xl bg-rose-500/30 hover:bg-rose-500/45 border border-rose-400/50 text-white font-bold cursor-pointer"
                    >
                      Sign Out &amp; Re-Login
                    </button>
                  </div>
                </div>

                {showProtectedDiag && protectedSyncDiag && (
                  <div className="p-3 rounded-xl bg-black/55 border border-white/10 text-[11px] text-slate-200 space-y-1 break-all">
                    <div><span className="text-slate-400">Failing Path &amp; Op:</span> <span className="text-[#FFD700]">{protectedSyncDiag.path} ({protectedSyncDiag.operation})</span></div>
                    <div><span className="text-slate-400">Error Code &amp; Message:</span> <span className="text-rose-200">{protectedSyncDiag.code}: {protectedSyncDiag.message}</span></div>
                    <div><span className="text-slate-400">Auth UID:</span> <span>{protectedSyncDiag.uid}</span></div>
                    <div><span className="text-slate-400">Token Claim Email:</span> <span>{protectedSyncDiag.claimEmail}</span></div>
                    <div><span className="text-slate-400">Token email_verified:</span> <span>{String(protectedSyncDiag.emailVerified)}</span></div>
                    <div><span className="text-slate-400">Firebase Project ID:</span> <span>{protectedSyncDiag.projectId}</span></div>
                  </div>
                )}
              </div>
            )}

            {/* Navigation Tabs (Accessible, min 44px tap target) */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4 mb-6 border-b border-white/10">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() => { cyberAudio.playClick(); setActiveTab('event-checkin'); }}
                  className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-mono transition-all flex items-center gap-2 cursor-pointer ${activeTab === 'event-checkin'
                    ? 'bg-[#6D28D9] text-white font-bold shadow-[0_0_15px_rgba(109,40,217,0.4)]'
                    : 'bg-white/[0.03] text-slate-300 hover:text-white border border-white/10'
                    }`}
                >
                  <QrCode className="w-4 h-4 text-[#FFD700]" aria-hidden="true" />
                  <span>Event Check-In</span>
                </button>

                <button
                  onClick={() => { cyberAudio.playClick(); setActiveTab('articles'); }}
                  className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-mono transition-all flex items-center gap-2 cursor-pointer ${activeTab === 'articles'
                    ? 'bg-[#6D28D9] text-white font-bold shadow-[0_0_15px_rgba(109,40,217,0.4)]'
                    : 'bg-white/[0.03] text-slate-300 hover:text-white border border-white/10'
                    }`}
                >
                  <FileText className="w-4 h-4" aria-hidden="true" />
                  <span>Articles & Events ({articles.length})</span>
                </button>

                <button
                  onClick={() => { cyberAudio.playClick(); setActiveTab('team'); }}
                  className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-mono transition-all flex items-center gap-2 cursor-pointer ${activeTab === 'team'
                    ? 'bg-[#6D28D9] text-white font-bold shadow-[0_0_15px_rgba(109,40,217,0.4)]'
                    : 'bg-white/[0.03] text-slate-300 hover:text-white border border-white/10'
                    }`}
                >
                  <Users className="w-4 h-4" aria-hidden="true" />
                  <span>Members &amp; Officers ({team.length})</span>
                </button>

                <button
                  onClick={() => { cyberAudio.playClick(); setActiveTab('frames'); }}
                  className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-mono transition-all flex items-center gap-2 cursor-pointer ${activeTab === 'frames'
                    ? 'bg-[#6D28D9] text-white font-bold shadow-[0_0_15px_rgba(109,40,217,0.4)]'
                    : 'bg-white/[0.03] text-slate-300 hover:text-white border border-white/10'
                    }`}
                >
                  <Layers className="w-4 h-4" aria-hidden="true" />
                  <span>Event Frames ({frames.length})</span>
                </button>

                <button
                  onClick={() => { cyberAudio.playClick(); setActiveTab('applications'); }}
                  className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-mono transition-all flex items-center gap-2 cursor-pointer ${activeTab === 'applications'
                    ? 'bg-[#6D28D9] text-white font-bold shadow-[0_0_15px_rgba(109,40,217,0.4)]'
                    : 'bg-white/[0.03] text-slate-300 hover:text-white border border-white/10'
                    }`}
                >
                  <Inbox className="w-4 h-4 text-[#FFD700]" aria-hidden="true" />
                  <span>Applications ({applications.length})</span>
                  {applications.filter(a => a.status === 'pending').length > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full bg-[#FFD700] text-black font-bold text-[10px] leading-none">
                      {applications.filter(a => a.status === 'pending').length}
                    </span>
                  )}
                </button>

                <button
                  onClick={() => { cyberAudio.playClick(); setActiveTab('tracks'); }}
                  className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-mono transition-all flex items-center gap-2 cursor-pointer ${activeTab === 'tracks'
                    ? 'bg-[#6D28D9] text-white font-bold shadow-[0_0_15px_rgba(109,40,217,0.4)]'
                    : 'bg-white/[0.03] text-slate-300 hover:text-white border border-white/10'
                    }`}
                >
                  <Database className="w-4 h-4" aria-hidden="true" />
                  <span>Committees & Tracks ({tracks.length})</span>
                </button>
              </div>
            </div>

            {/* TAB 0: EVENT CHECK-IN & QR SCANNER */}
            {activeTab === 'event-checkin' && (
              <Suspense
                fallback={
                  <div className="p-8 rounded-2xl glass-panel border border-white/10 text-center text-xs font-mono text-slate-300">
                    Loading Event Check-In Workspace...
                  </div>
                }
              >
                <EventCheckInTab
                  session={session}
                  onShowToast={onShowToast}
                  onForceReauth={handleLogout}
                />
              </Suspense>
            )}

            {/* TAB 1: EVENT FRAMES TAB (Cloudinary unsigned upload + backup URL toggle) */}
            {activeTab === 'frames' && (
              <div className="space-y-5">

                {/* Cloudinary Status & Settings Drawer (Officer-only, stored in site_config/media_config) */}
                <div className="glass-card p-4 sm:p-5 rounded-2xl border border-white/10">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-mono text-[11px] font-bold border ${
                          mediaConfig.cloudName
                            ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                            : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                        }`}
                      >
                        <CheckCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span className="truncate">
                          {mediaConfig.cloudName
                            ? `CONNECTED: ${mediaConfig.cloudName} / ${mediaConfig.uploadPreset}`
                            : 'SETUP NEEDED: Enter Cloud Name'}
                        </span>
                      </span>
                      {mediaBusy === 'loading' && (
                        <span className="text-[11px] font-mono text-slate-400">Loading config...</span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        cyberAudio.playClick();
                        setMediaDrawerOpen((prev) => !prev);
                      }}
                      className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-xs font-mono text-slate-200 flex items-center gap-1.5 cursor-pointer"
                    >
                      <Settings className="w-3.5 h-3.5 text-purple-300" aria-hidden="true" />
                      <span>{mediaDrawerOpen ? 'HIDE CLOUDINARY SETTINGS' : 'CLOUDINARY SETTINGS'}</span>
                    </button>
                  </div>

                  {!mediaConfig.cloudName && (
                    <p className="mt-2.5 text-xs font-mono text-amber-200/90 leading-relaxed">
                      Enter your Cloudinary Cloud Name below (or paste a snippet like <code className="text-amber-300">cloud_name: 'abc123'</code> or <code className="text-amber-300">https://res.cloudinary.com/abc123/...</code>) to store lightweight frame URLs instead of base64 in Firestore.
                    </p>
                  )}

                  {mediaDrawerOpen && (
                    <form onSubmit={handleSaveMediaSettings} className="mt-4 pt-4 border-t border-white/10 space-y-3 text-xs font-mono">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="min-w-0">
                          <label htmlFor="cloudinary-cloud-name" className="text-slate-300 block mb-1">
                            CLOUD NAME (UNSIGNED):
                          </label>
                          <input
                            id="cloudinary-cloud-name"
                            type="text"
                            value={mediaInputCloudName}
                            onChange={(e) => setMediaInputCloudName(e.target.value)}
                            placeholder="e.g. your-cloud-name or res.cloudinary.com/your-cloud-name"
                            className="glass-input w-full px-3 py-2 rounded-xl min-h-[42px]"
                          />
                        </div>
                        <div className="min-w-0">
                          <label htmlFor="cloudinary-preset" className="text-slate-300 block mb-1">
                            UPLOAD PRESET (UNSIGNED):
                          </label>
                          <input
                            id="cloudinary-preset"
                            type="text"
                            value={mediaInputPreset}
                            onChange={(e) => setMediaInputPreset(e.target.value)}
                            placeholder="your_unsigned_preset"
                            className="glass-input w-full px-3 py-2 rounded-xl min-h-[42px]"
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5">
                        <button
                          type="submit"
                          disabled={mediaBusy === 'saving' || mediaBusy === 'testing' || mediaBusy === 'migrating'}
                          className="min-h-[40px] px-4 py-2 rounded-xl btn-primary-purple font-bold cursor-pointer disabled:opacity-50"
                        >
                          {mediaBusy === 'saving' ? 'SAVING...' : 'SAVE SETTINGS'}
                        </button>
                        <button
                          type="button"
                          onClick={handleTestMediaSettings}
                          disabled={mediaBusy === 'saving' || mediaBusy === 'testing' || mediaBusy === 'migrating'}
                          className="min-h-[40px] px-4 py-2 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/15 text-slate-200 font-bold cursor-pointer disabled:opacity-50"
                        >
                          {mediaBusy === 'testing' ? 'TESTING...' : 'TEST CONNECTION'}
                        </button>
                        <button
                          type="button"
                          onClick={handleMigrateLegacyImages}
                          disabled={mediaBusy === 'saving' || mediaBusy === 'testing' || mediaBusy === 'migrating' || !mediaConfig.cloudName}
                          className="min-h-[40px] px-4 py-2 rounded-xl bg-[#FFD700]/15 hover:bg-[#FFD700]/25 border border-[#FFD700]/45 text-[#FFD700] font-bold cursor-pointer disabled:opacity-50"
                        >
                          {mediaBusy === 'migrating'
                            ? migrationProgress
                              ? `MIGRATING ${migrationProgress.current}/${migrationProgress.total}...`
                              : 'SCANNING...'
                            : `MIGRATE BASE64 IMAGES TO CLOUDINARY${legacyBase64Count > 0 ? ` (${legacyBase64Count})` : ''}`}
                        </button>
                      </div>

                      <div className="text-[11px] text-slate-400 leading-relaxed">
                        Unsigned browser uploads only (never paste an API secret). Replacing or deleting an image updates Firestore immediately and bumps <code className="text-purple-300">site_config/public_manifest</code>; old orphaned files can be cleaned up manually in Cloudinary Media Library if desired.
                      </div>

                      {mediaBusy === 'migrating' && migrationProgress && (
                        <div className="p-2.5 rounded-xl border border-purple-400/35 bg-purple-500/10 text-[11px] text-purple-200 truncate">
                          Uploading ({migrationProgress.current}/{migrationProgress.total}) from {migrationProgress.collection}: {migrationProgress.label}
                        </div>
                      )}

                      {mediaFeedback && (
                        <div
                          className={`p-2.5 rounded-xl border text-[11px] break-words ${
                            mediaFeedback.ok
                              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                              : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
                          }`}
                        >
                          {mediaFeedback.text}
                        </div>
                      )}
                    </form>
                  )}
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">

                  {/* Upload Form */}
                  <div className="lg:col-span-5 glass-card p-5 sm:p-6 rounded-2xl border border-white/10 min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                      <h4 className="font-mono text-xs font-bold text-white flex items-center gap-2">
                        <Plus className="w-4 h-4 text-purple-400 shrink-0" aria-hidden="true" />
                        <span>{editingFrame ? 'EDIT EVENT FRAME & WINDOW' : 'UPLOAD CUSTOM EVENT FRAME'}</span>
                      </h4>
                      {editingFrame && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingFrame(null);
                            setFrameUploadInfo(null);
                            setFrameForm({
                              title: '',
                              event: 'FEU Diliman Tech Fest',
                              badge: 'EVENT 2026',
                              accentColor: '#8B5CF6',
                              styleType: 'custom-png',
                              overlayUrl: '',
                              public_id: '',
                              description: '',
                              photoWindow: { ...DEFAULT_PHOTO_WINDOW }
                            });
                          }}
                          className="text-[11px] font-mono text-amber-300 hover:underline cursor-pointer"
                        >
                          Cancel Edit
                        </button>
                      )}

                      <div className="flex items-center gap-1 p-1 rounded-xl bg-black/40 border border-white/10 text-[10px] font-mono">
                        <button
                          type="button"
                          onClick={() => setFrameInputMode('upload')}
                          className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                            frameInputMode === 'upload'
                              ? 'bg-purple-600/80 text-white font-bold'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          FILE UPLOAD
                        </button>
                        <button
                          type="button"
                          onClick={() => setFrameInputMode('url')}
                          className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                            frameInputMode === 'url'
                              ? 'bg-purple-600/80 text-white font-bold'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          PASTE IMAGE URL
                        </button>
                      </div>
                    </div>

                    <form onSubmit={handleAddFrame} className="space-y-4 text-xs font-mono">

                      {frameInputMode === 'upload' ? (
                        <div>
                          <label className="text-slate-300 block mb-1.5 font-medium">
                            CUSTOM FRAME OVERLAY (PNG / WEBP / JPG, MAX 8 MB):
                          </label>
                          <input
                            ref={frameFileInputRef}
                            type="file"
                            accept="image/png, image/webp, image/jpeg"
                            onChange={handleFrameFileUpload}
                            className="hidden"
                            id="frame-file-upload"
                          />
                          <button
                            type="button"
                            disabled={isUploadingFrame}
                            onClick={() => frameFileInputRef.current?.click()}
                            className="w-full min-h-[44px] py-2 px-3 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-slate-200 hover:text-white flex items-center justify-center gap-2 transition-all active:scale-[0.98] disabled:opacity-60 cursor-pointer"
                          >
                            <Upload className="w-4 h-4 text-purple-400 shrink-0" aria-hidden="true" />
                            <span>
                              {isUploadingFrame
                                ? 'COMPRESSING & UPLOADING...'
                                : frameForm.overlayUrl
                                  ? 'CHANGE OVERLAY FILE'
                                  : 'CHOOSE PNG / WEBP FILE (TRANSPARENT)'}
                            </span>
                          </button>

                          {!mediaConfig.cloudName && (
                            <p className="mt-2 text-[11px] text-amber-300/90 leading-snug">
                              Cloudinary Cloud Name is unset; uploads currently use base64 fallback. Finish setup above for campus-wide events.
                            </p>
                          )}
                        </div>
                      ) : (
                        <div>
                          <label htmlFor="frame-paste-url" className="text-slate-300 block mb-1.5 font-medium flex items-center gap-1.5">
                            <Link className="w-3.5 h-3.5 text-purple-400" aria-hidden="true" />
                            DIRECT IMAGE URL (HTTPS):
                          </label>
                          <input
                            id="frame-paste-url"
                            type="url"
                            value={frameForm.overlayUrl}
                            onChange={(e) => {
                              setFrameUploadInfo(null);
                              setFrameForm((prev) => ({
                                ...prev,
                                overlayUrl: e.target.value,
                                public_id: '',
                                styleType: 'custom-png'
                              }));
                            }}
                            placeholder="https://res.cloudinary.com/.../frame.webp"
                            className="glass-input w-full px-3 py-2 rounded-xl min-h-[44px]"
                          />
                        </div>
                      )}

                      {/* Live Overlay Thumbnail Preview */}
                      {frameForm.overlayUrl && (
                        <div className="p-2.5 rounded-xl bg-black/60 border border-white/10 flex items-center gap-3 min-w-0">
                          <div className="w-12 h-12 rounded-lg bg-black/80 p-1 border border-purple-500/30 flex items-center justify-center overflow-hidden shrink-0">
                            <img
                              src={frameForm.overlayUrl}
                              alt="Overlay preview"
                              crossOrigin="anonymous"
                              className="w-full h-full object-contain"
                            />
                          </div>
                          <div className="min-w-0 flex-1 text-[11px] font-mono">
                            {frameUploadInfo?.source === 'cloudinary' ? (
                              <div className="text-emerald-400 truncate">
                                ✓ Hosted on Cloudinary ({frameUploadInfo.dims}, ~{frameUploadInfo.kb} KB)
                              </div>
                            ) : frameForm.overlayUrl.startsWith('http') ? (
                              <div className="text-emerald-400 truncate">
                                ✓ External HTTPS Overlay Ready
                              </div>
                            ) : (
                              <div className="text-amber-300 truncate">
                                ✓ Base64 Fallback (~{Math.round((frameForm.overlayUrl.length * 0.75) / 1024)} KB)
                              </div>
                            )}
                            {frameForm.public_id && (
                              <div className="text-[10px] text-slate-400 truncate">
                                ID: {frameForm.public_id}
                              </div>
                            )}
                          </div>
                        </div>
                      )}

                      {/* Frame Title */}
                      <div>
                        <label htmlFor="frame-title" className="text-slate-300 block mb-1">FRAME TITLE:</label>
                        <input
                          id="frame-title"
                          type="text"
                          required
                          value={frameForm.title}
                          onChange={(e) => setFrameForm({ ...frameForm, title: e.target.value })}
                          placeholder="e.g. FEU Diliman Cyber Vanguard 2026"
                          className="glass-input w-full px-3 py-2 rounded-xl min-h-[44px]"
                        />
                      </div>

                      {/* Event / Theme */}
                      <div>
                        <label htmlFor="frame-event" className="text-slate-300 block mb-1">EVENT / THEME:</label>
                        <input
                          id="frame-event"
                          type="text"
                          required
                          value={frameForm.event}
                          onChange={(e) => setFrameForm({ ...frameForm, event: e.target.value })}
                          placeholder="e.g. Tamaraw Tech Week"
                          className="glass-input w-full px-3 py-2 rounded-xl min-h-[44px]"
                        />
                      </div>

                      {/* Badge Text & Accent Color */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="min-w-0">
                          <label htmlFor="frame-badge" className="text-slate-300 block mb-1">BADGE TEXT:</label>
                          <input
                            id="frame-badge"
                            type="text"
                            required
                            value={frameForm.badge}
                            onChange={(e) => setFrameForm({ ...frameForm, badge: e.target.value })}
                            placeholder="MEMBER PASS"
                            className="glass-input w-full px-3 py-2 rounded-xl min-h-[44px]"
                          />
                        </div>
                        <div className="min-w-0">
                          <label htmlFor="frame-color" className="text-slate-300 block mb-1">ACCENT COLOR:</label>
                          <div className="flex items-center gap-2">
                            <input
                              id="frame-color"
                              type="text"
                              value={frameForm.accentColor}
                              onChange={(e) => setFrameForm({ ...frameForm, accentColor: e.target.value })}
                              placeholder="#a855f7"
                              className="glass-input w-full px-3 py-2 rounded-xl min-h-[44px]"
                            />
                            <input
                              type="color"
                              value={/^#[0-9a-fA-F]{6}$/.test(frameForm.accentColor || '') ? frameForm.accentColor : '#a855f7'}
                              onChange={(e) => setFrameForm({ ...frameForm, accentColor: e.target.value })}
                              className="w-10 h-10 rounded-xl bg-transparent border border-white/20 cursor-pointer shrink-0"
                              aria-label="Color Picker"
                            />
                          </div>
                        </div>
                      </div>

                      {/* Interactive Photo Window / Cutout Editor */}
                      <FrameWindowEditor
                        value={frameForm.photoWindow}
                        onChange={(nextWin) => setFrameForm((prev) => ({ ...prev, photoWindow: nextWin }))}
                        overlayUrl={frameForm.overlayUrl}
                        accentColor={frameForm.accentColor}
                      />

                      <button
                        type="submit"
                        disabled={isPublishingFrame || isUploadingFrame}
                        className="w-full min-h-[44px] py-3 rounded-xl btn-primary-purple font-mono text-xs font-bold tracking-wider transition-all mt-2 active:scale-[0.98] cursor-pointer disabled:opacity-50"
                      >
                        {isUploadingFrame
                          ? 'WAITING FOR UPLOAD...'
                          : isPublishingFrame
                            ? 'SAVING...'
                            : editingFrame
                              ? 'UPDATE FRAME'
                              : 'PUBLISH'}
                      </button>
                    </form>
                  </div>

                  {/* List of Active Frames */}
                  <div className="lg:col-span-7 space-y-3 min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h4 className="font-mono text-xs font-bold text-slate-300">
                        ACTIVE FRAMES IN SELECTOR POOL ({frames.length})
                      </h4>
                      <span className="text-[11px] font-mono text-slate-500">Live Synced with PFP Generator</span>
                    </div>

                    <div className="space-y-2.5 max-h-[500px] overflow-y-auto pr-1">
                      {frames.map((f) => (
                        <div
                          key={f.id}
                          className="glass-panel p-4 rounded-2xl border border-white/10 flex items-center justify-between gap-4 min-w-0"
                        >
                          <div className="flex items-center gap-3 min-w-0 flex-1">
                            <div className="w-12 h-12 rounded-xl bg-black/60 border border-white/10 p-1 flex items-center justify-center shrink-0">
                              {f.overlayUrl ? (
                                <img
                                  src={f.overlayUrl}
                                  alt={f.title}
                                  crossOrigin="anonymous"
                                  className="w-full h-full object-contain"
                                />
                              ) : (
                                <div
                                  className="w-7 h-7 rounded-full border-2"
                                  style={{ borderColor: f.accentColor || '#8B5CF6' }}
                                />
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="text-xs font-bold text-white font-mono truncate">{f.title}</div>
                              <div className="text-[11px] font-mono text-slate-400 truncate">
                                {f.event} • <span className="text-purple-300 font-semibold">{f.badge}</span>
                              </div>
                              <div className="text-[10px] font-mono text-slate-400 truncate">
                                Window: <span className="text-[#FFD700]">{f.photoWindow?.shape || 'circle (legacy)'}</span>
                                {f.public_id ? ` • Cloudinary: ${f.public_id}` : ''}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                cyberAudio.playClick();
                                setEditingFrame(f);
                                setFrameUploadInfo(null);
                                setFrameForm({
                                  title: f.title || '',
                                  event: f.event || 'FEU Diliman Tech Fest',
                                  badge: f.badge || 'EVENT 2026',
                                  accentColor: f.accentColor || '#8B5CF6',
                                  styleType: f.styleType || 'custom-png',
                                  overlayUrl: f.overlayUrl || f.customPng || '',
                                  public_id: f.public_id || '',
                                  description: f.description || '',
                                  photoWindow: f.photoWindow
                                    ? normalizePhotoWindow(f.photoWindow)
                                    : { ...DEFAULT_PHOTO_WINDOW, shape: 'circle', bgColor: '#050508' }
                                });
                              }}
                              aria-label={`Edit ${f.title} frame`}
                              className="min-h-[44px] min-w-[44px] p-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.1] text-slate-300 hover:text-[#FFD700] flex items-center justify-center transition-colors cursor-pointer"
                            >
                              <Edit3 className="w-4 h-4" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              disabled={isAdminDestructiveLocked}
                              onClick={() => {
                                cyberAudio.playClick();
                                setFrameToDelete(f);
                              }}
                              aria-label={`Delete ${f.title} frame`}
                              className="min-h-[44px] min-w-[44px] p-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 flex items-center justify-center transition-colors cursor-pointer disabled:opacity-40"
                            >
                              <Trash2 className="w-4 h-4" aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

{/* TAB 2: ARTICLES & EVENTS TAB */ }
{
  activeTab === 'articles' && (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">

      {/* Left Column: Publish Form + @FEUD.CODX Multi-Post Importer */}
      <div className="lg:col-span-5 space-y-5">
        <div className="glass-card p-5 sm:p-6 rounded-2xl border border-white/10">
          <h4 className="font-mono text-xs font-bold text-white mb-4 flex items-center justify-between">
            <span>{editingArticle ? 'EDIT ARTICLE / EVENT' : 'PUBLISH NEW ARTICLE / EVENT'}</span>
            {editingArticle && (
              <button
                type="button"
                onClick={() => {
                  setEditingArticle(null);
                  setArticleForm(DEFAULT_ARTICLE_FORM);
                }}
                className="text-[11px] text-amber-300 hover:underline font-mono cursor-pointer"
              >
                Cancel Edit
              </button>
            )}
          </h4>

          <form onSubmit={handleSaveArticle} className="space-y-3.5 text-xs font-mono">

            {/* Image Upload or URL */}
            <div>
              <label className="text-slate-300 block mb-1 font-medium">
                COVER / PUBMAT IMAGE (AUTO 960PX WEBP):
              </label>
              <input
                ref={articleFileInputRef}
                type="file"
                accept="image/jpeg, image/png, image/webp"
                onChange={handleArticleImageUpload}
                className="hidden"
                id="art-file-upload"
              />
              <div className="flex gap-2 mb-2">
                <button
                  type="button"
                  disabled={isUploadingArticleImg}
                  onClick={() => articleFileInputRef.current?.click()}
                  className="flex-1 min-h-[42px] py-2 px-3 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-slate-200 flex items-center justify-center gap-2 transition-all active:scale-[0.98] cursor-pointer disabled:opacity-60"
                >
                  <Upload className="w-4 h-4 text-purple-400" aria-hidden="true" />
                  <span>{isUploadingArticleImg ? 'COMPRESSING & UPLOADING...' : 'UPLOAD PUBMAT IMAGE'}</span>
                </button>
              </div>
              <input
                type="text"
                value={articleForm.imageUrl}
                onChange={(e) => {
                  setArticleUploadNote(null);
                  setArticleForm({ ...articleForm, imageUrl: e.target.value, imagePublicId: '' });
                }}
                placeholder="or paste image URL / asset path (optional)"
                className="glass-input w-full px-3 py-2 rounded-xl min-h-[40px] text-[11px]"
              />
              {articleUploadNote && (
                <div className={`mt-1.5 text-[11px] font-mono ${articleUploadNote.ok ? 'text-emerald-400' : 'text-amber-300'}`}>
                  {articleUploadNote.text}
                </div>
              )}
              {articleForm.imageUrl && (
                <div className="mt-2 p-2 rounded-xl bg-black/50 border border-white/10 flex items-center gap-2.5 min-w-0">
                  <img
                    src={articleForm.imageUrl}
                    alt="Cover preview"
                    className="w-12 h-12 rounded-lg object-cover border border-white/10 shrink-0"
                    onError={(e) => { e.currentTarget.style.display = 'none'; }}
                  />
                  <span className="text-[10px] text-slate-400 truncate">
                    {articleForm.imageUrl.startsWith('https://res.cloudinary.com')
                      ? 'Cloudinary HTTPS cover ready'
                      : articleForm.imageUrl}
                  </span>
                </div>
              )}
            </div>

            {/* Title */}
            <div>
              <label htmlFor="art-title" className="text-slate-300 block mb-1">HEADLINE / EVENT TITLE:</label>
              <input
                id="art-title"
                type="text"
                required
                value={articleForm.title}
                onChange={(e) => setArticleForm({ ...articleForm, title: e.target.value })}
                placeholder="e.g. CODX General Assembly 2026"
                className="glass-input w-full px-3 py-2 rounded-xl min-h-[44px]"
              />
            </div>

            {/* Category & Date */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="art-cat" className="text-slate-300 block mb-1">CATEGORY:</label>
                <select
                  id="art-cat"
                  value={articleForm.category}
                  onChange={(e) => setArticleForm({ ...articleForm, category: e.target.value })}
                  className="glass-input w-full px-3 py-2 rounded-xl bg-[#120a22] min-h-[44px]"
                >
                  <option value="Announcement">Announcement</option>
                  <option value="Event">Event</option>
                  <option value="Facebook Post">Facebook Post</option>
                  <option value="Article">Article</option>
                  <option value="Workshop">Workshop</option>
                  <option value="Hackathon">Hackathon</option>
                  <option value="Community">Community</option>
                </select>
              </div>
              <div>
                <label htmlFor="art-date" className="text-slate-300 block mb-1">DATE / SCHEDULE:</label>
                <input
                  id="art-date"
                  type="text"
                  required
                  value={articleForm.date}
                  onChange={(e) => setArticleForm({ ...articleForm, date: e.target.value })}
                  placeholder="DEC 15, 2026"
                  className="glass-input w-full px-3 py-2 rounded-xl min-h-[44px]"
                />
              </div>
            </div>

            {/* Badge, Author & Venue */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="art-badge" className="text-slate-300 block mb-1">BADGE:</label>
                <input
                  id="art-badge"
                  type="text"
                  value={articleForm.badge || ''}
                  onChange={(e) => setArticleForm({ ...articleForm, badge: e.target.value })}
                  placeholder="@FEUD.CODX"
                  className="glass-input w-full px-3 py-2 rounded-xl min-h-[40px] text-[11px]"
                />
              </div>
              <div>
                <label htmlFor="art-author" className="text-slate-300 block mb-1">AUTHOR / SOURCE:</label>
                <input
                  id="art-author"
                  type="text"
                  value={articleForm.author || ''}
                  onChange={(e) => setArticleForm({ ...articleForm, author: e.target.value })}
                  placeholder="CODX FEU Diliman"
                  className="glass-input w-full px-3 py-2 rounded-xl min-h-[40px] text-[11px]"
                />
              </div>
              <div>
                <label htmlFor="art-location" className="text-slate-300 block mb-1">VENUE (OPTIONAL):</label>
                <input
                  id="art-location"
                  type="text"
                  value={articleForm.location || ''}
                  onChange={(e) => setArticleForm({ ...articleForm, location: e.target.value })}
                  placeholder="FEU Diliman"
                  className="glass-input w-full px-3 py-2 rounded-xl min-h-[40px] text-[11px]"
                />
              </div>
            </div>

            {/* Facebook Link & External Link Inputs */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="art-fb-url" className="text-slate-300 block mb-1">FACEBOOK POST URL:</label>
                <input
                  id="art-fb-url"
                  type="url"
                  value={articleForm.facebookUrl || ''}
                  onChange={(e) => setArticleForm({ ...articleForm, facebookUrl: e.target.value })}
                  placeholder="https://www.facebook.com/FEUD.CODX"
                  className="glass-input w-full px-3 py-2 rounded-xl min-h-[42px] text-[11px]"
                />
              </div>
              <div>
                <label htmlFor="art-link-url" className="text-slate-300 block mb-1">ACTION / REG LINK (OPT):</label>
                <input
                  id="art-link-url"
                  type="text"
                  value={articleForm.linkUrl || ''}
                  onChange={(e) => setArticleForm({ ...articleForm, linkUrl: e.target.value })}
                  placeholder="https://... or #contact"
                  className="glass-input w-full px-3 py-2 rounded-xl min-h-[42px] text-[11px]"
                />
              </div>
            </div>

            {/* Excerpt */}
            <div>
              <label htmlFor="art-excerpt" className="text-slate-300 block mb-1">SHORT SUMMARY / EXCERPT:</label>
              <textarea
                id="art-excerpt"
                rows={2}
                required
                value={articleForm.excerpt}
                onChange={(e) => setArticleForm({ ...articleForm, excerpt: e.target.value })}
                placeholder="Brief summary shown on the article/event card..."
                className="glass-input w-full px-3 py-2 rounded-xl"
              />
            </div>

            {/* Full Scrollable Content */}
            <div>
              <label htmlFor="art-content" className="text-slate-300 block mb-1">FULL POST / ARTICLE CONTENT:</label>
              <textarea
                id="art-content"
                rows={4}
                value={articleForm.content}
                onChange={(e) => setArticleForm({ ...articleForm, content: e.target.value })}
                placeholder="Full Facebook caption or article body..."
                className="glass-input w-full px-3 py-2 rounded-xl"
              />
            </div>

            {/* Tags */}
            <div>
              <label htmlFor="art-tags" className="text-slate-300 block mb-1">TAGS (COMMA-SEPARATED):</label>
              <input
                id="art-tags"
                type="text"
                value={articleForm.tags}
                onChange={(e) => setArticleForm({ ...articleForm, tags: e.target.value })}
                placeholder="CODX, FEUDiliman, TechWeek"
                className="glass-input w-full px-3 py-2 rounded-xl min-h-[42px]"
              />
            </div>

            <button
              type="submit"
              disabled={isUploadingArticleImg}
              className="w-full min-h-[44px] py-2.5 rounded-xl btn-primary-purple font-mono text-xs font-bold tracking-wider transition-all mt-2 active:scale-[0.98] cursor-pointer disabled:opacity-50"
            >
              {isUploadingArticleImg ? 'UPLOADING COVER...' : editingArticle ? 'UPDATE ARTICLE / EVENT' : 'PUBLISH ARTICLE / EVENT'}
            </button>
          </form>
        </div>

        {/* Batch @FEUD.CODX Facebook Posts Importer */}
        <div className="glass-card p-5 rounded-2xl border border-[#FFD700]/30 space-y-3 font-mono text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="font-bold text-[#FFD700] flex items-center gap-1.5">
              <FacebookIcon className="w-4 h-4 text-[#FFD700]" />
              <span>BATCH IMPORT @FEUD.CODX POSTS</span>
            </span>
            <a
              href="https://www.facebook.com/FEUD.CODX"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[10px] text-purple-300 hover:text-white underline"
            >
              Open @FEUD.CODX
            </a>
          </div>
          <p className="text-[11px] text-slate-300 leading-relaxed">
            Paste one or multiple Facebook post captions below (separate multiple posts with a line of <code className="text-[#FFD700]">---</code>). Optional lines like <code className="text-[#FFD700]">Date: ...</code>, <code className="text-[#FFD700]">URL: ...</code>, or <code className="text-[#FFD700]">Image: ...</code> are detected automatically and saved one by one to Firestore.
          </p>
          <form onSubmit={handleBatchImportFacebook} className="space-y-2.5">
            <textarea
              rows={5}
              value={fbBatchText}
              onChange={(e) => setFbBatchText(e.target.value)}
              placeholder={'Date: DEC 2026\nURL: https://www.facebook.com/FEUD.CODX/posts/...\nPaste full Facebook post caption here #CODX #FEUDiliman\n---\nPaste next Facebook post here...'}
              className="glass-input w-full px-3 py-2 rounded-xl text-[11px]"
            />
            <button
              type="submit"
              disabled={isImportingFb || !fbBatchText.trim()}
              className="w-full min-h-[42px] py-2 rounded-xl btn-glass-gold font-bold text-xs cursor-pointer disabled:opacity-50"
            >
              {isImportingFb ? 'IMPORTING POSTS ONE BY ONE...' : 'IMPORT POSTS TO DATABASE'}
            </button>
          </form>
        </div>
      </div>

                  {/* Articles Feed */}
                  <div className="lg:col-span-7 space-y-3">
                    <h4 className="font-mono text-xs font-bold text-slate-300 mb-2">
                      PUBLISHED ARTICLES &amp; EVENTS ({articles.length})
                    </h4>

                    <div className="space-y-3 max-h-[560px] overflow-y-auto pr-1">
                      {articles.map((art) => (
                        <div key={art.id} className="glass-panel p-4 rounded-2xl border border-white/10 flex items-start justify-between gap-4">
                          <div className="flex gap-3 overflow-hidden">
                            {art.imageUrl ? (
                              <img
                                src={art.imageUrl}
                                alt={art.title || 'CODX Article'}
                                className="w-16 h-16 rounded-xl object-cover shrink-0 border border-white/10"
                              />
                            ) : (
                              <div className="w-16 h-16 rounded-xl bg-[#050508] border border-white/[0.08] flex items-center justify-center shrink-0 text-slate-500">
                                <FileText className="w-6 h-6 text-slate-500" />
                              </div>
                            )}
                            <div className="overflow-hidden space-y-1">
                              <div className="text-xs font-bold text-white font-mono leading-tight">{art.title || 'Untitled Article'}</div>
                              <div className="text-[11px] font-mono text-purple-300">
                                {art.category || 'Announcement'} • {art.date || 'TBA'}
                              </div>
                            <div className="flex items-center gap-3 pt-0.5">
                              {art.facebookUrl && (
                                <a
                                  href={art.facebookUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-[10px] font-mono text-[#8B5CF6] hover:text-white flex items-center gap-1"
                                >
                                  <FacebookIcon className="w-3 h-3 text-[#8B5CF6]" />
                                  <span>Facebook Post</span>
                                </a>
                              )}
                              {art.linkUrl && (
                                <a
                                  href={art.linkUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-[10px] font-mono text-slate-400 hover:text-white flex items-center gap-1 truncate"
                                >
                                  <ExternalLink className="w-3 h-3 text-slate-400" />
                                  <span className="truncate">{art.linkLabel || 'Link'}</span>
                                </a>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            onClick={() => {
                              cyberAudio.playClick();
                              setEditingArticle(art);
                              setArticleForm({
                                ...DEFAULT_ARTICLE_FORM,
                                ...art,
                                imageUrl: art.imageUrl || '',
                                location: art.location || '',
                                badge: art.badge || '@FEUD.CODX',
                                author: art.author || 'CODX FEU Diliman',
                                excerpt: art.excerpt || '',
                                content: art.content || '',
                                tags: Array.isArray(art.tags) ? art.tags.join(', ') : (art.tags || ''),
                                linkUrl: art.linkUrl || '',
                                linkLabel: art.linkLabel || 'VIEW DETAILS',
                                facebookUrl: art.facebookUrl || ''
                              });
                            }}
                            aria-label={`Edit ${art.title}`}
                            className="min-h-[44px] min-w-[44px] p-2 rounded-xl bg-white/[0.04] text-slate-300 hover:text-white flex items-center justify-center transition-colors"
                          >
                            <Edit3 className="w-4 h-4" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            disabled={isAdminDestructiveLocked}
                            onClick={() => handleDeleteArticle(art.id, art.title)}
                            aria-label={`Delete ${art.title}`}
                            className="min-h-[44px] min-w-[44px] p-2 rounded-xl bg-rose-500/10 text-rose-300 hover:bg-rose-500/20 flex items-center justify-center transition-colors cursor-pointer disabled:opacity-40"
                          >
                            <Trash2 className="w-4 h-4" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    ))}
    </div>
                </div >

              </div >
            )
}

{/* TAB 3: FEU TEAM ROSTER TAB */ }
{
  activeTab === 'team' && (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">

      {/* Officer Form */}
      <div className="lg:col-span-5 glass-card p-5 sm:p-6 rounded-2xl border border-white/10">
        <h4 className="font-mono text-xs font-bold text-white mb-4 flex items-center justify-between">
          <span>{editingMember ? 'UPDATE OFFICER PROFILE' : 'ADD NEW FEU OFFICER'}</span>
          {editingMember && (
            <button
              onClick={() => {
                setEditingMember(null);
                setMemberForm({
                  name: '',
                  role: '',
                  division: 'Executive Board',
                  badge: 'EXEC BOARD',
                  courseYear: '',
                  bio: '',
                  github: '',
                  linkedin: '',
                  facebook: '',
                  website: '',
                  avatar: '',
                  tags: 'CODX, Officer'
                });
              }}
              className="text-[11px] text-amber-300 hover:underline font-mono"
            >
              Cancel Edit
            </button>
          )}
        </h4>

        <form onSubmit={handleSaveMember} className="space-y-3.5 text-xs font-mono">

          {/* Avatar Upload or URL */}
          <div>
            <label className="text-slate-300 block mb-1 font-medium">
              OFFICER AVATAR / PHOTO (240X240 SQUARE WEBP):
            </label>
            <input
              ref={memberFileInputRef}
              type="file"
              accept="image/jpeg, image/png, image/webp"
              onChange={handleMemberAvatarUpload}
              className="hidden"
              id="member-avatar-upload"
            />
            <button
              type="button"
              disabled={isUploadingAvatar}
              onClick={() => memberFileInputRef.current?.click()}
              className="w-full min-h-[44px] py-2 px-3 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-slate-200 flex items-center justify-center gap-2 transition-all active:scale-[0.98] mb-2 cursor-pointer disabled:opacity-60"
            >
              <Upload className="w-4 h-4 text-purple-400" aria-hidden="true" />
              <span>{isUploadingAvatar ? 'CROPPING & UPLOADING...' : 'UPLOAD AVATAR FILE'}</span>
            </button>
            <input
              type="text"
              value={memberForm.avatar}
              onChange={(e) => {
                setMemberUploadNote(null);
                setMemberForm({ ...memberForm, avatar: e.target.value, avatarPublicId: '' });
              }}
              placeholder="or paste avatar image URL (leave blank for monogram)"
              className="glass-input w-full px-3 py-2 rounded-xl min-h-[40px] text-[11px]"
            />
            {memberUploadNote && (
              <div className={`mt-1.5 text-[11px] font-mono ${memberUploadNote.ok ? 'text-emerald-400' : 'text-amber-300'}`}>
                {memberUploadNote.text}
              </div>
            )}
            {memberForm.avatar && (
              <div className="mt-2 p-2 rounded-xl bg-black/50 border border-white/10 flex items-center gap-2.5 min-w-0">
                <img
                  src={memberForm.avatar}
                  alt="Avatar preview"
                  className="w-10 h-10 rounded-xl object-cover border border-white/10 shrink-0"
                  onError={(e) => { e.currentTarget.style.display = 'none'; }}
                />
                <span className="text-[10px] text-slate-400 truncate">
                  {memberForm.avatar.startsWith('https://res.cloudinary.com')
                    ? 'Cloudinary 240x240 WebP ready'
                    : memberForm.avatar}
                </span>
              </div>
            )}
          </div>

          {/* Name & Role */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="member-name" className="text-slate-300 block mb-1">FULL NAME:</label>
              <input
                id="member-name"
                type="text"
                required
                value={memberForm.name}
                onChange={(e) => setMemberForm({ ...memberForm, name: e.target.value })}
                placeholder="e.g. Tyrone Vance"
                className="glass-input w-full px-3 py-2 rounded-xl min-h-[44px]"
              />
            </div>
            <div>
              <label htmlFor="member-role" className="text-slate-300 block mb-1">ROLE / TITLE:</label>
              <input
                id="member-role"
                type="text"
                required
                value={memberForm.role}
                onChange={(e) => setMemberForm({ ...memberForm, role: e.target.value })}
                placeholder="Executive President"
                className="glass-input w-full px-3 py-2 rounded-xl min-h-[44px]"
              />
            </div>
          </div>

          {/* Division, Badge & Program/Year */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="member-div" className="text-slate-300 block mb-1">COMMITTEE / DIVISION:</label>
              <input
                id="member-div"
                type="text"
                value={memberForm.division}
                onChange={(e) => setMemberForm({ ...memberForm, division: e.target.value })}
                placeholder="e.g. Executive Board"
                className="glass-input w-full px-3 py-2 rounded-xl min-h-[44px]"
              />
            </div>
            <div>
              <label htmlFor="member-badge" className="text-slate-300 block mb-1">BADGE:</label>
              <input
                id="member-badge"
                type="text"
                value={memberForm.badge}
                onChange={(e) => setMemberForm({ ...memberForm, badge: e.target.value })}
                placeholder="e.g. EXEC BOARD / CCL"
                className="glass-input w-full px-3 py-2 rounded-xl min-h-[44px]"
              />
            </div>
            <div>
              <label htmlFor="member-course-year" className="text-slate-300 block mb-1">PROGRAM & YEAR:</label>
              <input
                id="member-course-year"
                type="text"
                value={memberForm.courseYear || ''}
                onChange={(e) => setMemberForm({ ...memberForm, courseYear: e.target.value })}
                placeholder="e.g. BSCS-SE • 1st Year"
                className="glass-input w-full px-3 py-2 rounded-xl min-h-[44px]"
              />
            </div>
          </div>

          {/* Customizable Social Profile Links */}
          <div className="space-y-2 pt-1 border-t border-white/[0.06]">
            <div className="text-[11px] font-bold text-slate-300 mb-1">CUSTOMIZABLE SOCIAL PROFILE LINKS:</div>

            <div className="flex items-center gap-2">
              <FacebookIcon className="w-4 h-4 text-[#8B5CF6] shrink-0" />
              <input
                type="url"
                value={memberForm.facebook}
                onChange={(e) => setMemberForm({ ...memberForm, facebook: e.target.value })}
                placeholder="Facebook Profile URL"
                className="glass-input w-full px-3 py-1.5 rounded-xl min-h-[40px] text-[11px]"
              />
            </div>

            <div className="flex items-center gap-2">
              <GithubIcon className="w-4 h-4 text-slate-400 shrink-0" />
              <input
                type="url"
                value={memberForm.github}
                onChange={(e) => setMemberForm({ ...memberForm, github: e.target.value })}
                placeholder="GitHub Profile URL"
                className="glass-input w-full px-3 py-1.5 rounded-xl min-h-[40px] text-[11px]"
              />
            </div>

            <div className="flex items-center gap-2">
              <LinkedinIcon className="w-4 h-4 text-slate-400 shrink-0" />
              <input
                type="url"
                value={memberForm.linkedin}
                onChange={(e) => setMemberForm({ ...memberForm, linkedin: e.target.value })}
                placeholder="LinkedIn Profile URL"
                className="glass-input w-full px-3 py-1.5 rounded-xl min-h-[40px] text-[11px]"
              />
            </div>

            <div className="flex items-center gap-2">
              <Globe className="w-4 h-4 text-slate-400 shrink-0" />
              <input
                type="url"
                value={memberForm.website}
                onChange={(e) => setMemberForm({ ...memberForm, website: e.target.value })}
                placeholder="Personal Website / Portfolio URL"
                className="glass-input w-full px-3 py-1.5 rounded-xl min-h-[40px] text-[11px]"
              />
            </div>
          </div>

          {/* Bio */}
          <div>
            <label htmlFor="member-bio" className="text-slate-300 block mb-1">BIOGRAPHY:</label>
            <textarea
              id="member-bio"
              rows={2}
              value={memberForm.bio}
              onChange={(e) => setMemberForm({ ...memberForm, bio: e.target.value })}
              placeholder="Brief technical biography and focus areas..."
              className="glass-input w-full px-3 py-2 rounded-xl"
            />
          </div>

          <button
            type="submit"
            disabled={isUploadingAvatar}
            className="w-full min-h-[44px] py-2.5 rounded-xl btn-primary-purple font-mono text-xs font-bold tracking-wider transition-all mt-2 active:scale-[0.98] disabled:opacity-50 cursor-pointer"
          >
            {isUploadingAvatar ? 'UPLOADING AVATAR...' : editingMember ? 'SAVE OFFICER CHANGES' : 'ADD TO FEU ROSTER'}
          </button>
        </form>
      </div>

      {/* Team List */}
      <div className="lg:col-span-7 space-y-3">
        <h4 className="font-mono text-xs font-bold text-slate-300 mb-2">
          FEU DILIMAN EXECUTIVE DIRECTORY ({team.length})
        </h4>

        <div className="space-y-3 max-h-[560px] overflow-y-auto pr-1">
          {team.map((m) => (
            <div key={m.id} className="glass-panel p-4 rounded-2xl border border-white/10 flex items-start justify-between gap-4">
              <div className="flex gap-3 overflow-hidden">
                {m.avatar ? (
                  <img
                    src={m.avatar}
                    alt={m.name}
                    className="w-14 h-14 rounded-full object-cover shrink-0 border border-purple-500/30"
                  />
                ) : (
                  <div className="w-14 h-14 rounded-full bg-[#050508] border border-white/[0.08] flex items-center justify-center shrink-0 font-bold text-sm text-[#FFD700]">
                    {m.name ? m.name.split(' ').map(n => n[0]).join('').slice(0, 2) : 'FEU'}
                  </div>
                )}
                <div className="overflow-hidden space-y-0.5">
                  <div className="text-xs font-bold text-white font-mono">{m.name}</div>
                  <div className="text-[11px] font-mono text-purple-300">{m.role} • {m.division}</div>
                  <div className="text-[10px] text-slate-400 font-mono flex items-center gap-2 pt-1">
                    {m.facebook && <span className="text-[#8B5CF6]">FB</span>}
                    {m.github && <span>• <span className="hover:text-white">GitHub</span></span>}
                    {m.linkedin && <span>• <span className="hover:text-white">LinkedIn</span></span>}
                    {m.website && <span>• <span className="hover:text-white">Portfolio</span></span>}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => {
                    cyberAudio.playClick();
                    setEditingMember(m);
                    setMemberForm({
                      ...m,
                      courseYear: m.courseYear || '',
                      tags: Array.isArray(m.tags) ? m.tags.join(', ') : m.tags,
                      facebook: m.facebook || '',
                      github: m.github || '',
                      linkedin: m.linkedin || '',
                      website: m.website || ''
                    });
                  }}
                  aria-label={`Edit ${m.name}`}
                  className="min-h-[44px] min-w-[44px] p-2 rounded-xl bg-white/[0.04] text-slate-300 hover:text-white flex items-center justify-center transition-colors"
                >
                  <Edit3 className="w-4 h-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  disabled={isAdminDestructiveLocked}
                  onClick={() => handleDeleteMember(m.id, m.name)}
                  aria-label={`Remove ${m.name}`}
                  className="min-h-[44px] min-w-[44px] p-2 rounded-xl bg-rose-500/10 text-rose-300 hover:bg-rose-500/20 flex items-center justify-center transition-colors cursor-pointer disabled:opacity-40"
                >
                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

    </div>
  )
}

{/* TAB 4: MEMBERSHIP APPLICATIONS TAB */ }
{
  activeTab === 'applications' && (
    <div className="space-y-6">
      <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-400/35 text-xs font-mono text-amber-200 flex items-start gap-2.5">
        <Archive className="w-4 h-4 text-[#FFD700] shrink-0 mt-0.5" aria-hidden="true" />
        <span>
          <strong className="text-[#FFD700]">Legacy Archive:</strong> New membership &amp; officership applications now go directly to Google Forms. Existing Firestore records remain viewable and archivable here; client deletion is disabled by Firestore rules (<code>allow delete: if false</code>) to protect archive history.
        </span>
      </div>

      {/* Header & Filter Controls */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 p-4 rounded-2xl bg-white/[0.02] border border-white/10">
        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: 'all', label: 'ALL', count: applications.length },
            { id: 'pending', label: 'PENDING', count: applications.filter(a => a.status === 'pending').length },
            { id: 'approved', label: 'APPROVED', count: applications.filter(a => a.status === 'approved').length },
            { id: 'archived', label: 'ARCHIVED', count: applications.filter(a => a.status === 'archived').length }
          ].map((f) => (
            <button
              key={f.id}
              onClick={() => { cyberAudio.playClick(); setAppFilter(f.id); }}
              className={`px-3 py-1.5 rounded-xl text-xs font-mono transition-all flex items-center gap-1.5 cursor-pointer ${appFilter === f.id
                ? 'bg-[#FFD700] text-black font-bold shadow-[0_0_15px_rgba(255,215,0,0.3)]'
                : 'bg-white/[0.04] text-slate-300 hover:text-white border border-white/10'
                }`}
            >
              <span>{f.label}</span>
              <span className={`text-[10px] px-1.5 py-0.2 rounded-full ${appFilter === f.id ? 'bg-black text-[#FFD700]' : 'bg-white/10 text-slate-300'}`}>
                {f.count}
              </span>
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={appSearch}
            onChange={(e) => setAppSearch(e.target.value)}
            placeholder="Search name, email, track..."
            className="glass-input w-full pl-9 pr-3 py-1.5 rounded-xl text-xs font-mono"
          />
        </div>
      </div>

      {/* Applications List */}
      <div className="space-y-3 max-h-[600px] overflow-y-auto pr-1">
        {applications
          .filter((app) => {
            if (appFilter !== 'all' && app.status !== appFilter) return false;
            if (appSearch.trim()) {
              const query = appSearch.toLowerCase();
              const matchName = app.fullName?.toLowerCase().includes(query);
              const matchEmail = app.email?.toLowerCase().includes(query);
              const matchNickname = app.nickname?.toLowerCase().includes(query) || app.discord?.toLowerCase().includes(query);
              const matchTrack = app.track?.toLowerCase().includes(query);
              return matchName || matchEmail || matchNickname || matchTrack;
            }
            return true;
          })
          .map((app) => {
            const isApproved = app.status === 'approved';
            const isArchived = app.status === 'archived';

            return (
              <div
                key={app.id}
                className="glass-panel p-5 rounded-2xl border border-white/10 space-y-3.5 transition-all hover:border-white/20"
              >
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 border-b border-white/[0.06] pb-3">
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono font-bold text-white text-sm">
                      {app.fullName || 'Applicant'}
                    </span>
                    {app.year && (
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-purple-500/15 border border-purple-500/30 text-purple-300">
                        {app.year}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <span className={`text-[10px] font-mono px-2.5 py-0.5 rounded-full font-bold uppercase ${isApproved
                      ? 'bg-emerald-500/15 border border-emerald-500/40 text-emerald-400'
                      : isArchived
                        ? 'bg-slate-500/15 border border-slate-500/40 text-slate-400'
                        : 'bg-[#FFD700]/15 border border-[#FFD700]/40 text-[#FFD700]'
                      }`}>
                      {app.status || 'PENDING'}
                    </span>
                    <span className="text-[10px] font-mono text-slate-500">
                      {app?.createdAt && !Number.isNaN(new Date(app.createdAt).getTime())
                        ? new Date(app.createdAt).toLocaleDateString()
                        : 'Recent'}
                    </span>
                  </div>
                </div>

                {/* Details Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs font-mono">
                  <div className="p-2.5 rounded-xl bg-white/[0.02] border border-white/5 flex items-center gap-2">
                    <Mail className="w-3.5 h-3.5 text-[#FFD700] shrink-0" />
                    <span className="text-slate-300 truncate" title={app.email}>{app.email}</span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-white/[0.02] border border-white/5 flex items-center gap-2">
                    <MessageSquare className="w-3.5 h-3.5 text-purple-400 shrink-0" />
                    <span className="text-slate-300 truncate" title={app.nickname || app.discord}>{app.nickname || app.discord || 'No Nickname'}</span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-white/[0.02] border border-white/5 flex items-center gap-2">
                    <Layers className="w-3.5 h-3.5 text-[#FF7A00] shrink-0" />
                    <span className="text-slate-300 truncate" title={app.track}>{app.track}</span>
                  </div>
                </div>

                {/* Reason for joining */}
                {app.interest && (
                  <div className="p-3 rounded-xl bg-[#080312] border border-white/10 text-xs font-mono space-y-1">
                    <div className="text-[10px] text-[#FFD700] font-bold">REASON FOR JOINING CODX:</div>
                    <p className="text-slate-300 font-sans font-light leading-relaxed">
                      "{app.interest}"
                    </p>
                  </div>
                )}

                {/* Actions */}
                <div className="flex items-center justify-end gap-2 pt-2 border-t border-white/[0.04]">
                  {!isApproved && (
                    <button
                      onClick={() => handleApproveApp(app.id)}
                      className="px-3 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 text-xs font-mono flex items-center gap-1.5 transition-all cursor-pointer"
                    >
                      <UserCheck className="w-3.5 h-3.5" />
                      <span>APPROVE</span>
                    </button>
                  )}
                  {!isArchived && (
                    <button
                      onClick={() => handleArchiveApp(app.id)}
                      className="px-3 py-1.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-slate-300 text-xs font-mono flex items-center gap-1.5 transition-all cursor-pointer"
                    >
                      <Archive className="w-3.5 h-3.5" />
                      <span>ARCHIVE</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}

        {applications.length === 0 && (
          <div className="text-center py-12 text-slate-500 font-mono text-xs">
            No membership applications submitted yet.
          </div>
        )}
      </div>
    </div>
  )
}

{/* TAB 5: COMMITTEES & TRACKS MANAGER */ }
{
  activeTab === 'tracks' && (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Form */}
      <div className="lg:col-span-5 glass-card p-5 sm:p-6 rounded-2xl border border-white/10">
        <h4 className="font-mono text-xs font-bold text-white mb-4 flex items-center gap-2">
          <Plus className="w-4 h-4 text-[#FFD700]" aria-hidden="true" />
          {editingTrack ? 'EDIT COMMITTEE TRACK' : 'ADD NEW COMMITTEE TRACK'}
        </h4>

        <form onSubmit={handleSaveTrack} className="space-y-4 text-xs font-mono">
          <div>
            <label className="text-slate-300 block mb-1.5 font-medium">
              COMMITTEE / TRACK NAME:
            </label>
            <input
              type="text"
              required
              value={trackForm.name}
              onChange={(e) => setTrackForm({ ...trackForm, name: e.target.value })}
              placeholder="e.g. Systems & Cloud Infrastructure"
              className="glass-input w-full px-3 py-2 rounded-xl text-xs"
            />
          </div>

          <div>
            <label className="text-slate-300 block mb-1.5 font-medium">
              TRACK DESCRIPTION & FOCUS:
            </label>
            <textarea
              rows={3}
              value={trackForm.description}
              onChange={(e) => setTrackForm({ ...trackForm, description: e.target.value })}
              placeholder="e.g. Distributed backend microservices, Go, Rust, Linux, Cloud Architecture"
              className="glass-input w-full px-3 py-2 rounded-xl text-xs"
            />
          </div>

          <div className="flex gap-2 pt-2">
            <button
              type="submit"
              className="flex-1 min-h-[44px] py-2.5 rounded-xl btn-primary-purple font-mono text-xs font-bold tracking-wider transition-all active:scale-[0.98] cursor-pointer"
            >
              {editingTrack ? 'UPDATE TRACK' : 'CREATE COMMITTEE TRACK'}
            </button>
            {editingTrack && (
              <button
                type="button"
                onClick={() => {
                  setEditingTrack(null);
                  setTrackForm({ name: '', description: '' });
                }}
                className="px-4 py-2.5 rounded-xl bg-white/[0.04] text-slate-400 hover:text-white border border-white/10 text-xs font-mono cursor-pointer"
              >
                CANCEL
              </button>
            )}
          </div>
        </form>
      </div>

      {/* Tracks List */}
      <div className="lg:col-span-7 space-y-3">
        <h4 className="font-mono text-xs font-bold text-slate-300 mb-2">
          ACTIVE COMMITTEES / TRACKS ({tracks.length})
        </h4>

        <div className="space-y-3 max-h-[560px] overflow-y-auto pr-1">
          {tracks.map((t) => (
            <div
              key={t.id}
              className="glass-panel p-4 rounded-2xl border border-white/10 flex items-start justify-between gap-4"
            >
              <div className="space-y-1 overflow-hidden">
                <div className="text-xs font-bold text-white font-mono flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-[#FFD700]" />
                  <span>{t.name}</span>
                </div>
                {t.description && (
                  <p className="text-[11px] font-sans text-slate-400 font-light leading-relaxed">
                    {t.description}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => {
                    cyberAudio.playClick();
                    setEditingTrack(t);
                    setTrackForm({ name: t.name, description: t.description || '' });
                  }}
                  aria-label={`Edit ${t.name}`}
                  className="min-h-[40px] min-w-[40px] p-2 rounded-xl bg-white/[0.04] text-slate-300 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                >
                  <Edit3 className="w-4 h-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  disabled={isAdminDestructiveLocked}
                  onClick={() => handleDeleteTrack(t.id, t.name)}
                  aria-label={`Delete ${t.name}`}
                  className="min-h-[40px] min-w-[40px] p-2 rounded-xl bg-rose-500/10 text-rose-300 hover:bg-rose-500/20 flex items-center justify-center transition-colors cursor-pointer disabled:opacity-40"
                >
                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

            {/* Discreet Collapsible Maintenance & Factory Seed (Advanced) */}
            <div className="mt-8 pt-4 border-t border-white/[0.08]">
              <button
                type="button"
                aria-expanded={maintenanceOpen}
                onClick={() => {
                  cyberAudio.playClick();
                  setMaintenanceOpen((prev) => !prev);
                }}
                className="text-[11px] font-mono text-slate-400 hover:text-amber-200 flex items-center gap-2 cursor-pointer"
              >
                <Settings className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                <span>Maintenance &amp; Factory Seed (Advanced)</span>
              </button>

              {maintenanceOpen && (
                <div className="mt-3 p-4 rounded-2xl bg-white/[0.02] border border-amber-500/25 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs font-mono">
                  <div className="space-y-1 text-slate-300">
                    <div className="font-bold text-amber-200">Public Collection Factory Seed</div>
                    <p className="text-[11px] text-slate-400">
                      Safely add missing default items to Articles, Officers, Frames, or Committees. Never touches <code>events</code>, <code>checkins</code>, <code>applications</code>, or <code>site_config</code>.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={isAdminDestructiveLocked}
                    onClick={() => {
                      cyberAudio.playClick();
                      setSeedConfirmWord('');
                      setOverwritePublicCollections(false);
                      setSeedModalOpen(true);
                    }}
                    className="min-h-[38px] px-4 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 text-amber-200 font-bold shrink-0 cursor-pointer disabled:opacity-40"
                  >
                    Open Factory Seed Options...
                  </button>
                </div>
              )}
            </div>

          </div >
        )}
      </div >

    </div >
  );

  const sharedConfirmModals = (
    <>
      {/* Frame Delete Confirmation Modal */}
      <ModalPortal
        isOpen={Boolean(frameToDelete)}
        onClose={() => { if (!isDeletingFrame) setFrameToDelete(null); }}
        ariaLabelledBy="delete-frame-modal-title"
      >
        {frameToDelete && (
          <div className="w-full max-w-md rounded-2xl bg-[#110a1f]/95 border border-rose-500/30 p-5 sm:p-6 shadow-2xl space-y-4">
            <h4 id="delete-frame-modal-title" className="font-mono text-sm font-bold text-white flex items-center gap-2">
              <Trash2 className="w-4 h-4 text-rose-400 shrink-0" aria-hidden="true" />
              <span>REMOVE EVENT FRAME?</span>
            </h4>
            <p className="text-xs font-sans text-slate-300 leading-relaxed">
              Deleting <strong className="text-white">{frameToDelete.title}</strong> removes it from the CODX website right away.
            </p>
            {(frameToDelete.public_id || String(frameToDelete.overlayUrl || '').includes('res.cloudinary.com')) && (
              <p className="text-[11px] font-mono text-amber-300/90 bg-amber-500/10 border border-amber-500/25 rounded-xl p-3 leading-relaxed">
                Note: Unsigned browser uploads cannot destroy remote assets. You can delete the old image file manually inside your Cloudinary Media Library if desired.
              </p>
            )}
            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                disabled={isDeletingFrame}
                onClick={() => setFrameToDelete(null)}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-xs font-mono text-slate-300 cursor-pointer"
              >
                CANCEL
              </button>
              <button
                type="button"
                disabled={isDeletingFrame || Boolean(protectedSyncError)}
                onClick={confirmDeleteFrame}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-mono font-bold cursor-pointer disabled:opacity-50"
              >
                {isDeletingFrame ? 'REMOVING...' : 'DELETE FROM SITE'}
              </button>
            </div>
          </div>
        )}
      </ModalPortal>

      {/* Shared Article / Officer / Track Delete Confirmation Modal */}
      <ModalPortal
        isOpen={Boolean(itemToDelete)}
        onClose={() => { if (!isDeletingItem) setItemToDelete(null); }}
        ariaLabelledBy="delete-item-modal-title"
      >
        {itemToDelete && (
          <div className="w-full max-w-md rounded-2xl bg-[#110a1f]/95 border border-rose-500/35 p-5 sm:p-6 shadow-2xl space-y-4 font-mono">
            <h4 id="delete-item-modal-title" className="text-sm font-bold text-white flex items-center gap-2">
              <Trash2 className="w-4 h-4 text-rose-400 shrink-0" aria-hidden="true" />
              <span>
                {itemToDelete.kind === 'article'
                  ? 'DELETE ARTICLE / EVENT?'
                  : itemToDelete.kind === 'member'
                    ? 'REMOVE OFFICER PROFILE?'
                    : 'DELETE COMMITTEE TRACK?'}
              </span>
            </h4>
            <p className="text-xs font-sans text-slate-300 leading-relaxed">
              This removes <strong className="text-white">{itemToDelete.title}</strong> from the live website immediately.
            </p>
            {itemToDelete.cloudinaryNote && (
              <p className="text-[11px] text-amber-300/90 bg-amber-500/10 border border-amber-500/25 rounded-xl p-3 leading-relaxed">
                Note: Any old uploaded image file can be cleaned up manually in your Cloudinary Media Library if desired.
              </p>
            )}
            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                disabled={isDeletingItem}
                onClick={() => setItemToDelete(null)}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-xs text-slate-300 cursor-pointer"
              >
                CANCEL
              </button>
              <button
                type="button"
                disabled={isDeletingItem || Boolean(protectedSyncError)}
                onClick={confirmDeleteItem}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {isDeletingItem ? 'REMOVING...' : 'CONFIRM DELETE'}
              </button>
            </div>
          </div>
        )}
      </ModalPortal>

      {/* Factory Seed / Maintenance Confirmation Modal */}
      <ModalPortal
        isOpen={seedModalOpen}
        onClose={() => { if (!isSeedingFactory) setSeedModalOpen(false); }}
        ariaLabelledBy="factory-seed-modal-title"
      >
        <div className="w-full max-w-md rounded-2xl bg-[#110a1f]/95 border border-amber-400/40 p-5 sm:p-6 shadow-2xl space-y-4 font-mono">
          <div className="flex items-start justify-between gap-2">
            <h4 id="factory-seed-modal-title" className="text-sm font-bold text-white flex items-center gap-2">
              <Database className="w-4 h-4 text-[#FFD700] shrink-0" aria-hidden="true" />
              <span>MAINTENANCE: FACTORY SEED</span>
            </h4>
            <button
              type="button"
              disabled={isSeedingFactory}
              onClick={() => setSeedModalOpen(false)}
              aria-label="Close factory seed modal"
              className="w-8 h-8 rounded-full bg-white/[0.05] border border-white/10 text-slate-400 hover:text-white flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div className="p-3 rounded-xl bg-black/45 border border-white/10 text-[11px] text-slate-300 space-y-1.5 leading-relaxed">
            <div>
              Protected (NEVER touched): <code className="text-emerald-300">events</code>, <code className="text-emerald-300">checkins</code>, <code className="text-emerald-300">applications</code>, <code className="text-emerald-300">site_config</code>.
            </div>
            <div>
              Default mode adds missing factory items only to <code>codx_articles</code>, <code>codx_officers</code>, <code>frames</code>, and <code>codx_committees</code> (0 deletes, 0 overwrites).
            </div>
          </div>

          <label className="flex items-start gap-2.5 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-[11px] text-rose-200 cursor-pointer">
            <input
              type="checkbox"
              checked={overwritePublicCollections}
              onChange={(e) => {
                setOverwritePublicCollections(e.target.checked);
                setSeedConfirmWord('');
              }}
              className="mt-0.5"
            />
            <span>
              <strong>Destructive Overwrite:</strong> Replace all existing docs in the 4 public display collections with factory defaults (leaves events, check-ins, applications, and site_config untouched).
            </span>
          </label>

          <div className="space-y-1.5 text-xs">
            <label htmlFor="seed-confirm-word" className="text-slate-300 block">
              Type <strong className="text-[#FFD700]">{requiredSeedWord}</strong> to enable:
            </label>
            <input
              id="seed-confirm-word"
              type="text"
              autoComplete="off"
              value={seedConfirmWord}
              onChange={(e) => setSeedConfirmWord(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.preventDefault();
              }}
              placeholder={requiredSeedWord}
              className="glass-input w-full px-3 py-2.5 rounded-xl min-h-[42px]"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              disabled={isSeedingFactory}
              onClick={() => setSeedModalOpen(false)}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-xs text-slate-300 cursor-pointer"
            >
              CANCEL
            </button>
            <button
              type="button"
              disabled={isAdminDestructiveLocked || seedConfirmWord.trim().toUpperCase() !== requiredSeedWord}
              onClick={handleConfirmFactorySeed}
              className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-bold cursor-pointer disabled:opacity-40 ${
                overwritePublicCollections
                  ? 'bg-rose-600 hover:bg-rose-500 text-white'
                  : 'bg-[#FFD700] hover:bg-[#ffe44d] text-[#0a0414]'
              }`}
            >
              {isSeedingFactory
                ? 'SEEDING...'
                : overwritePublicCollections
                  ? 'OVERWRITE PUBLIC COLLECTIONS'
                  : 'ADD MISSING ITEMS'}
            </button>
          </div>
        </div>
      </ModalPortal>
    </>
  );

if (standalone) {
  return (
    <>
      <div className="min-h-screen w-full px-3 sm:px-6 py-4 flex items-start justify-center">
        {panelContent}
      </div>
      {sharedConfirmModals}
    </>
  );
}

return (
  <>
    <ModalPortal
      isOpen={isOpen}
      onClose={onClose}
      ariaLabelledBy="admin-modal-title"
    >
      {panelContent}
    </ModalPortal>
    {sharedConfirmModals}
  </>
);
}
