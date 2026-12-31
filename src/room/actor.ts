// How Bro uses things. A machine's model says where he goes with a `seat()` and where his hands go with a
// `grip()` (kit.ts); this file finds those, puts him there and stretches his arms to the handles, so whatever the
// model moves, he moves with it. Things he does standing up, like a curl or a sip of mate, are gestures.
// The scene decides when; nothing here knows about the camera, the clock or the saved room.
import * as THREE from 'three';
import type { Act, Move, SeatOpts } from './kit';

export interface BroParts { bob: THREE.Group; eyes: THREE.Group; armL: THREE.Group; armR: THREE.Group }

// ---------- Arms ----------

const HAND = 0.19; // how far a hand hangs from its shoulder
const DOWN = new THREE.Vector3(0, -1, 0);
const v = new THREE.Vector3(), w = new THREE.Vector3();

/** Stretches an arm until its hand is at `to`, in Bro's own space (y up, facing +z, before his scale). `k` is how
 *  much of the way from hanging at his side. */
export function reach(b: BroParts, s: 1 | -1, to: THREE.Vector3, k = 1) {
  const arm = s > 0 ? b.armR : b.armL;
  const rest = arm.userData.rest as number;
  v.copy(to).sub(arm.position);
  if (k < 1) v.lerp(w.set(Math.sin(rest) * HAND, -Math.cos(rest) * HAND, 0), 1 - k);
  const far = Math.max(0.1, v.length());
  arm.quaternion.setFromUnitVectors(DOWN, v.normalize());
  arm.children.forEach((o, i) => {
    o.userData.y0 ??= o.position.y;
    if (i) o.position.y = (o.userData.y0 as number) - (far - HAND);
    else {
      o.scale.y = far / 0.21;
      o.position.y = -far / 2;
    }
  });
}

/** Both arms back at his sides. */
export function armsDown(b: BroParts) {
  for (const arm of [b.armL, b.armR]) {
    arm.rotation.set(0, 0, arm.userData.rest as number);
    for (const o of arm.children) {
      o.scale.y = 1;
      if (o.userData.y0 !== undefined) o.position.y = o.userData.y0 as number;
    }
  }
}

// ---------- On a machine ----------

export interface Spot { seat: THREE.Object3D; opts: SeatOpts; grips: { s: 1 | -1; o: THREE.Object3D }[] }

/** Where a model wants Bro, if it does. */
export function spotIn(model: THREE.Object3D): Spot | null {
  let seat: THREE.Object3D | null = null;
  const grips: Spot['grips'] = [];
  model.traverse((o) => {
    if (o.userData.seat) seat = o;
    if (o.userData.grip) grips.push({ s: o.userData.grip as 1 | -1, o });
  });
  const at = seat as THREE.Object3D | null;
  return at && { seat: at, opts: at.userData.seat as SeatOpts, grips };
}

/** The seat's place and turn in the room, now. */
export function seatAt(s: Spot): { p: THREE.Vector3; q: THREE.Quaternion } {
  const p = new THREE.Vector3(), q = new THREE.Quaternion();
  s.seat.updateWorldMatrix(true, false);
  s.seat.matrixWorld.decompose(p, q, w);
  return { p, q };
}

/** Hands on the handles, wherever a rep has them. `bro` is already where he should be. */
export function holdOn(s: Spot, b: BroParts, k = 1) {
  if (!s.grips.length) return;
  b.bob.updateWorldMatrix(true, false);
  for (const { s: side, o } of s.grips) {
    o.updateWorldMatrix(true, false);
    reach(b, side, b.bob.worldToLocal(o.getWorldPosition(new THREE.Vector3())), k);
  }
}

// ---------- Moving parts ----------

export interface Mover { o: THREE.Object3D; at: THREE.Vector3; turn: number }

export function movers(model: THREE.Object3D): Mover[] {
  const out: Mover[] = [];
  model.traverse((o) => {
    const u = o.userData;
    if (u.move || u.spin || u.run || u.swing || u.drop) out.push({ o, at: o.position.clone(), turn: u.axis === 'y' ? o.rotation.y : o.rotation.x });
  });
  return out;
}

/** Seconds a bar takes to come off its hooks, before the first rep and after the last. */
export const outTime = (ms: Mover[]) => (ms.some((m) => m.o.userData.out) ? 0.55 : 0);
const smooth = (k: number) => k * k * (3 - 2 * k);

/** Puts every moving part where it is `s` seconds into a set of `reps` lasting `secs`. Returns how far through a
 *  rep that is: 0 at rest, 1 at the far end. */
