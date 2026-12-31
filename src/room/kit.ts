// The kit every model in Bro's gym is built from: shared materials, a handful of plain shapes, the parts that
// move, the palette, and light faked with additive quads. models.ts and extras.ts build with it.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { DayTime } from './room';

// ---------- Kit ----------

const mats = new Map<string, THREE.MeshStandardMaterial>();
export interface MatOpts { rough?: number; metal?: number; glow?: string; gi?: number; opacity?: number; map?: THREE.Texture }

/** Shared materials, one per look, so a room full of things stays cheap to draw. */
export function mat(color: string, o: MatOpts = {}): THREE.MeshStandardMaterial {
  const key = o.map ? '' : `${color}|${o.rough ?? 0.72}|${o.metal ?? 0}|${o.glow ?? ''}|${o.gi ?? 0}|${o.opacity ?? 1}`;
  const hit = key && mats.get(key);
  if (hit) return hit;
  const m = new THREE.MeshStandardMaterial({
    color, roughness: o.rough ?? 0.72, metalness: o.metal ?? 0,
    ...(o.glow ? { emissive: new THREE.Color(o.glow), emissiveIntensity: o.gi ?? 1 } : {}),
    ...(o.opacity !== undefined ? { transparent: true, opacity: o.opacity } : {}),
    ...(o.map ? { map: o.map } : {}),
  });
  if (key) {
    m.userData.shared = true;
    mats.set(key, m);
  }
  return m;
}

export const IRONY = { rough: 0.45, metal: 0.45 };
export const SHINY = { rough: 0.25, metal: 0.85 };

export function mesh(geo: THREE.BufferGeometry, color: string, o?: MatOpts): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat(color, o));
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

export function at<T extends THREE.Object3D>(o: T, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0): T {
  o.position.set(x, y, z);
  o.rotation.set(rx, ry, rz);
  return o;
}

export const box = (w: number, h: number, d: number, color: string, r = 0.035, o?: MatOpts) =>
  mesh(new RoundedBoxGeometry(w, h, d, 2, Math.max(0.001, Math.min(r, w / 2 - 0.002, h / 2 - 0.002, d / 2 - 0.002))), color, o);
export const cyl = (rt: number, rb: number, h: number, color: string, o?: MatOpts, seg = 24) => mesh(new THREE.CylinderGeometry(rt, rb, h, seg), color, o);
export const ball = (r: number, color: string, o?: MatOpts, seg = 20) => mesh(new THREE.SphereGeometry(r, seg, Math.round(seg * 0.75)), color, o);
export const pill = (r: number, len: number, color: string, o?: MatOpts) => mesh(new THREE.CapsuleGeometry(r, len, 6, 14), color, o);
export const ring = (R: number, r: number, color: string, arc = Math.PI * 2, o?: MatOpts) => mesh(new THREE.TorusGeometry(R, r, 10, 32, arc), color, o);

export function group(...kids: THREE.Object3D[]): THREE.Group {
  const g = new THREE.Group();
  for (const k of kids) g.add(k);
  return g;
}

// These two come wrapped in a group, so `at()` can place and turn them without undoing the turn that
// lays them down: a bare rotated cylinder passed to `at()` stands back up.
/** A cylinder lying along x, like a barbell or a roller pad. */
export const rodX = (r: number, len: number, color: string, o?: MatOpts, seg = 16) => group(at(cyl(r, r, len, color, o, seg), 0, 0, 0, 0, 0, Math.PI / 2));
/** A cylinder facing +z, like a plate on a wall or a speaker cone. */
export const discZ = (r: number, t: number, color: string, o?: MatOpts, seg = 28) => group(at(cyl(r, r, t, color, o, seg), 0, 0, 0, Math.PI / 2));

/** How far a moving part goes from where it's drawn: metres along each axis, radians round it, and `sy` or
 *  `sz` for a cable that gets longer. */
export interface Move { x?: number; y?: number; z?: number; rx?: number; ry?: number; rz?: number; sy?: number; sz?: number }

/** Parts that move when their machine is used, turning about `pivot`. With two moves the part is drawn halfway
 *  through a rep and goes to each end in turn; with one it's drawn at rest, goes there and comes back. The
 *  scene plays them (`playReps()`), so here they only say where they go. */
export function moving(pivot: [number, number, number], moves: [Move] | [Move, Move], ...kids: THREE.Object3D[]): THREE.Group {
  const g = at(group(at(group(...kids), -pivot[0], -pivot[1], -pivot[2])), ...pivot);
  g.userData.move = moves;
  return g;
}

