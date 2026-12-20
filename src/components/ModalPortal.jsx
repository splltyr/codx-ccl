import { useEffect } from 'react';
import { createPortal } from 'react-dom';

// Reference counter ensures nested or back-to-back modals restore scroll cleanly
let activeModalLocks = 0;
let savedBodyOverflow = '';
let savedHtmlOverflow = '';

function acquireBodyScrollLock() {
  if (typeof document === 'undefined') return () => {};
  if (activeModalLocks === 0) {
    savedBodyOverflow = document.body.style.overflow;
    savedHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
  }
  activeModalLocks += 1;

  let released = false;
  return () => {
    if (released) return;
    released = true;
    activeModalLocks = Math.max(0, activeModalLocks - 1);
    if (activeModalLocks === 0) {
      document.body.style.overflow = savedBodyOverflow;
      document.documentElement.style.overflow = savedHtmlOverflow;
    }
  };
}

/**
 * Reusable accessible modal portal anchored directly to document.body at z-[9990],
 * preventing parent CSS stacking contexts from bleeding over the dialog and locking page scroll.
 */
export default function ModalPortal({
  isOpen,
  onClose,
  ariaLabelledBy,
  ariaLabel,
  children,
  backdropClassName = '',
}) {
  useEffect(() => {
    if (!isOpen) return undefined;
    const releaseScroll = acquireBodyScrollLock();

    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && onClose) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      releaseScroll();
    };
  }, [isOpen, onClose]);

  if (!isOpen || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className={`fixed inset-0 z-[9990] flex items-center justify-center p-3 sm:p-6 bg-[#05020b]/90 backdrop-blur-2xl overscroll-contain ${backdropClassName}`}
      role="dialog"
      aria-modal="true"
      aria-labelledby={ariaLabelledBy}
      aria-label={ariaLabel}
      onClick={(e) => {
        if (e.target === e.currentTarget && onClose) {
          onClose();
        }
      }}
    >
      {children}
    </div>,
    document.body
  );
}
