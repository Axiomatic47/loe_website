// app/look/scenes/book.ts — HLS MS 149, ff. 81r–83v (1607), as a book whose leaves turn.
import * as THREE from 'three';
import { mottle, motionOff, type StageTools } from './stage';

export const LEAF = ['f81r', 'f81v', 'f82r', 'f82v', 'f83r', 'f83v'];
// what lies open at each step: [left page, right page]; -1 is the plain board side
export const OPEN: [number, number][] = [[-1, 0], [1, 2], [3, 4], [5, -1]];
export const NAME = ['f. 81r', 'ff. 81v–82r', 'ff. 82v–83r', 'f. 83v'];
const PW = 1.02, PH = 1.6; const NX = 44, NZ = 10;

export function makeBook({ redraw, renderer }: StageTools, grain: THREE.Texture, onStep: (step: number) => void) {
  const book = new THREE.Group();
  const box = (w: number, h: number, d: number, x: number, y: number, mat: THREE.Material) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); b.position.set(x, y, 0); b.castShadow = b.receiveShadow = true; book.add(b); return b; };
  box(PW * 2 + 0.12, 0.03, PH + 0.1, 0, 0.015, new THREE.MeshStandardMaterial({ color: 0x3a2115, roughness: 0.6, bumpMap: grain, bumpScale: 1 }));
  // the edges of the other leaves
  const ec = document.createElement('canvas'); ec.width = 8; ec.height = 64; const eg = ec.getContext('2d')!; for (let i = 0; i < 64; i++) { const v = 168 + ((i * 53) % 60); eg.fillStyle = `rgb(${v},${v - 20},${v - 58})`; eg.fillRect(0, i, 8, 1); }
  const edgeT = new THREE.CanvasTexture(ec); edgeT.colorSpace = THREE.SRGBColorSpace; const edge = new THREE.MeshStandardMaterial({ map: edgeT, roughness: 0.95 });
  box(PW - 0.03, 0.075, PH - 0.05, -PW / 2 - 0.004, 0.066, edge); box(PW - 0.03, 0.075, PH - 0.05, PW / 2 + 0.004, 0.066, edge);

  const plain = mottle(256, [226, 207, 170], 0.16, [3, 8, 40]); plain.colorSpace = THREE.SRGBColorSpace;
  const loader = new THREE.TextureLoader(); const tex: (THREE.Texture | null)[] = LEAF.map(() => null);
  const load = (i: number) => { if (i < 0 || i >= LEAF.length || tex[i]) return; const t = loader.load(`/ms149-leaves/${LEAF[i]}.webp`, () => redraw()); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); tex[i] = t; };
  // four-hundred-year-old iron-gall ink has browned: under the lamp it is drawn a little darker than the paper keeps it
  const ink = (sh: { fragmentShader: string }) => { sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n float inkL = dot(diffuseColor.rgb, vec3(.3, .59, .11)); diffuseColor.rgb *= mix(.42, 1.0, smoothstep(.22, .56, inkL));'); };
  const mat = (side: THREE.Side) => { const m = new THREE.MeshStandardMaterial({ map: plain, side, roughness: 0.93, alphaTest: 0.5, bumpMap: grain, bumpScale: 0.25 }); m.onBeforeCompile = ink; return m; };
  const geo = () => { const g = new THREE.BufferGeometry(); const n = (NX + 1) * (NZ + 1); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); const uv = new Float32Array(n * 2), ix: number[] = [];
    for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) { const k = j * (NX + 1) + i; uv[k * 2] = i / NX; uv[k * 2 + 1] = 1 - j / NZ; if (i < NX && j < NZ) ix.push(k, k + NX + 1, k + 1, k + 1, k + NX + 1, k + NX + 2); }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(ix); return g; };
  // a leaf bent about the spine: t = 0 lies right, 1 lies left; the outer lower corner leads the turn
  const bend = (g: THREE.BufferGeometry, t: number, lift: number) => { const p = g.attributes.position as THREE.BufferAttribute; const ease = (v: number) => { v = Math.max(0, Math.min(1, v)); return v * v * (3 - 2 * v); };
    for (let j = 0; j <= NZ; j++) { let x = 0, y = 0; const z = (j / NZ - 0.5) * PH; const late = 0.1 * (1 - j / NZ);
      for (let i = 0; i <= NX; i++) { const s = i / NX; const e = ease(t * 1.62 - 0.52 * (1 - s) - late); const rise = 0.95 * Math.exp(-s * 9) - 0.05 * s; const an = (1 - e) * rise + e * (Math.PI - rise); p.setXYZ(j * (NX + 1) + i, x, 0.1 + lift + y, z); x += Math.cos(an) * (PW / NX); y += Math.sin(an) * (PW / NX); if (t <= 0 || t >= 1) y = Math.max(y, -0.0); } }
    p.needsUpdate = true; g.computeVertexNormals(); g.computeBoundingSphere(); };
  // a verso is read from the gutter on its right: its picture runs the other way along the leaf
  const verso = (m: THREE.MeshStandardMaterial) => { m.onBeforeCompile = (sh) => { ink(sh); sh.vertexShader = sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_MAP\n vMapUv.x = 1.0 - vMapUv.x;\n#endif'); }; m.customProgramCacheKey = () => 'verso'; return m; };
  const rightG = geo(), leftG = geo(), leafG = geo(); bend(rightG, 0, 0); bend(leftG, 1, 0);
  const rightM = mat(THREE.FrontSide), leftM = verso(mat(THREE.BackSide)), frontM = mat(THREE.FrontSide), backM = verso(mat(THREE.BackSide));
  const mk = (g: THREE.BufferGeometry, m: THREE.Material) => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; book.add(o); return o; };
  mk(rightG, rightM); mk(leftG, leftM); const leafF = mk(leafG, frontM), leafB = mk(leafG, backM); leafF.visible = leafB.visible = false;
  const put = (m: THREE.MeshStandardMaterial, i: number) => { load(i); const t = i < 0 ? plain : tex[i]; if (t && m.map !== t) { m.map = t; m.needsUpdate = true; } };

  let at = 1, dir = 0, prog = 0, wait = 7;
  const lay = () => { put(leftM, OPEN[at][0]); put(rightM, OPEN[at][1]); };
  LEAF.forEach((_, i) => { if (i > 0 && i < 5) load(i); }); lay();
  const turn = (d: number) => {
    if (dir) return; const to = at + d; if (to < 0 || to >= OPEN.length) { return; }
    onStep(to); wait = 9;
    if (motionOff()) { at = to; lay(); redraw(); return; }
    dir = d; prog = 0; const [lo, hi] = d > 0 ? [at, to] : [to, at];     // the leaf between step lo and step hi
    put(frontM, OPEN[lo][1]); put(backM, OPEN[hi][0]); put(rightM, OPEN[hi][1]); put(leftM, OPEN[lo][0]); bend(leafG, d > 0 ? 0 : 1, 0.004); leafF.visible = leafB.visible = true; at = to;
  };
  const ray = new THREE.Raycaster(), v2 = new THREE.Vector2(), up = new THREE.Vector3(), o = new THREE.Vector3(), plane = new THREE.Plane(), hit = new THREE.Vector3();
  return {
    book, turn,
    /** where a point of the screen falls on the open pages, in the book's own measure (x left to right, z top to bottom), or null */
    onPage: (x: number, y: number, camera: THREE.Camera) => {
      book.updateMatrixWorld(); up.set(0, 1, 0).transformDirection(book.matrixWorld); o.set(0, 0.1, 0).applyMatrix4(book.matrixWorld); plane.setFromNormalAndCoplanarPoint(up, o);
      v2.set(x, y); ray.setFromCamera(v2, camera); if (!ray.ray.intersectPlane(plane, hit)) return null; const l = book.worldToLocal(hit.clone());
      return Math.abs(l.z) < PH / 2 + 0.1 && Math.abs(l.x) < PW + 0.1 ? l : null;
    },
    /** left alone, the leaves turn by themselves */
    frame: (dt: number, still: boolean) => {
      if (dir) { prog = Math.min(1, prog + dt / 1.5); bend(leafG, dir > 0 ? prog : 1 - prog, 0.004 + 0.02 * Math.sin(prog * Math.PI)); if (prog >= 1) { dir = 0; leafF.visible = leafB.visible = false; lay(); } }
      else if (!still && (wait -= dt) < 0) { if (at + 1 < OPEN.length - 1) turn(1); else { turn(-1); wait = 11; } }
    },
    dispose: () => { [plain, edgeT, ...tex].forEach((t) => t?.dispose()); },
  };
}