/** What Bro does with something. Most follow the reps; the rest are his own (actor.ts). */
export type Act =
  | 'squat' | 'lift' | 'push' | 'run' | 'pedal' | 'sit' | 'nap' | 'jump' | 'bounce' | 'crunch' | 'stretch' | 'dbpress' | 'cheer'
  | 'curl' | 'swing' | 'punch' | 'flex';

export interface SeatOpts {
  k?: number; // his size here: machines are built for people, and he's wide
  act?: Act;
  free?: boolean; // he turns to look at you, as he does on the floor
  out?: boolean; // it's on the floor in front, so something else may be standing there
  leave?: boolean; // he gets off when the set's done
}

/** Where Bro goes on something: the middle of his base, leaning back (`rx` below 0) or face down, and turned by
 *  `ry`. Inside a `moving()` part he goes along with it. */
export function seat(x: number, y: number, z: number, o: SeatOpts & { rx?: number; ry?: number } = {}): THREE.Group {
  const mark = at(new THREE.Group(), 0, 0, 0, o.rx ?? 0);
  mark.userData.seat = o;
  return at(group(mark), x, y, z, 0, o.ry ?? 0);
}

/** Where a hand goes: 1 is his right, which is on +x when he faces you, and -1 his left. */
export function grip(s: 1 | -1, x: number, y: number, z: number): THREE.Group {
  const mark = at(new THREE.Group(), x, y, z);
  mark.userData.grip = s;
  return mark;
}

/** Something Bro borrows: hidden here while he's holding it. */
export function lent<T extends THREE.Object3D>(o: T): T {
  o.userData.lent = true;
  return o;
}

/** Something hung from `pivot`: a push sets it swinging this far (radians), and it settles by itself. */
export function swinging(pivot: [number, number, number], far: { rx?: number; rz?: number; fade?: number }, ...kids: THREE.Object3D[]): THREE.Group {
  const g = at(group(at(group(...kids), -pivot[0], -pivot[1], -pivot[2])), ...pivot);
  g.userData.swing = far;
  return g;
}

/** Something that turns on an axle through `pivot`, `turns` times a second while it's in use. */
export function spinning(pivot: [number, number, number], turns: number, ...kids: THREE.Object3D[]): THREE.Group {
  const g = at(group(at(group(...kids), -pivot[0], -pivot[1], -pivot[2])), ...pivot);
  g.userData.spin = turns;
  return g;
}

/** Something that runs along by `step` and starts again, like a treadmill's belt or an escalator's steps. */
export function running(step: [number, number, number], ...kids: THREE.Object3D[]): THREE.Group {
  const g = group(...kids);
  g.userData.run = step;
  return g;
}

export function tube(points: [number, number, number][], r: number, color: string, o?: MatOpts): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), false, 'centripetal');
  return mesh(new THREE.TubeGeometry(curve, Math.max(8, points.length * 6), r, 10), color, o);
}

export function extrude(shape: THREE.Shape, depth: number, color: string, o?: MatOpts, bevel = 0.006): THREE.Mesh {
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 16 });
  return mesh(geo, color, o);
}

export function canvasTex(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, repeat?: [number, number]): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  draw(cv.getContext('2d')!);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(...repeat);
  }
  return t;
}

/** The space a model really takes: its glows and beams left out, since you can't touch light. */
export function solidBox(o: THREE.Object3D, out = new THREE.Box3()): THREE.Box3 {
  out.makeEmpty();
  const b = new THREE.Box3();
  o.updateWorldMatrix(true, true);
  o.traverse((x) => {
    if ((x as THREE.Mesh).isMesh && x.renderOrder === 0) out.union(b.setFromObject(x));
  });
  return out;
}

/** Frees what a model owns. Shared materials stay cached for the next model. */
export function disposeTree(o: THREE.Object3D) {
  o.traverse((x) => {
    const m = x as THREE.Mesh;
    if (!m.isMesh && !(x as THREE.Sprite).isSprite) return;
    if (m.isMesh) m.geometry.dispose(); // sprites share one built-in geometry
    const list = Array.isArray(m.material) ? m.material : [m.material];
    for (const mt of list) {
      if (mt.userData.shared) continue;
      const map = (mt as THREE.MeshStandardMaterial).map;
      if (map && !map.userData.shared) map.dispose();
      (mt as THREE.MeshStandardMaterial).emissiveMap?.dispose();
      mt.dispose();
    }
  });
}

