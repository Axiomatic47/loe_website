'use client';
// app/look/HeroScene.tsx — the scene behind the home title: a 1607 manuscript on a leather desk. It is a chunk of its own,
// fetched after the page; without script, without WebGL, or before it arrives, the title reads on the plain leather.
import React from 'react';
import dynamic from 'next/dynamic';
import { useMotion } from './useMotion';

const LampBook = dynamic(() => import('./scenes/LampBook'), { ssr: false });

export function HeroScene() {
  const [on, setOn] = useMotion();
  return (
    <>
      <LampBook base="/research/hls-ms149-floyd" />
      <button type="button" className="motion-btn" aria-pressed={!on} onClick={() => setOn(!on)}>{on ? 'Pause motion' : 'Play motion'}</button>
    </>
  );
}
