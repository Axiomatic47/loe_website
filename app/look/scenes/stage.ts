// app/look/scenes/stage.ts — a scene's renderer: one canvas, a loop that rests when the scene is off screen, when the reader has
// pressed Pause, or when the system asks for less motion, and a softened pointer.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export interface Frame {
  /** seconds since the scene opened, and since the last frame */
  t: number; dt: number;
  /** the pointer over the scene, -1..1, eased; y up */
  x: number; y: number;
  /** seconds since the pointer last moved over the scene (large before the first move) */
  idle: number;
  /** true when only a still picture is wanted */
  still: boolean;
}
export interface SceneParts {
  scene: THREE.Scene; camera: THREE.PerspectiveCamera;
  frame: (f: Frame) => void; resize?: (w: number, h: number) => void;
  press?: (x: number, y: number) => void; dispose?: () => void;
}
export interface StageTools { renderer: THREE.WebGLRenderer; env: THREE.Texture; redraw: () => void }

export const motionOff = () =>
  document.documentElement.dataset.motion === 'off' || matchMedia('(prefers-reduced-motion: reduce)').matches;

export function openStage(host: HTMLElement, canvas: HTMLCanvasElement, build: (tools: StageTools) => SceneParts): () => void {
  let renderer: THREE.WebGLRenderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' }); }
  catch { host.dataset.scene = 'none'; return () => {}; }   // no WebGL: the plain leather stands
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const pm = new THREE.PMREMGenerator(renderer);
  const env = pm.fromScene(new RoomEnvironment(), 0.03).texture;

  // the hero section takes the pointer, so the words above the scene never block it
  const area = (host.closest('.home-hero') as HTMLElement | null) ?? host;
  const f: Frame = { t: 0, dt: 0, x: 0, y: 0, idle: 1e3, still: false };
  let tx = 0, ty = 0, raf = 0, last = 0, seen = true, alive = true, dpr = Math.min(window.devicePixelRatio || 1, 1.75), slow = 0, count = 0, queued = 0, ready = false;

  const draw = () => { parts.frame(f); renderer.render(parts.scene, parts.camera); };
  const redraw = () => { if (!alive || !ready || queued) return; queued = requestAnimationFrame(() => { queued = 0; if (alive && !raf) { f.dt = 0; f.still = motionOff(); draw(); } }); };
  const parts = build({ renderer, env, redraw });

  const size = () => {
    const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return;
    renderer.setPixelRatio(dpr); renderer.setSize(w, h, false);
    parts.camera.aspect = w / h; parts.resize?.(w, h); parts.camera.updateProjectionMatrix(); redraw();
  };
  const loop = (now: number) => {
    raf = requestAnimationFrame(loop);
    const gap = last ? (now - last) / 1000 : 1 / 60; last = now;
    f.dt = Math.min(gap, 0.05); f.t += f.dt; f.idle += f.dt; f.still = false;
    const k = 1 - Math.exp(-f.dt * 6); f.x += (tx - f.x) * k; f.y += (ty - f.y) * k;
    draw();
    // a slow machine gets fewer pixels, never a slow page
    slow += gap; if (++count === 45) { if (slow / count > 0.027 && dpr > 0.8) { dpr = Math.max(0.8, dpr * 0.78); size(); } slow = 0; count = 0; }
  };
  const run = () => {
    const go = alive && ready && seen && !document.hidden && !motionOff();
    if (go && !raf) { last = 0; slow = 0; count = 0; raf = requestAnimationFrame(loop); }
    if (!go && raf) { cancelAnimationFrame(raf); raf = 0; }
    if (!go) redraw();
  };
  const move = (e: PointerEvent) => {
    const r = host.getBoundingClientRect();
    tx = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width) * 2 - 1));
    ty = Math.max(-1, Math.min(1, 1 - ((e.clientY - r.top) / r.height) * 2));
    f.idle = 0;
  };
  const press = (e: MouseEvent) => {
    if ((e.target as HTMLElement).closest('a, button, input')) return;
    const r = host.getBoundingClientRect();
    parts.press?.(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2);
  };
  const ro = new ResizeObserver(size); ro.observe(host);
  const io = new IntersectionObserver((es) => { seen = es[0].isIntersecting; run(); }); io.observe(host);
  const mo = new MutationObserver(run); mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-motion', 'class'] });
  const mq = matchMedia('(prefers-reduced-motion: reduce)'); mq.addEventListener('change', run);
  document.addEventListener('visibilitychange', run);
  area.addEventListener('pointermove', move, { passive: true }); area.addEventListener('click', press);
  size();
  // the graphics programs are compiled off the main thread first, so the page never stalls while a scene opens
  const open = () => { if (!alive) return; ready = true; run(); requestAnimationFrame(() => { host.dataset.scene = 'on'; }); };
  renderer.compileAsync(parts.scene, parts.camera).then(open, open);

  return () => {
    alive = false; cancelAnimationFrame(raf); cancelAnimationFrame(queued); ro.disconnect(); io.disconnect(); mo.disconnect();
    mq.removeEventListener('change', run); document.removeEventListener('visibilitychange', run);
    area.removeEventListener('pointermove', move); area.removeEventListener('click', press);
    parts.dispose?.();
    parts.scene.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose?.(); const mt = m.material as THREE.Material | THREE.Material[] | undefined; (Array.isArray(mt) ? mt : mt ? [mt] : []).forEach((x) => x.dispose()); });
    env.dispose(); pm.dispose(); renderer.dispose();
  };
}

/** a soft mottled surface (plaster, leather, paper), drawn once: base colour, spread, grain size */
export function mottle(size: number, base: [number, number, number], spread: number, cells: number[]): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d')!;
  const im = g.createImageData(size, size); const v = new Float32Array(size * size);
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  cells.forEach((n, oct) => {
    const grid = Array.from({ length: n * n }, rnd); const amp = 1 / (oct + 1.2);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const fx = (x / size) * n, fy = (y / size) * n, ix = Math.floor(fx), iy = Math.floor(fy); let u = fx - ix, w = fy - iy; u = u * u * (3 - 2 * u); w = w * w * (3 - 2 * w);
      const a = grid[(iy % n) * n + (ix % n)], b = grid[(iy % n) * n + ((ix + 1) % n)], d = grid[((iy + 1) % n) * n + (ix % n)], e = grid[((iy + 1) % n) * n + ((ix + 1) % n)];
      v[y * size + x] += ((a + (b - a) * u) * (1 - w) + (d + (e - d) * u) * w - 0.5) * amp;
    }
  });
  for (let i = 0; i < v.length; i++) for (let k = 0; k < 3; k++) im.data[i * 4 + k] = Math.max(0, Math.min(255, base[k] * (1 + v[i] * spread)));
  for (let i = 0; i < v.length; i++) im.data[i * 4 + 3] = 255;
  g.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}