export const shade = (hex: string, k: number) => {
  const c = new THREE.Color(hex);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  return '#' + new THREE.Color().setHSL(hsl.h, hsl.s, Math.max(0, Math.min(1, hsl.l + k))).getHexString();
};

// ---------- Palette ----------

export const FRAME = '#4b505b', CHROME = '#d5dae1', GRIP = '#1e2025', IRON = '#4d525d';
export const WHITE = '#f3efe8', WOOD = '#c89263', SOIL = '#6b4a35', LEAF = '#5cb85c', LEAF2 = '#45a05a', CACTUS = '#6cc07a';

// ---------- Light and chance ----------

// How strongly a light that's on shows, by the time of day: faint in daylight, plain after dark.
export const GLOW_BY_TIME: Record<DayTime, number> = { day: 0.12, dusk: 0.32, night: 0.5 };

let glowTex: THREE.CanvasTexture | null = null;
/** A soft radial glow, white so a material can tint it. Shared by every glow, so never disposed. */
function glowTexture(): THREE.CanvasTexture {
  if (glowTex) return glowTex;
  glowTex = canvasTex(64, 64, (x) => {
    const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.35, 'rgba(255,255,255,0.5)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, 64, 64);
  });
  glowTex.userData.shared = true;
  return glowTex;
}

/** Light faked with a flat glow added on top of what's behind it: one quad, where a real light would cost
 *  every pixel of the room, every frame. It never catches a tap, so taps reach the floor and the item. */
export function glow(size: number, color: string, opacity: number, facing: 'flat' | 'camera'): THREE.Object3D {
  const opts = { map: glowTexture(), color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false };
  const o = facing === 'camera' ? new THREE.Sprite(new THREE.SpriteMaterial(opts)) : new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial(opts));
  o.scale.set(size, size, 1);
  o.raycast = () => {};
  o.renderOrder = 1;
  return o;
}

let washTex: THREE.CanvasTexture | null = null;
/** Light washing down a wall from the top: a flat quad, bright along its upper edge and gone at the lower one.
 *  `cone` narrows it to a spotlight's beam. Like `glow()`, it's added on top and never catches a tap. */
export function wash(w: number, h: number, color: string, opacity: number, cone = false): THREE.Object3D {
  const shared = (draw: (x: CanvasRenderingContext2D) => void) => {
    const t = canvasTex(64, 64, draw);
    t.userData.shared = true;
    return t;
  };
  washTex ??= shared((x) => {
    const g = x.createLinearGradient(0, 0, 0, 64);
    for (const [at, a] of [[0, 1], [0.25, 0.5], [0.6, 0.14], [1, 0]]) g.addColorStop(at, `rgba(255,255,255,${a})`);
    x.fillStyle = g;
    x.fillRect(0, 0, 64, 64);
    // Soft at both ends, so a strip doesn't stop dead at its corners.
    x.globalCompositeOperation = 'destination-in';
    const s = x.createLinearGradient(0, 0, 64, 0);
    for (const [at, a] of [[0, 0], [0.12, 1], [0.88, 1], [1, 0]]) s.addColorStop(at, `rgba(255,255,255,${a})`);
    x.fillStyle = s;
    x.fillRect(0, 0, 64, 64);
  });
  beamTex ??= shared((x) => {
    const g = x.createRadialGradient(32, 0, 2, 32, 0, 62);
    for (const [at, a] of [[0, 1], [0.3, 0.6], [0.8, 0.2], [1, 0]]) g.addColorStop(at, `rgba(255,255,255,${a})`);
    x.fillStyle = g;
    x.filter = 'blur(1.5px)';
    x.beginPath();
    x.moveTo(27, 0);
    x.lineTo(37, 0);
    x.lineTo(60, 64);
    x.lineTo(4, 64);
    x.fill();
  });
  const m = new THREE.MeshBasicMaterial({ map: cone ? beamTex : washTex, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
  o.raycast = () => {};
  o.renderOrder = 1;
  return o;
}
let beamTex: THREE.CanvasTexture | null = null;

/** A light that's off shows its colour, dimmed, with no glow. */
export const unlit = (c: string) => '#' + new THREE.Color(c).multiplyScalar(0.45).getHexString();

/** A small random sequence that's always the same for a seed, so a speckle never shimmers. */
export const seeded = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
