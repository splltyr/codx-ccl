// Shared zero-dependency helper for optional per-frame copyable social captions.
// Used by /admin (AdminPortal), Full (PfpGenerator), and Lite (liteMain.js).

export const MAX_FRAME_CAPTION_LENGTH = 2200;

export function normalizeFrameCaption(raw) {
  const captionEnabled = Boolean(raw?.captionEnabled);
  const caption = String(raw?.caption ?? '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .trim()
    .slice(0, MAX_FRAME_CAPTION_LENGTH);
  return { captionEnabled, caption };
}

/**
 * Returns the trimmed plain-text caption ONLY when enabled and non-empty.
 * Legacy frames missing these fields safely return ''.
 */
export function getActiveFrameCaption(frame) {
  if (!frame || frame.captionEnabled !== true) return '';
  if (typeof frame.caption !== 'string') return '';
  return frame.caption.trim().slice(0, MAX_FRAME_CAPTION_LENGTH);
}

/**
 * iOS Safari & in-app WebView safe copy helper.
 * Falls back to off-screen readonly textarea + execCommand('copy').
 */
export async function copyCaptionText(text) {
  const value = String(text ?? '');
  if (!value) return false;

  if (
    typeof navigator !== 'undefined' &&
    navigator.clipboard &&
    typeof navigator.clipboard.writeText === 'function'
  ) {
    try {
      await navigator.clipboard.writeText(value);
      return true;
    } catch {
      // fall through to textarea execCommand fallback
    }
  }

  if (typeof document === 'undefined') return false;
  let ta = null;
  try {
    ta = document.createElement('textarea');
    ta.value = value;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-9999px';
    ta.style.left = '-9999px';
    ta.style.opacity = '0';
    ta.style.pointerEvents = 'none';
    document.body.appendChild(ta);
    ta.focus({ preventScroll: true });
    ta.select();
    ta.setSelectionRange(0, value.length);
    return Boolean(document.execCommand('copy'));
  } catch {
    return false;
  } finally {
    if (ta && ta.parentNode) {
      ta.parentNode.removeChild(ta);
    }
  }
}
