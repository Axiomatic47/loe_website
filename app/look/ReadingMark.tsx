'use client';
// app/look/ReadingMark.tsx — the silk marker that hangs from the header and lengthens as the page is read, on every page long
// enough to need it.
import React from 'react';
import { usePathname } from 'next/navigation';

export function ReadingMark() {
  const mark = React.useRef<HTMLDivElement>(null); const path = usePathname();
  React.useEffect(() => {
    let q = 0; const el = mark.current!;
    const read = () => { q = 0; const d = document.documentElement; const room = d.scrollHeight - d.clientHeight; el.style.setProperty('--p', room > 0 ? String(Math.min(1, d.scrollTop / room)) : '0'); el.toggleAttribute('data-on', room > d.clientHeight * 0.4); };
    const ask = () => { if (!q) q = requestAnimationFrame(read); };
    addEventListener('scroll', ask, { passive: true }); addEventListener('resize', ask); const ro = new ResizeObserver(ask); ro.observe(document.body); read();
    return () => { cancelAnimationFrame(q); removeEventListener('scroll', ask); removeEventListener('resize', ask); ro.disconnect(); };
  }, [path]);
  return <div className="read-mark" ref={mark} aria-hidden="true"><i /></div>;
}
