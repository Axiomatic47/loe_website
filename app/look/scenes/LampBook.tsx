'use client';
// app/look/scenes/LampBook.tsx — the second account of Floyd v. Barker (HLS MS 149, ff. 81r–83v, 1607) as a book on a leather
// desk. The reading lamp follows the pointer; the leaves turn by themselves, by the buttons, or by a press on a page.
import React from 'react';
import Link from 'next/link';
import * as THREE from 'three';
import { openStage, mottle } from './stage';
import { LEAF, NAME, OPEN, makeBook } from './book';

export default function LampBook({ base }: { base: string }) {
  const host = React.useRef<HTMLDivElement>(null), canvas = React.useRef<HTMLCanvasElement>(null);
  const [step, setStep] = React.useState(1);
  const turn = React.useRef((_: number) => {});

  React.useEffect(() => openStage(host.current!, canvas.current!, (tools) => {
    const { env, renderer } = tools;
    renderer.toneMappingExposure = 1.05;
    const scene = new THREE.Scene(); scene.environment = env; scene.environmentIntensity = 0.1;
    const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 40);

    const leather = mottle(512, [84, 46, 26], 0.55, [5, 40, 120, 210]); leather.colorSpace = THREE.SRGBColorSpace; leather.repeat.set(3.4, 2.4);
    const grain = mottle(512, [128, 128, 128], 1.1, [90, 170, 256]); grain.repeat.set(5, 3.6);
    const desk = new THREE.Mesh(new THREE.PlaneGeometry(14, 10), new THREE.MeshStandardMaterial({ map: leather, bumpMap: grain, bumpScale: 1.6, roughness: 0.62 }));
    desk.rotation.x = -Math.PI / 2; desk.receiveShadow = true; scene.add(desk);

    const vol = makeBook(tools, grain, setStep); scene.add(vol.book); turn.current = vol.turn;

    const lamp = new THREE.SpotLight(0xffd8a0, 30, 12, 0.52, 0.95, 1.8); lamp.castShadow = true; lamp.shadow.mapSize.set(2048, 2048); lamp.shadow.camera.near = 0.6; lamp.shadow.camera.far = 7; lamp.shadow.bias = -0.0012; lamp.shadow.normalBias = 0.01; lamp.shadow.radius = 6;
    scene.add(lamp, lamp.target); scene.add(new THREE.HemisphereLight(0xdcccb8, 0x2a180c, 0.62));
    const win = new THREE.DirectionalLight(0x9fc4d8, 0.35); win.position.set(-3, 4, -2); scene.add(win);

    // dust in the lamp's beam
    const nD = 90, dp = new Float32Array(nD * 3); const dv = Array.from({ length: nD }, (_, i) => [(((i * 37) % 97) / 97) * 2.4 - 1.2, (((i * 61) % 89) / 89) * 1.5 + 0.3, (((i * 23) % 83) / 83) * 2 - 1, ((i * 13) % 17) / 17]);
    const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(dp, 3)); const dust = new THREE.Points(dg, new THREE.PointsMaterial({ color: 0xffe2b0, size: 0.009, transparent: true, opacity: 0.4, depthWrite: false })); scene.add(dust);

    const ray = new THREE.Raycaster(), v2 = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.1), hit = new THREE.Vector3(), aimAt = new THREE.Vector3(0, 0, 0);
    const resize = (w: number, h: number) => { const r = w / h, tall = w < 1024; camera.fov = 30; const k = Math.max(1, 1.72 / r), x = -0.86 * Math.max(1, r / 1.72);
      if (tall) { camera.position.set(0, 5.9, 3.5); camera.lookAt(0, 0, 0.2); } else { camera.position.set(x, 4.4 * k, 0.1 + 2.75 * k); camera.lookAt(x, 0, 0.1); }
      vol.book.rotation.y = tall ? 0 : -0.07; };
    const lit = new THREE.Vector3(0.1, 0, 0);
    return {
      scene, camera, resize,
      press: (x, y) => { const l = vol.onPage(x, y, camera); if (l) vol.turn(l.x > 0 ? 1 : -1); },
      frame: (f) => {
        vol.frame(f.dt, f.still);
        const led = f.idle > 4;
        if (led) aimAt.set(0.62 * Math.sin(f.t * 0.23) + 0.05, 0.1, 0.42 * Math.sin(f.t * 0.37) - 0.05); else { v2.set(f.x, f.y); ray.setFromCamera(v2, camera); if (ray.ray.intersectPlane(plane, hit)) aimAt.copy(hit); }
        aimAt.x = Math.max(-2.6, Math.min(1.7, aimAt.x)); aimAt.z = Math.max(-1.3, Math.min(1.3, aimAt.z)); lit.lerp(aimAt, f.still ? 1 : 1 - Math.exp(-f.dt * (led ? 1.4 : 6)));
        lamp.position.set(lit.x * 0.75 + 0.95, 2.75, lit.z * 0.6 - 1.05); lamp.target.position.copy(lit);
        const p = dg.attributes.position as THREE.BufferAttribute; dv.forEach((d, i) => p.setXYZ(i, lit.x + d[0] + 0.1 * Math.sin(f.t * 0.3 + i), ((d[1] + f.t * 0.012 * (1 + d[3])) % 1.6) + 0.2, lit.z + d[2] + 0.1 * Math.cos(f.t * 0.23 + i * 2))); p.needsUpdate = true;
      },
      dispose: () => { leather.dispose(); grain.dispose(); vol.dispose(); },
    };
  }), []);

  return (
    <div className="scene scene-lamp" ref={host}>
      <canvas ref={canvas} aria-hidden="true" />
      <div className="scene-fade" aria-hidden="true" />
      <LeafControls base={base} step={step} turn={(d) => turn.current(d)} />
    </div>
  );
}

/** the leaves' own controls, and the way to the page itself */
function LeafControls({ base, step, turn }: { base: string; step: number; turn: (d: number) => void }) {
  const first = OPEN[step][0] >= 0 ? OPEN[step][0] : OPEN[step][1];
  return (
    <div className="lamp-ctl">
      <button type="button" onClick={() => turn(-1)} disabled={step === 0} aria-label="Turn back a leaf">‹</button>
      <Link href={`${base}/leaf/${LEAF[first]}`}>Open {NAME[step]}</Link>
      <button type="button" onClick={() => turn(1)} disabled={step === OPEN.length - 1} aria-label="Turn to the next leaf">›</button>
      <small>Star Chamber collection, HLS MS 149. Harvard Law School Library, Historical &amp; Special Collections</small>
    </div>
  );
}