export function drive(ms: Mover[], s: number, secs: number, reps: number, swings = 1): number {
  const edge = outTime(ms), end = s >= secs;
  const phase = Math.max(0, Math.min(1, (s - edge) / (secs - 2 * edge))) * reps * Math.PI * 2;
  const pull = (1 - Math.cos(phase)) / 2;
  const off = edge ? smooth(Math.min(1, s / edge, Math.max(0, (secs - s) / edge))) : 0;
  for (const { o, at: base, turn } of ms) {
    const u = o.userData;
    if (u.move) {
      const [a, b] = u.move as [Move, Move?];
      const wave = b ? Math.sin(phase) : pull;
      const m = b && wave < 0 ? b : a, k = Math.abs(wave), out = (u.out ?? {}) as Move;
      o.position.set(base.x + (m.x ?? 0) * k, base.y + (m.y ?? 0) * k + (out.y ?? 0) * off, base.z + (m.z ?? 0) * k + (out.z ?? 0) * off);
      o.rotation.set((m.rx ?? 0) * k, (m.ry ?? 0) * k, (m.rz ?? 0) * k);
      o.scale.set(1, 1 + (m.sy ?? 0) * k, 1 + (m.sz ?? 0) * k);
    } else if (u.spin) o.rotation[(u.axis ?? 'x') as 'x' | 'y'] = turn + s * u.spin * Math.PI * 2;
    else if (u.run) o.position.copy(base).addScaledVector(v.set(...(u.run as [number, number, number])), end ? 0 : (s * 1.6) % 1);
    else if (u.swing) {
      const k = end ? 0 : Math.sin(s * swings * Math.PI * 2) * Math.exp(-s * (u.swing.fade ?? 0.9)) * Math.min(1, (secs - s) / 0.5);
      o.rotation.set((u.swing.rx ?? 0) * k, 0, (u.swing.rz ?? 0) * k);
    } else if (u.drop) {
      // Nudged off the shelf, down behind the glass, and a new one slides up at the end.
      const f = Math.max(0, s - 0.35), back = end || s > 2;
      o.visible = back || s < 0.75;
      o.position.set(base.x, back ? base.y : Math.max(0.2, base.y - 4.9 * f * f), base.z + (back ? 0 : Math.min(1, s / 0.3) * 0.12));
    }
  }
  return pull;
}

// ---------- What his body does ----------

const arms = (b: BroParts, x: number, y: number, z: number, k = 1) => {
  for (const s of [-1, 1] as const) reach(b, s, new THREE.Vector3(s * x, y, z), k);
};

/** Bro's own part in it, on a seat or beside something. `m` is his model, `k` how far through a rep, and `ease`
 *  comes up from 0 at the start and back at the end. Hands on handles are left to `holdOn()`. */
export function perform(act: Act | undefined, m: THREE.Object3D, b: BroParts, s: number, k: number, ease: number) {
  m.position.y = 0;
  m.rotation.x = m.rotation.z = 0;
  let down = 0;
  if (act === 'squat') down = k * 0.29;
  else if (act === 'lift') down = (1 - k) * 0.08 * ease;
  else if (act === 'sit') down = ease * 0.12;
  else if (act === 'push') {
    m.position.y = Math.abs(Math.sin(s * 9)) * 0.05 * ease;
    m.rotation.z = Math.sin(s * 9) * 0.05 * ease;
  } else if (act === 'run') {
    m.position.y = Math.abs(Math.sin(s * 9)) * 0.1 * ease;
    m.rotation.z = Math.sin(s * 9) * 0.07 * ease;
    for (const side of [-1, 1] as const) {
      const p = Math.sin(s * 9) * side;
      reach(b, side, v2.set(side * 0.47, 0.24 + p * 0.1, 0.14 + p * 0.2), ease);
    }
  } else if (act === 'pedal') {
    m.rotation.z = Math.sin(s * 7) * 0.06 * ease;
  } else if (act === 'cheer') m.position.y = k * 0.13;
  else if (act === 'jump') {
    const j = Math.max(0, Math.sin(s * 5.4));
    m.position.y = j * 0.42 * ease;
    down = (1 - j) * 0.14 * ease;
    arms(b, 0.5 + j * 0.05, 0.25 + j * 0.42, 0.1, ease);
  } else if (act === 'bounce') down = k * 0.16;
  else if (act === 'crunch') arms(b, 0.33, 0.6, 0.12, ease);
  else if (act === 'stretch') {
    // Arms overhead, over to one side and then the other.
    m.rotation.z = Math.sin(s * 1.9) * 0.24 * ease;
    arms(b, 0.12, 1.12, 0.06, ease);
  } else if (act === 'nap') {
    down = Math.sin(s * 2) * 0.025 + 0.05 * ease;
    b.eyes.scale.y = 1 - 0.9 * ease;
  } else if (act === 'dbpress') arms(b, 0.5 - k * 0.2, 0.28 + k * 0.24, 0.3 + k * 0.34);
  else if (act === 'curl') {
    for (const side of [-1, 1] as const) {
      const up = (1 - Math.cos(s * 4.6 + (side > 0 ? Math.PI : 0))) / 2;
      reach(b, side, v2.set(side * (0.52 - up * 0.08), 0.12 + up * 0.36, 0.26 + Math.sin(up * Math.PI) * 0.16), ease);
    }
    m.rotation.z = Math.sin(s * 4.6) * 0.03 * ease;
  } else if (act === 'swing') {
    const up = swingUp(s);
    m.rotation.x = (0.16 - up * 0.26) * ease;
    down = (1 - up) * 0.1 * ease;
    arms(b, 0.075, 0.2 + up * 0.5, 0.5 + Math.sin(up * Math.PI) * 0.12, ease);
  } else if (act === 'punch') {
    for (const side of [-1, 1] as const) {
      const jab = Math.max(0, Math.sin(s * 8.5) * side) ** 2;
      reach(b, side, v2.set(side * (0.24 - jab * 0.16), 0.34 + jab * 0.1, 0.44 + jab * 0.34), ease);
    }
    m.rotation.x = 0.06 * ease;
    m.position.y = Math.abs(Math.sin(s * 8.5)) * 0.03 * ease;
  } else if (act === 'flex') {
    const pump = Math.abs(Math.sin(s * 3.2));
    arms(b, 0.58 - pump * 0.05, 0.56 + pump * 0.05, 0.12, ease);
    down = -pump * 0.03 * ease;
  }
  m.scale.set(1 + down * 0.35, 1 - down, 1 + down * 0.35);
}
const v2 = new THREE.Vector3();

