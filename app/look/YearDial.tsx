'use client';
// app/look/YearDial.tsx — the immunity timeline, entry by entry: a year on turning number wheels, what happened, and a
// rule with one mark an entry. It walks by itself; the pointer, a finger or the arrow keys take it over.
import React from 'react';
import Link from 'next/link';
import { useMotion } from './useMotion';

export interface DialEntry { id: string; year: number; label: string; kind: string; title: string }

export function YearDial({ entries, base }: { entries: DialEntry[]; base: string }) {
  const [on] = useMotion();
  const [i, setI] = React.useState(() => Math.max(0, entries.findIndex((e) => e.year === 1607)));
  const rule = React.useRef<HTMLDivElement>(null), box = React.useRef<HTMLDivElement>(null); const held = React.useRef(0);
  const n = entries.length;
  React.useEffect(() => {
    if (!on || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let seen = false; const io = new IntersectionObserver((e) => { seen = e[0].isIntersecting; }, { threshold: 0.4 }); io.observe(box.current!);
    const t = setInterval(() => { if (seen && !document.hidden && Date.now() > held.current) setI((v) => (v + 1) % n); }, 3200);
    return () => { clearInterval(t); io.disconnect(); };
  }, [on, n]);
  const hold = () => { held.current = Date.now() + 9000; };
  const point = (e: React.PointerEvent) => { if (e.pointerType !== 'mouse' && e.buttons === 0) return; const r = rule.current!.getBoundingClientRect(); hold(); setI(Math.max(0, Math.min(n - 1, Math.round(((e.clientX - r.left) / r.width) * (n - 1))))); };
  const key = (e: React.KeyboardEvent) => { const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 10, PageDown: -10, Home: -n, End: n }[e.key]; if (!d) return; e.preventDefault(); hold(); setI((v) => Math.max(0, Math.min(n - 1, v + d))); };
  const e = entries[i]; const bc = e.year < 0; const digits = String(Math.abs(e.year)).padStart(4, ' ').split('');
  return (
    <div className="dial" ref={box}>
      <div className="dial-year" aria-hidden="true">
        {digits.map((d, k) => <span className="reel" key={k}><span className="reel-in" style={{ transform: `translateY(${-(d === ' ' ? 10 : Number(d)) * (100 / 11)}%)`, transitionDelay: `${(3 - k) * 45}ms` }}>{'0123456789'.split('').map((x) => <i key={x}>{x}</i>)}<i>{'\u00a0'}</i></span></span>)}
        <span className="dial-era" data-on={bc || undefined}>BC</span>
      </div>
      <Link className="dial-what" href={`${base}#${e.id}`} key={e.id} onPointerEnter={hold} onFocus={hold}>
        <small>{e.label} · {e.kind}</small><b>{e.title}</b>
      </Link>
      <div className="dial-rule" ref={rule} role="slider" tabIndex={0} aria-label="Timeline entry" aria-valuemin={1} aria-valuemax={n} aria-valuenow={i + 1} aria-valuetext={`${e.label}: ${e.title}`} onPointerMove={point} onPointerDown={point} onKeyDown={key}>
        {entries.map((x, k) => <i key={x.id} data-now={k === i || undefined} data-by={Math.abs(k - i) < 4 ? Math.abs(k - i) : undefined} />)}
      </div>
    </div>
  );
}
