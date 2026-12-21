// Single source of truth for CODX FEU Diliman membership & officership Google Forms.
// Imported by both the Full React site (ContactSection.jsx) and Lite Edition (liteMain.js).

export const APPLICATION_FORM_LINKS = {
  membership: {
    url: 'https://docs.google.com/forms/d/e/1FAIpQLSfn3WAV30THn-4FOT7p9-wp1lIfsisVxdYAwuvGFLm82SOr4Q/viewform',
    eyebrow: 'GENERAL TRACK',
    title: 'Become a Member',
    pitch: 'Join workshops, tech talks, creative sprints, and campus-wide builds alongside fellow Tamaraw innovators.',
    perks: [
      'Priority access to CODX events & workshops',
      'Community channels & peer mentorship',
      'No prior experience required'
    ],
    cta: 'Apply for Membership',
    durationNote: 'Google Form · ~2 min'
  },
  officership: {
    url: 'https://docs.google.com/forms/d/e/1FAIpQLScqAjgr8ii_UfIEdGWGYFX-ZeIf99_jSFlcr5bpoDnTnlpLHg/viewform',
    eyebrow: 'LEADERSHIP TRACK',
    title: 'Apply for Officership',
    pitch: 'Step behind the scenes to lead committees, ship software, direct creatives, and organize flagship events.',
    perks: [
      'Hands-on leadership across org committees',
      'Direct experience in ops, media, or dev',
      'Collaborate closely with the Executive Board'
    ],
    cta: 'Apply for Officership',
    durationNote: 'Google Form · ~5 min'
  }
};

/**
 * Copies text to clipboard using Clipboard API with a textarea fallback for
 * restricted webviews and older mobile browsers.
 */
export async function copyTextWithFallback(text) {
  if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to legacy execCommand copy
    }
  }
  if (typeof document === 'undefined') return false;
  const el = document.createElement('textarea');
  el.value = text;
  el.setAttribute('readonly', '');
  el.style.position = 'fixed';
  el.style.top = '-9999px';
  el.style.left = '-9999px';
  el.style.opacity = '0';
  document.body.appendChild(el);
  el.select();
  el.setSelectionRange(0, el.value.length);
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  } finally {
    document.body.removeChild(el);
  }
  return ok;
}
