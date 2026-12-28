// src/hooks/useModalWindow.ts — what every window over the page does: it takes
// the focus, keeps Tab inside, closes on Escape, holds the page behind still,
// and gives the focus back to the control that opened it. Put the returned ref
// on the window's outer element (role="dialog" aria-modal="true").
import { useEffect, useRef } from 'react';

const STOPS = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), iframe, [tabindex]:not([tabindex="-1"])';

export function useModalWindow<T extends HTMLElement>(open: boolean, onClose: () => void) {
  const box = useRef<T>(null);
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; });

  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement as HTMLElement | null;
    const stops = () => Array.from(box.current?.querySelectorAll<HTMLElement>(STOPS) ?? []).filter(el => el.offsetParent !== null || el.getClientRects().length > 0);
    (box.current?.querySelector<HTMLElement>('[data-window-close]') ?? stops()[0])?.focus({ preventScroll: true });
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { close.current(); return; }
      if (e.key !== 'Tab') return;
      const list = stops();
      if (!list.length) return;
      const at = list.indexOf(document.activeElement as HTMLElement);
      if (e.shiftKey ? at <= 0 : at === list.length - 1 || at === -1) {
        e.preventDefault();
        list[e.shiftKey ? list.length - 1 : 0].focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
      opener?.focus({ preventScroll: true });
    };
  }, [open]);

  return box;
}
