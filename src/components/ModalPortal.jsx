import { useEffect } from 'react';
import { createPortal } from 'react-dom';

// Reference counter ensures nested or back-to-back modals restore scroll cleanly (including iOS WebKit)
let activeModalLocks = 0;
let savedScrollY = 0;
let savedHtmlOverflow = '';
let savedBodyStyles = {
  overflow: '',
  position: '',
  top: '',
  left: '',
  right: '',
  width: '',
};

function acquireBodyScrollLock() {
  if (typeof document === 'undefined') return () => {};
  if (activeModalLocks === 0) {
    savedScrollY = window.scrollY || window.pageYOffset || 0;
    savedHtmlOverflow = document.documentElement.style.overflow;
    savedBodyStyles = {
      overflow: document.body.style.overflow,
      position: document.body.style.position,
      top: document.body.style.top,
      left: document.body.style.left,
      right: document.body.style.right,
      width: document.body.style.width,
    };
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
    document.body.style.position = 'fixed';
    document.body.style.top = `-${savedScrollY}px`;
    document.body.style.left = '0';
    document.body.style.right = '0';
    document.body.style.width = '100%';
  }
  activeModalLocks += 1;

  let released = false;
  return () => {
    if (released) return;
    released = true;
    activeModalLocks = Math.max(0, activeModalLocks - 1);
    if (activeModalLocks === 0) {
      document.documentElement.style.overflow = savedHtmlOverflow;
      document.body.style.overflow = savedBodyStyles.overflow;
      document.body.style.position = savedBodyStyles.position;
      document.body.style.top = savedBodyStyles.top;
      document.body.style.left = savedBodyStyles.left;
      document.body.style.right = savedBodyStyles.right;
      document.body.style.width = savedBodyStyles.width;
      const prevBehavior = document.documentElement.style.scrollBehavior;
      document.documentElement.style.scrollBehavior = 'auto';
      window.scrollTo(0, savedScrollY);
      document.documentElement.style.scrollBehavior = prevBehavior;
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
