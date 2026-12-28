'use client';
// app/look/LeafStrip.tsx — the living strip under the header on inner pages: leaves of HLS MS 149 on the desk, a lamp moving
// over them. Decoration only: the page's own title follows it. Not on the home page, which has its scene, nor where a
// reading pane fills the window.
import React from 'react';
import { usePathname } from 'next/navigation';
import { useMotion } from './useMotion';

const PANES = [/^\/books\/[^/]+$/, /\/leaf\//, /^\/scotus-shadow-docket/, /^\/composition\/[^/]+\/.+/];
const LEAVES = ['f81r', 'f81v', 'f82r', 'f82v', 'f83r', 'f83v'];

export function LeafStrip() {
  const path = usePathname() ?? '/'; const [on, setOn] = useMotion();
  if (path === '/' || PANES.some((p) => p.test(path))) return null;
  return (
    <div className="leaf-strip">
      <div className="band-art" aria-hidden="true">
        <div className="band-desk">{LEAVES.map((l) => <i key={l} className={`leaf-${l}`} />)}</div>
      </div>
      <button type="button" className="motion-btn" aria-pressed={!on} onClick={() => setOn(!on)}>{on ? 'Pause motion' : 'Play motion'}</button>
    </div>
  );
}