const swingUp = (s: number) => (1 - Math.cos(s * 4.2)) / 2;
/** The kettlebell he's swinging, in his hands. It hangs from its handle at the bottom and points out at the top. */
export function hang(bell: THREE.Object3D, s: number) {
  const up = swingUp(s);
  bell.position.set(0, 0.2 + up * 0.5, 0.5 + Math.sin(up * Math.PI) * 0.12);
  bell.rotation.x = 0.25 - up * 1.5;
}

// ---------- Drinks ----------

/** How a drink is drunk: `tip` is the straw's end or the rim, in the cup's own space, `tilt` how far the cup
 *  leans in for a sip, `lean` how far he leans back for it, and `hold` where a hand takes it. */
export interface Drink { cup: THREE.Object3D; tip: [number, number, number]; tilt: number; lean: number; hold: number; steam?: boolean; left?: THREE.Object3D }

const MOUTH = new THREE.Vector3(0, 0.205, 0.425), READY = new THREE.Vector3(0.27, 0.17, 0.46);
export const SIP_SECS = 5.4;
const SIPS = [0.8, 2.9]; // when each starts
/** How far the cup is to his lips, `s` seconds in. */
export const sipping = (s: number) => Math.max(...SIPS.map((at) => smooth(Math.max(0, Math.min(1, (s - at) / 0.4, (at + 1.65 - s) / 0.4)))));

/** Bro has a drink: he picks it up, takes two sips leaning back, and puts it down. */
export function sip(d: Drink, m: THREE.Object3D, b: BroParts, s: number) {
  const up = sipping(s);
  const pop = smooth(Math.max(0.001, Math.min(1, s / 0.35, (SIP_SECS - s) / 0.35)));
  m.position.y = up > 0.99 ? Math.abs(Math.sin(s * 11)) * 0.008 : 0;
  m.rotation.set(-0.3 * d.lean * up, m.rotation.y, 0);
  m.scale.setScalar(1);
  b.eyes.scale.y = 1 - 0.88 * up;
  d.cup.rotation.x = d.tilt * up;
  const tip = v2.set(...d.tip).applyAxisAngle(X, d.tilt * up);
  d.cup.position.copy(READY).lerp(v.copy(MOUTH).sub(tip), up);
  d.cup.scale.setScalar(pop);
  reach(b, 1, v3.copy(d.cup.position).add(v.set(0.075, d.hold * Math.cos(d.tilt * up), d.hold * Math.sin(d.tilt * up) + 0.01)), pop);
  if (d.left) {
    d.left.position.set(-0.47, 0.1, 0.2);
    d.left.scale.setScalar(pop);
    reach(b, -1, v3.set(-0.47, 0.26, 0.275), pop);
  }
}
const X = new THREE.Vector3(1, 0, 0), v3 = new THREE.Vector3();
