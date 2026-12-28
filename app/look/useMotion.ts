'use client';
// app/look/useMotion.ts — the reader's own switch for everything that moves: kept in localStorage, worn by <html> as
// data-motion="off" (set before the first paint by MOTION_BOOT in layout.tsx), and followed by every scene as it changes.
import React from 'react';

export const useMotion = (): [boolean, (on: boolean) => void] => {
  const [on, set] = React.useState(true);
  React.useEffect(() => {
    const r = document.documentElement; const read = () => set(r.dataset.motion !== 'off'); read();
    const mo = new MutationObserver(read); mo.observe(r, { attributes: true, attributeFilter: ['data-motion'] }); return () => mo.disconnect();
  }, []);
  return [on, (v) => { if (v) delete document.documentElement.dataset.motion; else document.documentElement.dataset.motion = 'off'; try { localStorage.setItem('loe-motion', v ? 'on' : 'off'); } catch { /* holds for this page */ } }];
};
