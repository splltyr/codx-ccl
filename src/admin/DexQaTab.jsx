import React, { useEffect, useState } from 'react';
import {
  Plus,
  Edit3,
  Trash2,
  ArrowUp,
  ArrowDown,
  Save,
  RotateCcw,
  Loader2,
  AlertCircle,
  MessageCircle,
  Eye,
  EyeOff
} from 'lucide-react';
import { firebaseData } from '../services/firebaseService';
import { cyberAudio } from '../utils/audioSynth';
import ModalPortal from '../components/ModalPortal';
import {
  DEX_QA_LIMITS,
  DEX_SECTION_OPTIONS,
  DEFAULT_DEX_GREETING,
  DEFAULT_DEX_QA_ITEMS,
  sanitizePlainText,
  sanitizeSafeUrl,
  sanitizeDexActionTarget,
  defaultActionLabelFor
} from '../utils/dexQa';

const EMPTY_FORM = {
  id: '',
  question: '',
  answer: '',
  actionType: 'none', // 'none' | 'scroll' | 'route' | 'asteroids' | 'url'
  actionLabel: '',
  actionTarget: '',
  enabled: true
};

export default function DexQaTab({
  isLocked = false,
  onShowToast,
  onPermissionError
}) {
  const [greeting, setGreeting] = useState(DEFAULT_DEX_GREETING);
  const [items, setItems] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isDirty, setIsDirty] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [docExists, setDocExists] = useState(false);

  // Add / Edit modal
  const [editorOpen, setEditorOpen] = useState(false);
  const [editorMode, setEditorMode] = useState('create'); // 'create' | 'edit'
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState('');

  // Confirmations (ModalPortal only, zero window.confirm)
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [starterModalOpen, setStarterModalOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setIsLoading(true);
      setLoadError('');
      try {
        const res = await firebaseData.fetchDexQaForAdmin();
        if (cancelled) return;
        setGreeting(res.greeting || DEFAULT_DEX_GREETING);
        setItems(Array.isArray(res.items) ? res.items : []);
        setDocExists(Boolean(res.exists));
        setIsDirty(false);
      } catch (err) {
        if (cancelled) return;
        const msg = err?.message || 'Could not load Dex Q&A settings.';
        setLoadError(msg);
        if (onPermissionError && (err?.code === 'permission-denied' || err?.code === 'unauthenticated')) {
          onPermissionError(err);
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [onPermissionError]);

  const openCreateModal = () => {
    cyberAudio.playClick();
    if (items.length >= DEX_QA_LIMITS.maxItems) {
      if (onShowToast) onShowToast(`Limit reached: max ${DEX_QA_LIMITS.maxItems} questions.`);
      return;
    }
    setEditorMode('create');
    setForm({ ...EMPTY_FORM, id: `qa-${Date.now()}` });
    setFormError('');
    setEditorOpen(true);
  };

  const openEditModal = (item) => {
    cyberAudio.playClick();
    setEditorMode('edit');
    setForm({
      id: item.id,
      question: item.question || '',
      answer: item.answer || '',
      actionType: item.actionType || 'none',
      actionLabel: item.actionLabel || '',
      actionTarget: item.actionTarget || '',
      enabled: item.enabled !== false
    });
    setFormError('');
    setEditorOpen(true);
  };

  const handleActionTypeChange = (nextType) => {
    let nextTarget = '';
    if (nextType === 'scroll') nextTarget = DEX_SECTION_OPTIONS[0].id;
    else if (nextType === 'route') nextTarget = '/pass';
    else if (nextType === 'url') nextTarget = '';
    setForm((prev) => ({
      ...prev,
      actionType: nextType,
      actionTarget: nextTarget,
      actionLabel: nextType === 'none' ? '' : defaultActionLabelFor(nextType, nextTarget)
    }));
    setFormError('');
  };

  const handleApplyItem = (e) => {
    e.preventDefault();
    cyberAudio.playClick();

    const cleanQ = sanitizePlainText(form.question, DEX_QA_LIMITS.maxQuestion);
    const cleanA = sanitizePlainText(form.answer, DEX_QA_LIMITS.maxAnswer);

    if (!cleanQ) {
      setFormError('Question text is required.');
      return;
    }
    if (!cleanA) {
      setFormError('Answer text is required.');
      return;
    }

    let resolvedType = form.actionType || 'none';
    let resolvedTarget = '';

    if (resolvedType === 'scroll') {
      resolvedTarget = sanitizeDexActionTarget('scroll', form.actionTarget);
      if (!resolvedTarget) {
        setFormError('Pick a valid section to jump to.');
        return;
      }
    } else if (resolvedType === 'route') {
      resolvedTarget = sanitizeDexActionTarget('route', form.actionTarget);
      if (!resolvedTarget) {
        setFormError('Pick /pass or /lite.');
        return;
      }
    } else if (resolvedType === 'url') {
      resolvedTarget = sanitizeSafeUrl(form.actionTarget);
      if (!resolvedTarget) {
        setFormError('Enter a valid https:// URL or mailto: email link.');
        return;
      }
    }

    const cleanLabel =
      resolvedType === 'none'
        ? ''
        : sanitizePlainText(form.actionLabel, DEX_QA_LIMITS.maxActionLabel) ||
          defaultActionLabelFor(resolvedType, resolvedTarget);

    const nextItem = {
      id: form.id || `qa-${Date.now()}`,
      question: cleanQ,
      answer: cleanA,
      actionType: resolvedType,
      actionLabel: cleanLabel,
      actionTarget: resolvedTarget,
      enabled: form.enabled !== false
    };

    if (editorMode === 'edit') {
      setItems((prev) => prev.map((it) => (it.id === nextItem.id ? nextItem : it)));
    } else {
      setItems((prev) => [...prev, nextItem]);
    }
    setIsDirty(true);
    setEditorOpen(false);
    setFormError('');
  };

  const handleToggleEnabled = (id) => {
    cyberAudio.playClick();
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, enabled: !it.enabled } : it)));
    setIsDirty(true);
  };

  const handleMove = (index, direction) => {
    cyberAudio.playClick();
    const target = index + direction;
    if (target < 0 || target >= items.length) return;
    setItems((prev) => {
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return next;
    });
    setIsDirty(true);
  };

  const handleConfirmDelete = () => {
    if (!deleteTarget) return;
    cyberAudio.playClick();
    setItems((prev) => prev.filter((it) => it.id !== deleteTarget.id));
    setDeleteTarget(null);
    setIsDirty(true);
  };

  const handleLoadStartersClick = () => {
    cyberAudio.playClick();
    if (items.length === 0) {
      setGreeting(DEFAULT_DEX_GREETING);
      setItems(DEFAULT_DEX_QA_ITEMS.map((it) => ({ ...it })));
      setIsDirty(true);
      if (onShowToast) onShowToast('Loaded 9 default starter questions. Click Save Changes to publish.');
      return;
    }
    setStarterModalOpen(true);
  };

  const handleConfirmLoadStarters = () => {
    cyberAudio.playClick();
    setGreeting(DEFAULT_DEX_GREETING);
    setItems(DEFAULT_DEX_QA_ITEMS.map((it) => ({ ...it })));
    setStarterModalOpen(false);
    setIsDirty(true);
    if (onShowToast) onShowToast('Starter Q&A loaded. Click Save Changes to publish.');
  };

  const handleSaveChanges = async () => {
    if (isLocked || isSaving) return;
    cyberAudio.playClick();
    setIsSaving(true);
    setLoadError('');
    try {
      const saved = await firebaseData.saveDexQaConfig({ greeting, items });
      setGreeting(saved.greeting);
      setItems(saved.items);
      setDocExists(true);
      setIsDirty(false);
      if (onShowToast) onShowToast('Dex Q&A saved and published.');
    } catch (err) {
      const msg = err?.message || 'Failed to save Dex Q&A.';
      setLoadError(msg);
      if (onPermissionError && (err?.code === 'permission-denied' || err?.code === 'unauthenticated')) {
        onPermissionError(err);
      }
      if (onShowToast) onShowToast(msg);
    } finally {
      setIsSaving(false);
    }
  };

  const describeAction = (item) => {
    if (item.actionType === 'scroll') return `Jump: #${item.actionTarget}`;
    if (item.actionType === 'route') return `Route: ${item.actionTarget}`;
    if (item.actionType === 'asteroids') return 'Arcade: Asteroids';
    if (item.actionType === 'url') return `Link: ${item.actionTarget}`;
    return 'No button';
  };

  return (
    <div className="space-y-5">
      {/* Header & Save Toolbar */}
      <div className="bg-[#110b1c] border border-white/[0.07] rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-['Space_Grotesk'] text-[15px] font-semibold text-[#f3f1f7] flex items-center gap-2">
                <MessageCircle className="w-4 h-4 text-[#d9b85b] shrink-0" aria-hidden="true" />
                <span>Dex Q&amp;A</span>
              </h3>
              <span className="text-[11px] admin-mono px-2 py-0.5 rounded-full bg-white/[0.04] border border-white/[0.08] text-[#a8a0b8]">
                {items.length} / {DEX_QA_LIMITS.maxItems}
              </span>
              {isDirty && (
                <span className="text-[11px] px-2 py-0.5 rounded-full bg-amber-500/[0.12] border border-amber-400/30 text-amber-200 font-medium">
                  Unsaved changes
                </span>
              )}
            </div>
            <p className="text-xs text-[#766e88]">
              Stored in one document (<code className="admin-mono text-[#a8a0b8]">site_config/dex_qa</code>). Visitors only read it when they open Dex.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={isLocked || isSaving}
              onClick={handleLoadStartersClick}
              className="h-8 px-3 rounded-lg bg-white/[0.03] hover:bg-white/[0.07] border border-white/[0.08] text-[#e8e4f0] text-xs font-medium flex items-center gap-1.5 cursor-pointer disabled:opacity-50 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5 text-[#a8a0b8]" aria-hidden="true" />
              <span>Load Default Starter Q&amp;A</span>
            </button>

            <button
              type="button"
              disabled={isLocked || isSaving || items.length >= DEX_QA_LIMITS.maxItems}
              onClick={openCreateModal}
              className="h-8 px-3 rounded-lg bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.1] text-[#f3f1f7] text-xs font-medium flex items-center gap-1.5 cursor-pointer disabled:opacity-50 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Add Question</span>
            </button>

            <button
              type="button"
              disabled={isLocked || isSaving || isLoading}
              onClick={handleSaveChanges}
              className="h-8 px-3.5 rounded-lg btn-primary-purple text-xs font-medium flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {isSaving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Save className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{isSaving ? 'Saving...' : 'Save Changes'}</span>
            </button>
          </div>
        </div>

        {loadError && (
          <div role="alert" className="p-3 rounded-lg bg-rose-500/[0.08] border border-rose-500/25 text-rose-200 text-xs flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{loadError}</span>
          </div>
        )}

        {!isLoading && !docExists && !isDirty && (
          <div className="p-3 rounded-lg bg-white/[0.03] border border-white/[0.07] text-[#a8a0b8] text-xs">
            Showing the built-in starter questions. Edit anything here and click <strong className="text-[#f3f1f7]">Save Changes</strong> to publish your live Q&amp;A to Firestore.
          </div>
        )}

        {/* Greeting Message Input */}
        <div className="pt-2 border-t border-white/[0.06] space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="dex-greeting-input" className="text-xs font-medium text-[#a8a0b8]">
              Greeting message
            </label>
            <span className="text-[10px] admin-mono text-[#766e88]">
              {greeting.length} / {DEX_QA_LIMITS.maxGreeting}
            </span>
          </div>
          <input
            id="dex-greeting-input"
            type="text"
            maxLength={DEX_QA_LIMITS.maxGreeting}
            value={greeting}
            onChange={(e) => {
              setGreeting(e.target.value);
              setIsDirty(true);
            }}
            placeholder={DEFAULT_DEX_GREETING}
            className="glass-input w-full h-9 px-3 rounded-lg text-xs"
          />
        </div>
      </div>

      {/* Questions List */}
      <div className="bg-[#110b1c] border border-white/[0.07] rounded-xl overflow-hidden">
        {isLoading ? (
          <div className="p-8 text-center text-xs text-[#766e88] flex items-center justify-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            <span>Loading Dex Q&amp;A...</span>
          </div>
        ) : items.length === 0 ? (
          <div className="p-8 text-center space-y-3">
            <p className="text-xs text-[#a8a0b8]">No questions configured yet.</p>
            <button
              type="button"
              onClick={handleLoadStartersClick}
              className="h-8 px-3 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.09] text-xs text-[#f3f1f7] cursor-pointer"
            >
              Load Default Starter Q&amp;A
            </button>
          </div>
        ) : (
          <div className="divide-y divide-white/[0.06]">
            {items.map((item, idx) => (
              <div
                key={item.id}
                className={`p-3.5 sm:px-4 sm:py-3.5 flex flex-col sm:flex-row sm:items-start justify-between gap-3 transition-colors ${
                  item.enabled === false ? 'opacity-60 bg-black/15' : 'hover:bg-white/[0.02]'
                }`}
              >
                <div className="min-w-0 space-y-1 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] admin-mono text-[#766e88] w-5 shrink-0">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <span className="text-[13px] font-medium text-[#f3f1f7] break-words">
                      {item.question}
                    </span>
                    {item.enabled === false && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-white/[0.05] border border-white/[0.08] text-[#a8a0b8]">
                        Hidden
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#a8a0b8] leading-relaxed pl-7 break-words">
                    {item.answer}
                  </p>
                  <div className="pl-7 pt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-[#766e88]">
                    <span className="px-2 py-0.5 rounded bg-white/[0.03] border border-white/[0.06] admin-mono">
                      {describeAction(item)}
                    </span>
                    {item.actionType !== 'none' && item.actionLabel && (
                      <span>Button: <span className="text-[#d9b85b]">{item.actionLabel}</span></span>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1 pl-7 sm:pl-0 shrink-0">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => handleMove(idx, -1)}
                    title="Move up"
                    aria-label={`Move "${item.question}" up`}
                    className="w-7 h-7 rounded-md bg-white/[0.03] hover:bg-white/[0.08] border border-white/[0.07] text-[#a8a0b8] hover:text-[#f3f1f7] flex items-center justify-center cursor-pointer disabled:opacity-30"
                  >
                    <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === items.length - 1}
                    onClick={() => handleMove(idx, 1)}
                    title="Move down"
                    aria-label={`Move "${item.question}" down`}
                    className="w-7 h-7 rounded-md bg-white/[0.03] hover:bg-white/[0.08] border border-white/[0.07] text-[#a8a0b8] hover:text-[#f3f1f7] flex items-center justify-center cursor-pointer disabled:opacity-30"
                  >
                    <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleEnabled(item.id)}
                    title={item.enabled === false ? 'Enable question' : 'Disable question'}
                    aria-label={item.enabled === false ? `Enable "${item.question}"` : `Disable "${item.question}"`}
                    className={`h-7 px-2 rounded-md border text-[11px] font-medium flex items-center gap-1 cursor-pointer transition-colors ${
                      item.enabled === false
                        ? 'bg-white/[0.03] border-white/[0.08] text-[#a8a0b8] hover:text-emerald-300'
                        : 'bg-emerald-500/[0.08] border-emerald-400/25 text-emerald-300 hover:bg-emerald-500/[0.15]'
                    }`}
                  >
                    {item.enabled === false ? (
                      <>
                        <EyeOff className="w-3 h-3" aria-hidden="true" />
                        <span>Off</span>
                      </>
                    ) : (
                      <>
                        <Eye className="w-3 h-3" aria-hidden="true" />
                        <span>On</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditModal(item)}
                    title="Edit question"
                    aria-label={`Edit "${item.question}"`}
                    className="h-7 px-2 rounded-md bg-white/[0.03] hover:bg-white/[0.08] border border-white/[0.08] text-[#e8e4f0] text-[11px] font-medium flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    <Edit3 className="w-3 h-3" aria-hidden="true" />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      cyberAudio.playClick();
                      setDeleteTarget(item);
                    }}
                    title="Delete question"
                    aria-label={`Delete "${item.question}"`}
                    className="w-7 h-7 rounded-md text-[#766e88] hover:text-rose-300 hover:bg-rose-500/[0.12] border border-transparent hover:border-rose-500/25 flex items-center justify-center cursor-pointer transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Add / Edit Question Modal */}
      <ModalPortal
        isOpen={editorOpen}
        onClose={() => setEditorOpen(false)}
        ariaLabel={editorMode === 'edit' ? 'Edit Q&A item' : 'Add Q&A item'}
      >
        <div className="admin-modal">
            <div className="admin-modal-card w-full max-w-lg rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/[0.07]">
                <h3 className="font-['Space_Grotesk'] text-[15px] font-semibold text-[#f3f1f7]">
                  {editorMode === 'edit' ? 'Edit question' : 'Add question'}
                </h3>
                <button
                  type="button"
                  onClick={() => setEditorOpen(false)}
                  className="text-xs text-[#a8a0b8] hover:text-[#f3f1f7] cursor-pointer"
                >
                  Cancel
                </button>
              </div>

              <form onSubmit={handleApplyItem} className="space-y-3.5 text-xs">
                {formError && (
                  <div role="alert" className="p-2.5 rounded-lg bg-rose-500/[0.08] border border-rose-500/25 text-rose-200 text-xs">
                    {formError}
                  </div>
                )}

                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label htmlFor="dex-q-input" className="text-[#a8a0b8] font-medium">Question</label>
                    <span className="text-[10px] admin-mono text-[#766e88]">
                      {form.question.length} / {DEX_QA_LIMITS.maxQuestion}
                    </span>
                  </div>
                  <input
                    id="dex-q-input"
                    type="text"
                    required
                    maxLength={DEX_QA_LIMITS.maxQuestion}
                    value={form.question}
                    onChange={(e) => setForm((p) => ({ ...p, question: e.target.value }))}
                    placeholder="e.g. Where is the PFP generator?"
                    className="glass-input w-full h-9 px-3 rounded-lg"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label htmlFor="dex-a-input" className="text-[#a8a0b8] font-medium">Answer</label>
                    <span className="text-[10px] admin-mono text-[#766e88]">
                      {form.answer.length} / {DEX_QA_LIMITS.maxAnswer}
                    </span>
                  </div>
                  <textarea
                    id="dex-a-input"
                    rows={3}
                    required
                    maxLength={DEX_QA_LIMITS.maxAnswer}
                    value={form.answer}
                    onChange={(e) => setForm((p) => ({ ...p, answer: e.target.value }))}
                    placeholder="Short, plain-text answer students see when they tap this question."
                    className="glass-input w-full p-2.5 rounded-lg resize-none"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label htmlFor="dex-action-type" className="text-[#a8a0b8] font-medium block">
                      Optional action button
                    </label>
                    <select
                      id="dex-action-type"
                      value={form.actionType}
                      onChange={(e) => handleActionTypeChange(e.target.value)}
                      className="glass-input w-full h-9 px-2.5 rounded-lg bg-[#090510]"
                    >
                      <option value="none">None</option>
                      <option value="scroll">Jump to section</option>
                      <option value="route">Internal page (/pass or /lite)</option>
                      <option value="asteroids">Open Asteroids minigame</option>
                      <option value="url">External link / Email</option>
                    </select>
                  </div>

                  {form.actionType !== 'none' && (
                    <div className="space-y-1">
                      <label htmlFor="dex-action-label" className="text-[#a8a0b8] font-medium block">
                        Button label
                      </label>
                      <input
                        id="dex-action-label"
                        type="text"
                        maxLength={DEX_QA_LIMITS.maxActionLabel}
                        value={form.actionLabel}
                        onChange={(e) => setForm((p) => ({ ...p, actionLabel: e.target.value }))}
                        placeholder="e.g. Go to PFP Frame"
                        className="glass-input w-full h-9 px-3 rounded-lg"
                      />
                    </div>
                  )}
                </div>

                {form.actionType === 'scroll' && (
                  <div className="space-y-1">
                    <label htmlFor="dex-section-target" className="text-[#a8a0b8] font-medium block">
                      Target section
                    </label>
                    <select
                      id="dex-section-target"
                      value={form.actionTarget}
                      onChange={(e) => {
                        const val = e.target.value;
                        setForm((p) => ({
                          ...p,
                          actionTarget: val,
                          actionLabel: defaultActionLabelFor('scroll', val)
                        }));
                      }}
                      className="glass-input w-full h-9 px-2.5 rounded-lg bg-[#090510]"
                    >
                      {DEX_SECTION_OPTIONS.map((sec) => (
                        <option key={sec.id} value={sec.id}>
                          {sec.label}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {form.actionType === 'route' && (
                  <div className="space-y-1">
                    <label htmlFor="dex-route-target" className="text-[#a8a0b8] font-medium block">
                      Internal page
                    </label>
                    <select
                      id="dex-route-target"
                      value={form.actionTarget}
                      onChange={(e) => {
                        const val = e.target.value;
                        setForm((p) => ({
                          ...p,
                          actionTarget: val,
                          actionLabel: defaultActionLabelFor('route', val)
                        }));
                      }}
                      className="glass-input w-full h-9 px-2.5 rounded-lg bg-[#090510]"
                    >
                      <option value="/pass">Open /pass (Event Pass QR)</option>
                      <option value="/lite/index.html">Open /lite (Lite Mode)</option>
                    </select>
                  </div>
                )}

                {form.actionType === 'url' && (
                  <div className="space-y-1">
                    <label htmlFor="dex-url-target" className="text-[#a8a0b8] font-medium block">
                      URL or Email (https:// or mailto:)
                    </label>
                    <input
                      id="dex-url-target"
                      type="text"
                      maxLength={DEX_QA_LIMITS.maxUrl}
                      value={form.actionTarget}
                      onChange={(e) => setForm((p) => ({ ...p, actionTarget: e.target.value }))}
                      placeholder="https://www.facebook.com/FEUD.CODX or mailto:codx@feudiliman.edu.ph"
                      className="glass-input w-full h-9 px-3 rounded-lg admin-mono"
                    />
                  </div>
                )}

                <label className="flex items-center gap-2 pt-1 text-[#e8e4f0] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.enabled !== false}
                    onChange={(e) => setForm((p) => ({ ...p, enabled: e.target.checked }))}
                    className="accent-violet-500"
                  />
                  <span>Visible inside Dex popup</span>
                </label>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-white/[0.06]">
                  <button
                    type="button"
                    onClick={() => setEditorOpen(false)}
                    className="h-8 px-3 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-[#e8e4f0] font-medium cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="h-8 px-3.5 rounded-lg btn-primary-purple font-medium cursor-pointer"
                  >
                    {editorMode === 'edit' ? 'Update question' : 'Add to list'}
                  </button>
                </div>
              </form>
          </div>
        </div>
      </ModalPortal>

      {/* Delete Question Confirmation Modal */}
      <ModalPortal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        ariaLabel="Delete question confirmation"
      >
        <div className="admin-modal">
          {deleteTarget && (
            <div className="admin-modal-card w-full max-w-sm rounded-xl p-5 space-y-4">
              <div className="space-y-1.5">
                <h3 className="font-['Space_Grotesk'] text-[15px] font-semibold text-[#f3f1f7]">
                  Remove question?
                </h3>
                <p className="text-xs text-[#a8a0b8] leading-relaxed">
                  &quot;{deleteTarget.question}&quot; will be removed from the draft list. Remember to click <strong className="text-[#f3f1f7]">Save Changes</strong> to publish.
                </p>
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDeleteTarget(null)}
                  className="h-8 px-3 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-[#e8e4f0] text-xs font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDelete}
                  className="h-8 px-3 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/35 text-rose-100 text-xs font-medium cursor-pointer"
                >
                  Remove
                </button>
              </div>
            </div>
          )}
        </div>
      </ModalPortal>

      {/* Replace with Starter Q&A Confirmation Modal */}
      <ModalPortal
        isOpen={starterModalOpen}
        onClose={() => setStarterModalOpen(false)}
        ariaLabel="Load default starter Q&A"
      >
        <div className="admin-modal">
          <div className="admin-modal-card w-full max-w-sm rounded-xl p-5 space-y-4">
            <div className="space-y-1.5">
              <h3 className="font-['Space_Grotesk'] text-[15px] font-semibold text-[#f3f1f7]">
                Load default starter Q&amp;A?
              </h3>
              <p className="text-xs text-[#a8a0b8] leading-relaxed">
                This replaces the current list in this editor with the 9 built-in CODX starter questions. Nothing goes live until you click <strong className="text-[#f3f1f7]">Save Changes</strong>.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setStarterModalOpen(false)}
                className="h-8 px-3 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-[#e8e4f0] text-xs font-medium cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmLoadStarters}
                className="h-8 px-3 rounded-lg btn-primary-purple text-xs font-medium cursor-pointer"
              >
                Load starters
              </button>
            </div>
          </div>
        </div>
      </ModalPortal>
    </div>
  );
}
