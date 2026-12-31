// Every 3D model in Bro's gym, built from plain shapes in code: no model files to download, every
// colour variant for free, and one consistent chunky, toy-like style. Units are metres-ish: one floor
// tile is 1. Floor models stand on y = 0, centred on their footprint, facing +z. Wall models are centred
// on their mount point, with their back on the wall, facing +z.
import * as THREE from 'three';
import {
  mat, IRONY, SHINY, mesh, at, box, cyl, ball, pill, ring, group, rodX, discZ, moving, swinging, spinning,
  running, seat, grip, lent, tube, extrude, canvasTex, shade, FRAME, WHITE, GLOW_BY_TIME, glow, unlit, seeded, CHROME, GRIP, IRON,
  WOOD, SOIL, LEAF, LEAF2, CACTUS, type MatOpts,
} from './kit';
import type { Act } from './kit';
import type { Drink } from './actor';
import { bobaCup, drinkFor, dumbbell, mateCup, shaker, thermos } from './props';
import {
  basketballHoop, discoBall, hand, ledStrip, neonBro, petCapybara, petCat, petDog, pushSled, recordBell, stairClimber, trackLights,
  vendingMachine, wallCalendar, weighScale, whiteboard,
} from './extras';
import type { Board, Month } from './plan';
import type { Rarity } from '../lib/trophies';
import { CABINET_SLOTS, ITEM, POSTERS, RARITY_COLORS, ZONES, type CabinetShelf, type DayTime, type StationId, type StationLook, type TrophyShape, type Zone } from './room';

// ---------- Machines ----------

/** A machine's frame shows its best medal, so your gym looks more pro as you get stronger: plain iron
 *  with bronze fittings at the first medal, then a whole frame of polished silver, gold, platinum, frosty
 *  diamond and a glowing master finish. The pads stay in the colour you pick. */
export interface Trim { frame: string; frame2: string; o: MatOpts; o2?: MatOpts }
export const TRIMS: Trim[] = [
  { frame: '#4b505b', frame2: '#d9925a', o: { rough: 0.55, metal: 0.35 }, o2: { rough: 0.26, metal: 0.85 } }, // Bronze
  { frame: '#cdd4dc', frame2: '#a9b1bc', o: { rough: 0.3, metal: 0.65 } }, // Silver
  { frame: '#f5c451', frame2: '#dca636', o: { rough: 0.26, metal: 0.7 } }, // Gold
  { frame: '#e8f1f4', frame2: '#8fdcd2', o: { rough: 0.16, metal: 0.75 } }, // Platinum
  { frame: '#b4e6ff', frame2: '#78cdf7', o: { rough: 0.14, metal: 0.4, glow: '#56c2ff', gi: 0.22 } }, // Diamond
  { frame: '#dcb0ff', frame2: '#bb82f2', o: { rough: 0.2, metal: 0.45, glow: '#a35cff', gi: 0.25 } }, // Master
];

const fb = (t: Trim, w: number, h: number, d: number, alt = false) => box(w, h, d, alt ? t.frame2 : t.frame, 0.035, alt ? t.o2 ?? t.o : t.o);

// ---------- Your heaviest set, loaded ----------

/** [radius, thickness, colour] of each plate, in competition colours. The four big ones are bumpers,
 *  all one size, so a heavier bar reads by its colours and how full the sleeves are; the change plates
 *  are smaller steel. */
const PLATE_LOOK: Record<number, [number, number, string]> = {
  25: [0.25, 0.05, '#e5484d'], 20: [0.25, 0.046, '#3d6fd8'], 15: [0.25, 0.04, '#ffc43d'], 10: [0.25, 0.034, '#3fae6a'],
  5: [0.16, 0.028, WHITE], 2.5: [0.13, 0.022, '#e5484d'], 1.25: [0.105, 0.018, CHROME],
};

function plate(kg: number): { g: THREE.Group; t: number; r: number } {
  const [r, t, color] = PLATE_LOOK[kg] ?? PLATE_LOOK[1.25];
  const o = r >= 0.25 ? { rough: 0.62 } : { rough: 0.3, metal: 0.6 };
  const g = group(rodX(r, t, color, o, 36), rodX(r * 0.45, t + 0.008, shade(color, -0.1), o, 28), rodX(0.05, t + 0.014, CHROME, SHINY));
  return { g, t, r };
}

/** Loads one side's plates (heaviest first) from `from` outward along x, then locks them with a collar.
 *  What doesn't fit before `end` stays off. Returns the biggest plate's radius. */
function loadSide(g: THREE.Group, side: number[], s: 1 | -1, from: number, end: number): number {
  let x = from, r = 0;
  for (const kg of side) {
    const p = plate(kg);
    if (x + p.t > end - 0.03) break;
    g.add(at(p.g, s * (x + p.t / 2), 0, 0));
    x += p.t + 0.003;
    r = Math.max(r, p.r);
  }
  if (x > from) g.add(at(rodX(0.046, 0.028, GRIP), s * (x + 0.014), 0, 0));
  return r;
}

/** A barbell along x, loaded with your heaviest set: the same plates each side, heaviest inside.
 *  `inner` is where the sleeves start. Returns the radius it stands on. */
function barbell(side: number[], inner = 0.66, half = 0.98): { g: THREE.Group; r: number } {
  const g = group(rodX(0.018, inner * 2, CHROME, SHINY));
  let r = 0.034;
  for (const s of [-1, 1] as const) {
    g.add(at(rodX(0.034, half - inner, CHROME, SHINY), (s * (inner + half)) / 2, 0, 0));
    g.add(at(rodX(0.05, 0.024, CHROME, SHINY), s * (inner - 0.012), 0, 0));
    r = Math.max(r, loadSide(g, side, s, inner + 0.002, half));
  }
  return { g, r };
}

/** A weight stack, drawn halfway through a rep: the plates your best set pins are lifted off the rest,
 *  with the pin in the lowest one. */
function weightStack(n: number, plate: string, top: string, pins = 0): THREE.Group {
  const g = new THREE.Group();
  const k = Math.min(pins, n);
  const lift = k ? 0.15 : 0;
  // What a rep moves: the pinned plates, the top one and the rod, down onto the rest and up again.
  const up = k ? moving([0, 0, 0], [{ y: -lift }, { y: 0.1 }]) : g;
  for (let i = 0; i < n; i++) (i >= n - k ? up : g).add(at(box(0.34, 0.04, 0.2, plate, 0.012, IRONY), 0, 0.09 + i * 0.05 + (i >= n - k ? lift : 0), 0));
  const top_ = 0.09 + n * 0.05 + lift;
  up.add(at(box(0.36, 0.05, 0.22, top, 0.015), 0, top_, 0));
  up.add(at(cyl(0.012, 0.012, 0.22, CHROME, SHINY, 8), 0, top_ + 0.13, 0));
  if (k) {
    const y = 0.09 + (n - k) * 0.05 + lift;
    up.add(at(cyl(0.008, 0.008, 0.1, CHROME, SHINY, 8), 0, y, 0.12, Math.PI / 2));
    up.add(at(ball(0.024, '#e5484d'), 0, y, 0.17));
    g.add(up);
  }
  const h = n * 0.05 + 0.45;
  for (const x of [-0.1, 0.1]) g.add(at(cyl(0.012, 0.012, h, CHROME, SHINY, 10), x, 0.05 + h / 2, 0));
  return g;
}

/** The tower at the back of a stack machine: two uprights, a beam and the stack between them. */
function stackTower(t: Trim, c: string, z: number, h: number, n: number, pins = 0): THREE.Group {
  const g = group(weightStack(n, IRON, c, pins));
  for (const x of [-0.28, 0.28]) g.add(at(fb(t, 0.09, h, 0.09), x, 0.05 + h / 2, 0));
  g.add(at(fb(t, 0.66, 0.1, 0.16), 0, 0.05 + h, 0));
  return at(g, 0, 0, z);
}

const base = (t: Trim) => at(fb(t, 0.84, 0.08, 1.86), 0, 0.04, 0);

function pressMachine(c: string, t: Trim, l: StationLook): THREE.Group {
  const g = group(at(fb(t, 0.84, 0.08, 1.86), 0, 0.04, 0));
  for (const x of [-0.3, 0.3]) g.add(at(fb(t, 0.09, 1.75, 0.09), x, 0.9, -0.82));
  g.add(at(fb(t, 0.72, 0.1, 0.16), 0, 1.76, -0.8));
  g.add(at(weightStack(14, IRON, c, l.pins), 0, 0, -0.8));
  g.add(at(fb(t, 0.1, 0.42, 0.1, true), 0, 0.29, 0.3));
  g.add(at(box(0.52, 0.11, 0.46, c, 0.05), 0, 0.55, 0.32));
  g.add(at(fb(t, 0.1, 1.1, 0.1, true), 0, 0.62, -0.1));
  g.add(at(box(0.5, 0.72, 0.11, c, 0.05), 0, 1.0, 0.0, -0.1));
  // A boom from the tower carries the axle, and the arms hang from it with a grip at the end of each.
  g.add(at(fb(t, 0.1, 0.1, 0.62, true), 0, 1.7, -0.5));
  g.add(at(rodX(0.03, 0.8, CHROME, SHINY), 0, 1.68, -0.22));
  const arms = moving([0, 1.68, -0.22], [{ rx: 0.2 }, { rx: -0.3 }]);
  g.add(seat(0, 0.625, 0.38, { k: 0.7, rx: -0.2 }));
  for (const s of [-1, 1] as const) {
    arms.children[0].add(grip(s, s * 0.36, 1.08, 0.4));
    arms.children[0].add(at(fb(t, 0.07, 0.72, 0.07, true), s * 0.36, 1.39, -0.065, -0.5));
    arms.children[0].add(at(cyl(0.024, 0.024, 0.32, CHROME, SHINY), s * 0.36, 1.08, 0.24, Math.PI / 2));
    arms.children[0].add(at(cyl(0.032, 0.032, 0.17, GRIP), s * 0.36, 1.08, 0.38));
  }
  g.add(arms);
  return g;
}

function legExtension(c: string, t: Trim, l: StationLook): THREE.Group {
  const g = group(base(t), stackTower(t, c, -0.8, 1.35, 14, l.pins));
  g.add(at(fb(t, 0.12, 0.48, 0.12, true), 0, 0.3, 0.15));
  g.add(at(box(0.52, 0.11, 0.52, c, 0.05), 0, 0.57, 0.2));
  g.add(at(box(0.52, 0.7, 0.11, c, 0.05), 0, 0.97, -0.1, -0.16));
  // The shin pad, swung up halfway through a rep, on an axle through the front of the seat.
  g.add(at(rodX(0.028, 0.7, CHROME, SHINY), 0, 0.6, 0.46));
  g.add(moving([0, 0.6, 0.46], [{ rx: 0.6 }, { rx: -0.5 }],
    at(fb(t, 0.08, 0.46, 0.08, true), 0.3, 0.49, 0.645, -0.93),
    at(rodX(0.075, 0.44, c), 0, 0.36, 0.82),
    at(rodX(0.014, 0.66, CHROME, SHINY), 0, 0.36, 0.82),
  ));
  // The pad across your thighs, on two short posts, and the grips by the seat.
  g.add(at(rodX(0.06, 0.42, shade(c, -0.08)), 0, 0.74, 0.44));
  g.add(seat(0, 0.64, 0.28, { k: 0.68, rx: -0.2, act: 'push' }));
  for (const s of [-1, 1] as const) {
    g.add(grip(s, s * 0.36, 0.7, 0.24));
    g.add(at(fb(t, 0.045, 0.24, 0.045, true), s * 0.235, 0.66, 0.44));
    g.add(at(fb(t, 0.12, 0.06, 0.06), s * 0.3, 0.61, 0.18));
    g.add(at(cyl(0.03, 0.03, 0.2, GRIP), s * 0.34, 0.66, 0.18, Math.PI / 2));
  }
  return g;
}

function legPress(c: string, t: Trim, l: StationLook): THREE.Group {
  const g = group(at(fb(t, 0.86, 0.1, 1.9), 0, 0.05, 0));
  const tilt = 0.62;
  for (const x of [-0.28, 0.28]) g.add(at(fb(t, 0.08, 0.08, 1.5, true), x, 0.57, -0.32, tilt));
  g.add(at(fb(t, 0.7, 0.07, 0.4, true), 0, 0.15, -0.72));
  for (const x of [-0.28, 0.28]) g.add(at(fb(t, 0.08, 0.74, 0.08), x, 0.47, -0.72));
  // The sled and its foot platform, on a carriage that rides the rails.
  const sled = group(at(box(0.66, 0.6, 0.07, CHROME, 0.03, { rough: 0.4, metal: 0.5 }), 0, 0, 0));
  // Its horns, loaded with your heaviest set.
  const horns = new THREE.Group();
  for (const s of [-1, 1] as const) {
    horns.add(at(rodX(0.03, 0.46, CHROME, SHINY), s * 0.47, 0, 0));
    loadSide(horns, l.side ?? [], s, 0.36, 0.7);
  }
  sled.add(at(horns, 0, -0.05, -0.06));
  g.add(moving([0, 0, 0], [{ y: -0.128, z: 0.18 }, { y: 0.105, z: -0.147 }],
    at(sled, 0, 0.98, -0.62, -tilt + 0.05),
    grip(1, -0.2, 0.86, -0.5), grip(-1, 0.2, 0.86, -0.5), // Bro has no legs, so he pushes it with his hands
    at(fb(t, 0.64, 0.07, 0.34, true), 0, 0.82, -0.55, tilt),
  ));
  // A low, reclined seat at the front.
  g.add(at(box(0.56, 0.1, 0.46, c, 0.05), 0, 0.36, 0.45, 0.12));
  g.add(at(box(0.56, 0.62, 0.1, c, 0.05), 0, 0.62, 0.78, 0.62));
  g.add(at(fb(t, 0.14, 0.26, 0.4), 0, 0.17, 0.55));
  g.add(seat(0, 0.42, 0.42, { k: 0.72, ry: Math.PI, rx: -0.6 }));
  for (const s of [-1, 1]) {
    g.add(at(fb(t, 0.14, 0.05, 0.05), s * 0.31, 0.4, 0.5));
    g.add(at(cyl(0.028, 0.028, 0.22, GRIP), s * 0.36, 0.42, 0.5, Math.PI / 2));
  }
  return g;
}

function cableTower(c: string, t: Trim, l: StationLook): THREE.Group {
  const g = group(at(fb(t, 1.92, 0.08, 0.76), 0, 0.04, -0.06));
  g.add(at(fb(t, 1.92, 0.13, 0.16, true), 0, 2.1, -0.24));
  g.add(at(box(1.0, 0.05, 0.02, c, 0.01), 0, 2.1, -0.15));
  for (const s of [-1, 1]) {
    g.add(at(fb(t, 0.42, 2.06, 0.12), s * 0.75, 1.07, -0.3));
    g.add(at(weightStack(14, IRON, c, s > 0 ? l.pins : 0), s * 0.75, 0, -0.14));
    g.add(at(box(0.06, 1.9, 0.06, CHROME, 0.02, SHINY), s * 0.5, 1.03, 0.05));
    g.add(at(discZ(0.07, 0.035, c), s * 0.5, 1.6, 0.1));
    // The right side has your best pinned, so that's the handle a rep pulls down.
    const wire = at(cyl(0.006, 0.006, 0.32, GRIP, undefined, 6), s * 0.5, 1.43, 0.12);
    const handle = at(ring(0.055, 0.014, GRIP), s * 0.5, 1.22, 0.12);
    g.add(...(s > 0 && l.pins ? [moving([0, 1.59, 0], [{ sy: -0.7 }, { sy: 1.25 }], wire), moving([0, 0, 0], [{ y: 0.22 }, { y: -0.4 }], handle, grip(1, 0.5, 1.2, 0.14))] : [wire, handle]));
  }
  g.add(at(rodX(0.022, 1.2, CHROME, SHINY), 0, 1.95, 0.0));
  g.add(seat(0.02, 0, 0.7, { k: 0.95, out: true }));
  for (const s of [-1, 1]) g.add(at(rodX(0.03, 0.22, GRIP), s * 0.35, 1.95, 0.0));
  return g;
}

function squatRack(c: string, t: Trim, l: StationLook): THREE.Group {
  const g = group(at(box(1.92, 0.06, 1.92, WOOD, 0.02), 0, 0.03, 0));
  g.add(at(box(1.0, 0.065, 1.92, '#b37d52', 0.01), 0, 0.033, 0));
  for (const x of [-0.62, 0.62]) {
    for (const z of [0.22, -0.6]) g.add(at(fb(t, 0.09, 2.0, 0.09), x, 1.03, z));
    g.add(at(fb(t, 0.09, 0.09, 0.92), x, 2.0, -0.19));
    g.add(at(fb(t, 0.07, 0.07, 0.9, true), x, 0.62, -0.19));
    g.add(at(box(0.1, 0.06, 0.12, CHROME, 0.02, SHINY), x, 1.24, 0.3));
  }
  g.add(at(rodX(0.024, 1.32, CHROME, SHINY), 0, 2.0, 0.22));
  // The bar on its hooks, loaded with your heaviest squat. Bro gets under it when you tap (scene.ts).
  const bar = moving([0, 0, 0], [{ y: -0.34 }], at(barbell(l.side ?? [], 0.7).g, 0, 1.286, 0.3), grip(1, 0.5, 1.286, 0.3), grip(-1, -0.5, 1.286, 0.3));
  g.add(bar, seat(0, 0.066, 0.3, { act: 'squat' }));
  // A pad in your colour on the safety arms, and a spare plate on a peg behind each back post.
  for (const x of [-0.62, 0.62]) {
    g.add(at(box(0.12, 0.05, 0.3, c, 0.02), x, 0.68, -0.19));
    g.add(at(discZ(0.024, 0.2, CHROME, SHINY, 14), x, 0.42, -0.72));
    g.add(at(discZ(0.22, 0.05, IRON, IRONY), x, 0.42, -0.68), at(discZ(0.1, 0.06, shade(IRON, -0.08), IRONY), x, 0.42, -0.68));
  }
  return g;
}

function dumbbellRack(c: string, t: Trim): THREE.Group {
  const g = new THREE.Group();
  for (const x of [-0.88, 0.88]) {
    g.add(at(fb(t, 0.08, 0.8, 0.12), x, 0.4, -0.18, 0.18));
    g.add(at(fb(t, 0.08, 0.55, 0.12), x, 0.28, 0.18, -0.18));
    g.add(at(fb(t, 0.1, 0.05, 0.7, true), x, 0.03, 0));
  }
  g.add(at(fb(t, 1.84, 0.05, 0.26, true), 0, 0.42, 0.14, 0.12));
  g.add(at(fb(t, 1.84, 0.05, 0.26, true), 0, 0.72, -0.16, 0.12));
  const tints = [shade(c, 0.18), shade(c, 0.1), c, shade(c, -0.06), shade(c, -0.12)];
  for (let i = 0; i < 5; i++) {
    const r = 0.045 + i * 0.008;
    // Each lies on its flat side on the tray, so it sits higher the bigger it is.
    for (const [y, z, k] of [[0.443, 0.15, 0], [0.743, -0.15, 1]] as const) {
      g.add(at(dumbbell(r, k ? IRON : tints[i]), -0.72 + i * 0.36, y + r * 0.866, z));
    }
  }
  return g;
}

/** A kettlebell body, the same shape as Bro's: rounder on top, flatter underneath. */
function bellGeometry(): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [new THREE.Vector2(0, 0), new THREE.Vector2(0.19, 0)];
  for (let i = 1; i <= 8; i++) {
    const a = -Math.PI / 2 + (i / 8) * (Math.PI / 2);
    pts.push(new THREE.Vector2(0.19 + 0.22 * Math.cos(a), 0.22 + 0.22 * Math.sin(a)));
  }
  pts.push(new THREE.Vector2(0.41, 0.34));
  for (let i = 1; i <= 14; i++) {
    const a = (i / 14) * (Math.PI / 2);
    pts.push(new THREE.Vector2(0.07 + 0.34 * Math.cos(a), 0.34 + 0.34 * Math.sin(a)));
  }
  pts.push(new THREE.Vector2(0, 0.68));
  return new THREE.LatheGeometry(pts, 48);
}

/** Bro's body radius at a height, for putting his face and clothes on the surface. */
function bodyR(y: number): number {
  if (y < 0.22) return 0.19 + Math.sqrt(Math.max(0, 0.0484 - (y - 0.22) ** 2));
  if (y <= 0.34) return 0.41;
  return 0.07 + Math.sqrt(Math.max(0, 0.1156 - (y - 0.34) ** 2));
}

const HANDLE_PTS: [number, number, number][] = (() => {
  const pts: [number, number, number][] = [[-0.25, 0.5, 0], [-0.25, 0.75, 0]];
  for (let i = 1; i < 6; i++) {
    const a = Math.PI - (i / 6) * (Math.PI / 2);
    pts.push([-0.12 + 0.13 * Math.cos(a), 0.75 + 0.13 * Math.sin(a), 0]);
  }
  pts.push([-0.12, 0.88, 0], [0.12, 0.88, 0]);
  for (let i = 1; i < 6; i++) {
    const a = Math.PI / 2 - (i / 6) * (Math.PI / 2);
    pts.push([0.12 + 0.13 * Math.cos(a), 0.75 + 0.13 * Math.sin(a), 0]);
  }
  pts.push([0.25, 0.75, 0], [0.25, 0.5, 0]);
  return pts;
})();

function bell(color: string, s: number, o: MatOpts = { rough: 0.5, metal: 0.25 }): THREE.Group {
  const g = group(mesh(bellGeometry(), color, o), tube(HANDLE_PTS, 0.055, shade(color, -0.1), o));
  g.scale.setScalar(s);
  return g;
}

function kettlebellStand(c: string, t: Trim): THREE.Group {
  const g = group(at(box(0.88, 0.07, 0.56, WOOD, 0.02), 0, 0.2, 0));
  for (const x of [-0.38, 0.38]) for (const z of [-0.22, 0.22]) g.add(at(fb(t, 0.05, 0.18, 0.05), x, 0.09, z));
  for (const z of [-0.22, 0.22]) g.add(at(fb(t, 0.82, 0.04, 0.04, true), 0, 0.05, z));
  const colours = [shade(c, 0.12), c, IRON];
  [0.3, 0.38, 0.46].forEach((s, i) => {
    const one = at(bell(colours[i], s), -0.26 + i * 0.26, 0.235, 0);
    g.add(i === 1 ? lent(one) : one);
  });
  return g;
}

function pullupTower(c: string, t: Trim): THREE.Group {
  const g = new THREE.Group();
  for (const x of [-0.36, 0.36]) {
    g.add(at(fb(t, 0.12, 0.06, 0.9), x, 0.03, 0));
    g.add(at(fb(t, 0.08, 2.1, 0.08), x, 1.08, -0.22));
    g.add(at(fb(t, 0.06, 0.06, 0.4, true), x, 2.08, -0.05));
    g.add(at(box(0.05, 0.05, 0.52, CHROME, 0.02, SHINY), x * 0.85, 1.18, 0.05));
    g.add(at(cyl(0.03, 0.03, 0.14, GRIP), x * 0.85, 1.18, 0.3, Math.PI / 2));
    g.add(at(fb(t, 0.05, 0.05, 0.32, true), x * 0.85, 1.415, -0.08));
    g.add(at(box(0.13, 0.05, 0.26, c, 0.02), x * 0.85, 1.46, 0.02));
  }
  g.add(at(rodX(0.024, 0.86, CHROME, SHINY), 0, 2.1, 0.13));
  for (const s of [-1, 1] as const) g.add(at(rodX(0.03, 0.16, GRIP), s * 0.3, 2.1, 0.13), grip(s, s * 0.3, 2.1, 0.13));
  g.add(moving([0, 0, 0], [{ y: 0.42 }], seat(0, 0.66, 0.5, { k: 0.82, leave: true })));
  g.add(at(box(0.36, 0.42, 0.07, c, 0.03), 0, 1.38, -0.16));
  for (const y of [1.15, 1.4]) g.add(at(fb(t, 0.72, 0.06, 0.06, true), 0, y, -0.22));
  return g;
}

function floorMat(c: string, t: Trim): THREE.Group {
  return group(
    // Sit-ups: rocking from his base onto his back and up again.
    moving([0, 0.1, 0.42], [{ rx: -1.05, y: 0.3 }], seat(0, 0.1, 0.42, { k: 0.85, rx: -0.35, act: 'crunch' })),
    at(fb(t, 0.8, 0.02, 1.68, true), 0, 0.01, 0.08), // the mat's edging
    at(box(0.72, 0.025, 1.6, c, 0.01), 0, 0.013, 0.08),
    at(rodX(0.08, 0.72, c), 0, 0.08, -0.78),
    at(rodX(0.035, 0.73, shade(c, -0.1)), 0, 0.08, -0.78),
    at(rodX(0.075, 0.46, '#7cc6ff'), 0.02, 0.075, 0.62),
    at(group(rodX(0.09, 0.05, GRIP), rodX(0.016, 0.28, CHROME, SHINY)), 0.18, 0.09, 0.2),
  );
}

function benchPress(c: string, t: Trim, l: StationLook): THREE.Group {
  const g = new THREE.Group();
  // The bench, its head under the bar.
  g.add(at(box(0.32, 0.09, 1.12, c, 0.04), 0, 0.46, -0.3));
  g.add(at(fb(t, 0.1, 0.06, 1.0), 0, 0.38, -0.3));
  for (const z of [-0.66, 0.1]) {
    g.add(at(fb(t, 0.08, 0.34, 0.08), 0, 0.19, z));
    g.add(at(fb(t, 0.46, 0.05, 0.1, true), 0, 0.025, z));
  }
  // The uprights and their hooks.
  g.add(at(fb(t, 1.12, 0.05, 0.12, true), 0, 0.025, -0.86));
  for (const s of [-1, 1]) {
    g.add(at(fb(t, 0.1, 0.05, 0.5, true), s * 0.5, 0.025, -0.62));
    g.add(at(fb(t, 0.08, 1.1, 0.08), s * 0.5, 0.57, -0.7));
    g.add(at(box(0.08, 0.05, 0.16, CHROME, 0.02, SHINY), s * 0.5, 1.02, -0.62));
    g.add(at(fb(t, 0.04, 0.04, 0.2, true), s * 0.5, 0.36, -0.82)); // plate peg
  }
  // The bar comes off its hooks to over Bro's chest (`out`), then down to it and up again.
  const bar = moving([0, 0, 0], [{ y: -0.3 }], at(barbell(l.side ?? []).g, 0, 1.065, -0.6), grip(1, 0.34, 1.065, -0.6), grip(-1, -0.34, 1.065, -0.6));
  bar.userData.out = { y: 0.56, z: 0.42 };
  g.add(bar, seat(0, 0.86, 0.24, { k: 0.72, rx: -Math.PI / 2 }));
  return g;
}

function deadliftPlatform(c: string, t: Trim, l: StationLook): THREE.Group {
  const g = group(at(fb(t, 1.98, 0.04, 0.98, true), 0, 0.02, 0)); // the steel edging
  g.add(at(box(0.92, 0.05, 0.92, WOOD, 0.01), 0, 0.035, 0));
  for (const s of [-1, 1]) g.add(at(box(0.5, 0.05, 0.92, '#2a2c31', 0.01, { rough: 0.9 }), s * 0.72, 0.035, 0));
  g.add(at(box(0.92, 0.052, 0.05, c, 0.005), 0, 0.036, 0.3)); // where your toes go
  // The bar, resting on its plates; an empty bar lies on the boards.
  const bar = barbell(l.side ?? []);
  // Bro stands behind it, so it rolls out in front of him (`out`) before he picks it up.
  const lift = moving([0, 0, 0], [{ y: 0.4 }], at(bar.g, 0, 0.06 + bar.r, 0.04), grip(1, 0.5, 0.06 + bar.r, 0.04), grip(-1, -0.5, 0.06 + bar.r, 0.04));
  lift.userData.out = { z: 0.6 };
  g.add(lift, seat(0, 0.062, 0, { act: 'lift' }));
  // A chalk bowl on a stand in the corner.
  g.add(at(fb(t, 0.05, 0.62, 0.05), -0.86, 0.37, -0.38));
  g.add(at(cyl(0.1, 0.07, 0.08, c), -0.86, 0.7, -0.38));
  g.add(at(cyl(0.085, 0.085, 0.01, WHITE), -0.86, 0.74, -0.38));
  return g;
}

function adjustableBench(c: string, t: Trim, l: StationLook): THREE.Group {
  const g = group(at(fb(t, 0.1, 0.06, 1.16), 0, 0.31, 0.05));
  for (const z of [-0.5, 0.58]) {
    g.add(at(fb(t, 0.5, 0.05, 0.08, true), 0, 0.025, z));
    g.add(at(fb(t, 0.08, 0.28, 0.08), 0, 0.17, z * 0.9));
  }
  g.add(at(box(0.3, 0.08, 0.36, c, 0.035), 0, 0.42, 0.37));
  // The back, set to an incline.
  const a = 0.55;
  g.add(at(box(0.3, 0.08, 0.82, c, 0.035), 0, 0.44 + 0.41 * Math.sin(a), 0.18 - 0.41 * Math.cos(a), a));
  g.add(at(fb(t, 0.06, 0.34, 0.06, true), 0, 0.5, -0.25));
  // Your heaviest pair waits on the floor, sized by its weight, so it grows as you do.
  const r = 0.03 + 0.012 * Math.sqrt(Math.max(1, l.kg ?? 5));
  for (const s of [-1, 1]) g.add(lent(at(dumbbell(r, shade(c, -0.12)), s * 0.36, r, 0.3, 0, Math.PI / 2)));
  g.add(seat(0, 0.7, 0.36, { k: 0.72, rx: -0.95, act: 'dbpress' }));
  return g;
}

function pecDeck(c: string, t: Trim, l: StationLook): THREE.Group {
  const g = group(base(t), stackTower(t, c, -0.78, 1.6, 14, l.pins));
  g.add(at(fb(t, 0.1, 0.42, 0.1, true), 0, 0.29, 0.3));
  g.add(at(box(0.48, 0.1, 0.4, c, 0.05), 0, 0.55, 0.32));
  g.add(at(fb(t, 0.1, 1.62, 0.1), 0, 0.85, -0.2));
  g.add(at(box(0.46, 0.78, 0.1, c, 0.05), 0, 1.0, -0.09));
  g.add(at(fb(t, 0.56, 0.08, 0.12, true), 0, 1.66, -0.14));
  // Each arm swings from a pivot up top, drawn halfway open.
  g.add(seat(0, 0.62, 0.32, { k: 0.68, rx: -0.18 }));
  for (const s of [-1, 1] as const) {
    const arm = group(
      grip(s, 0, -0.42, 0.4),
      at(fb(t, 0.06, 0.06, 0.48, true), 0, 0, 0.24),
      at(fb(t, 0.05, 0.2, 0.05, true), 0, -0.1, 0.46),
      at(box(0.08, 0.44, 0.16, c, 0.04), 0, -0.4, 0.46),
    );
    g.add(moving([s * 0.22, 1.6, -0.14], [{ ry: s * 0.4 }, { ry: -s * 0.42 }], at(arm, s * 0.22, 1.6, -0.14, 0, s * 0.5)));
  }
  return g;
}

function latPulldown(c: string, t: Trim, l: StationLook): THREE.Group {
  const g = group(base(t), stackTower(t, c, -0.78, 2.1, 16, l.pins));
  g.add(at(fb(t, 0.12, 0.1, 1.0, true), 0, 2.12, -0.32)); // the boom
  g.add(at(rodX(0.06, 0.035, CHROME, SHINY), 0, 2.02, 0.12)); // its pulley
  g.add(moving([0, 1.98, 0], [{ sy: -0.5 }, { sy: 0.5 }], at(cyl(0.006, 0.006, 0.54, GRIP, undefined, 6), 0, 1.71, 0.18)));
  // The bar, pulled halfway down.
  const bar = group(rodX(0.018, 0.98, CHROME, SHINY), at(cyl(0.014, 0.014, 0.08, CHROME, SHINY, 8), 0, 0.04, 0));
  for (const s of [-1, 1]) bar.add(at(rodX(0.026, 0.18, GRIP), s * 0.38, 0, 0));
  g.add(moving([0, 0, 0], [{ y: 0.27 }, { y: -0.27 }], at(bar, 0, 1.42, 0.18), grip(1, 0.38, 1.42, 0.18), grip(-1, -0.38, 1.42, 0.18)));
  g.add(seat(0, 0.615, 0.44, { k: 0.68, rx: -0.14 }));
  // The seat and the pads that hold your thighs down.
  g.add(at(fb(t, 0.1, 0.42, 0.1, true), 0, 0.29, 0.3));
  g.add(at(box(0.44, 0.1, 0.4, c, 0.05), 0, 0.55, 0.3));
  g.add(at(fb(t, 0.08, 0.74, 0.08), 0, 0.44, 0.66));
  g.add(at(fb(t, 0.06, 0.06, 0.18, true), 0, 0.8, 0.58));
  g.add(at(rodX(0.016, 0.42, CHROME, SHINY), 0, 0.8, 0.5));
  for (const s of [-1, 1]) g.add(at(rodX(0.065, 0.15, c), s * 0.13, 0.8, 0.5));
  return g;
}

function seatedRow(c: string, t: Trim, l: StationLook): THREE.Group {
  const g = group(at(fb(t, 0.5, 0.06, 1.86), 0, 0.03, 0), stackTower(t, c, -0.78, 1.5, 16, l.pins));
  g.add(at(rodX(0.06, 0.035, CHROME, SHINY), 0, 0.5, -0.6), at(fb(t, 0.07, 0.46, 0.06), 0, 0.27, -0.6)); // the low pulley, on its post
  // The long seat and the foot plate.
  g.add(at(box(0.34, 0.09, 1.0, c, 0.04), 0, 0.42, 0.42));
  for (const z of [0.05, 0.8]) g.add(at(fb(t, 0.1, 0.34, 0.1), 0, 0.2, z));
  g.add(at(fb(t, 0.06, 0.34, 0.06), 0, 0.2, -0.21));
  g.add(at(fb(t, 0.5, 0.34, 0.05, true), 0, 0.4, -0.2, -0.3));
  // The handle, pulled halfway to you.
  g.add(moving([0, 0, -0.6], [{ sz: -0.3 }, { sz: 0.14 }], at(cyl(0.006, 0.006, 0.86, GRIP, undefined, 6), 0, 0.56, -0.175, Math.PI / 2 - 0.14)));
  g.add(moving([0, 0, 0], [{ z: -0.25 }, { z: 0.12 }], at(rodX(0.024, 0.22, GRIP), 0, 0.62, 0.26), at(ring(0.05, 0.012, CHROME, Math.PI * 2, SHINY), 0, 0.62, 0.23, Math.PI / 2), grip(1, -0.09, 0.62, 0.27), grip(-1, 0.09, 0.62, 0.27)));
  g.add(moving([0, 0.465, 0.7], [{ rx: -0.12 }, { rx: 0.16 }], seat(0, 0.465, 0.7, { k: 0.66, ry: Math.PI })));
  return g;
}

function legCurl(c: string, t: Trim, l: StationLook): THREE.Group {
  const g = group(base(t), stackTower(t, c, -0.82, 1.15, 12, l.pins));
  g.add(at(fb(t, 0.12, 0.08, 1.2), 0, 0.38, 0.05));
  for (const z of [-0.42, 0.52]) g.add(at(fb(t, 0.1, 0.32, 0.1), 0, 0.22, z));
  // You lie face down, hips a little higher than your chest.
  g.add(at(box(0.44, 0.1, 0.62, c, 0.05), 0, 0.5, -0.22, -0.12));
  g.add(at(box(0.44, 0.11, 0.48, c, 0.05), 0, 0.56, 0.32));
  for (const s of [-1, 1] as const) g.add(at(cyl(0.026, 0.026, 0.2, GRIP), s * 0.235, 0.5, -0.46));
  g.add(seat(0, 0.61, 0.1, { k: 0.68 })); // Bro has no legs, so he sits up and curls it with his hands
  // The ankle roller, curled halfway up, on an axle at the end of the bench.
  g.add(at(rodX(0.026, 0.68, CHROME, SHINY), 0, 0.55, 0.55));
  g.add(moving([0, 0.55, 0.55], [{ rx: 0.6 }, { rx: -0.55 }],
    at(fb(t, 0.06, 0.39, 0.06, true), 0.3, 0.7, 0.655, 0.54),
    at(rodX(0.065, 0.48, c), 0, 0.86, 0.76),
    at(rodX(0.014, 0.64, CHROME, SHINY), 0, 0.86, 0.76),
    grip(1, 0.19, 0.9, 0.79), grip(-1, -0.19, 0.9, 0.79),
  ));
  return g;
}

function hipMachine(c: string, t: Trim, l: StationLook): THREE.Group {
  const g = group(base(t), stackTower(t, c, -0.8, 1.45, 14, l.pins));
  g.add(at(fb(t, 0.12, 0.4, 0.12, true), 0, 0.28, 0.12));
  g.add(at(box(0.5, 0.1, 0.42, c, 0.05), 0, 0.53, 0.18));
  g.add(at(fb(t, 0.1, 1.2, 0.1), 0, 0.65, -0.32));
  g.add(at(box(0.5, 0.72, 0.1, c, 0.05), 0, 0.92, -0.14, -0.28));
  // The knee pads on their arms, opened halfway.
  g.add(seat(0, 0.6, 0.22, { k: 0.68, rx: -0.2 }));
  for (const s of [-1, 1] as const) {
    const arm = group(
      grip(s, s * 0.05, 0.3, 0.36),
      at(fb(t, 0.06, 0.06, 0.42, true), 0, 0, 0.21),
      at(box(0.08, 0.3, 0.28, c, 0.04), 0, 0.14, 0.32),
      at(fb(t, 0.04, 0.22, 0.04, true), 0, -0.1, 0.4),
      at(fb(t, 0.14, 0.04, 0.12, true), 0, -0.2, 0.42),
    );
    g.add(moving([s * 0.12, 0.44, 0.18], [{ ry: -s * 0.32 }, { ry: s * 0.4 }], at(arm, s * 0.12, 0.44, 0.18, 0, s * 0.45)));
  }
  return g;
}

function calfRaise(c: string, t: Trim, l: StationLook): THREE.Group {
  const g = group(at(fb(t, 0.9, 0.08, 0.9), 0, 0.04, 0), stackTower(t, c, -0.3, 1.9, 16, l.pins));
  g.add(at(box(0.56, 0.12, 0.24, GRIP, 0.03, { rough: 0.9 }), 0, 0.14, 0.18)); // the step
  // The shoulder pads, riding up the frame halfway through a rep.
  const yoke = [at(fb(t, 0.64, 0.08, 0.1, true), 0, 1.47, -0.205)];
  for (const s of [-1, 1]) {
    yoke.push(at(fb(t, 0.07, 0.07, 0.4, true), s * 0.15, 1.47, 0.01));
    yoke.push(at(box(0.15, 0.08, 0.24, c, 0.035), s * 0.15, 1.4, 0.12));
    yoke.push(at(fb(t, 0.24, 0.04, 0.04, true), s * 0.24, 1.47, 0.1));
    yoke.push(at(cyl(0.025, 0.025, 0.16, GRIP), s * 0.33, 1.51, 0.1));
  }
  g.add(moving([0, 0, 0], [{ y: -0.12 }, { y: 0.1 }], ...yoke, seat(0, 0.2, 0.24, { k: 0.96 }), grip(1, 0.36, 1.5, 0.12), grip(-1, -0.36, 1.5, 0.12)));
  return g;
}

/** The glute machine: a hip thrust, with a pad across your hips. */
function gluteMachine(c: string, t: Trim, l: StationLook): THREE.Group {
  const g = group(base(t), stackTower(t, c, -0.8, 1.35, 14, l.pins));
  g.add(at(box(0.56, 0.08, 0.5, c, 0.04), 0, 0.12, 0.22)); // you sit here
  g.add(at(fb(t, 0.1, 0.3, 0.1), 0, 0.2, -0.3));
  g.add(at(box(0.56, 0.1, 0.32, c, 0.05), 0, 0.4, -0.28, 0.12)); // and your back rests here
  const bar = [at(rodX(0.085, 0.56, c), 0, 0.57, 0.22), at(rodX(0.014, 0.72, CHROME, SHINY), 0, 0.57, 0.22)]; // the hip pad, raised
  for (const s of [-1, 1]) {
    g.add(at(fb(t, 0.08, 0.5, 0.08), s * 0.33, 0.3, -0.36));
    bar.push(at(group(fb(t, 0.06, 0.06, 0.62, true)), s * 0.33, 0.56, -0.06, -0.05));
  }
  g.add(moving([0, 0.55, -0.36], [{ rx: 0.24 }, { rx: -0.16 }], ...bar, grip(1, 0.33, 0.6, 0.14), grip(-1, -0.33, 0.6, 0.14), seat(0, 0.14, 0.5, { k: 0.64, rx: -1.05 })));
  g.add(at(fb(t, 0.64, 0.04, 0.32, true), 0, 0.1, 0.72)); // the foot plate
  return g;
}

// ---------- Plants ----------

function pot(color: string, r = 0.19, h = 0.3): THREE.Group {
  return group(
    at(cyl(r, r * 0.78, h, color, { rough: 0.85 }), 0, h / 2, 0),
    at(cyl(r * 1.1, r * 1.1, 0.06, shade(color, -0.05), { rough: 0.85 }), 0, h - 0.02, 0),
    at(cyl(r * 0.95, r * 0.95, 0.02, SOIL, { rough: 1 }), 0, h + 0.005, 0),
  );
}

function cactus(c: string): THREE.Group {
  const g = pot(c, 0.16, 0.26);
  g.add(at(pill(0.11, 0.38, CACTUS), 0, 0.56, 0));
  g.add(at(pill(0.055, 0.1, CACTUS), -0.15, 0.55, 0, 0, 0, Math.PI / 2));
  g.add(at(pill(0.055, 0.12, CACTUS), -0.21, 0.64, 0));
  g.add(at(pill(0.05, 0.08, CACTUS), 0.14, 0.48, 0, 0, 0, Math.PI / 2));
  g.add(at(pill(0.05, 0.1, CACTUS), 0.19, 0.56, 0));
  for (const [x, y, z] of [[0, 0.85, 0], [0.04, 0.83, 0.03], [-0.035, 0.83, 0.03]]) g.add(at(ball(0.035, '#ff8fb1'), x, y, z));
  return g;
}

function monstera(c: string): THREE.Group {
  const g = pot(c);
  const leaf = new THREE.SphereGeometry(1, 18, 10);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + (i % 2) * 0.3;
    const h = 0.62 + (i % 3) * 0.14;
    const r = 0.2 + (i % 2) * 0.06;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    // The leaf leans out and down from the top of its stem, so the stem reaches up to the leaf's inner end.
    const k = (r * 1.3 - 0.07) / r;
    g.add(tube([[0, 0.3, 0], [x * 0.4, h * 0.75, z * 0.4], [x * k, h + 0.105, z * k]], 0.012, LEAF2));
    const l = new THREE.Mesh(leaf, mat(i % 2 ? LEAF : LEAF2, { rough: 0.6 }));
    l.castShadow = l.receiveShadow = true;
    l.scale.set(0.15, 0.018, 0.24);
    const holder = at(new THREE.Group(), x * 1.3, h + 0.02, z * 1.3, 0, -a + Math.PI / 2, 0);
    l.rotation.x = 0.55;
    l.position.z = 0.08;
    holder.add(l);
    g.add(holder);
  }
  return g;
}

function fluffyTree(c: string): THREE.Group {
  const g = pot(c, 0.22, 0.34);
  g.add(at(cyl(0.035, 0.05, 0.9, '#8a5a3b', { rough: 0.9 }), 0, 0.75, 0));
  for (const [x, y, z, r, col] of [[0, 1.32, 0, 0.32, LEAF], [-0.2, 1.12, 0.08, 0.24, LEAF2], [0.2, 1.16, -0.05, 0.25, LEAF2], [0.05, 1.55, 0.02, 0.2, '#6cc46c']] as const) {
    g.add(at(ball(r, col, { rough: 0.8 }), x, y, z));
  }
  return g;
}

// ---------- Furniture and fun ----------

function roundRug(c: string): THREE.Group {
  const g = group(at(cyl(0.95, 0.95, 0.02, c, { rough: 1 }, 48), 0, 0.01, 0), at(cyl(0.72, 0.72, 0.022, shade(c, 0.1), { rough: 1 }, 48), 0, 0.011, 0), at(cyl(0.42, 0.42, 0.024, c, { rough: 1 }, 40), 0, 0.012, 0));
  g.traverse((o) => (o.castShadow = false));
  return g;
}

function stripeRug(c: string): THREE.Group {
  const g = group(at(box(2.8, 0.02, 1.8, WHITE, 0.01, { rough: 1 }), 0, 0.01, 0));
  for (let i = 0; i < 5; i++) g.add(at(box(0.26, 0.022, 1.8, i % 2 ? shade(c, 0.12) : c, 0.005, { rough: 1 }), -1.1 + i * 0.55, 0.011, 0));
  g.traverse((o) => (o.castShadow = false));
  return g;
}

// ---------- Zones: floor pieces and painted words ----------

/** Canvas pixels a metre on a floor piece, as on the floors. */
const PX = 128;
const BLOCK = '"Arial Black", "Helvetica Neue", Arial, sans-serif';

/** A floor piece: a thin slab, its top drawn on a canvas `w` × `d` tiles. The canvas's top edge is the
 *  piece's back. Flat, so it casts no shadow, and thin, so whatever stands on it looks planted. */
function floorPiece(w: number, d: number, edge: string, draw: (x: CanvasRenderingContext2D, W: number, H: number) => void, t = 0.028): THREE.Group {
  const W = w * PX, H = d * PX;
  const tex = canvasTex(W, H, (x) => draw(x, W, H));
  const top = at(new THREE.Mesh(new THREE.PlaneGeometry(w - 0.04, d - 0.04), mat('#ffffff', { map: tex, rough: 0.85 })), 0, t + 0.001, 0, -Math.PI / 2);
  top.receiveShadow = true;
  const g = group(at(box(w - 0.02, t, d - 0.02, edge, 0.012, { rough: 0.9 }), 0, t / 2, 0), top);
  g.traverse((o) => (o.castShadow = false));
  return g;
}

/** Rubber speckle: `n` flecks a square metre, a shade either side of the base, and a few lighter ones. */
function speckle(x: CanvasRenderingContext2D, W: number, H: number, c: string, seed: number, n = 700, accent?: string) {
  const rnd = seeded(seed);
  const tones = [shade(c, 0.05), shade(c, -0.05), shade(c, 0.2)];
  for (let i = 0, k = Math.round((n * W * H) / (PX * PX)); i < k; i++) {
    const r = rnd();
    x.fillStyle = r < 0.45 ? tones[0] : r < 0.92 ? tones[1] : r < 0.99 || !accent ? tones[2] : accent;
    x.fillRect(rnd() * W, rnd() * H, 1.6, 1.6);
  }
}

/** Heavy rubber tiles half a metre square, flecked like the gym floor. */
function rubberTiles(c: string): THREE.Group {
  return floorPiece(3, 3, shade(c, -0.08), (x, W, H) => {
    x.fillStyle = c;
    x.fillRect(0, 0, W, H);
    speckle(x, W, H, c, 41, 700, '#c3f73a');
    x.fillStyle = shade(c, -0.1);
    for (let i = 1; i < 6; i++) {
      x.fillRect((i * PX) / 2 - 1, 0, 2, H);
      x.fillRect(0, (i * PX) / 2 - 1, W, 2);
    }
  });
}

/** An Olympic lifting platform: boards down the middle where you stand, rubber either side where the
 *  plates land, and a steel edge round it all. The colour is the wood. */
function liftingPlatform(c: string): THREE.Group {
  return floorPiece(3, 3, '#5d636c', (x, W, H) => {
    x.fillStyle = '#2b2e33';
    x.fillRect(0, 0, W, H);
    speckle(x, W, H, '#2b2e33', 43);
    const rnd = seeded(44);
    const x0 = W * 0.3, x1 = W * 0.7, planks = 5, pw = (x1 - x0) / planks;
    for (let i = 0; i < planks; i++) {
      x.fillStyle = shade(c, (rnd() - 0.5) * 0.07);
      x.fillRect(x0 + i * pw, 0, pw, H);
      x.fillStyle = 'rgba(90,50,20,0.16)';
      for (let k = 0; k < 5; k++) x.fillRect(x0 + i * pw + 4 + rnd() * (pw - 8), 0, 1.2, H);
      x.fillStyle = 'rgba(60,30,10,0.45)';
      x.fillRect(x0 + i * pw, 0, 1.5, H);
    }
    x.fillStyle = 'rgba(0,0,0,0.35)';
    x.fillRect(x0 - 2, 0, 3, H);
    x.fillRect(x1 - 1, 0, 3, H);
    x.strokeStyle = '#9aa1aa';
    x.lineWidth = 7;
    x.strokeRect(3.5, 3.5, W - 7, H - 7);
  });
}

/** Sled turf, mown a metre at a time, with white lines down the sides and across every metre, numbered
 *  from the front. */
function turfLane(c: string): THREE.Group {
  return floorPiece(2, 5, shade(c, -0.12), (x, W, H) => {
    const rnd = seeded(47);
    for (let i = 0; i < H / PX; i++) {
      x.fillStyle = i % 2 ? shade(c, 0.04) : c;
      x.fillRect(0, i * PX, W, PX);
    }
    for (let i = 0; i < (W * H) / 30; i++) {
      x.fillStyle = rnd() < 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(0,30,0,0.12)';
      x.fillRect(rnd() * W, rnd() * H, 1.2, 3);
    }
    x.fillStyle = 'rgba(255,255,255,0.9)';
    x.fillRect(12, 0, 5, H);
    x.fillRect(W - 17, 0, 5, H);
    x.font = `900 24px ${BLOCK}`;
    x.textAlign = 'left';
    x.textBaseline = 'bottom';
    for (let m = 1; m < H / PX; m++) {
      const y = H - m * PX;
      x.fillRect(12, y - 2, W - 24, 4);
      x.fillText(String(m), 26, y - 6);
    }
  });
}

/** A bend of running track: four lanes round the front right corner, which holds a little infield. Turned
 *  to suit, it fills a corner of the room. */
function trackCorner(c: string): THREE.Group {
  return floorPiece(3, 3, shade(c, -0.15), (x, W, H) => {
    x.fillStyle = c;
    x.fillRect(0, 0, W, H);
    speckle(x, W, H, c, 53, 500);
    const r0 = 1.15 * PX, lane = 0.42 * PX, lanes = 4;
    x.fillStyle = '#4f9f49';
    x.beginPath();
    x.moveTo(W, H);
    x.arc(W, H, r0 - 4, Math.PI, 1.5 * Math.PI);
    x.closePath();
    x.fill();
    x.strokeStyle = 'rgba(255,255,255,0.92)';
    x.lineWidth = 4;
    for (let i = 0; i <= lanes; i++) {
      x.beginPath();
      x.arc(W, H, r0 + i * lane, Math.PI, 1.5 * Math.PI);
      x.stroke();
    }
    // Lane numbers where the lanes leave the piece, at the front and the right.
    x.fillStyle = 'rgba(255,255,255,0.92)';
    x.font = `900 26px ${BLOCK}`;
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    for (let i = 0; i < lanes; i++) {
      const r = r0 + (i + 0.5) * lane;
      x.fillText(String(i + 1), W - r, H - 22);
      x.save();
      x.translate(W - 22, H - r);
      x.rotate(-Math.PI / 2);
      x.fillText(String(i + 1), 0, 0);
      x.restore();
    }
  });
}

/** A big rug with a border, a fringe at each end and rows of diamonds. */
function bigRug(c: string): THREE.Group {
  return floorPiece(4, 3, shade(c, -0.12), (x, W, H) => {
    x.fillStyle = shade(c, -0.12);
    x.fillRect(0, 0, W, H);
    x.fillStyle = c;
    x.fillRect(28, 22, W - 56, H - 44);
    x.strokeStyle = shade(c, 0.28);
    x.lineWidth = 5;
    x.strokeRect(40, 34, W - 80, H - 68);
    x.fillStyle = shade(c, 0.14);
    for (let i = 0; i < 7; i++) for (let j = 0; j < 4; j++) {
      const cx = 92 + i * ((W - 184) / 6), cy = 90 + j * ((H - 180) / 3), s = 20;
      x.beginPath();
      x.moveTo(cx, cy - s);
      x.lineTo(cx + s, cy);
      x.lineTo(cx, cy + s);
      x.lineTo(cx - s, cy);
      x.closePath();
      x.fill();
    }
    // The fringe at the two short ends.
    x.fillStyle = shade(c, 0.32);
    for (let y = 26; y < H - 26; y += 7) {
      x.fillRect(0, y, 22, 2.5);
      x.fillRect(W - 22, y, 22, 2.5);
    }
  }, 0.02);
}

/** A zone's word painted on the floor in block capitals, a little worn where feet and plates have been.
 *  It sits just above any floor piece, under whatever stands on it. The colour is the paint. */
function paintedWord(word: string, c: string): THREE.Group {
  const W = 768, H = 256;
  const tex = canvasTex(W, H, (x) => {
    x.fillStyle = '#ffffff';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.font = `900 180px ${BLOCK}`;
    const size = Math.min(180, (180 * W * 0.84) / x.measureText(word).width);
    x.font = `900 ${size}px ${BLOCK}`;
    x.fillText(word, W / 2, H / 2 + 6);
    x.fillRect(W * 0.08, 14, W * 0.84, 10);
    x.fillRect(W * 0.08, H - 24, W * 0.84, 10);
    // Scuffs, where the paint has worn through.
    const rnd = seeded(word.charCodeAt(0) * 7 + word.length);
    x.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 1400; i++) {
      x.globalAlpha = 0.25 + rnd() * 0.75;
      x.fillRect(rnd() * W, rnd() * H, 1 + rnd() * 4, 1 + rnd() * 2);
    }
  });
  const m = new THREE.MeshStandardMaterial({ map: tex, color: c, transparent: true, depthWrite: false, roughness: 0.6 });
  const paint = at(new THREE.Mesh(new THREE.PlaneGeometry(2.9, 0.97), m), 0, 0.034, 0, -Math.PI / 2);
  paint.receiveShadow = true;
  return group(paint);
}

function beanbag(c: string): THREE.Group {
  const lump = at(ball(0.42, c, { rough: 0.9 }, 28), 0, 0.27, 0.05);
  lump.scale.set(1, 0.62, 1);
  const back = at(ball(0.32, shade(c, -0.04), { rough: 0.9 }, 24), 0, 0.46, -0.16);
  back.scale.set(1.05, 0.9, 0.75);
  return group(lump, back, seat(0, 0.42, 0.16, { k: 0.85, rx: -0.4, act: 'nap' }));
}

function woodBench(c: string): THREE.Group {
  const g = new THREE.Group();
  for (const z of [-0.13, 0, 0.13]) g.add(at(box(1.8, 0.05, 0.11, c, 0.02), 0, 0.45, z));
  for (const x of [-0.75, 0.75]) g.add(at(box(0.08, 0.43, 0.36, shade(c, -0.12), 0.02), x, 0.215, 0));
  g.add(seat(0, 0.475, 0, { free: true, act: 'sit' }));
  return g;
}

function floorLamp(c: string, on = true, time: DayTime = 'day'): THREE.Group {
  const g = group(
    at(cyl(0.16, 0.19, 0.05, FRAME), 0, 0.025, 0),
    at(cyl(0.018, 0.018, 1.3, CHROME, SHINY, 10), 0, 0.7, 0),
    at(cyl(0.16, 0.24, 0.32, on ? c : unlit(c), on ? { glow: c, gi: time === 'day' ? 0.55 : 0.9, rough: 0.9 } : { rough: 0.9 }, 28), 0, 1.45, 0),
    at(ball(0.06, on ? '#fff6d8' : '#8a8780', on ? { glow: '#ffe9a8', gi: 1.2 } : {}), 0, 1.34, 0),
  );
  if (on) {
    const k = GLOW_BY_TIME[time];
    g.add(at(glow(2.1, '#ffd79a', k, 'flat'), 0, 0.03, 0, -Math.PI / 2)); // a pool of light on the floor
    if (time !== 'day') g.add(at(glow(1.3, c, k * 0.9, 'camera'), 0, 1.45, 0));
  }
  return g;
}

function waterCooler(c: string): THREE.Group {
  const bottle = at(cyl(0.15, 0.15, 0.4, c, { opacity: 0.55, rough: 0.15 }), 0, 1.12, 0);
  bottle.castShadow = false;
  return group(
    at(box(0.42, 0.9, 0.42, WHITE, 0.05), 0, 0.45, 0),
    at(box(0.3, 0.2, 0.02, '#dcd6cc', 0.01), 0, 0.68, 0.21),
    at(box(0.05, 0.05, 0.07, '#5aa9ff', 0.01), -0.07, 0.72, 0.25),
    at(box(0.05, 0.05, 0.07, '#ff6b6b', 0.01), 0.07, 0.72, 0.25),
    at(box(0.26, 0.03, 0.1, '#cfc8bd', 0.01), 0, 0.56, 0.25),
    at(cyl(0.06, 0.06, 0.08, c, { opacity: 0.6 }), 0, 0.93, 0),
    bottle,
  );
}

function fridge(c: string): THREE.Group {
  const inside = '#dfe9ee';
  const g = group(
    at(box(0.62, 0.92, 0.05, c, 0.02), 0, 0.46, -0.255),
    at(box(0.62, 0.1, 0.52, c, 0.03), 0, 0.05, -0.01),
    at(box(0.62, 0.08, 0.52, c, 0.03), 0, 0.88, -0.01),
    at(box(0.52, 0.76, 0.02, inside, 0.005, { glow: '#e9f6ff', gi: 0.35 }), 0, 0.47, -0.225),
  );
  for (const s of [-1, 1]) g.add(at(box(0.05, 0.9, 0.52, c, 0.02), s * 0.285, 0.46, -0.01));
  const drinks = ['#ff9fb2', '#c3f73a', '#ffd166', '#7cc6ff', '#b99cff', '#ff8f7a'];
  for (let row = 0; row < 3; row++) {
    const y = 0.1 + row * 0.25;
    if (row) g.add(at(box(0.53, 0.015, 0.42, '#e9f6ff', 0.005, { opacity: 0.6 }), 0, y - 0.004, -0.03));
    for (let i = 0; i < 4; i++) for (const z of [-0.1, 0.06]) g.add(at(cyl(0.042, 0.042, 0.17, drinks[(i + row * 2) % drinks.length], { rough: 0.35 }, 14), -0.18 + i * 0.12, y + 0.088, z));
  }
  // The door, hinged on the left: a frame round the glass, and a handle.
  const door = [
    at(box(0.5, 0.74, 0.012, '#bfe8ff', 0.004, { opacity: 0.22, rough: 0.05 }), 0, 0.47, 0.275),
    at(box(0.62, 0.08, 0.04, c, 0.015), 0, 0.88, 0.275),
    at(box(0.62, 0.1, 0.04, c, 0.015), 0, 0.05, 0.275),
    at(box(0.03, 0.4, 0.04, CHROME, 0.012, SHINY), 0.27, 0.5, 0.31),
  ];
  for (const s of [-1, 1]) door.push(at(box(0.07, 0.9, 0.04, c, 0.015), s * 0.275, 0.46, 0.275));
  g.add(moving([-0.31, 0, 0.255], [{ ry: -1.7 }], ...door));
  return g;
}

function gymBall(c: string): THREE.Group {
  return group(moving([0, 0, 0], [{ sy: -0.2 }],
    seat(0, 0.6, 0, { k: 0.8, free: true, act: 'bounce' }),
    at(ball(0.33, c, { rough: 0.35 }, 32), 0, 0.33, 0), at(ring(0.33, 0.008, '#ffffff', Math.PI * 2, { rough: 0.4 }), 0, 0.33, 0, Math.PI / 2),
  ));
}

function speaker(c: string): THREE.Group {
  const dark = c === '#3a3d44' ? '#1e2025' : '#3a3d44';
  const thump = at(group(discZ(0.14, 0.03, dark), at(discZ(0.05, 0.04, CHROME, SHINY), 0, 0, 0.01)), 0, 0.3, 0.21);
  thump.userData.thump = true; // the scene pushes the cone in and out with the beat
  return group(
    at(box(0.46, 0.86, 0.42, c, 0.05), 0, 0.43, 0),
    thump,
    at(discZ(0.065, 0.03, dark), 0, 0.64, 0.21),
    at(ball(0.018, '#c3f73a', { glow: '#c3f73a', gi: 1.5 }), 0.15, 0.78, 0.21),
  );
}

function punchingBag(c: string): THREE.Group {
  return group(
    at(cyl(0.28, 0.32, 0.08, FRAME), 0, 0.04, -0.12),
    at(box(0.07, 2.0, 0.07, FRAME), 0, 1.04, -0.32),
    at(box(0.07, 0.07, 0.46, FRAME), 0, 2.02, -0.12),
    swinging([0, 2.0, 0.06], { rx: 0.2, rz: 0.12, fade: 0.1 },
      at(cyl(0.008, 0.008, 0.3, CHROME, SHINY, 6), 0, 1.86, 0.06),
      at(pill(0.19, 0.6, c, { rough: 0.5 }), 0, 1.25, 0.06),
      at(ring(0.19, 0.015, shade(c, -0.15)), 0, 1.5, 0.06, Math.PI / 2),
      at(ring(0.19, 0.015, shade(c, -0.15)), 0, 1.0, 0.06, Math.PI / 2),
    ),
  );
}

/** Three soft plyo boxes, stacked big to small. */
function plyoBoxes(c: string): THREE.Group {
  return group(
    at(box(0.82, 0.34, 0.62, c, 0.07, { rough: 0.85 }), 0, 0.17, 0),
    at(box(0.7, 0.26, 0.54, shade(c, 0.1), 0.06, { rough: 0.85 }), 0.03, 0.47, -0.02, 0, 0.12),
    at(box(0.56, 0.2, 0.44, WHITE, 0.05, { rough: 0.85 }), -0.02, 0.7, 0, 0, -0.1),
    seat(-0.02, 0.8, 0, { k: 0.85, free: true, act: 'jump' }),
  );
}

/** A pair of tall lockers. */
function lockers(c: string): THREE.Group {
  const g = new THREE.Group();
  for (const s of [-1, 1]) {
    const x = s * 0.225;
    g.add(at(box(0.43, 1.86, 0.5, c, 0.03, { rough: 0.45, metal: 0.3 }), x, 0.93, -0.12));
    g.add(at(box(0.37, 1.7, 0.02, shade(c, 0.06), 0.01, { rough: 0.45, metal: 0.3 }), x, 0.95, 0.135));
    for (let i = 0; i < 4; i++) g.add(at(box(0.24, 0.02, 0.012, shade(c, -0.25), 0.004), x, 1.62 - i * 0.05, 0.148));
    g.add(at(box(0.03, 0.14, 0.03, CHROME, 0.01, SHINY), x + s * 0.13, 1.0, 0.155));
    g.add(at(box(0.08, 0.05, 0.008, WHITE, 0.004), x, 1.36, 0.148));
  }
  g.add(at(box(0.92, 0.06, 0.52, shade(c, -0.15), 0.02), 0, 0.03, -0.12));
  return g;
}

/** Battle ropes: an anchor at the back and two thick ropes lying in waves along the floor. */
function battleRopes(c: string): THREE.Group {
  const g = group(
    at(box(0.36, 0.1, 0.3, IRON, 0.03, IRONY), 0, 0.05, -0.8),
    at(ring(0.07, 0.02, CHROME, Math.PI * 2, SHINY), 0, 0.17, -0.8),
  );
  g.add(seat(0, 0, 1.12, { k: 0.9, ry: Math.PI, out: true, act: 'push' }));
  for (const s of [-1, 1]) {
    const pts: [number, number, number][] = [[0, 0.17, -0.8], [s * 0.08, 0.06, -0.62]];
    for (let i = 1; i <= 8; i++) pts.push([s * (0.22 + Math.sin(i * 1.3) * 0.08), 0.045, -0.6 + i * 0.17]);
    const end = pts[pts.length - 1];
    // Slammed in turn: one goes up as the other comes down.
    const [up, flat] = [{ rx: -0.24 }, { rx: 0 }];
    g.add(moving([0, 0.12, -0.8], s > 0 ? [up, flat] : [flat, up],
      tube(pts, 0.04, c, { rough: 0.95 }), at(cyl(0.048, 0.048, 0.2, GRIP), end[0], end[1], end[2] + 0.06, Math.PI / 2), grip(s > 0 ? -1 : 1, end[0], end[1], end[2] + 0.1)));
  }
  return g;
}

// ---------- Gym extras ----------

/** A spin bike: a heavy flywheel up front, the saddle and bars up high. The colour is the frame. */
function spinBike(c: string): THREE.Group {
  return group(
    seat(0, 0.92, -0.2, { k: 0.66, act: 'pedal' }), grip(1, 0.19, 1.02, 0.29), grip(-1, -0.19, 1.02, 0.29),
    at(box(0.5, 0.05, 0.08, FRAME), 0, 0.025, -0.34),
    at(box(0.5, 0.05, 0.08, FRAME), 0, 0.025, 0.34),
    tube([[0, 0.05, -0.34], [0, 0.3, -0.22], [0, 0.44, 0], [0, 0.34, 0.24], [0, 0.05, 0.34]], 0.035, c, IRONY),
    at(box(0.05, 0.5, 0.05, c, 0.015, IRONY), 0, 0.64, -0.17, -0.2),
    at(box(0.17, 0.06, 0.28, GRIP, 0.03), 0, 0.9, -0.23),
    at(box(0.05, 0.62, 0.05, c, 0.015, IRONY), 0, 0.7, 0.2, 0.22),
    at(rodX(0.024, 0.46, GRIP), 0, 1.0, 0.29),
    at(box(0.14, 0.09, 0.03, '#1e2025', 0.01), 0, 1.04, 0.25, 0.6),
    spinning([0, 0.3, 0.22], 1.6,
      at(rodX(0.2, 0.05, CHROME, SHINY, 28), 0, 0.3, 0.22),
      at(rodX(0.21, 0.02, c, IRONY, 28), 0.04, 0.3, 0.22),
      at(rodX(0.03, 0.03, WHITE, undefined, 14), 0.05, 0.42, 0.22), // a dot on the wheel, so you see it turn
    ),
    spinning([0, 0.42, 0], 1.1,
      at(rodX(0.05, 0.16, '#2a2c31'), 0, 0.42, 0),
      at(box(0.022, 0.15, 0.03, CHROME, 0.008, SHINY), 0.086, 0.47, 0.025, 0.46),
      at(box(0.022, 0.15, 0.03, CHROME, 0.008, SHINY), -0.086, 0.37, -0.025, 0.46),
      at(box(0.1, 0.025, 0.07, GRIP, 0.008), 0.135, 0.525, 0.05),
      at(box(0.1, 0.025, 0.07, GRIP, 0.008), -0.135, 0.315, -0.05),
    ),
  );
}

/** A treadmill: the belt runs back from the motor, under the handrails and a console tilted to the runner. */
function treadmill(c: string): THREE.Group {
  const g = group(
    at(box(0.8, 0.14, 1.66, '#2a2c31', 0.04), 0, 0.09, -0.12),
    at(box(0.6, 0.02, 1.5, '#17181b', 0.008, { rough: 0.95 }), 0, 0.165, -0.14),
    at(box(0.86, 0.18, 0.3, c, 0.06, { rough: 0.4 }), 0, 0.11, 0.72),
    at(box(0.66, 0.3, 0.08, '#1e2025', 0.03), 0, 1.3, 0.78, 0.5),
    at(box(0.32, 0.13, 0.01, '#7cc6ff', 0.004, { glow: '#7cc6ff', gi: 0.7 }), 0, 1.32, 0.735, 0.5),
    at(box(0.72, 0.05, 0.05, c, 0.015, { rough: 0.4 }), 0, 1.12, 0.74),
    seat(0, 0.18, -0.22, { k: 0.82, act: 'run' }),
    running([0, 0, -0.36], ...[-0.44, -0.08, 0.28, 0.64].map((z) => at(box(0.5, 0.004, 0.03, '#33363d', 0.001, { rough: 0.95 }), 0, 0.176, z))),
  );
  for (const s of [-1, 1]) {
    g.add(at(box(0.05, 0.03, 1.5, c, 0.01, { rough: 0.4 }), s * 0.355, 0.175, -0.14));
    g.add(at(box(0.06, 1.16, 0.06, FRAME, 0.02, IRONY), s * 0.37, 0.7, 0.76, -0.1));
    g.add(at(box(0.05, 0.05, 0.46, GRIP, 0.02), s * 0.37, 1.08, 0.5));
  }
  return g;
}

/** A rowing machine: the flywheel's housing up front, the seat on a long rail, and the handle waiting. */
function rower(c: string): THREE.Group {
  return group(
    at(box(0.12, 0.05, 1.66, CHROME, 0.015, SHINY), 0, 0.3, -0.1),
    at(box(0.42, 0.05, 0.08, FRAME), 0, 0.025, -0.92),
    at(box(0.06, 0.26, 0.06, FRAME), 0, 0.15, -0.9),
    at(box(0.5, 0.05, 0.1, FRAME), 0, 0.025, 0.74),
    at(rodX(0.26, 0.17, c, { rough: 0.35, metal: 0.3 }, 32), 0, 0.33, 0.72),
    at(rodX(0.12, 0.18, '#2a2c31', undefined, 24), 0, 0.33, 0.72),
    moving([0, 0, 0], [{ z: 0.42 }], at(box(0.25, 0.08, 0.3, GRIP, 0.035), 0, 0.363, -0.5), seat(0, 0.4, -0.5, { k: 0.66 })),
    at(box(0.12, 0.03, 0.26, '#2a2c31', 0.01), -0.1, 0.36, 0.36, -0.8),
    at(box(0.12, 0.03, 0.26, '#2a2c31', 0.01), 0.1, 0.36, 0.36, -0.8),
    moving([0, 0, 0.6], [{ sz: 0.2 }], at(cyl(0.006, 0.006, 0.6, '#2a2c31', undefined, 6), 0, 0.47, 0.32, Math.PI / 2)),
    moving([0, 0, 0], [{ z: 0.36 }], at(rodX(0.02, 0.42, GRIP), 0, 0.47, 0.02), grip(1, 0.15, 0.47, 0.02), grip(-1, -0.15, 0.47, 0.02)),
    at(box(0.03, 0.42, 0.03, FRAME), 0, 0.6, 0.64, -0.45),
    at(box(0.17, 0.12, 0.03, '#1e2025', 0.01), 0, 0.8, 0.545, 0.45),
  );
}

/** A little cart with a tub of protein and two shakers on it, and a spare tub below. No labels: no brands
 *  anywhere in the room. The colour is the tubs. */
function shakeStation(c: string): THREE.Group {
  const g = group(
    at(box(0.6, 0.04, 0.42, WOOD, 0.015), 0, 0.7, 0),
    at(box(0.56, 0.03, 0.38, shade(WOOD, -0.08), 0.01), 0, 0.22, 0),
    at(cyl(0.12, 0.12, 0.26, c, { rough: 0.45 }), -0.13, 0.85, -0.02),
    at(cyl(0.122, 0.122, 0.09, WHITE, { rough: 0.6 }), -0.13, 0.84, -0.02),
    at(cyl(0.125, 0.125, 0.05, shade(c, -0.08), { rough: 0.45 }), -0.13, 1.0, -0.02),
    at(cyl(0.1, 0.1, 0.22, c, { rough: 0.45 }), 0.12, 0.35, 0),
    at(cyl(0.102, 0.102, 0.07, WHITE, { rough: 0.6 }), 0.12, 0.34, 0),
  );
  g.add(lent(at(shaker('#c3f73a'), 0.1, 0.72, 0.07)), at(shaker('#ff6fb5'), 0.2, 0.72, -0.08));
  for (const [x, z] of [[-0.26, -0.17], [0.26, -0.17], [-0.26, 0.17], [0.26, 0.17]]) g.add(at(box(0.04, 0.7, 0.04, FRAME, 0.012), x, 0.35, z));
  return g;
}

// ---------- An Argentine corner ----------

/** A low wooden stool with a mate, its bombilla in, and a thermos of hot water for the next round. The
 *  colour is the thermos. Toy-sized up, so it reads from across the room. */
function mateSet(c: string): THREE.Group {
  const g = group(at(cyl(0.25, 0.25, 0.05, WOOD, undefined, 28), 0, 0.46, 0));
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.4;
    g.add(at(cyl(0.025, 0.03, 0.46, '#8a5a3b', undefined, 10), Math.sin(a) * 0.16, 0.23, Math.cos(a) * 0.16));
  }
  g.add(lent(at(group(at(mateCup(), 0, 0, 0, 0, -Math.PI / 2)), 0.08, 0.475, 0.06)), lent(at(thermos(c), -0.1, 0.485, -0.06)));
  return g;
}

/** Argentina's flag: sky blue, white and sky blue, with the Sun of May in the middle. */
function argentineFlag(c: string): THREE.Group {
  const w = 1.5, h = 0.96;
  const g = picture(w, h, null, (x, W, H) => {
    x.fillStyle = c;
    x.fillRect(0, 0, W, H);
    x.fillStyle = '#ffffff';
    x.fillRect(0, H / 3, W, H / 3);
    const cx = W / 2, cy = H / 2, r = H * 0.075;
    x.fillStyle = '#f6b40e';
    for (let i = 0; i < 32; i++) {
      const a = (i / 32) * Math.PI * 2;
      const long = i % 2 === 0 ? r * 2.1 : r * 1.75;
      x.beginPath();
      x.moveTo(cx + Math.cos(a - 0.09) * r * 0.9, cy + Math.sin(a - 0.09) * r * 0.9);
      x.lineTo(cx + Math.cos(a) * long, cy + Math.sin(a) * long);
      x.lineTo(cx + Math.cos(a + 0.09) * r * 0.9, cy + Math.sin(a + 0.09) * r * 0.9);
      x.fill();
    }
    x.beginPath();
    x.arc(cx, cy, r, 0, Math.PI * 2);
    x.fill();
    x.fillStyle = '#85340a';
    for (const s of [-1, 1]) {
      x.beginPath();
      x.arc(cx + s * r * 0.36, cy - r * 0.15, r * 0.11, 0, Math.PI * 2);
      x.fill();
    }
    x.strokeStyle = '#85340a';
    x.lineWidth = 1.4;
    x.beginPath();
    x.arc(cx, cy + r * 0.1, r * 0.4, 0.2 * Math.PI, 0.8 * Math.PI);
    x.stroke();
  });
  // It hangs from a wooden rod on two hooks.
  g.add(at(rodX(0.018, w + 0.16, WOOD), 0, h / 2 + 0.01, 0.03));
  for (const s of [-1, 1]) g.add(at(ball(0.026, WOOD), s * (w / 2 + 0.09), h / 2 + 0.01, 0.03));
  return g;
}

/** A football scarf stretched along the wall on two pegs: stripes at the ends, VAMOS BRO in the middle and a
 *  fringe each end. Plain colours, so it backs whoever you back. */
function footballScarf(c: string): THREE.Group {
  const w = 1.7, h = 0.22;
  const W = 512, H = Math.round((W * h) / w);
  const tex = canvasTex(W, H, (x) => {
    const F = 18; // fringe
    x.fillStyle = c;
    x.fillRect(F, 0, W - 2 * F, H);
    x.fillStyle = '#ffffff';
    for (const s of [0, 1]) for (let i = 0; i < 3; i++) x.fillRect(s ? W - F - 18 - i * 26 - 10 : F + 18 + i * 26, 0, 10, H);
    x.font = `900 ${Math.round(H * 0.6)}px ${BLOCK}`;
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillText('VAMOS BRO', W / 2, H / 2 + 2, W - 2 * F - 190);
    x.fillStyle = c;
    for (let y = 2; y < H - 2; y += 6) {
      x.fillRect(0, y, F, 2.5);
      x.fillRect(W - F, y, F, 2.5);
    }
  });
  const cloth = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, transparent: true, alphaTest: 0.3, roughness: 0.95 }));
  cloth.receiveShadow = true;
  const g = group(at(cloth, 0, 0, 0.02));
  for (const s of [-1, 1]) g.add(at(discZ(0.022, 0.05, WOOD), s * 0.62, h / 2 - 0.02, 0.03));
  return g;
}

// ---------- A pink corner ----------

/** A heart about 0.8 × `w` across and 0.74 × `w` tall, round its middle, its point down (-y). */
function heartShape(w: number): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(0, -0.37 * w);
  s.bezierCurveTo(-0.62 * w, 0.1 * w, -0.42 * w, 0.6 * w, 0, 0.25 * w);
  s.bezierCurveTo(0.42 * w, 0.6 * w, 0.62 * w, 0.1 * w, 0, -0.37 * w);
  return s;
}

/** A little café table with three bubble teas, milk tea, taro and strawberry, the pearls at the bottom, a
 *  domed lid and a fat straw. Toy-sized up, so they read from across the room. The colour is the table. */
function bubbleTea(c: string): THREE.Group {
  const g = group(
    at(cyl(0.17, 0.21, 0.04, CHROME, SHINY, 28), 0, 0.02, 0),
    at(cyl(0.025, 0.025, 0.6, CHROME, SHINY, 12), 0, 0.32, 0),
    at(cyl(0.32, 0.32, 0.05, c, { rough: 0.5 }, 36), 0, 0.64, 0),
  );
  const teas: [number, number, string, string][] = [[-0.13, 0.07, '#d9b48f', '#ff8fb1'], [0.13, 0.06, '#c3a2e8', '#7cc6ff'], [0.01, -0.13, '#ffb7c9', '#c3f73a']];
  teas.forEach(([x, z, tea, straw], i) => {
    const cup = at(bobaCup(tea, straw), x, 0.665, z);
    g.add(i ? cup : lent(cup));
  });
  return g;
}

/** A Pilates reformer: a light wooden frame on low legs, the padded carriage on its rails with a headrest and
 *  shoulder rests, springs to the foot end, a foot bar and a standing platform, and straps on pulleys at the
 *  head. The colour is the padding. */
function reformer(c: string): THREE.Group {
  const wood = '#dcb489', pad = { rough: 0.8 };
  const g = group(
    at(box(0.07, 0.12, 1.84, wood, 0.02), -0.3, 0.24, 0),
    at(box(0.07, 0.12, 1.84, wood, 0.02), 0.3, 0.24, 0),
    at(box(0.67, 0.12, 0.08, wood, 0.02), 0, 0.24, -0.88),
    at(box(0.67, 0.12, 0.08, wood, 0.02), 0, 0.24, 0.88),
    at(box(0.03, 0.02, 1.7, CHROME, 0.008, SHINY), -0.2, 0.31, 0),
    at(box(0.03, 0.02, 1.7, CHROME, 0.008, SHINY), 0.2, 0.31, 0),
    // The carriage, head end at the back. It slides with Bro on it, pushing off the foot bar.
    moving([0, 0, 0], [{ z: 0.34 }],
      at(box(0.52, 0.07, 0.74, c, 0.03, pad), 0, 0.36, -0.3),
      at(box(0.48, 0.05, 0.2, shade(c, -0.05), 0.02, pad), 0, 0.42, -0.6, 0.3),
      at(box(0.09, 0.15, 0.09, c, 0.035, pad), -0.17, 0.47, -0.1),
      at(box(0.09, 0.15, 0.09, c, 0.035, pad), 0.17, 0.47, -0.1),
      seat(0, 0.75, 0.1, { k: 0.68, rx: -Math.PI / 2 }),
    ),
    grip(1, 0.26, 0.72, 0.56), grip(-1, -0.26, 0.72, 0.56),
    at(rodX(0.018, 0.5, CHROME, SHINY), 0, 0.33, 0.6),
    at(box(0.6, 0.28, 0.05, c, 0.02, pad), 0, 0.42, 0.85),
    at(rodX(0.03, 0.62, c, pad), 0, 0.7, 0.58),
  );
  for (const x of [-0.3, 0.3]) for (const z of [-0.85, 0.85]) g.add(at(box(0.08, 0.18, 0.08, shade(wood, -0.12), 0.015), x, 0.09, z));
  for (const x of [-0.12, -0.04, 0.04, 0.12]) g.add(at(cyl(0.011, 0.011, 0.52, CHROME, SHINY, 8), x, 0.33, 0.33, Math.PI / 2));
  for (const s of [-1, 1]) {
    g.add(at(box(0.04, 0.42, 0.04, CHROME, 0.012, SHINY), s * 0.28, 0.5, 0.64, -0.35));
    // A post at the head with its pulley, and the strap running down to a loop on the carriage.
    g.add(at(box(0.05, 0.46, 0.05, wood, 0.015), s * 0.3, 0.52, -0.88));
    g.add(at(discZ(0.035, 0.02, GRIP), s * 0.3, 0.72, -0.85));
    g.add(tube([[s * 0.3, 0.72, -0.84], [s * 0.24, 0.55, -0.7], [s * 0.16, 0.42, -0.42]], 0.008, GRIP));
    g.add(at(ring(0.045, 0.01, GRIP), s * 0.15, 0.41, -0.38, Math.PI / 2));
  }
  return g;
}

/** A yoga mat rolled out, its far end still curled, with two cork blocks and a strap. The colour is the mat. */
function yogaMat(c: string): THREE.Group {
  const cork = '#c9a27a';
  const g = group(
    at(box(0.64, 0.012, 1.62, c, 0.004, { rough: 0.9 }), 0, 0.006, 0.08),
    at(rodX(0.07, 0.64, c, { rough: 0.9 }, 24), 0, 0.07, -0.78),
    at(rodX(0.035, 0.645, shade(c, -0.12), { rough: 0.9 }, 16), 0, 0.07, -0.78),
    at(box(0.24, 0.12, 0.15, cork, 0.02, { rough: 0.95 }), -0.15, 0.06, 0.62, 0, 0.3),
    at(box(0.12, 0.24, 0.15, cork, 0.02, { rough: 0.95 }), 0.2, 0.12, 0.56, 0, -0.2),
    at(box(0.04, 0.006, 0.6, '#3a3d44', 0.002), 0.05, 0.016, 0.05, 0, 0.5),
    at(box(0.05, 0.012, 0.04, CHROME, 0.004, SHINY), -0.1, 0.02, 0.32, 0, 0.5),
    seat(0, 0.012, -0.05, { k: 0.95, free: true, act: 'stretch' }),
  );
  return g;
}

/** A little A-frame stand with three pairs of hex dumbbells in pink, lilac and mint. The colour is the stand. */
function pastelDumbbells(c: string): THREE.Group {
  const g = new THREE.Group();
  for (const x of [-0.35, 0.35]) {
    g.add(at(box(0.05, 0.66, 0.08, c, 0.015), x, 0.32, -0.08, 0.22));
    g.add(at(box(0.05, 0.42, 0.08, c, 0.015), x, 0.2, 0.17, -0.3));
    g.add(at(box(0.06, 0.04, 0.56, shade(c, -0.08), 0.015), x, 0.02, 0.04));
  }
  g.add(at(box(0.74, 0.03, 0.3, c, 0.01), 0, 0.3, 0.1, 0.15));
  g.add(at(box(0.74, 0.03, 0.3, c, 0.01), 0, 0.56, -0.12, 0.15));
  const PASTELS: [string, number, number, number][] = [['#ffb8c8', 0.045, 0.34, 0.1], ['#c9b8f0', 0.05, 0.34, 0.1], ['#a8e6cf', 0.055, 0.6, -0.12]];
  PASTELS.forEach(([col, r, y, z], i) => {
    const xs = i === 0 ? [-0.27, -0.13] : i === 1 ? [0.13, 0.27] : [-0.07, 0.07];
    for (const x of xs) {
      const one = at(dumbbell(r, col), x, y + r * 0.6, z, 0, Math.PI / 2);
      g.add(i === 2 ? lent(one) : one);
    }
  });
  return g;
}

/** A tall arched mirror on its stand, ringed with bulbs that switch, for the progress pics. The colour is
 *  the frame. */
function selfieMirror(c: string, on = true, time: DayTime = 'day'): THREE.Group {
  const arch = (w: number, h: number) => {
    const s = new THREE.Shape();
    s.moveTo(-w / 2, 0);
    s.lineTo(w / 2, 0);
    s.lineTo(w / 2, h - w / 2);
    s.absarc(0, h - w / 2, w / 2, 0, Math.PI, false);
    s.lineTo(-w / 2, 0);
    return s;
  };
  const W = 0.64, H = 1.62, R = W / 2 - 0.035;
  const face = group(
    extrude(arch(W, H), 0.05, c, { rough: 0.45 }, 0.01),
    at(extrude(arch(W - 0.11, H - 0.11), 0.012, '#e3edf3', { rough: 0.04, metal: 1 }, 0.002), 0, 0.055, 0.064),
  );
  const bulbs: [number, number][] = [];
  for (let i = 0; i < 6; i++) bulbs.push([-R, 0.1 + i * 0.2], [R, 0.1 + i * 0.2]);
  for (let i = 0; i <= 6; i++) bulbs.push([Math.cos((Math.PI * i) / 6) * R, H - W / 2 + Math.sin((Math.PI * i) / 6) * R]);
  for (const [x, y] of bulbs) face.add(at(ball(0.022, on ? '#fff6dc' : '#8a8780', on ? { glow: '#ffe2a8', gi: 1.4 } : {}, 10), x, y, 0.072));
  const g = group(
    at(face, 0, 0.045, -0.05, -0.08),
    at(box(0.72, 0.05, 0.32, c, 0.02, { rough: 0.45 }), 0, 0.025, 0),
    at(box(0.05, 1.2, 0.05, shade(c, -0.1), 0.015), 0, 0.59, -0.27, 0.2),
  );
  if (on) {
    const k = GLOW_BY_TIME[time];
    g.add(at(glow(1.5, '#ffd79a', k, 'flat'), 0, 0.03, 0.25, -Math.PI / 2));
    if (time !== 'day') g.add(at(glow(1.8, '#ffe2a8', k * 0.7, 'camera'), 0, 0.95, 0.1));
  }
  return g;
}

/** Tulips in a glass vase, on a little round table so they stand at a height you'd notice. The colour is the
 *  flowers. */
function tulips(c: string): THREE.Group {
  const g = group(
    at(cyl(0.16, 0.2, 0.03, WHITE, undefined, 24), 0, 0.015, 0),
    at(cyl(0.03, 0.03, 0.5, WHITE, undefined, 12), 0, 0.27, 0),
    at(cyl(0.24, 0.24, 0.04, WHITE, undefined, 28), 0, 0.52, 0),
    at(cyl(0.085, 0.065, 0.28, '#cfe8f2', { opacity: 0.45, rough: 0.08 }, 20), 0, 0.68, 0),
  );
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4, r = i ? 0.09 + (i % 2) * 0.05 : 0;
    const x = Math.sin(a) * r, z = Math.cos(a) * r, y = 1.0 + (i % 3) * 0.06;
    g.add(tube([[x * 0.15, 0.56, z * 0.15], [x * 0.5, 0.82, z * 0.5], [x, y - 0.05, z]], 0.009, LEAF2));
    const head = at(ball(0.052, i % 2 ? c : shade(c, 0.08), { rough: 0.55 }, 14), x, y, z);
    head.scale.set(0.82, 1.2, 0.82);
    g.add(head);
  }
  for (const s of [-1, 1]) {
    const l = at(pill(0.03, 0.2, LEAF, { rough: 0.6 }), s * 0.08, 0.88, 0.03 * s, 0, 0, -s * 0.45);
    l.scale.set(1, 1, 0.35);
    g.add(l);
  }
  return g;
}

/** A fluffy rug in the shape of a heart, a lighter heart inside it, pointing into the room. */
function heartRug(c: string): THREE.Group {
  const layer = (w: number, h: number, color: string, y: number) => at(extrude(heartShape(w), h, color, { rough: 1 }, 0.006), 0, y, 0, -Math.PI / 2);
  const g = group(layer(2.3, 0.016, c, 0), layer(1.75, 0.018, shade(c, 0.1), 0.001), layer(1.15, 0.02, c, 0.002));
  g.traverse((o) => (o.castShadow = false));
  return g;
}

/** A heart in neon tube on a dark board, glowing on the wall around it when it's on. */
function neonHeart(c: string, on = true, time: DayTime = 'day'): THREE.Group {
  const pts = heartShape(0.46).getSpacedPoints(60).slice(0, -1).map((p) => new THREE.Vector3(p.x, p.y, 0));
  const neon = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 120, 0.017, 8, true), mat(on ? c : unlit(c), on ? { glow: c, gi: 2.2, rough: 0.3 } : { rough: 0.5 }));
  const g = group(at(box(0.6, 0.6, 0.03, '#26282e', 0.02), 0, 0, 0.015), at(neon, 0, 0, 0.05));
  if (on) g.add(at(glow(1.5, c, GLOW_BY_TIME[time] * 1.2, 'flat'), 0, 0, 0.034));
  return g;
}

// ---------- Walls ----------

/** The sky through the window: clouds by day, a low sun at dawn and dusk, the moon and stars at night. */
function skyTexture(time: DayTime): THREE.CanvasTexture {
  return canvasTex(128, 96, (x) => {
    const gr = x.createLinearGradient(0, 0, 0, 96);
    const [top, bottom] = time === 'day' ? ['#8fd0ff', '#e6f6ff'] : time === 'dusk' ? ['#6f6fb8', '#ffb37a'] : ['#0c1330', '#26315e'];
    gr.addColorStop(0, top);
    gr.addColorStop(1, bottom);
    x.fillStyle = gr;
    x.fillRect(0, 0, 128, 96);
    const disc = (cx: number, cy: number, r: number, fill: string) => {
      x.fillStyle = fill;
      x.beginPath();
      x.arc(cx, cy, r, 0, Math.PI * 2);
      x.fill();
    };
    if (time === 'day') for (const [cx, cy, r] of [[30, 36, 11], [44, 32, 14], [58, 38, 10], [92, 62, 9], [104, 58, 12]]) disc(cx, cy, r, '#ffffff');
    if (time === 'dusk') {
      disc(84, 84, 16, '#ffd27a');
      for (const [cx, cy, r] of [[26, 30, 8], [38, 27, 10], [50, 31, 7]]) disc(cx, cy, r, '#f4b6c2');
    }
    if (time === 'night') {
      for (const [cx, cy] of [[14, 14], [40, 22], [58, 10], [70, 40], [22, 52], [110, 18], [96, 50], [48, 70], [118, 76], [8, 84]]) disc(cx, cy, 1.3, '#f2f4ff');
      disc(90, 28, 12, '#f6f1d8');
      disc(85, 24, 11, '#1a2350'); // the shadow that makes it a crescent
    }
  });
}

function windowFrame(c: string, time: DayTime = 'day'): THREE.Group {
  const sky = skyTexture(time);
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(1.34, 0.94), new THREE.MeshStandardMaterial({ map: sky, emissive: '#ffffff', emissiveMap: sky, emissiveIntensity: time === 'night' ? 0.4 : 0.55, roughness: 0.2 }));
  return group(
    at(box(1.52, 1.12, 0.08, c, 0.03), 0, 0, 0.04),
    at(glass, 0, 0, 0.085),
    at(box(0.05, 0.94, 0.04, c, 0.01), 0, 0, 0.1),
    at(box(1.34, 0.05, 0.04, c, 0.01), 0, 0.1, 0.1),
    at(box(1.64, 0.06, 0.18, c, 0.02), 0, -0.6, 0.09),
  );
}

function wallClock(c: string): THREE.Group {
  const g = group(at(discZ(0.27, 0.07, c), 0, 0, 0.035), at(discZ(0.23, 0.02, WHITE, { rough: 0.5 }), 0, 0, 0.075));
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    g.add(at(ball(i % 3 ? 0.008 : 0.014, '#3a3d44'), Math.sin(a) * 0.19, Math.cos(a) * 0.19, 0.088));
  }
  g.add(hand('h', 0.13, 0.022, 0.092), hand('m', 0.19, 0.016, 0.096)); // the scene sets them to the real time
  g.add(at(discZ(0.018, 0.02, '#e5484d'), 0, 0, 0.1));
  return g;
}

function picture(w: number, h: number, frame: string | null, draw: (c: CanvasRenderingContext2D, W: number, H: number) => void): THREE.Group {
  const W = 256, H = Math.round((256 * h) / w);
  const tex = canvasTex(W, H, (x) => draw(x, W, H));
  const art = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 }));
  art.receiveShadow = true;
  if (!frame) return group(at(box(w, h, 0.012, '#ffffff', 0.004), 0, 0, 0.006), at(art, 0, 0, 0.0135));
  return group(at(box(w + 0.1, h + 0.1, 0.05, frame, 0.02), 0, 0, 0.025), at(art, 0, 0, 0.052));
}

function poster(c: string): THREE.Group {
  const g = picture(0.58, 0.82, null, (x, W, H) => {
    x.fillStyle = c;
    x.fillRect(0, 0, W, H);
    x.fillStyle = 'rgba(255,255,255,0.35)';
    x.beginPath();
    x.arc(W * 0.5, H * 0.42, W * 0.36, 0, Math.PI * 2);
    x.fill();
    // A chunky dumbbell.
    x.fillStyle = '#2a2c31';
    x.fillRect(W * 0.3, H * 0.4, W * 0.4, H * 0.045);
    for (const s of [0.2, 0.68]) {
      x.beginPath();
      x.roundRect(W * s, H * 0.33, W * 0.12, H * 0.19, 10);
      x.fill();
    }
    x.fillStyle = '#ffffff';
    for (const [px, py] of [[0.18, 0.78], [0.5, 0.84], [0.82, 0.78]]) {
      x.beginPath();
      x.arc(W * px, H * py, W * 0.035, 0, Math.PI * 2);
      x.fill();
    }
  });
  for (const [px, py] of [[-0.27, 0.39], [0.27, 0.39]]) g.add(at(box(0.08, 0.035, 0.005, '#fff7d6', 0.002), px, py, 0.016, 0, 0, px < 0 ? 0.6 : -0.6));
  return g;
}

function painting(c: string): THREE.Group {
  return picture(0.66, 0.52, WOOD, (x, W, H) => {
    x.fillStyle = '#fbf6ee';
    x.fillRect(0, 0, W, H);
    x.fillStyle = c;
    x.beginPath();
    x.arc(W * 0.36, H * 0.58, H * 0.34, 0, Math.PI * 2);
    x.fill();
    x.fillStyle = '#ff9a7a';
    x.beginPath();
    x.arc(W * 0.68, H * 0.32, H * 0.15, 0, Math.PI * 2);
    x.fill();
    x.fillStyle = '#3f6f63';
    x.beginPath();
    x.moveTo(W * 0.55, H);
    x.quadraticCurveTo(W * 0.72, H * 0.45, W * 0.9, H);
    x.fill();
  });
}

function plantShelf(c: string): THREE.Group {
  const g = group(at(box(1.6, 0.05, 0.26, WOOD, 0.015), 0, 0, 0.13));
  for (const x of [-0.6, 0.6]) g.add(at(box(0.04, 0.16, 0.2, '#8a5a3b', 0.01), x, -0.09, 0.1));
  const mini = (x: number, kind: number) => {
    const p = at(pot(c, 0.09, 0.14), x, 0.025, 0.13);
    if (kind === 0) p.add(at(ball(0.1, LEAF, { rough: 0.8 }), 0, 0.22, 0));
    if (kind === 1) p.add(at(pill(0.045, 0.1, CACTUS), 0, 0.22, 0));
    if (kind === 2) {
      p.add(at(ball(0.07, LEAF2), 0, 0.18, 0));
      for (let i = 0; i < 4; i++) p.add(at(ball(0.035, LEAF), 0.07 + i * 0.012, 0.1 - i * 0.09, 0.05));
    }
    return p;
  };
  g.add(mini(-0.5, 0), mini(0, 1), mini(0.48, 2));
  return g;
}

function neonBolt(c: string, on = true, time: DayTime = 'day'): THREE.Group {
  const s = new THREE.Shape();
  const P: [number, number][] = [[0.06, 0.3], [-0.14, -0.02], [-0.01, -0.02], [-0.07, -0.3], [0.15, 0.06], [0.02, 0.06], [0.08, 0.3]];
  s.moveTo(...P[0]);
  for (const p of P.slice(1)) s.lineTo(...p);
  s.closePath();
  const bolt = extrude(s, 0.03, on ? c : unlit(c), on ? { glow: c, gi: 2.2, rough: 0.3 } : { rough: 0.5 }, 0.008);
  bolt.castShadow = false;
  const g = group(at(box(0.58, 0.76, 0.03, '#26282e', 0.02), 0, 0, 0.015), at(bolt, 0, 0, 0.035));
  if (on) g.add(at(glow(1.5, c, GLOW_BY_TIME[time] * 1.2, 'flat'), 0, 0, 0.034)); // on the wall around it
  return g;
}

// ---------- Christmas ----------

const BAUBLES = ['#e5484d', '#ffc43d', '#5fd3ff', '#ff6fb5', '#f3efe8'];
const BULBS = ['#ff6b6b', '#ffd166', '#7bd389', '#5fd3ff', '#ff8fd0'];

/** How a tree's stacked cones sit: each tier's foot, height and radius. */
const treeTiers = (h: number, r: number, tiers: number) =>
  Array.from({ length: tiers }, (_, i) => {
    const t = i / tiers, H = (h - 0.2) / tiers + 0.18;
    return { y: 0.34 + t * (h - 0.42) - H / 2, H, r: r * (1 - t * 0.72) };
  });
/** The tip of such a tree, where the star goes. */
const treeTop = (h: number, tiers: number) => treeTiers(h, 1, tiers).reduce((top, t) => Math.max(top, t.y + t.H), 0);
/** How far out the tree reaches at a height, for hanging things on it instead of near it. */
const treeR = (y: number, h: number, r: number, tiers: number) =>
  treeTiers(h, r, tiers).reduce((far, t) => (y < t.y || y > t.y + t.H ? far : Math.max(far, t.r * (1 - (y - t.y) / t.H))), 0);

/** A tree of stacked cones, `tiers` of them up to `h`, with baubles on each tier. */
function treeOf(c: string, h: number, r: number, tiers: number, baubles: number): THREE.Group {
  const g = group();
  treeTiers(h, r, tiers).forEach((t, i) => {
    g.add(at(cyl(0.004, t.r, t.H, c, { rough: 0.85 }, 18), 0, t.y + t.H / 2, 0));
    for (let k = 0; k < baubles; k++) {
      const a = (k / baubles) * Math.PI * 2 + i * 0.7, y = t.y + 0.08, out = treeR(y, h, r, tiers) + 0.012;
      g.add(at(ball(0.035, BAUBLES[(i + k) % BAUBLES.length], SHINY, 10), Math.sin(a) * out, y, Math.cos(a) * out));
    }
  });
  return g;
}

/** A five-pointed gold star, standing up. */
const treeStar = (size: number, gi: number) => plaque(starPts(size, size * 0.45), size * 0.35, '#ffc43d', { glow: '#ffb000', gi, rough: 0.3, metal: 0.4 });

/** The free tree: small, in a wooden tub, with a few baubles and a star. */
function christmasTree(c: string): THREE.Group {
  return group(
    at(cyl(0.17, 0.14, 0.2, WOOD, { rough: 0.8 }), 0, 0.1, 0),
    at(cyl(0.05, 0.05, 0.12, '#6b4a35'), 0, 0.24, 0),
    at(treeOf(c, 1.25, 0.42, 3, 5), 0, 0.12, 0),
    at(treeStar(0.09, 0.6), 0, 0.12 + treeTop(1.25, 3) + 0.05, 0),
  );
}

/** The grand tree: tall and full, wrapped in lights that switch, a glowing star and presents underneath. */
function grandTree(c: string, on = true, time: DayTime = 'day'): THREE.Group {
  const h = 2.0, r = 0.5;
  const g = group(
    at(cyl(0.06, 0.07, 0.2, '#6b4a35'), 0, 0.1, 0),
    at(treeOf(c, h, r, 4, 6), 0, 0.05, 0),
    at(treeStar(0.14, on ? 1.4 : 0.15), 0, 0.05 + treeTop(h, 4) + 0.08, 0),
    at(presents('#e5484d', 0.55), 0.3, 0, 0.3, 0, 0.5),
  );
  // Lights spiral up the tree.
  for (let i = 0; i < 26; i++) {
    const t = i / 26;
    const a = t * Math.PI * 7;
    const y = 0.3 + t * (h - 0.5), rr = treeR(y - 0.05, h, r, 4) + 0.01;
    const col = BULBS[i % BULBS.length];
    g.add(at(ball(0.028, on ? col : unlit(col), on ? { glow: col, gi: time === 'day' ? 1.2 : 2 } : { rough: 0.6 }, 8), Math.sin(a) * rr, y, Math.cos(a) * rr));
  }
  if (on && time !== 'day') g.add(at(glow(1.9, '#ffd79a', GLOW_BY_TIME[time] * 0.8, 'camera'), 0, 1.0, 0));
  return g;
}

/** Three wrapped boxes with ribbons and bows, `k` times full size. */
function presents(c: string, k = 1): THREE.Group {
  const g = group();
  const boxes: [number, number, number, number, number, string][] = [[0.36, 0.28, 0.32, -0.08, -0.04, c], [0.26, 0.22, 0.24, 0.17, 0.12, '#f3efe8'], [0.2, 0.18, 0.2, -0.04, 0.2, '#7bd389']];
  boxes.forEach(([w, h, d, x, z, col], i) => {
    const rib = i === 1 ? '#e5484d' : '#ffc43d';
    g.add(
      at(group(
        at(box(w, h, d, col, 0.02, { rough: 0.6 }), 0, h / 2, 0),
        at(box(w + 0.005, h + 0.005, 0.04, rib, 0.005, SHINY), 0, h / 2, 0),
        at(box(0.04, h + 0.005, d + 0.005, rib, 0.005, SHINY), 0, h / 2, 0),
        at(ring(0.04, 0.012, rib, Math.PI * 2, SHINY), -0.03, h + 0.025, 0, 0, 0, 0.6),
        at(ring(0.04, 0.012, rib, Math.PI * 2, SHINY), 0.03, h + 0.025, 0, 0, 0, -0.6),
      ), x, 0, z, 0, i * 0.5),
    );
  });
  g.scale.setScalar(k);
  return g;
}

/** A row of bulbs on a sagging wire across two tiles of wall: warm white, or every colour. */
function stringLights(c: string, on = true, time: DayTime = 'day'): THREE.Group {
  const g = group();
  const n = 14, w = 1.8, sag = 0.12;
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 40; i++) {
    const t = i / 40;
    pts.push(new THREE.Vector3(-w / 2 + t * w, -sag * Math.sin(t * Math.PI), 0.04));
  }
  const wire = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.006, 5), new THREE.MeshStandardMaterial({ color: '#2a2c31', roughness: 0.6 }));
  g.add(wire);
  for (const s of [-1, 1]) g.add(at(discZ(0.018, 0.05, CHROME, SHINY, 12), (s * w) / 2, 0, 0.025));
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const col = c === '#ffd27a' ? c : BULBS[i % BULBS.length];
    const bulb = cyl(0.02, 0.028, 0.06, on ? col : unlit(col), on ? { glow: col, gi: time === 'day' ? 1.3 : 2.2 } : { rough: 0.5 }, 10);
    g.add(at(bulb, -w / 2 + t * w, -sag * Math.sin(t * Math.PI) - 0.04, 0.05));
    if (on) g.add(at(glow(0.36, col, GLOW_BY_TIME[time] * 1.3, 'flat'), -w / 2 + t * w, -sag * Math.sin(t * Math.PI) - 0.04, 0.02));
  }
  return g;
}

/** A wreath: a ring of greenery with berries and a red bow. */
function wreath(c: string): THREE.Group {
  const g = group(at(ring(0.22, 0.07, c === '#c89263' ? '#7a8f4a' : c, Math.PI * 2, { rough: 0.95 }), 0, 0, 0.07));
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    g.add(at(ball(0.03, i % 2 ? '#e5484d' : c === '#c89263' ? WOOD : '#256f3d', { rough: 0.5 }, 8), Math.sin(a) * 0.22, Math.cos(a) * 0.22, 0.13));
  }
  g.add(at(ring(0.05, 0.018, '#e5484d', Math.PI * 2, { rough: 0.5 }), -0.045, -0.24, 0.14, 0, 0, 0.5));
  g.add(at(ring(0.05, 0.018, '#e5484d', Math.PI * 2, { rough: 0.5 }), 0.045, -0.24, 0.14, 0, 0, -0.5));
  g.add(at(box(0.04, 0.14, 0.02, '#e5484d', 0.005), -0.03, -0.32, 0.13, 0, 0, 0.25));
  g.add(at(box(0.04, 0.14, 0.02, '#e5484d', 0.005), 0.03, -0.32, 0.13, 0, 0, -0.25));
  return g;
}

function mirror(c: string): THREE.Group {
  return group(at(box(1.7, 1.4, 0.05, c, 0.03), 0, 0, 0.025), at(box(1.58, 1.28, 0.02, '#e3edf3', 0.01, { rough: 0.04, metal: 1 }), 0, 0, 0.055));
}

const GHOST: MatOpts = { opacity: 0.14, rough: 0.9 };

/** A flat shape from a list of points, standing up and centred on its depth. */
function plaque(pts: [number, number][], depth: number, color: string, o?: MatOpts, bevel = 0.004): THREE.Group {
  const s = new THREE.Shape();
  s.moveTo(...pts[0]);
  for (const p of pts.slice(1)) s.lineTo(...p);
  s.closePath();
  return group(at(extrude(s, depth, color, o, bevel), 0, 0, -depth / 2));
}

const starPts = (R: number, r = R * 0.45): [number, number][] =>
  Array.from({ length: 10 }, (_, i) => {
    const a = Math.PI / 2 + (i * Math.PI) / 5, k = i % 2 ? r : R;
    return [k * Math.cos(a), k * Math.sin(a)];
  });

/** A flame's outline, turned: wide low down, to a point. */
function tinyFlame(w: number, h: number): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    pts.push(new THREE.Vector2(Math.max(0.0005, w * Math.sin(Math.PI * t ** 0.45) * Math.sqrt(1 - t)), h * t));
  }
  return new THREE.LatheGeometry(pts, 16);
}

/** A little fire: a tall tongue, two leaning ones and a bright core, so it reads as flame and not as
 *  a drop. `h` is the tall one's height. */
function fire(h: number, color: string, core: string, o: MatOpts, oCore: MatOpts): THREE.Group {
  const lean = (k: number, side: number) => group(at(mesh(tinyFlame(h * 0.36 * k, h * k), color, o), 0, 0, 0, 0, 0, -side * 0.42));
  return group(
    mesh(tinyFlame(h * 0.4, h), color, o),
    at(lean(0.62, -1), -h * 0.2, 0, 0.004),
    at(lean(0.55, 1), h * 0.2, 0, 0.004),
    at(mesh(tinyFlame(h * 0.22, h * 0.5), core, oCore), 0, 0, h * 0.18),
  );
}

/** A trophy, like a real one: a figure on a dark base with a band in its rarity's colour. The figure
 *  says what it's for (a sneaker for showing up, a barbell for strength, a globe for exploring…) and is
 *  cast in the rarity's colour, and the rarest glow a little. A ghost is the faint outline of one still
 *  to come, so an empty spot shows what it's waiting for. */
export function buildTrophy(shape: TrophyShape, rarity: Rarity | null): THREE.Group {
  const ghost = !rarity;
  const c = ghost ? '#ffffff' : RARITY_COLORS[rarity];
  const gi = rarity === 'mythic' ? 0.4 : rarity === 'legendary' ? 0.22 : 0;
  const o: MatOpts = ghost ? GHOST : gi ? { ...SHINY, glow: c, gi } : SHINY;
  // Fixed colours (a white sole, a red ribbon, an orange flame) fade to the ghost's white too.
  const k = (col: string) => (ghost ? '#ffffff' : col);
  const ko = (opts?: MatOpts) => (ghost ? GHOST : opts);
  const dark = k('#25272c');
  const g = group(at(box(0.12, 0.03, 0.09, dark, 0.008, ko()), 0, 0.015, 0), at(box(0.1, 0.012, 0.074, c, 0.004, o), 0, 0.036, 0));
  const Y = 0.042;
  const add = (o3: THREE.Object3D, x: number, y: number, z = 0, rx = 0, ry = 0, rz = 0) => g.add(at(o3, x, Y + y, z, rx, ry, rz));

  switch (shape) {
    case 'sneaker': {
      // Seen from the side: a white sole, the shoe on top and a few laces.
      add(box(0.135, 0.02, 0.05, k(WHITE), 0.008, ko()), 0, 0.01);
      const up: [number, number][] = [[-0.064, 0], [0.066, 0], [0.068, 0.012], [0.054, 0.026], [0.014, 0.04], [-0.012, 0.06], [-0.03, 0.066], [-0.056, 0.064], [-0.068, 0.03]];
      add(plaque(up, 0.04, c, o), 0, 0.016);
      add(box(0.026, 0.016, 0.046, k(WHITE), 0.006, ko()), 0.054, 0.024); // toe cap
      add(box(0.02, 0.01, 0.046, k(WHITE), 0.004, ko()), -0.058, 0.074); // heel tab
      for (let i = 0; i < 3; i++) add(box(0.016, 0.005, 0.044, k(WHITE), 0.002, ko()), 0.03 - i * 0.016, 0.048 + i * 0.01, 0, 0, 0, 0.55);
      break;
    }
    case 'torch': {
      // The streak torch you know from the room, small: a handle, a cup and a flame that's always lit.
      add(cyl(0.024, 0.011, 0.085, c, o, 14), 0, 0.0425);
      add(cyl(0.036, 0.026, 0.022, c, o, 16), 0, 0.094);
      add(fire(0.075, k('#ff6a10'), k('#ffd166'), ghost ? GHOST : { glow: '#ff4800', gi: 0.45, rough: 0.5 }, ghost ? GHOST : { glow: '#ffb020', gi: 0.9, rough: 0.5 }), 0, 0.1);
      break;
    }
    case 'calendar': {
      // A page with a big tick: a week you hit.
      add(box(0.1, 0.1, 0.018, k(WHITE), 0.006, ko()), 0, 0.055);
      add(box(0.102, 0.026, 0.022, c, 0.006, o), 0, 0.094);
      for (const x of [-0.028, 0.028]) add(cyl(0.006, 0.006, 0.022, k('#2a2c31'), ko(), 8), x, 0.11);
      add(plaque([[-0.03, 0.002], [-0.012, -0.016], [0.032, 0.03], [0.024, 0.038], [-0.012, 0.0], [-0.022, 0.01]], 0.008, c, o, 0.002), 0, 0.045, 0.012);
      break;
    }
    case 'laurel': {
      // A champion's wreath round a star.
      const R = 0.05;
      for (const side of [-1, 1]) {
        for (let i = 0; i < 7; i++) {
          const th = -1.25 + i * 0.4;
          const leaf = ball(0.011, c, o, 10);
          leaf.scale.set(1, 2.1, 0.6);
          add(leaf, side * R * Math.cos(th), 0.07 + R * Math.sin(th), 0, 0, 0, side * th);
        }
      }
      add(plaque(starPts(0.028), 0.012, c, o, 0.003), 0, 0.07);
      add(box(0.03, 0.014, 0.012, k('#e5484d'), 0.004, ko()), 0, 0.018);
      break;
    }
    case 'cup': {
      const pts = [new THREE.Vector2(0, 0), new THREE.Vector2(0.03, 0), new THREE.Vector2(0.072, 0.065), new THREE.Vector2(0.076, 0.1), new THREE.Vector2(0.068, 0.1)];
      add(cyl(0.012, 0.022, 0.04, c, o, 12), 0, 0.02);
      add(mesh(new THREE.LatheGeometry(pts, 20), c, o), 0, 0.036);
      add(ring(0.028, 0.007, c, Math.PI, o), -0.068, 0.1, 0, 0, 0, Math.PI / 2);
      add(ring(0.028, 0.007, c, Math.PI, o), 0.068, 0.1, 0, 0, 0, -Math.PI / 2);
      break;
    }
    case 'stars': {
      // Three stars: a 3-star workout.
      add(cyl(0.008, 0.012, 0.07, c, o, 10), 0, 0.035);
      add(box(0.1, 0.008, 0.008, c, 0.003, o), 0, 0.07);
      add(plaque(starPts(0.034), 0.014, c, o, 0.003), 0, 0.108);
      for (const x of [-0.052, 0.052]) add(plaque(starPts(0.026), 0.012, c, o, 0.003), x, 0.082);
      break;
    }
    case 'podium': {
      // First place, with a star on top: a record.
      add(box(0.04, 0.07, 0.05, c, 0.004, o), 0, 0.035);
      add(box(0.038, 0.046, 0.05, shade(c, -0.12), 0.004, o), -0.04, 0.023);
      add(box(0.038, 0.03, 0.05, shade(c, -0.2), 0.004, o), 0.04, 0.015);
      add(plaque(starPts(0.026), 0.012, c, o, 0.003), 0, 0.1);
      break;
    }
    case 'chart': {
      // Bars going up and an arrow: getting stronger.
      [0.03, 0.055, 0.085].forEach((h, i) => add(box(0.026, h, 0.03, i === 2 ? c : shade(c, -0.12), 0.004, o), -0.036 + i * 0.036, h / 2));
      const a = Math.atan2(0.075, 0.1);
      add(box(0.11, 0.01, 0.01, k(WHITE), 0.003, ko()), -0.005, 0.085, 0.022, 0, 0, a);
      add(cyl(0, 0.014, 0.03, k(WHITE), ko(), 10), 0.052, 0.128, 0.022, 0, 0, a - Math.PI / 2);
      break;
    }
    case 'medal': {
      add(box(0.026, 0.09, 0.006, k('#e5484d'), 0.003, ko()), -0.017, 0.1, -0.012, 0, 0, 0.32);
      add(box(0.026, 0.09, 0.006, k('#3d6fd8'), 0.003, ko()), 0.017, 0.1, -0.012, 0, 0, -0.32);
      add(discZ(0.046, 0.014, c, o), 0, 0.055);
      add(discZ(0.03, 0.018, shade(c, -0.1), o), 0, 0.055);
      add(plaque(starPts(0.018), 0.006, c, o, 0.002), 0, 0.055, 0.012);
      break;
    }
    case 'barbell': {
      // A loaded bar on a little rack: a big lift.
      for (const x of [-0.034, 0.034]) add(box(0.008, 0.085, 0.008, k('#3a3d44'), 0.002, ko()), x, 0.0425);
      add(rodX(0.005, 0.15, k(CHROME), ko(SHINY), 8), 0, 0.088);
      for (const s of [-1, 1]) {
        add(rodX(0.038, 0.012, c, o, 20), s * 0.052, 0.088);
        add(rodX(0.028, 0.01, shade(c, -0.12), o, 18), s * 0.065, 0.088);
      }
      break;
    }
    case 'plates': {
      // A weight plate on its edge: the tonnes you've moved.
      add(box(0.06, 0.01, 0.05, k('#3a3d44'), 0.003, ko()), 0, 0.005);
      add(discZ(0.06, 0.018, c, o), 0, 0.068);
      add(ring(0.054, 0.006, c, Math.PI * 2, o), 0, 0.068, 0.011);
      add(discZ(0.038, 0.022, shade(c, -0.12), o), 0, 0.068);
      add(discZ(0.013, 0.03, k(CHROME), ko(SHINY), 14), 0, 0.068);
      break;
    }
    case 'kettlebell':
      add(bell(c, 0.14, o), 0, 0);
      break;
    case 'hourglass': {
      // Glass between two caps, the sand mostly run through: time put in.
      const glass: THREE.Vector2[] = [[0, 0], [0.034, 0], [0.038, 0.016], [0.026, 0.04], [0.007, 0.052], [0.026, 0.064], [0.038, 0.088], [0.034, 0.104], [0, 0.104]].map(([x, y]) => new THREE.Vector2(x, y));
      add(mesh(new THREE.LatheGeometry(glass, 20), k('#dff3ff'), ghost ? GHOST : { opacity: 0.35, rough: 0.1 }), 0, 0.01);
      add(cyl(0.004, 0.03, 0.03, c, o, 16), 0, 0.026);
      add(cyl(0.012, 0.002, 0.012, c, o, 12), 0, 0.072);
      for (const y of [0.005, 0.119]) add(cyl(0.046, 0.046, 0.01, c, o, 20), 0, y);
      for (const x of [-0.04, 0.04]) add(cyl(0.004, 0.004, 0.11, c, o, 6), x, 0.062);
      break;
    }
    case 'flame':
      // A flame on a stand: the calories you burned.
      add(cyl(0.05, 0.04, 0.018, k('#3a3d44'), ko(), 18), 0, 0.009);
      add(fire(0.12, c, k('#fff1c2'), ghost ? GHOST : { rough: 0.4, glow: c, gi: 0.3 + gi }, ghost ? GHOST : { rough: 0.4, glow: '#ffd166', gi: 0.8 }), 0, 0.016);
      break;
    case 'globe': {
      // A globe on its stand: exercises explored.
      add(cyl(0.006, 0.022, 0.03, c, o, 12), 0, 0.015);
      const sphere = ball(0.044, k('#3d8fd8'), ko({ rough: 0.4 }), 20);
      add(sphere, 0, 0.078);
      for (const [x, y, s] of [[-0.016, 0.09, 0.022], [0.018, 0.064, 0.018], [0.01, 0.1, 0.012]]) {
        const land = ball(s, k('#5cb85c'), ko({ rough: 0.6 }), 10);
        land.scale.set(1, 0.8, 0.5);
        add(land, x, y, 0.034);
      }
      add(ring(0.053, 0.004, c, Math.PI * 1.3, o), 0, 0.078, 0, 0, 0, -Math.PI * 0.65 + Math.PI / 2);
      break;
    }
    case 'umbrella': {
      // An umbrella in the rain: training whatever the weather.
      // Eight panels, like a real one, a tip on top and a hooked handle.
      add(cyl(0.003, 0.07, 0.04, c, o, 8), 0, 0.112, 0, 0, Math.PI / 8);
      add(ball(0.006, k('#3a3d44'), ko(), 8), 0, 0.135);
      add(cyl(0.004, 0.004, 0.1, k('#3a3d44'), ko(), 6), 0, 0.054);
      add(ring(0.012, 0.004, k('#3a3d44'), Math.PI, ko()), -0.012, 0.006, 0, 0, 0, Math.PI);
      for (const [x, y] of [[-0.056, 0.07], [0.06, 0.05], [0.05, 0.085]]) {
        const drop = ball(0.007, k('#64b5ff'), ko({ rough: 0.2, glow: '#64b5ff', gi: 0.2 }), 8);
        drop.scale.set(1, 1.5, 1);
        add(drop, x, y, 0.01);
      }
      break;
    }
    case 'gift': {
      // A present with a bow: a holiday at the gym.
      add(box(0.08, 0.07, 0.07, c, 0.006, o), 0, 0.035);
      add(box(0.016, 0.072, 0.072, k(WHITE), 0.003, ko()), 0, 0.035);
      add(box(0.082, 0.072, 0.016, k(WHITE), 0.003, ko()), 0, 0.035);
      for (const s of [-1, 1]) add(ring(0.016, 0.005, k(WHITE), Math.PI * 2, ko()), s * 0.015, 0.084, 0, 0, 0, s * 0.6);
      break;
    }
    case 'bolt':
      // A lightning bolt: something special.
      add(plaque([[0.008, 0.13], [-0.042, 0.058], [-0.004, 0.058], [-0.02, 0], [0.042, 0.078], [0.004, 0.078]], 0.02, c, ghost ? GHOST : { ...SHINY, glow: c, gi: 0.3 + gi }), 0, 0.002);
      break;
    case 'scales': {
      // A balance: weighing in.
      add(cyl(0.005, 0.005, 0.11, c, o, 8), 0, 0.055);
      add(ball(0.009, c, o, 10), 0, 0.114);
      add(box(0.13, 0.007, 0.007, c, 0.002, o), 0, 0.105);
      for (const x of [-0.058, 0.058]) {
        add(box(0.002, 0.05, 0.002, k('#3a3d44'), 0.0008, ko()), x, 0.078);
        add(cyl(0.028, 0.016, 0.01, c, o, 16), x, 0.05);
      }
      break;
    }
    case 'shield':
      add(plaque([[-0.05, 0.13], [0.05, 0.13], [0.05, 0.06], [0, 0], [-0.05, 0.06]], 0.016, c, o), 0, 0.002);
      add(plaque(starPts(0.024), 0.008, k(WHITE), ko(), 0.002), 0, 0.075, 0.012);
      break;
  }
  return g;
}

/** The trophy cabinet: a shelf for each group on the Trophies tab, with your trophies in their rarity's
 *  colour, faint spots for the ones still to come, and a gold bar along each shelf's edge that fills as
 *  the group does. A brass plate up top keeps the count. */
function trophyCabinet(c: string, shelves: CabinetShelf[]): THREE.Group {
  const W = 1.84, H = 1.56, D = 0.27;
  const g = group(
    at(box(W, H, 0.03, shade(c, -0.28), 0.01), 0, 0, 0.015),
    at(box(W + 0.04, 0.06, D + 0.02, c, 0.015), 0, H / 2, D / 2),
    at(box(W + 0.04, 0.07, D + 0.02, c, 0.015), 0, -H / 2, D / 2),
  );
  for (const s of [-1, 1]) g.add(at(box(0.05, H, D, c, 0.015), s * (W / 2 - 0.005), 0, D / 2));
  const done = shelves.reduce((n, s) => n + s.done, 0);
  const total = shelves.reduce((n, s) => n + s.total, 0);
  const tex = canvasTex(512, 64, (x) => {
    x.fillStyle = '#3b2a08';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.font = '800 34px ui-rounded, system-ui, sans-serif';
    x.fillText(`TROPHIES  ${done} / ${total}`, 256, 34, 480);
  });
  const label = new THREE.Mesh(new THREE.PlaneGeometry(0.74, 0.0925), new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.6 }));
  g.add(at(box(0.8, 0.11, 0.02, '#d4ad3c', 0.01, { rough: 0.3, metal: 0.8 }), 0, H / 2 - 0.12, 0.04), at(label, 0, H / 2 - 0.12, 0.051));
  const span = W - 0.34;
  const xAt = (j: number) => -span / 2 + (j * span) / (CABINET_SLOTS - 1);
  shelves.forEach((sh, i) => {
    const y = 0.3 - i * 0.335;
    g.add(at(box(W - 0.06, 0.03, D - 0.02, c, 0.01), 0, y - 0.015, D / 2));
    // The shelf's progress, along its front edge.
    const L = W - 0.2, frac = sh.total ? sh.done / sh.total : 0;
    g.add(at(box(L, 0.026, 0.008, '#15171b', 0.004), 0, y - 0.016, D - 0.006));
    if (frac > 0) g.add(at(box(Math.max(0.02, L * frac), 0.018, 0.01, '#ffc43d', 0.004, { rough: 0.3, metal: 0.6, glow: '#ffb020', gi: 0.35 }), -L / 2 + (L * frac) / 2, y - 0.016, D - 0.003));
    // At the front of the shelf, so the one above doesn't hide them from a camera that looks down.
    const z = D - 0.07;
    sh.shown.forEach((t, j) => {
      const m = buildTrophy(t.shape, t.rarity);
      m.scale.setScalar(1.2 * (1 + Math.min(t.tiers - 1, 6) * 0.04));
      g.add(at(m, xAt(j), y, z));
    });
    sh.next.forEach((shape, j) => {
      const m = buildTrophy(shape, null);
      m.scale.setScalar(1.2);
      g.add(at(m, xAt(sh.shown.length + j), y, z));
    });
  });
  return g;
}

// ---------- Motivational posters ----------

// Bro in 2D, for the posters: the same shapes as components/Bro.tsx, on its 120×120 grid, so the two
// stay one character. Each arm is [path from the body, fist x, fist y], so every poster can pose him.
type Arm2 = [string, number, number];
type PosterMood = 'happy' | 'hype' | 'sleep' | 'focus';
const ARM = {
  downL: ['M21 86q-11 4-11 15', 10, 101] as Arm2,
  upL: ['M21 80q-13-2-12-18', 9, 62] as Arm2,
  upR: ['M99 80q13-2 12-18', 111, 62] as Arm2,
  restL: ['M21 90q-9 6-8 14', 13, 104] as Arm2,
  restR: ['M99 90q9 6 8 14', 107, 104] as Arm2,
  highL: ['M22 76q-16-8-14-46', 8, 30] as Arm2,
  highR: ['M98 76q16-8 14-46', 112, 30] as Arm2,
  hangR: ['M97 72q9-28 5-62', 102, 10] as Arm2,
  chinR: ['M97 94q6 14-12 15', 85, 109] as Arm2,
};

function drawBro(x: CanvasRenderingContext2D, cx: number, cy: number, size: number, mood: PosterMood, arms: Arm2[] = [], o: { tilt?: number; front?: Arm2[]; crown?: boolean; bow?: string } = {}) {
  x.save();
  x.translate(cx, cy);
  x.rotate(o.tilt ?? 0);
  x.scale(size / 120, size / 120);
  x.translate(-60, -72);
  x.lineCap = 'round';
  x.lineJoin = 'round';
  const line = (d: string, color: string, w: number) => {
    x.strokeStyle = color;
    x.lineWidth = w;
    x.stroke(new Path2D(d));
  };
  const dot = (px: number, py: number, r: number, color: string) => {
    x.fillStyle = color;
    x.beginPath();
    x.arc(px, py, r, 0, Math.PI * 2);
    x.fill();
  };
  const limbs = (list: Arm2[]) => {
    for (const [d] of list) line(d, '#4d525d', 9);
    for (const [, fx, fy] of list) dot(fx, fy, 7, '#737a88');
  };
  line('M24 62q-9-2-12-11', '#a9dc2a', 5.5);
  line('M25 60q-4-7-2-14', '#a9dc2a', 5.5);
  limbs(arms);
  line('M35 60V39a13 13 0 0 1 13-13h24a13 13 0 0 1 13 13V60', '#5c626e', 11);
  if (o.crown) {
    x.fillStyle = '#ffc43d';
    x.fill(new Path2D('M38 24L36 4L49 15L60 -1L71 15L84 4L82 24Z'));
    line('M38 24L36 4L49 15L60 -1L71 15L84 4L82 24Z', '#d99a1e', 2);
  }
  const body = new Path2D('M19 80A34 34 0 0 1 53 46H67A34 34 0 0 1 101 80V92A22 22 0 0 1 79 114H41A22 22 0 0 1 19 92Z');
  const shine = x.createLinearGradient(19, 46, 68, 114);
  shine.addColorStop(0, '#7c8492');
  shine.addColorStop(0.45, '#4d525d');
  shine.addColorStop(1, '#30343c');
  x.fillStyle = shine;
  x.fill(body);
  x.save();
  x.clip(body);
  x.fillStyle = '#c3f73a';
  x.fillRect(4, 57, 112, 11);
  x.fillStyle = 'rgba(0,0,0,0.14)';
  x.fillRect(4, 65.5, 112, 2.5);
  x.restore();
  x.strokeStyle = 'rgba(255,255,255,0.16)';
  x.lineWidth = 1;
  x.stroke(body);
  dot(24.5, 62.5, 4.6, '#a9dc2a');
  line('M28 89q-1.5-8 2.5-14', 'rgba(255,255,255,0.4)', 4.5);
  if (mood === 'hype') line('M40 86q6-8 12 0M68 86q6-8 12 0', '#f2f4f6', 3.5);
  else if (mood === 'sleep') line('M40 84q6 5 12 0M68 84q6 5 12 0', '#f2f4f6', 3.5);
  else {
    for (const [ex, s] of [[46, 1], [74, -1]] as const) {
      x.fillStyle = '#ffffff';
      x.fill(new Path2D(`M${ex - 6 * s} 80L${ex + 6 * s} 83.5V86a6 6 0 0 ${s > 0 ? 1 : 0} ${-12 * s} 0Z`));
      dot(ex + s, 86.8, 2.7, '#101216');
      line(`M${ex - 7.5 * s} 76.8L${ex + 7.5 * s} 81.2`, '#16181c', 3.4);
    }
  }
  if (mood === 'hype') {
    x.fillStyle = '#101216';
    x.fill(new Path2D('M51 93h18a9 9 0 0 1-18 0z'));
    x.fillStyle = '#ff7a6b';
    x.fill(new Path2D('M55.5 99.2a6 4 0 0 1 9 0a8.6 8.6 0 0 1-9 0z'));
  } else if (mood === 'sleep') {
    x.fillStyle = '#f2f4f6';
    x.beginPath();
    x.ellipse(60, 97, 3.2, 3.6, 0, 0, Math.PI * 2);
    x.fill();
  } else line(mood === 'focus' ? 'M54 97q6 3.5 12 0' : 'M53 95q7 6.5 14 0', '#f2f4f6', 3.5);
  if (o.bow) {
    // The bow from his wardrobe, the same paths as in components/Bro.tsx.
    const fill = (d: string, color: string) => {
      x.fillStyle = color;
      x.fill(new Path2D(d));
    };
    const deep = shade(o.bow, -0.08);
    fill('M57.5 22L50.5 35.5L54.5 34L57 38L61 23Z', deep);
    fill('M62.5 22L69.5 35.5L65.5 34L63 38L59 23Z', deep);
    fill('M60 19C52 9 37.5 8 38.5 18.5C39.5 27.5 52 26 60 19Z', o.bow);
    fill('M60 19C68 9 82.5 8 81.5 18.5C80.5 27.5 68 26 60 19Z', o.bow);
    line('M57 18C51 13.5 44 13.5 43 17.5M63 18C69 13.5 76 13.5 77 17.5', shade(o.bow, -0.18), 1.6);
    x.beginPath();
    x.roundRect(54.5, 13.5, 11, 11, 4);
    x.fillStyle = shade(o.bow, -0.1);
    x.fill();
  }
  if (o.front) limbs(o.front);
  x.restore();
}

// The art panel is 220×220.
const P = 220;
function sky(x: CanvasRenderingContext2D, top: string, bottom: string) {
  const g = x.createLinearGradient(0, 0, 0, P);
  g.addColorStop(0, top);
  g.addColorStop(1, bottom);
  x.fillStyle = g;
  x.fillRect(0, 0, P, P);
}
function starField(x: CanvasRenderingContext2D, n: number, seed: number, h = P) {
  const r = seeded(seed);
  x.fillStyle = '#ffffff';
  for (let i = 0; i < n; i++) {
    x.globalAlpha = 0.35 + r() * 0.65;
    x.beginPath();
    x.arc(r() * P, r() * h, 0.6 + r() * 1.3, 0, Math.PI * 2);
    x.fill();
  }
  x.globalAlpha = 1;
}
function sparkle(x: CanvasRenderingContext2D, cx: number, cy: number, r: number, color = '#ffffff') {
  x.fillStyle = color;
  x.beginPath();
  x.moveTo(cx, cy - r);
  x.quadraticCurveTo(cx, cy, cx + r, cy);
  x.quadraticCurveTo(cx, cy, cx, cy + r);
  x.quadraticCurveTo(cx, cy, cx - r, cy);
  x.quadraticCurveTo(cx, cy, cx, cy - r);
  x.fill();
}
/** A barbell across the panel at `y`, from x0 to x1, with a red and a blue plate each end. */
function barArt(x: CanvasRenderingContext2D, x0: number, x1: number, y: number, k = 1) {
  x.fillStyle = '#c9ced6';
  x.fillRect(x0, y - 2.5 * k, x1 - x0, 5 * k);
  for (const [px, s] of [[x0, 1], [x1, -1]] as const) {
    x.fillStyle = '#e5484d';
    x.beginPath();
    x.roundRect(px + s * 6 * k - (s < 0 ? 11 * k : 0), y - 24 * k, 11 * k, 48 * k, 3 * k);
    x.fill();
    x.fillStyle = '#3d6fd8';
    x.beginPath();
    x.roundRect(px + s * 18 * k - (s < 0 ? 9 * k : 0), y - 19 * k, 9 * k, 38 * k, 3 * k);
    x.fill();
  }
}
function hill(x: CanvasRenderingContext2D, color: string, y: number) {
  x.fillStyle = color;
  x.beginPath();
  x.moveTo(0, P);
  x.lineTo(0, y);
  x.quadraticCurveTo(P / 2, y - 22, P, y);
  x.lineTo(P, P);
  x.fill();
}

const POSTER_ART: Record<string, (x: CanvasRenderingContext2D) => void> = {
  hang(x) {
    sky(x, '#8fd0ff', '#e9f7ff');
    x.fillStyle = 'rgba(255,255,255,0.9)';
    for (const [cx, cy, r] of [[40, 160, 22], [62, 168, 26], [168, 182, 24], [190, 176, 18]]) {
      x.beginPath();
      x.arc(cx, cy, r, 0, Math.PI * 2);
      x.fill();
    }
    x.fillStyle = '#5c626e';
    x.fillRect(20, 47, 180, 7);
    drawBro(x, 105, 113, 118, 'focus', [ARM.downL, ARM.hangR]);
  },
  show(x) {
    sky(x, '#ffcf99', '#fff1dd');
    x.fillStyle = '#3a3d44';
    x.fillRect(122, 34, 82, 176);
    const glow = x.createLinearGradient(130, 0, 196, 0);
    glow.addColorStop(0, '#fff7c2');
    glow.addColorStop(1, '#ffd166');
    x.fillStyle = glow;
    x.fillRect(130, 42, 66, 168);
    x.fillStyle = '#c3f73a';
    x.font = '900 20px ui-rounded, system-ui, sans-serif';
    x.textAlign = 'center';
    x.fillText('GYM', 163, 28);
    x.fillStyle = '#e0a979';
    x.fillRect(0, 200, P, 20);
    drawBro(x, 76, 146, 112, 'happy', [ARM.downL, ARM.upR]);
  },
  today(x) {
    sky(x, '#21184d', '#5b3fa0');
    starField(x, 60, 7);
    const halo = x.createRadialGradient(110, 70, 4, 110, 70, 90);
    halo.addColorStop(0, 'rgba(255,214,102,0.85)');
    halo.addColorStop(1, 'rgba(255,214,102,0)');
    x.fillStyle = halo;
    x.fillRect(0, 0, P, P);
    x.strokeStyle = 'rgba(255,255,255,0.5)';
    x.lineWidth = 2;
    for (const r of [26, 40, 54]) {
      x.beginPath();
      x.arc(110, 62, r, Math.PI * 1.1, Math.PI * 1.9);
      x.stroke();
    }
    drawBro(x, 110, 140, 122, 'focus', [ARM.downL], { front: [ARM.chinR] });
  },
  lift(x) {
    sky(x, '#ff8a5c', '#ffd28a');
    x.fillStyle = '#fff1b8';
    x.beginPath();
    x.arc(110, 200, 64, 0, Math.PI * 2);
    x.fill();
    hill(x, '#c4553a', 196);
    barArt(x, 14, 206, 98);
    drawBro(x, 110, 140, 120, 'hype', [ARM.highL, ARM.highR]);
  },
  rest(x) {
    sky(x, '#17203d', '#34457a');
    starField(x, 50, 3, 140);
    x.fillStyle = '#fff4c7';
    x.beginPath();
    x.arc(170, 46, 20, 0, Math.PI * 2);
    x.fill();
    x.fillStyle = '#17203d';
    x.beginPath();
    x.arc(180, 40, 18, 0, Math.PI * 2);
    x.fill();
    x.fillStyle = '#f3efe8';
    x.beginPath();
    x.ellipse(110, 196, 88, 18, 0, 0, Math.PI * 2);
    x.fill();
    drawBro(x, 110, 150, 118, 'sleep', [ARM.restL, ARM.restR]);
    x.fillStyle = '#ffffff';
    x.font = '900 22px ui-rounded, system-ui, sans-serif';
    x.fillText('z', 160, 92);
    x.font = '900 16px ui-rounded, system-ui, sans-serif';
    x.fillText('z', 176, 74);
  },
  hydrate(x) {
    sky(x, '#7fdcd6', '#e7fbf9');
    x.fillStyle = 'rgba(255,255,255,0.75)';
    for (const [cx, cy, r] of [[30, 40, 6], [52, 70, 4], [186, 36, 5], [196, 92, 7], [24, 120, 5]]) {
      x.beginPath();
      x.moveTo(cx, cy - r * 1.8);
      x.quadraticCurveTo(cx + r, cy - r * 0.2, cx, cy + r);
      x.quadraticCurveTo(cx - r, cy - r * 0.2, cx, cy - r * 1.8);
      x.fill();
    }
    // A water bottle, held up.
    x.fillStyle = 'rgba(124,198,255,0.9)';
    x.beginPath();
    x.roundRect(137, 82, 26, 62, 7);
    x.fill();
    x.fillStyle = '#3d6fd8';
    x.fillRect(142, 72, 16, 12);
    x.fillStyle = 'rgba(255,255,255,0.6)';
    x.fillRect(142, 90, 5, 40);
    drawBro(x, 100, 148, 118, 'happy', [ARM.downL, ARM.upR]);
  },
  strong(x) {
    x.fillStyle = '#ffe08a';
    x.fillRect(0, 0, P, P);
    x.fillStyle = '#ffc94a';
    for (let i = 0; i < 16; i += 2) {
      x.beginPath();
      x.moveTo(110, 120);
      x.arc(110, 120, 200, (i * Math.PI) / 8, ((i + 1) * Math.PI) / 8);
      x.fill();
    }
    for (const [cx, cy, r] of [[34, 40, 10], [186, 52, 12], [178, 168, 8], [40, 170, 9]]) sparkle(x, cx, cy, r);
    drawBro(x, 110, 128, 132, 'hype', [ARM.upL, ARM.upR]);
  },
  legs(x) {
    sky(x, '#b8f0d2', '#effcf5');
    // Imaginary legs.
    x.strokeStyle = '#3a3d44';
    x.lineWidth = 3;
    x.setLineDash([7, 6]);
    for (const lx of [82, 120]) {
      x.beginPath();
      x.roundRect(lx, 150, 20, 52, 8);
      x.stroke();
      x.beginPath();
      x.roundRect(lx - 4, 198, 30, 12, 6);
      x.stroke();
    }
    x.setLineDash([]);
    drawBro(x, 110, 108, 112, 'happy', [ARM.downL, ARM.upR]);
  },
  summit(x) {
    sky(x, '#6ec3ff', '#dff2ff');
    x.fillStyle = '#7d8796';
    x.beginPath();
    x.moveTo(-10, P);
    x.lineTo(110, 128);
    x.lineTo(230, P);
    x.fill();
    x.fillStyle = '#5f6876';
    x.beginPath();
    x.moveTo(140, P);
    x.lineTo(196, 150);
    x.lineTo(250, P);
    x.fill();
    x.fillStyle = '#ffffff';
    x.beginPath();
    x.moveTo(110, 128);
    x.lineTo(132, 146);
    x.lineTo(120, 142);
    x.lineTo(110, 150);
    x.lineTo(98, 142);
    x.lineTo(88, 146);
    x.fill();
    // The flag, in the app's lime.
    x.fillStyle = '#3a3d44';
    x.fillRect(146, 24, 4, 88);
    x.fillStyle = '#c3f73a';
    x.beginPath();
    x.moveTo(150, 26);
    x.lineTo(188, 38);
    x.lineTo(150, 50);
    x.fill();
    drawBro(x, 112, 104, 84, 'hype', [ARM.downL, ARM.upR]);
  },
  believe(x) {
    sky(x, '#0d1033', '#2b1d5e');
    starField(x, 80, 11);
    x.fillStyle = '#ff9fb2';
    x.beginPath();
    x.arc(176, 54, 22, 0, Math.PI * 2);
    x.fill();
    x.strokeStyle = '#ffd166';
    x.lineWidth = 4;
    x.beginPath();
    x.ellipse(176, 54, 38, 9, -0.3, 0, Math.PI * 2);
    x.stroke();
    for (const [cx, cy, r] of [[40, 50, 8], [60, 176, 6], [190, 160, 7]]) sparkle(x, cx, cy, r, '#fff6c7');
    drawBro(x, 100, 124, 116, 'hype', [ARM.upL, ARM.upR], { tilt: -0.22 });
  },
  repeat(x) {
    const panels: [string, (cx: number, cy: number) => void][] = [
      ['#ffe1a8', (cx, cy) => {
        x.fillStyle = '#ffffff';
        x.beginPath();
        x.ellipse(cx + 24, cy + 30, 22, 8, 0, 0, Math.PI * 2);
        x.fill();
        x.fillStyle = '#e5484d';
        x.beginPath();
        x.arc(cx + 24, cy + 26, 9, Math.PI, 0);
        x.fill();
        drawBro(x, cx - 12, cy + 4, 62, 'happy', [ARM.downL, ARM.upR]);
      }],
      ['#30406e', (cx, cy) => drawBro(x, cx, cy + 6, 66, 'sleep', [ARM.restL, ARM.restR])],
      ['#ffb38a', (cx, cy) => {
        barArt(x, cx - 46, cx + 46, cy - 14, 0.5);
        drawBro(x, cx, cy + 8, 62, 'hype', [ARM.highL, ARM.highR]);
      }],
      ['#2a2c31', (cx, cy) => {
        x.strokeStyle = '#c3f73a';
        x.lineWidth = 9;
        x.lineCap = 'round';
        x.beginPath();
        x.arc(cx, cy, 28, -Math.PI * 0.35, Math.PI * 1.35);
        x.stroke();
        x.fillStyle = '#c3f73a';
        x.beginPath();
        x.moveTo(cx + 30, cy - 36);
        x.lineTo(cx + 34, cy - 12);
        x.lineTo(cx + 10, cy - 20);
        x.fill();
      }],
    ];
    x.fillStyle = '#f3efe8';
    x.fillRect(0, 0, P, P);
    panels.forEach(([bg, draw], i) => {
      const px = (i % 2) * 112, py = Math.floor(i / 2) * 112;
      x.fillStyle = bg;
      x.fillRect(px + 2, py + 2, 104, 104);
      x.save();
      x.beginPath();
      x.rect(px + 2, py + 2, 104, 104);
      x.clip();
      draw(px + 54, py + 54);
      x.restore();
    });
  },
  legend(x) {
    sky(x, '#2b1240', '#5c2a7a');
    x.fillStyle = 'rgba(255,214,102,0.22)';
    for (let i = -3; i <= 3; i++) {
      x.beginPath();
      x.moveTo(110, -20);
      x.lineTo(110 + i * 40 - 12, P);
      x.lineTo(110 + i * 40 + 12, P);
      x.fill();
    }
    x.fillStyle = '#ffc43d';
    x.fillRect(62, 176, 96, 44);
    x.fillStyle = '#d99a1e';
    x.fillRect(62, 176, 96, 6);
    x.fillStyle = '#7a4e00';
    x.font = '900 26px ui-rounded, system-ui, sans-serif';
    x.textAlign = 'center';
    x.fillText('1', 110, 212);
    const r = seeded(5);
    for (let i = 0; i < 40; i++) {
      x.fillStyle = ['#c3f73a', '#ff6fb5', '#5fd3ff', '#ffd166'][i % 4];
      x.fillRect(r() * P, r() * 150, 4, 7);
    }
    drawBro(x, 110, 128, 100, 'hype', [ARM.upL, ARM.upR], { crown: true });
  },
  cardio(x) {
    sky(x, '#9be7d8', '#effcf8');
    // A treadmill: the console on its post, then the belt with a roller at each end.
    x.fillStyle = '#5c626e';
    x.beginPath();
    x.moveTo(180, 192);
    x.lineTo(190, 192);
    x.lineTo(202, 100);
    x.lineTo(194, 98);
    x.fill();
    x.fillStyle = '#3a3d44';
    x.beginPath();
    x.roundRect(170, 80, 44, 24, 6);
    x.fill();
    x.fillStyle = '#c3f73a';
    x.fillRect(178, 86, 28, 10);
    x.fillStyle = '#2a2c31';
    x.beginPath();
    x.roundRect(14, 180, 182, 18, 9);
    x.fill();
    x.fillStyle = '#8a909b';
    for (const cx of [24, 186]) {
      x.beginPath();
      x.arc(cx, 189, 6, 0, Math.PI * 2);
      x.fill();
    }
    // Speed lines behind a rolling Bro.
    x.strokeStyle = 'rgba(58,61,68,0.45)';
    x.lineWidth = 4;
    x.lineCap = 'round';
    for (const [y, w] of [[96, 30], [118, 42], [140, 26]]) {
      x.beginPath();
      x.moveTo(14, y);
      x.lineTo(14 + w, y);
      x.stroke();
    }
    drawBro(x, 104, 128, 104, 'focus', [ARM.downL, ARM.upR], { tilt: 0.2 });
  },
  thousand(x) {
    sky(x, '#ffc7e2', '#fff3f9');
    const r = seeded(13);
    for (let i = 0; i < 36; i++) {
      x.fillStyle = ['#c3f73a', '#5fd3ff', '#ffd166', '#b99cff'][i % 4];
      x.save();
      x.translate(r() * P, r() * 120);
      x.rotate(r() * Math.PI);
      x.fillRect(-2, -4, 4, 8);
      x.restore();
    }
    // Bro behind the cake, so the cake goes on top.
    drawBro(x, 110, 92, 84, 'hype', [ARM.upL, ARM.upR]);
    x.fillStyle = '#f39ac0';
    x.beginPath();
    x.roundRect(64, 120, 92, 34, 6);
    x.fill();
    x.fillStyle = '#ffe2b8';
    x.beginPath();
    x.roundRect(34, 150, 152, 56, 8);
    x.fill();
    x.fillStyle = '#ffffff';
    for (const [x0, w, y] of [[64, 92, 120], [34, 152, 150]]) {
      x.beginPath();
      x.moveTo(x0, y + 4);
      for (let i = 0; i <= 8; i++) x.quadraticCurveTo(x0 + (w * (i - 0.5)) / 8, y + 14, x0 + (w * i) / 8, y + 4);
      x.lineTo(x0 + w, y);
      x.lineTo(x0, y);
      x.fill();
    }
    x.fillStyle = '#e5484d';
    x.font = '900 28px ui-rounded, system-ui, sans-serif';
    x.textAlign = 'center';
    x.fillText('1000', 110, 194);
  },
  zen(x) {
    const g = x.createRadialGradient(110, 104, 10, 110, 104, 150);
    g.addColorStop(0, '#fff6e5');
    g.addColorStop(1, '#c9b8ff');
    x.fillStyle = g;
    x.fillRect(0, 0, P, P);
    x.strokeStyle = 'rgba(255,255,255,0.7)';
    x.lineWidth = 2;
    for (const rad of [64, 84, 104]) {
      x.beginPath();
      x.arc(110, 104, rad, 0, Math.PI * 2);
      x.stroke();
    }
    // The shadow stays on the floor: Bro floats.
    x.fillStyle = 'rgba(70,50,120,0.22)';
    x.beginPath();
    x.ellipse(110, 200, 46, 7, 0, 0, Math.PI * 2);
    x.fill();
    x.fillStyle = '#ff9fb2';
    for (const a of [-0.9, 0, 0.9]) {
      x.save();
      x.translate(110, 198);
      x.rotate(a);
      x.beginPath();
      x.ellipse(0, -10, 6, 12, 0, 0, Math.PI * 2);
      x.fill();
      x.restore();
    }
    for (const [cx, cy, r] of [[36, 46, 7], [184, 58, 9], [176, 160, 6]]) sparkle(x, cx, cy, r);
    drawBro(x, 110, 112, 108, 'sleep', [ARM.restL, ARM.restR]);
  },
  long(x) {
    sky(x, '#ff9f7a', '#ffe7c4');
    x.fillStyle = '#fff3c4';
    x.beginPath();
    x.arc(96, 122, 34, Math.PI, 0);
    x.fill();
    x.fillStyle = '#b3657a';
    x.beginPath();
    x.moveTo(0, 122);
    x.lineTo(40, 92);
    x.lineTo(78, 122);
    x.lineTo(130, 84);
    x.lineTo(176, 122);
    x.lineTo(204, 100);
    x.lineTo(P, 112);
    x.lineTo(P, 122);
    x.fill();
    x.fillStyle = '#7a8b5e';
    x.fillRect(0, 122, P, 98);
    // The road, all the way to the horizon, with the app's lime down the middle.
    x.fillStyle = '#4a4f59';
    x.beginPath();
    x.moveTo(-10, P);
    x.lineTo(92, 122);
    x.lineTo(100, 122);
    x.lineTo(130, P);
    x.fill();
    x.fillStyle = '#c3f73a';
    for (let i = 0; i < 6; i++) {
      const t = i / 6, t2 = t + 0.07;
      const ya = 122 + (P - 122) * t * t, yb = 122 + (P - 122) * t2 * t2;
      const xa = 96 - 36 * t * t, xb = 96 - 36 * t2 * t2;
      x.beginPath();
      x.moveTo(xa - 1 - 2 * t, ya);
      x.lineTo(xa + 1 + 2 * t, ya);
      x.lineTo(xb + 1 + 2 * t2, yb);
      x.lineTo(xb - 1 - 2 * t2, yb);
      x.fill();
    }
    drawBro(x, 166, 160, 88, 'hype', [ARM.upL, ARM.upR]);
  },
  sixpack(x) {
    // A kitchen: tiles, and a counter.
    x.fillStyle = '#e8f3ff';
    x.fillRect(0, 0, P, P);
    x.strokeStyle = '#c9dcf0';
    x.lineWidth = 2;
    for (let i = 22; i < P; i += 22) {
      x.beginPath();
      x.moveTo(i, 0);
      x.lineTo(i, 186);
      x.moveTo(0, i);
      x.lineTo(P, i);
      x.stroke();
    }
    x.fillStyle = '#c89263';
    x.fillRect(0, 186, P, 34);
    x.fillStyle = '#a8764d';
    x.fillRect(0, 186, P, 5);
    drawBro(x, 84, 140, 106, 'hype', [ARM.downL, ARM.upR]);
    // The six-pack: a carton of eggs, held up like a trophy.
    const egg = (cx: number, cy: number) => {
      x.fillStyle = '#fff8ec';
      x.beginPath();
      x.ellipse(cx, cy, 9, 11, 0, 0, Math.PI * 2);
      x.fill();
      x.fillStyle = 'rgba(0,0,0,0.08)';
      x.beginPath();
      x.ellipse(cx + 3, cy + 3, 5, 6, 0, 0, Math.PI * 2);
      x.fill();
    };
    for (const cx of [146, 168, 190]) egg(cx, 92);
    for (const cx of [140, 162, 184]) egg(cx, 100);
    x.fillStyle = '#d9c3a0';
    x.beginPath();
    x.moveTo(126, 102);
    for (let i = 0; i < 3; i++) x.quadraticCurveTo(137 + i * 22, 116, 148 + i * 22, 102);
    x.lineTo(200, 102);
    x.lineTo(196, 132);
    x.lineTo(130, 132);
    x.fill();
    x.strokeStyle = '#b89f7a';
    x.lineWidth = 2;
    x.beginPath();
    x.moveTo(130, 120);
    x.lineTo(198, 120);
    x.stroke();
  },
  heavy(x) {
    sky(x, '#ffb199', '#ffe6c9');
    drawBro(x, 110, 152, 104, 'focus', [ARM.highL, ARM.highR]);
    // The bar bends under the plates: it's highest in Bro's hands and droops at both ends.
    const y0 = 136, yc = 92;
    x.strokeStyle = '#c9ced6';
    x.lineWidth = 5;
    x.lineCap = 'round';
    x.beginPath();
    x.moveTo(8, y0);
    x.quadraticCurveTo(110, yc, 212, y0);
    x.stroke();
    const at = (t: number) => {
      const px = (1 - t) * (1 - t) * 8 + 2 * t * (1 - t) * 110 + t * t * 212;
      const py = (1 - t) * (1 - t) * y0 + 2 * t * (1 - t) * yc + t * t * y0;
      const dx = 2 * (1 - t) * (110 - 8) + 2 * t * (212 - 110);
      const dy = 2 * (1 - t) * (yc - y0) + 2 * t * (y0 - yc);
      return [px, py, Math.atan2(dy, dx)] as const;
    };
    const plates: [number, number, string][] = [[0.03, 30, '#ffd166'], [0.07, 40, '#3d6fd8'], [0.11, 50, '#e5484d']];
    for (const [t, h, c] of plates) {
      for (const tt of [t, 1 - t]) {
        const [px, py, a] = at(tt);
        x.save();
        x.translate(px, py);
        x.rotate(a);
        x.fillStyle = c;
        x.beginPath();
        x.roundRect(-4.5, -h / 2, 9, h, 3);
        x.fill();
        x.restore();
      }
    }
    x.fillStyle = 'rgba(124,198,255,0.9)';
    for (const [cx, cy] of [[62, 150], [158, 146], [150, 170]]) {
      x.beginPath();
      x.moveTo(cx, cy - 7);
      x.quadraticCurveTo(cx + 4, cy, cx, cy + 4);
      x.quadraticCurveTo(cx - 4, cy, cx, cy - 7);
      x.fill();
    }
  },
  mirror(x) {
    sky(x, '#d4dce6', '#eef2f6');
    x.fillStyle = '#3a3d44';
    x.fillRect(0, 196, P, 24);
    // The gym mirror, and Bro in it, flexing back.
    x.fillStyle = '#8a909b';
    x.fillRect(112, 14, 100, 184);
    const glass = x.createLinearGradient(118, 20, 206, 192);
    glass.addColorStop(0, '#e8f6ff');
    glass.addColorStop(1, '#a9c8e0');
    x.fillStyle = glass;
    x.fillRect(118, 20, 88, 172);
    x.save();
    x.beginPath();
    x.rect(118, 20, 88, 172);
    x.clip();
    x.globalAlpha = 0.85;
    x.translate(324, 0);
    x.scale(-1, 1);
    drawBro(x, 162, 132, 92, 'hype', [ARM.upL, ARM.upR]);
    x.restore();
    x.fillStyle = 'rgba(255,255,255,0.55)';
    x.beginPath();
    x.moveTo(128, 20);
    x.lineTo(146, 20);
    x.lineTo(118, 64);
    x.lineTo(118, 36);
    x.fill();
    drawBro(x, 58, 146, 100, 'hype', [ARM.upL, ARM.upR]);
    sparkle(x, 194, 40, 8);
  },
  glow(x) {
    sky(x, '#ffb8d0', '#fff0f5');
    // A soft spotlight, sparkles and hearts, and Bro in his best bow, hyped about his progress.
    const spot = x.createRadialGradient(110, 120, 10, 110, 120, 110);
    spot.addColorStop(0, 'rgba(255,255,255,0.75)');
    spot.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = spot;
    x.fillRect(0, 0, P, P);
    x.fillStyle = '#e98aa6';
    x.fillRect(0, 196, P, 24);
    for (const [hx, hy, k] of [[34, 52, 1], [186, 70, 0.8], [176, 168, 0.7], [44, 150, 0.6]]) {
      x.fillStyle = '#ff6f9f';
      x.beginPath();
      x.moveTo(hx, hy + 9 * k);
      x.bezierCurveTo(hx - 14 * k, hy - 1 * k, hx - 9 * k, hy - 12 * k, hx, hy - 4.5 * k);
      x.bezierCurveTo(hx + 9 * k, hy - 12 * k, hx + 14 * k, hy - 1 * k, hx, hy + 9 * k);
      x.fill();
    }
    for (const [sx, sy, r] of [[64, 30, 7], [160, 32, 9], [196, 120, 6], [22, 104, 6], [140, 186, 5]]) sparkle(x, sx, sy, r);
    drawBro(x, 110, 136, 112, 'hype', [ARM.upL, ARM.upR], { bow: '#ff6f9f' });
  },
  snail(x) {
    sky(x, '#ffd9a8', '#fff4df');
    hill(x, '#8fc46a', 176);
    // A finish flag, a very long way off.
    x.fillStyle = '#3a3d44';
    x.fillRect(192, 118, 3, 42);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) {
      x.fillStyle = (i + j) % 2 ? '#ffffff' : '#16181c';
      x.fillRect(195 + i * 5, 118 + j * 5, 5, 5);
    }
    // The snail, its shell a barbell plate, with Bro riding.
    x.lineCap = 'round';
    x.strokeStyle = '#d99a6c';
    x.lineWidth = 24;
    x.beginPath();
    x.moveTo(36, 190);
    x.lineTo(142, 190);
    x.quadraticCurveTo(164, 188, 166, 158);
    x.stroke();
    x.lineWidth = 4;
    for (const [px, py] of [[160, 124], [178, 128]]) {
      x.beginPath();
      x.moveTo(167, 152);
      x.lineTo(px, py);
      x.stroke();
      x.fillStyle = '#2a2c31';
      x.beginPath();
      x.arc(px, py, 4.5, 0, Math.PI * 2);
      x.fill();
    }
    x.strokeStyle = '#7a4a2a';
    x.lineWidth = 3;
    x.beginPath();
    x.arc(162, 163, 7, 0.2, 1.8);
    x.stroke();
    for (const [r, col] of [[42, '#e5484d'], [36, '#cf3a40'], [19, '#e5484d'], [9, '#d5dae1'], [4, '#6d737d']] as const) {
      x.fillStyle = col;
      x.beginPath();
      x.arc(88, 150, r, 0, Math.PI * 2);
      x.fill();
    }
    drawBro(x, 86, 72, 86, 'hype', [ARM.highL, ARM.highR], { tilt: -0.08 });
    x.strokeStyle = 'rgba(122,74,42,0.35)';
    x.lineWidth = 3;
    for (const y of [150, 164, 178]) {
      x.beginPath();
      x.moveTo(8, y);
      x.lineTo(24, y);
      x.stroke();
    }
  },
  asado(x) {
    sky(x, '#7fc4f0', '#fff0cf');
    hill(x, '#7db35f', 168);
    drawBro(x, 158, 104, 100, 'happy', [ARM.restR, ['M21 86q-20 2-30 14', -9, 100]]);
    // The grill: legs, coals, bars and Sunday lunch, with smoke going up.
    x.fillStyle = '#4a4038';
    x.fillRect(20, 150, 8, 56);
    x.fillRect(116, 150, 8, 56);
    x.fillStyle = '#2f2a27';
    x.fillRect(14, 162, 116, 16);
    for (let i = 0; i < 9; i++) {
      x.fillStyle = i % 2 ? '#ff7a2e' : '#ffb03a';
      x.beginPath();
      x.arc(24 + i * 12, 163, 6, Math.PI, 0);
      x.fill();
    }
    x.fillStyle = '#8b9099';
    x.fillRect(10, 144, 124, 5);
    const roast = (px: number, w: number, h: number, col: string) => {
      x.fillStyle = col;
      x.beginPath();
      x.roundRect(px, 144 - h, w, h, h / 2.2);
      x.fill();
      x.strokeStyle = 'rgba(50,20,10,0.45)';
      x.lineWidth = 2.5;
      for (let k = 1; k < 4; k++) {
        x.beginPath();
        x.moveTo(px + (w * k) / 4 - 3, 144 - 3);
        x.lineTo(px + (w * k) / 4 + 3, 144 - h + 3);
        x.stroke();
      }
    };
    roast(18, 46, 20, '#a4552f');
    roast(68, 26, 12, '#c0503a');
    roast(98, 28, 12, '#c0503a');
    x.strokeStyle = 'rgba(255,255,255,0.75)';
    x.lineWidth = 6;
    x.lineCap = 'round';
    for (const px of [36, 66, 98]) {
      x.beginPath();
      x.moveTo(px, 112);
      x.bezierCurveTo(px - 16, 92, px + 16, 76, px - 2, 52);
      x.stroke();
    }
    // The fork in Bro's hand.
    x.strokeStyle = '#d5dae1';
    x.lineWidth = 4;
    x.beginPath();
    x.moveTo(108, 142);
    x.lineTo(92, 118);
    x.stroke();
  },
  mate(x) {
    sky(x, '#bfe3d4', '#f2fbf4');
    x.fillStyle = '#c89263';
    x.fillRect(0, 178, P, 42);
    x.fillStyle = 'rgba(90,50,20,0.25)';
    for (const y of [190, 204]) x.fillRect(0, y, P, 2);
    drawBro(x, 82, 120, 118, 'happy', [ARM.restL, ['M99 88q14 2 24-6', 125, 81]]);
    // The mate, its bombilla on the way to him.
    x.fillStyle = '#7a4a2a';
    x.beginPath();
    x.ellipse(160, 134, 22, 25, 0, 0, Math.PI * 2);
    x.fill();
    x.fillStyle = '#d5dae1';
    x.beginPath();
    x.roundRect(144, 106, 32, 8, 4);
    x.fill();
    x.fillStyle = '#7f9a3a';
    x.beginPath();
    x.ellipse(160, 107, 13, 4, 0, 0, Math.PI * 2);
    x.fill();
    x.strokeStyle = '#e6ebf0';
    x.lineWidth = 4.5;
    x.lineCap = 'round';
    x.beginPath();
    x.moveTo(163, 106);
    x.lineTo(152, 74);
    x.lineTo(140, 71);
    x.stroke();
    // The thermos, waiting its turn beside a barbell that can wait too.
    x.fillStyle = '#2f8f4e';
    x.beginPath();
    x.roundRect(190, 108, 24, 74, 8);
    x.fill();
    x.fillStyle = '#2a2c31';
    x.fillRect(193, 96, 18, 14);
    barArt(x, 12, 118, 192, 0.5);
  },
  cat(x) {
    sky(x, '#d9ccf5', '#faf6ff');
    x.fillStyle = '#3a3d44';
    x.fillRect(0, 196, P, 24);
    drawBro(x, 76, 136, 112, 'focus', [ARM.highL, ARM.highR]);
    barArt(x, 6, 146, 92, 0.66);
    // The spotter, looking the other way.
    x.fillStyle = '#e79a4e';
    x.strokeStyle = '#e79a4e';
    x.lineCap = 'round';
    x.beginPath();
    x.ellipse(178, 172, 24, 30, 0, 0, Math.PI * 2);
    x.fill();
    x.beginPath();
    x.arc(180, 130, 21, 0, Math.PI * 2);
    x.fill();
    for (const [a, b, c2] of [[163, 169, 176], [184, 191, 197]]) {
      x.beginPath();
      x.moveTo(a, 118);
      x.lineTo(b, 98);
      x.lineTo(c2, 114);
      x.fill();
    }
    x.lineWidth = 9;
    x.beginPath();
    x.moveTo(158, 192);
    x.quadraticCurveTo(132, 192, 138, 172);
    x.stroke();
    x.strokeStyle = '#b8702c';
    x.lineWidth = 4;
    for (const dx of [-6, 1, 8]) {
      x.beginPath();
      x.moveTo(180 + dx, 112);
      x.lineTo(180 + dx, 119);
      x.stroke();
    }
    x.strokeStyle = '#2a1c10';
    x.lineWidth = 3;
    for (const dx of [2, 16]) {
      x.beginPath();
      x.arc(180 + dx - 4, 131, 4.5, 0.15 * Math.PI, 0.85 * Math.PI);
      x.stroke();
    }
    x.fillStyle = '#ff8fb1';
    x.beginPath();
    x.arc(185, 138, 2.6, 0, Math.PI * 2);
    x.fill();
  },
  spot(x) {
    sky(x, '#c6e9a9', '#f4fbe9');
    x.fillStyle = '#3a3d44';
    x.fillRect(0, 198, P, 22);
    // One Bro presses, the other spots, and a little heart says how.
    drawBro(x, 172, 158, 78, 'focus', [ARM.highL, ARM.restR]);
    drawBro(x, 82, 152, 98, 'hype', [ARM.highL, ARM.highR]);
    barArt(x, 12, 152, 118, 0.62);
    x.fillStyle = '#ff6b8a';
    x.beginPath();
    x.moveTo(184, 92);
    x.bezierCurveTo(176, 84, 166, 92, 172, 100);
    x.lineTo(184, 110);
    x.lineTo(196, 100);
    x.bezierCurveTo(202, 92, 192, 84, 184, 92);
    x.fill();
  },
};

// A poster's drawing, on a 256 × 341 grid at any scale: 2 on the wall, so it stays sharp zoomed in, and 3
// up close.
const POSTER_W = 256, POSTER_H = 341;

/** A classic motivational poster, starring Bro: the picture with a hairline border on black, a big
 *  serif title and a quieter line under it. */
function drawPoster(x: CanvasRenderingContext2D, id: string) {
  const p = POSTERS.find((q) => `poster-${q.id}` === id) ?? POSTERS[0];
  const W = POSTER_W, H = POSTER_H;
  x.fillStyle = '#111214';
  x.fillRect(0, 0, W, H);
  x.save();
  x.translate(18, 18);
  x.beginPath();
  x.rect(0, 0, P, P);
  x.clip();
  (POSTER_ART[p.id] ?? POSTER_ART.hang)(x);
  x.restore();
  x.strokeStyle = '#e9e6df';
  x.lineWidth = 1.5;
  x.strokeRect(15.5, 15.5, P + 5, P + 5);
  x.fillStyle = '#f3efe8';
  x.textAlign = 'center';
  x.textBaseline = 'alphabetic';
  const size = p.title.length > 1 ? 21 : 30;
  p.title.forEach((t, i) => {
    x.font = `700 ${size}px Georgia, "Times New Roman", serif`;
    x.fillText(t, W / 2, 268 + i * (size + 3) - (p.title.length - 1) * 8, W - 24);
  });
  x.fillStyle = '#b9b5ac';
  x.font = 'italic 13px Georgia, "Times New Roman", serif';
  x.fillText(p.caption, W / 2, H - 14, W - 24);
}

/** The poster on the wall, in a frame of the colour you pick. */
function motivationalPoster(id: string, frame: string): THREE.Group {
  const w = 0.6, h = 0.8;
  const tex = canvasTex(POSTER_W * 3, POSTER_H * 3, (x) => {
    x.scale(3, 3); // sharp up close
    drawPoster(x, id);
  });
  const art = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7 }));
  art.receiveShadow = true;
  return group(at(box(w + 0.05, h + 0.05, 0.03, frame, 0.012), 0, 0, 0.015), at(art, 0, 0, 0.0305));
}

function rankBanner(color: string, level: number, title: string): THREE.Group {
  const s = new THREE.Shape();
  s.moveTo(-0.27, 0.36);
  s.lineTo(0.27, 0.36);
  s.lineTo(0.27, -0.26);
  s.lineTo(0, -0.42);
  s.lineTo(-0.27, -0.26);
  s.closePath();
  const flag = extrude(s, 0.02, color, { rough: 0.8 }, 0.004);
  const tex = canvasTex(128 * 3, 192 * 3, (x) => {
    x.scale(3, 3); // sharp up close
    x.fillStyle = '#ffffff';
    x.textAlign = 'center';
    x.font = '800 15px ui-rounded, system-ui, sans-serif';
    x.fillText('LEVEL', 64, 46);
    x.font = `900 ${level > 99 ? 50 : 64}px ui-rounded, system-ui, sans-serif`;
    x.fillText(String(level), 64, 108);
    x.font = '750 13px ui-rounded, system-ui, sans-serif';
    x.fillText(title.toUpperCase(), 64, 140, 116);
  });
  const label = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.6), new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.8 }));
  return group(
    at(rodX(0.018, 0.68, CHROME, SHINY), 0, 0.38, 0.03),
    at(flag, 0, 0, 0.01),
    at(label, 0, 0.0, 0.04),
    at(ball(0.03, CHROME, SHINY), -0.34, 0.38, 0.03),
    at(ball(0.03, CHROME, SHINY), 0.34, 0.38, 0.03),
  );
}

/** One tongue of fire: a teardrop, round at the bottom and pointed at the top, with a twist, shading
 *  from a hotter colour at its base to its own at the tip. */
function flameGeo(h: number, r: number, twist: number, base: string, tip: string): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 16; i++) {
    const t = i / 16;
    pts.push(new THREE.Vector2(Math.max(0.0005, r * Math.sin(Math.PI * t ** 0.45) * Math.sqrt(1 - t)), h * t));
  }
  const geo = new THREE.LatheGeometry(pts, 20);
  const p = geo.attributes.position;
  const v = new THREE.Vector3();
  const c0 = new THREE.Color(base), c1 = new THREE.Color(tip), c = new THREE.Color();
  const colors = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const t = v.y / h;
    c.lerpColors(c0, c1, Math.min(1, t * 1.3)).toArray(colors, i * 3);
    const a = Math.atan2(v.z, v.x) + t * twist;
    const rr = Math.hypot(v.x, v.z) * (1 + 0.16 * t * Math.sin(3 * a));
    p.setXYZ(i, Math.cos(a) * rr + Math.sin(t * Math.PI) * 0.12 * r * twist, v.y, Math.sin(a) * rr);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

/** A soft glow behind a flame: a sprite, so it always faces the camera. */
function glowSprite(color: string, size: number): THREE.Sprite {
  const tex = canvasTex(64, 64, (x) => {
    const gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, color + 'cc');
    gr.addColorStop(0.35, color + '55');
    gr.addColorStop(1, color + '00');
    x.fillStyle = gr;
    x.fillRect(0, 0, 64, 64);
  });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  s.scale.setScalar(size);
  s.raycast = () => {}; // the glow is light, not something to tap
  return s;
}

// The torch's looks, one per flame in the game: Spark (under 4 weeks), Flame, Blaze, Inferno, Eternal.
const TORCHES = [
  { stand: IRON, so: IRONY, k: 0.38, tongues: 0, fire: ['#ff6a1a', '#ffa22e', '#fff0a8'] },
  { stand: IRON, so: IRONY, k: 0.85, tongues: 3, fire: ['#ff6a1a', '#ffa22e', '#fff0a8'] },
  { stand: '#e09a5e', so: { rough: 0.24, metal: 0.86 }, k: 1.05, tongues: 4, fire: ['#ff5a14', '#ff9a24', '#ffe68a'] },
  { stand: '#f5c451', so: { rough: 0.3, metal: 0.7 }, k: 1.25, tongues: 5, fire: ['#ff3b1a', '#ff7a1a', '#ffd84a'] },
  { stand: '#e8f1f4', so: { rough: 0.2, metal: 0.75 }, k: 1.4, tongues: 6, fire: ['#2f9dff', '#7fdcff', '#ffffff'] },
];

/** The streak torch: a fire bowl on a stand that burns as big as your best streak, and never goes out.
 *  The stand shows your best streak in weeks. */
function torch(tier: number, weeks: number): THREE.Group {
  const T = TORCHES[Math.max(0, Math.min(4, tier))];
  const pts = [[0, 0], [0.13, 0], [0.3, 0.07], [0.38, 0.17], [0.4, 0.23], [0.36, 0.24], [0.33, 0.2], [0.2, 0.16], [0, 0.15]].map(([x, y]) => new THREE.Vector2(x, y));
  const bowl = mesh(new THREE.LatheGeometry(pts, 32), T.stand, T.so);
  const plate = canvasTex(96, 128, (x) => {
    x.fillStyle = '#1e2025';
    x.beginPath();
    x.roundRect(4, 4, 88, 120, 14);
    x.fill();
    x.fillStyle = '#ffffff';
    x.textAlign = 'center';
    x.font = `900 ${weeks > 99 ? 40 : 54}px ui-rounded, system-ui, sans-serif`;
    x.fillText(String(weeks), 48, 72);
    x.font = '800 15px ui-rounded, system-ui, sans-serif';
    x.fillText(weeks === 1 ? 'WEEK' : 'WEEKS', 48, 102);
  });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.17, 0.227), new THREE.MeshStandardMaterial({ map: plate, transparent: true, roughness: 0.6 }));
  const g = group(
    at(cyl(0.3, 0.34, 0.1, '#3a3d44', { rough: 0.8 }, 32), 0, 0.05, 0),
    at(cyl(0.22, 0.26, 0.06, T.stand, T.so, 32), 0, 0.13, 0),
    at(box(0.24, 0.6, 0.24, T.stand, 0.04, T.so), 0, 0.46, 0),
    at(box(0.3, 0.05, 0.3, shade(T.stand, -0.08), 0.02, T.so), 0, 0.74, 0),
    at(bowl, 0, 0.76, 0),
    at(sign, 0, 0.45, 0.123),
  );
  // Glowing coals in the bowl.
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    g.add(at(ball(0.07, '#3a2620', { glow: T.fire[0], gi: 0.45, rough: 0.9 }, 10), Math.cos(a) * 0.2, 0.95, Math.sin(a) * 0.2));
  }
  // The fire: a big middle tongue with smaller ones leaning out around it, each in three layers.
  const fire = new THREE.Group();
  const tongue = (h: number, r: number, twist: number) => {
    const t = new THREE.Group();
    T.fire.forEach((c, i) => {
      const k = [1, 0.72, 0.42][i];
      // Unlit and outside tone mapping, so fire keeps its true colours instead of washing out to pink.
      const m = new THREE.Mesh(flameGeo(h * k, r * k, twist, T.fire[Math.min(2, i + 1)], c), new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, ...(i < 2 ? { transparent: true, opacity: i ? 0.8 : 0.5, depthWrite: false } : {}) }));
      m.renderOrder = 3 - i; // the outer layers are see-through, so the hotter ones glow inside them
      t.add(m);
    });
    return t;
  };
  const k = T.k;
  fire.add(tongue(1.15 * k, 0.26 * k, 0.9));
  for (let i = 0; i < T.tongues; i++) {
    const a = (i / T.tongues) * Math.PI * 2 + 0.4;
    const t = at(tongue((0.5 + 0.12 * (i % 3)) * k, 0.13 * k, i % 2 ? 0.8 : -0.8), Math.cos(a) * 0.15 * k, 0, Math.sin(a) * 0.15 * k);
    t.rotation.set(Math.sin(a) * 0.24, 0, -Math.cos(a) * 0.24);
    fire.add(t);
  }
  // Sparks rising off the bigger fires.
  for (let i = 0; i < (tier >= 3 ? 6 : tier >= 2 ? 3 : 0); i++) {
    const a = i * 2.4;
    fire.add(at(ball(0.022, T.fire[2], { glow: T.fire[1], gi: 2.5 }, 8), Math.cos(a) * 0.18, (1.05 + (i % 3) * 0.16) * k, Math.sin(a) * 0.18));
  }
  fire.traverse((o) => (o.castShadow = false));
  fire.position.y = 0.93;
  fire.userData.flame = true;
  g.add(fire);
  g.add(at(glowSprite(T.fire[1], 1.6 * k + 0.5), 0, 0.93 + 0.45 * k, 0));
  return g;
}

// ---------- Bro ----------

export type BroMood = 'happy' | 'hype' | 'sleep';
export interface BroLook {
  band: string;
  head?: [string, string]; // item id, colour
  face?: [string, string];
  hands?: [string, string];
  waist?: [string, string];
  mood: BroMood;
}

/** Bro stands a little bigger than life next to the machines: he's the star. */
const BRO_SCALE = 1.25;
const BRO_IRON = '#5a606b', BRO_HANDLE = '#666c78', FIST = '#7a8190', LIGHT = '#f2f4f6', DARK = '#101216';

/** Puts a face feature on Bro's belly, following its curve. */
function onBody(o: THREE.Object3D, x: number, y: number, lift = 0): THREE.Object3D {
  const r = bodyR(y) + lift;
  const z = Math.sqrt(Math.max(0, r * r - x * x));
  o.position.set(x, y, z);
  o.rotation.y = Math.atan2(x, z);
  return o;
}

function eye(s: 1 | -1): THREE.Group {
  const sh = new THREE.Shape();
  sh.moveTo(-0.06 * s, 0.04);
  sh.lineTo(0.06 * s, 0.005);
  sh.lineTo(0.06 * s, -0.02);
  // The round bottom of the eye, drawn through its lowest point whichever way the eye faces.
  if (s > 0) sh.absarc(0, -0.02, 0.06, 0, Math.PI, true);
  else sh.absarc(0, -0.02, 0.06, Math.PI, 0, false);
  sh.closePath();
  const white = extrude(sh, 0.01, '#ffffff', { rough: 0.4 }, 0.004);
  const pupil = at(discZ(0.027, 0.012, DARK, { rough: 0.3 }), 0.01 * s, -0.028, 0.016);
  const brow = at(pill(0.017, 0.13, '#16181c'), 0, 0.052, 0.012, 0, 0, Math.PI / 2 + (s > 0 ? -0.29 : 0.29));
  return group(white, pupil, brow);
}

function arc(w: number, h: number, r: number, color: string): THREE.Mesh {
  const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(-w / 2, 0, 0), new THREE.Vector3(0, h, 0), new THREE.Vector3(w / 2, 0, 0));
  return mesh(new THREE.TubeGeometry(curve, 16, r, 8), color, { rough: 0.4 });
}

export function buildBro(look: BroLook): THREE.Group {
  const root = new THREE.Group();
  const bob = new THREE.Group();
  root.add(bob);
  bob.add(mesh(bellGeometry(), BRO_IRON, { rough: 0.42, metal: 0.4 }));
  bob.add(tube(HANDLE_PTS, 0.055, BRO_HANDLE, { rough: 0.42, metal: 0.4 }));

  // The sweatband, its knot and loose ends on the left.
  const band = mesh(new THREE.CylinderGeometry(0.33, 0.397, 0.11, 48, 1, true), look.band, { rough: 0.8 });
  (band.material as THREE.Material).side = THREE.DoubleSide;
  bob.add(at(band, 0, 0.515, 0));
  bob.add(at(ball(0.05, shade(look.band, -0.08), { rough: 0.8 }), -0.36, 0.52, -0.05));
  bob.add(at(pill(0.026, 0.11, shade(look.band, -0.08), { rough: 0.8 }), -0.42, 0.45, -0.1, 0.3, 0, -0.5));
  bob.add(at(pill(0.026, 0.09, shade(look.band, -0.08), { rough: 0.8 }), -0.43, 0.5, -0.02, -0.2, 0, -1.0));

  // The face: half-lidded eyes under angled brows, or arcs when he's hyped or asleep. The eyes share a
  // group on the eye line, so a blink is one squash.
  const EYE_Y = 0.3;
  const eyes = new THREE.Group();
  eyes.position.y = EYE_Y;
  const putEye = (o: THREE.Object3D, x: number, lift: number) => {
    onBody(o, x, EYE_Y, lift);
    o.position.y = 0;
    eyes.add(o);
  };
  for (const s of [-1, 1] as const) {
    if (look.mood === 'happy') putEye(eye(s === -1 ? 1 : -1), s * 0.14, -0.004);
    else putEye(arc(0.12, look.mood === 'hype' ? 0.07 : -0.05, 0.017, LIGHT), s * 0.14, 0.004);
  }
  bob.add(eyes);
  if (look.mood === 'hype') {
    const m = new THREE.Shape();
    m.moveTo(-0.09, 0);
    m.lineTo(0.09, 0);
    m.absarc(0, 0, 0.09, 0, Math.PI, true);
    bob.add(onBody(extrude(m, 0.01, DARK, { rough: 0.5 }, 0.003), 0, 0.215, -0.006));
  } else if (look.mood === 'sleep') {
    bob.add(onBody(discZ(0.03, 0.012, LIGHT), 0, 0.17, 0));
  } else {
    bob.add(onBody(arc(0.14, -0.065, 0.0175, LIGHT), 0, 0.19, 0.002));
  }

  // Little arms, each on a shoulder pivot so they can wave.
  const arm = (s: 1 | -1) => {
    const pivot = at(new THREE.Group(), s * 0.385, 0.3, 0.02);
    pivot.add(at(pill(0.045, 0.12, BRO_IRON, { rough: 0.42, metal: 0.4 }), 0, -0.08, 0));
    if (look.hands) pivot.add(handwear(look.hands[0], look.hands[1]));
    if (look.hands?.[0] !== 'boxing') pivot.add(at(ball(0.068, look.hands?.[0] === 'gloves' ? look.hands[1] : FIST, { rough: look.hands?.[0] === 'gloves' ? 0.75 : 0.42, metal: look.hands?.[0] === 'gloves' ? 0 : 0.4 }), 0, -0.19, 0));
    // Held a little wider over a tutu, so his hands rest on it. The wave in scene.ts comes back to this.
    pivot.userData.rest = s * (look.waist?.[0] === 'tutu' ? 0.8 : 0.62);
    pivot.rotation.z = pivot.userData.rest;
    return pivot;
  };
  const armL = arm(-1), armR = arm(1);
  bob.add(armL, armR);

  if (look.head) bob.add(headwear(look.head[0], look.head[1]));
  if (look.face) bob.add(facewear(look.face[0], look.face[1]));
  if (look.waist) bob.add(belt(look.waist[0], look.waist[1]));

  bob.scale.setScalar(BRO_SCALE);
  root.userData.parts = { bob, eyes, armL, armR };
  root.rotation.order = 'YXZ'; // so he leans the way he's facing
  return root;
}

function headwear(id: string, c: string): THREE.Group {
  const top = 0.935;
  if (id === 'cap') {
    const dome = mesh(new THREE.SphereGeometry(0.2, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), c, { rough: 0.8 });
    return at(group(dome, at(cyl(0.17, 0.17, 0.03, shade(c, -0.08), { rough: 0.8 }), 0, 0.015, 0.2, 0.12), at(ball(0.025, shade(c, -0.1)), 0, 0.2, 0)), 0, top - 0.06, 0, -0.08);
  }
  if (id === 'beanie') {
    const dome = mesh(new THREE.SphereGeometry(0.21, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2), c, { rough: 0.95 });
    dome.scale.set(1, 1.15, 1);
    return at(group(dome, at(cyl(0.215, 0.215, 0.07, shade(c, -0.07), { rough: 0.95 }), 0, 0.03, 0), at(ball(0.065, WHITE, { rough: 1 }), 0, 0.26, 0)), 0, top - 0.08, 0);
  }
  if (id === 'santa') {
    // A floppy cone in two parts, folded over to one side, with a white fur brim and a pompom.
    const brim = at(ring(0.2, 0.045, WHITE, Math.PI * 2, { rough: 1 }), 0, 0.02, 0, Math.PI / 2);
    const base = at(cyl(0.1, 0.2, 0.2, c, { rough: 0.9 }, 24), 0, 0.12, 0);
    const tip = at(cyl(0.02, 0.1, 0.2, c, { rough: 0.9 }, 16), 0.07, 0.27, 0, 0, 0, -0.75);
    return at(group(base, tip, brim, at(ball(0.05, WHITE, { rough: 1 }), 0.16, 0.31, 0)), 0, top - 0.02, 0, -0.05);
  }
  if (id === 'party-hat') {
    return at(group(at(cyl(0.005, 0.13, 0.3, c, { rough: 0.6 }), 0, 0.15, 0), at(ball(0.04, '#ffd166'), 0, 0.31, 0), at(ring(0.11, 0.012, WHITE), 0, 0.06, 0, Math.PI / 2)), 0, top - 0.02, 0, 0, 0, 0.18);
  }
  if (id === 'headphones') {
    const band = at(ring(0.46, 0.025, c, Math.PI, { rough: 0.5 }), 0, 0.46, -0.1);
    const cups = [-1, 1].map((s) => at(group(at(rodX(0.09, 0.07, c, { rough: 0.5 }), 0, 0, 0), at(rodX(0.07, 0.075, '#1e2025'), s * -0.01, 0, 0)), s * 0.43, 0.46, -0.06));
    return group(band, ...cups);
  }
  if (id === 'bucket-hat') {
    const pts = [[0.31, -0.06], [0.22, 0.0], [0.195, 0.05], [0.185, 0.15], [0.15, 0.19], [0, 0.2]].map(([x, y]) => new THREE.Vector2(x, y));
    const hat = new THREE.Mesh(new THREE.LatheGeometry(pts, 32), sided(c, 0.9));
    hat.castShadow = true;
    return at(group(hat, at(cyl(0.19, 0.196, 0.04, shade(c, -0.12), { rough: 0.9 }, 32), 0, 0.04, 0)), 0, top - 0.08, 0, -0.06);
  }
  if (id === 'viking') {
    const dome = mesh(new THREE.SphereGeometry(0.21, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), c, { rough: 0.35, metal: 0.7 });
    dome.scale.set(1, 1.08, 1);
    const g = group(dome, at(ring(0.208, 0.026, shade(c, -0.15), Math.PI * 2, { rough: 0.4, metal: 0.6 }), 0, 0.01, 0, Math.PI / 2));
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      g.add(at(ball(0.014, shade(c, 0.15), SHINY, 8), Math.sin(a) * 0.232, 0.012, Math.cos(a) * 0.232));
    }
    for (const s of [-1, 1]) {
      g.add(at(cyl(0.003, 0.05, 0.26, '#f1e6d2', { rough: 0.6 }, 16), s * 0.27, 0.15, 0, 0, 0, -s * 0.8));
      g.add(at(cyl(0.052, 0.052, 0.03, shade(c, -0.15), { rough: 0.4, metal: 0.6 }, 16), s * 0.2, 0.06, 0, 0, 0, -s * 0.8));
    }
    return at(g, 0, top - 0.08, 0);
  }
  if (id === 'crown') {
    const g = group(at(cyl(0.15, 0.13, 0.1, c, SHINY, 28), 0, 0.05, 0));
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      g.add(at(cyl(0.001, 0.04, 0.1, c, SHINY, 8), Math.sin(a) * 0.13, 0.14, Math.cos(a) * 0.13));
      g.add(at(ball(0.018, i % 2 ? '#e5484d' : '#5fd3ff', { rough: 0.2 }), Math.sin(a) * 0.145, 0.05, Math.cos(a) * 0.145));
    }
    return at(g, 0, top - 0.03, 0, -0.08, 0, 0.12);
  }
  if (id === 'laurel') {
    const g = new THREE.Group();
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const l = at(ball(0.045, i % 2 ? c : shade(c, -0.08), { rough: 0.4, metal: c === '#ffc43d' ? 0.7 : 0 }), Math.sin(a) * 0.17, 0, Math.cos(a) * 0.17);
      l.scale.set(0.5, 0.35, 1);
      l.rotation.y = a;
      g.add(l);
    }
    return at(g, 0, top - 0.02, 0, -0.15);
  }
  if (id === 'bow') {
    // A satin bow on top of the handle: two loops, the knot, and two tails hanging down in front.
    const loop = (s: number) => {
      const l = at(ball(0.1, c, { rough: 0.35 }, 18), s * 0.1, 0.02, 0, 0, 0, s * 0.3);
      l.scale.set(1.15, 0.7, 0.45);
      return l;
    };
    const tail = (s: number) => at(box(0.05, 0.13, 0.015, shade(c, -0.05), 0.006, { rough: 0.35 }), s * 0.035, -0.07, 0.065, 0, 0, s * 0.35);
    return at(group(loop(-1), loop(1), tail(-1), tail(1), at(ball(0.045, shade(c, -0.08), { rough: 0.35 }, 14), 0, 0.01, 0.012)), 0, top + 0.01, 0);
  }
  if (id === 'cat-ears') {
    // A headband round the top of the handle, an ear at each corner, pink inside.
    const ear = (w: number, h: number) => {
      const sh = new THREE.Shape();
      sh.moveTo(-w / 2, 0);
      sh.quadraticCurveTo(-w * 0.3, h * 0.75, 0, h);
      sh.quadraticCurveTo(w * 0.3, h * 0.75, w / 2, 0);
      sh.lineTo(-w / 2, 0);
      return sh;
    };
    const g = group(at(rodX(0.066, 0.36, c, { rough: 0.6 }, 20), 0, 0.88, 0));
    for (const s of [-1, 1]) {
      const e = group(at(extrude(ear(0.17, 0.2), 0.03, c, { rough: 0.6 }, 0.008), 0, 0, -0.015), at(extrude(ear(0.1, 0.13), 0.01, '#ff8fb1', { rough: 0.6 }, 0.004), 0, 0.025, 0.02));
      g.add(at(e, s * 0.15, 0.92, 0, 0, 0, -s * 0.3));
    }
    return g;
  }
  if (id === 'flower-crown') {
    // A ring of little flowers and leaves resting on the handle, like the laurel.
    const g = new THREE.Group();
    const other = c === WHITE ? '#ffb8c8' : '#f6f4ef', middle = c === '#ffd166' ? '#ff8f7a' : '#ffd166';
    const n = 10;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const f = new THREE.Group();
      for (let k = 0; k < 5; k++) {
        const t = (k / 5) * Math.PI * 2;
        f.add(at(ball(0.026, i % 3 === 2 ? other : c, { rough: 0.6 }, 10), Math.cos(t) * 0.028, Math.sin(t) * 0.028, 0));
      }
      f.add(at(ball(0.018, middle, { rough: 0.6 }, 8), 0, 0, 0.014));
      g.add(at(f, Math.sin(a) * 0.2, 0, Math.cos(a) * 0.2, 0, a, 0));
      const b = a + Math.PI / n;
      const l = at(ball(0.035, LEAF, { rough: 0.6 }, 8), Math.sin(b) * 0.205, -0.012, Math.cos(b) * 0.205, 0, b, 0);
      l.scale.set(1.2, 0.45, 0.4);
      g.add(l);
    }
    return at(g, 0, top - 0.01, 0, -0.15);
  }
  return new THREE.Group();
}

/** A material seen from both sides, for thin shells like a hat brim or a visor. Not shared. */
function sided(color: string, rough: number, metal = 0): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, side: THREE.DoubleSide });
}

/** A cat-eye lens round (0, 0), its outer top corner swept up: `s` is the side of the face it's on. `k` scales
 *  it, for the hole the lens sits in. */
function catEyePoints(s: number, k: number): THREE.Vector2[] {
  const out: THREE.Vector2[] = [];
  for (let i = 0; i < 32; i++) {
    const t = (i / 32) * Math.PI * 2;
    const wing = Math.max(0, s * Math.cos(t)) * Math.max(0, Math.sin(t));
    out.push(new THREE.Vector2(0.085 * k * Math.cos(t) + s * 0.05 * wing * k, 0.06 * k * Math.sin(t) + 0.05 * wing * k));
  }
  return out;
}

function facewear(id: string, c: string): THREE.Group {
  if (id === 'shades') return shades(c);
  if (id === 'heart-shades') {
    const g = new THREE.Group();
    for (const s of [-1, 1]) g.add(onBody(group(at(extrude(heartShape(0.2), 0.014, c, { rough: 0.15, metal: 0.3 }, 0.005), 0, 0, -0.007)), s * 0.14, 0.3, 0.014));
    g.add(onBody(box(0.08, 0.018, 0.018, shade(c, -0.2), 0.006), 0, 0.33, 0.02));
    return g;
  }
  if (id === 'cat-eye') {
    // Frames with the outer corners swept up, and clear lenses.
    const g = new THREE.Group();
    for (const s of [-1, 1]) {
      const rim = new THREE.Shape(catEyePoints(s, 1));
      rim.holes.push(new THREE.Path(catEyePoints(s, 0.74)));
      const lens = extrude(new THREE.Shape(catEyePoints(s, 0.74)), 0.004, '#dff1ff', { rough: 0.05, opacity: 0.3 }, 0);
      g.add(onBody(group(extrude(rim, 0.012, c, { rough: 0.35 }, 0.004), at(lens, 0, 0, 0.004)), s * 0.14, 0.3, 0.012));
    }
    g.add(onBody(box(0.06, 0.014, 0.014, c, 0.005), 0, 0.315, 0.02));
    return g;
  }
  if (id === 'mustache') {
    // A little handlebar on the upper lip, between the eyes and the smile, following the belly's curve.
    const pts = [[-0.118, 0.232], [-0.1, 0.206], [-0.05, 0.199], [0, 0.213], [0.05, 0.199], [0.1, 0.206], [0.118, 0.232]]
      .map(([x, y]): [number, number, number] => [x, y, Math.sqrt(bodyR(y) ** 2 - x * x) + 0.01]);
    return group(tube(pts, 0.019, c, { rough: 0.85 }));
  }
  if (id === 'visor') {
    // Wraparound sport glasses, and the strap that holds them on.
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.432, 0.432, 0.11, 40, 1, true, -0.95, 1.9), sided(c, 0.12, 0.6));
    const strap = new THREE.Mesh(new THREE.CylinderGeometry(0.418, 0.418, 0.03, 48, 1, true), sided('#1e2025', 0.7));
    return group(at(lens, 0, 0.3, 0), at(strap, 0, 0.31, 0));
  }
  return new THREE.Group();
}

/** What's on Bro's fists, inside each arm's pivot so it waves with him. */
function handwear(id: string, c: string): THREE.Group {
  if (id === 'gloves') return group(at(cyl(0.057, 0.057, 0.045, shade(c, -0.22), { rough: 0.8 }, 20), 0, -0.13, 0));
  if (id === 'boxing') {
    const glove = at(ball(0.1, c, { rough: 0.32 }, 24), 0, -0.22, 0.01);
    glove.scale.set(1, 1.12, 1.06);
    return group(glove, at(ball(0.042, shade(c, -0.05), { rough: 0.32 }, 14), 0, -0.17, 0.085), at(cyl(0.068, 0.068, 0.07, WHITE, { rough: 0.8 }, 20), 0, -0.12, 0));
  }
  if (id === 'wraps') {
    return group(at(cyl(0.05, 0.05, 0.06, c, { rough: 0.95 }, 20), 0, -0.125, 0), at(cyl(0.052, 0.052, 0.012, shade(c, -0.15), { rough: 0.95 }, 20), 0, -0.11, 0));
  }
  if (id === 'scrunchies') {
    // A puffy ring of gathered fabric on each wrist.
    const g = group(at(ring(0.058, 0.024, c, Math.PI * 2, { rough: 0.95 }), 0, -0.12, 0, Math.PI / 2));
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      g.add(at(ball(0.027, shade(c, i % 2 ? -0.05 : 0.04), { rough: 0.95 }, 8), Math.cos(a) * 0.06, -0.12, Math.sin(a) * 0.06));
    }
    return g;
  }
  return new THREE.Group();
}

function shades(c: string): THREE.Group {
  const g = new THREE.Group();
  const lens = (s: number) => {
    const l = onBody(discZ(0.068, 0.02, c, { rough: 0.12, metal: 0.6 }), s * 0.14, 0.3, 0.016);
    l.scale.set(1.15, 0.85, 1);
    return l;
  };
  g.add(lens(-1), lens(1));
  g.add(onBody(box(0.09, 0.022, 0.02, c, 0.008, { rough: 0.2, metal: 0.6 }), 0, 0.32, 0.02));
  return g;
}

/** A tutu round his base: two layers of tulle flaring out, a ruffled hem and a satin waistband. */
function tutu(c: string): THREE.Group {
  const shell = (rt: number, rb: number, h: number, color: string, rough: number) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, 40, 1, true), sided(color, rough));
    m.castShadow = true;
    return m;
  };
  const g = group(at(shell(0.408, 0.6, 0.13, shade(c, -0.05), 0.95), 0, 0.125, 0), at(shell(0.41, 0.52, 0.1, c, 0.95), 0, 0.15, 0));
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    g.add(at(ball(0.03, i % 2 ? c : shade(c, -0.05), { rough: 0.95 }, 8), Math.sin(a) * 0.6, 0.06, Math.cos(a) * 0.6));
  }
  g.add(at(shell(0.414, 0.41, 0.04, shade(c, -0.12), 0.4), 0, 0.2, 0));
  return g;
}

function belt(id: string, c: string): THREE.Group {
  if (id === 'tutu') return tutu(c);
  const strap = mesh(new THREE.CylinderGeometry(0.397, 0.325, 0.09, 48, 1, true), id === 'champ-belt' ? '#2a2c31' : c, { rough: 0.7 });
  (strap.material as THREE.Material).side = THREE.DoubleSide;
  const g = group(at(strap, 0, 0.085, 0));
  if (id === 'champ-belt') {
    const plate = onBody(discZ(0.1, 0.025, c, SHINY), 0, 0.085, 0.0);
    plate.scale.set(1.25, 0.9, 1);
    g.add(plate, onBody(discZ(0.035, 0.035, '#e5484d', { rough: 0.15 }), 0, 0.085, 0.02));
    for (const s of [-1, 1]) g.add(onBody(discZ(0.04, 0.02, c, SHINY), s * 0.2, 0.085, -0.012));
  } else {
    g.add(onBody(box(0.12, 0.085, 0.02, CHROME, 0.01, SHINY), 0, 0.085, 0.0));
    g.add(onBody(box(0.08, 0.05, 0.022, shade(c, -0.1), 0.01), 0, 0.085, 0.006));
  }
  return g;
}

// ---------- The room itself ----------

export const WALL_H = 2.5;

// Wallpapers and floors are drawn on small canvases: a wall texture is one tile of wall, 1 m across and
// 2.5 m up at 128 px a metre; a floor texture covers `span` tiles. Patterns use a seeded random, so
// the same wall always looks the same.
const TW = 128, TH = 320;
const py = (m: number) => TH - m * 128; // canvas y of a height above the floor

interface Paper { low: string; rail: string; draw: (x: CanvasRenderingContext2D) => void }

/** The classic papers: a pattern up top, a panelled wainscot below and a rail between. */
function classic(top: string, low: string, rail: string, pattern: 'dots' | 'stripes' | 'stars' | 'hearts'): Paper {
  return {
    low, rail,
    draw: (x) => {
      x.fillStyle = top;
      x.fillRect(0, 0, TW, TH);
      const lo = py(0.95);
      if (pattern === 'dots') {
        x.fillStyle = shade(top, -0.05);
        for (let y = 18; y < lo - 6; y += 32) for (let i = 0; i < 2; i++) {
          x.beginPath();
          x.arc(32 + i * 64 + ((y / 32) % 2) * 32, y, 4, 0, Math.PI * 2);
          x.fill();
        }
      } else if (pattern === 'stripes') {
        x.fillStyle = shade(top, -0.035);
        for (let i = 0; i < 4; i++) x.fillRect(i * 32 + 8, 0, 14, lo);
      } else if (pattern === 'hearts') {
        // Little hearts in staggered rows, kept clear of the tile's edges so they never split at a seam.
        x.fillStyle = shade(top, -0.07);
        for (let k = 0, y = 20; y < lo - 10; k++, y += 34) for (const hx of k % 2 ? [48, 112] : [16, 80]) {
          x.beginPath();
          x.moveTo(hx, y + 4.5);
          x.bezierCurveTo(hx - 7, y - 0.5, hx - 4.5, y - 6, hx, y - 2.2);
          x.bezierCurveTo(hx + 4.5, y - 6, hx + 7, y - 0.5, hx, y + 4.5);
          x.fill();
        }
      } else {
        x.fillStyle = '#ffe9a8';
        for (const [sx, sy, r] of [[20, 30, 2.5], [90, 60, 2], [55, 120, 3], [110, 170, 2], [30, 200, 2.2], [80, 15, 1.6]]) {
          x.beginPath();
          x.arc(sx, sy, r, 0, Math.PI * 2);
          x.fill();
        }
      }
      x.fillStyle = low;
      x.fillRect(0, lo, TW, TH - lo);
      x.fillStyle = shade(low, -0.05);
      for (let i = 0; i < 4; i++) x.fillRect(i * 32 + 30, lo, 3, TH - lo);
      x.fillStyle = rail;
      x.fillRect(0, lo - 5, TW, 9);
    },
  };
}

/** Rows of blocks or bricks, every other row offset by half a block. */
function bond(x: CanvasRenderingContext2D, y0: number, y1: number, bw: number, bh: number, colors: string[], mortar: string, gap: number, seed: number) {
  const rnd = seeded(seed);
  x.fillStyle = mortar;
  x.fillRect(0, y0, TW, y1 - y0);
  for (let r = 0, y = y0; y < y1 - 0.5; r++, y += bh) {
    for (let bx = -(r % 2) * (bw / 2); bx < TW; bx += bw) {
      x.fillStyle = colors[Math.floor(rnd() * colors.length)];
      x.fillRect(bx + gap / 2, y + gap / 2, bw - gap, Math.min(bh, y1 - y) - gap);
    }
  }
}

const PAPERS: Record<string, Paper> = {
  // Painted block, the classic gym wall: grey above, darker below, and a lime stripe between.
  'wall-gym': {
    low: '#34383f', rail: '#5d646f',
    draw: (x) => {
      bond(x, 0, py(1.12), 64, 32, ['#4f5560', '#4c525d', '#525863'], '#454a54', 3, 7);
      bond(x, py(1.04), TH, 64, 32, ['#373b43', '#353940', '#393d45'], '#2e3238', 3, 11);
      x.fillStyle = '#c3f73a';
      x.fillRect(0, py(1.12), TW, py(1.04) - py(1.12));
      x.fillStyle = '#f3efe8';
      x.fillRect(0, py(1.2), TW, 4);
    },
  },
  'wall-concrete': {
    low: '#878a8d', rail: '#b8bbbd',
    draw: (x) => {
      const rnd = seeded(3);
      x.fillStyle = '#a3a6a9';
      x.fillRect(0, 0, TW, TH);
      for (let i = 0; i < 220; i++) {
        x.fillStyle = rnd() < 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)';
        x.beginPath();
        x.arc(rnd() * TW, rnd() * TH, 2 + rnd() * 9, 0, Math.PI * 2);
        x.fill();
      }
      x.fillStyle = 'rgba(0,0,0,0.16)';
      x.fillRect(0, 0, 2, TH);
      x.fillRect(0, py(1.25), TW, 2);
      for (const hy of [0.62, 1.88]) for (const hx of [32, 96]) {
        x.fillStyle = 'rgba(255,255,255,0.18)';
        x.beginPath();
        x.arc(hx, py(hy), 5.5, 0, Math.PI * 2);
        x.fill();
        x.fillStyle = '#6f7275';
        x.beginPath();
        x.arc(hx, py(hy), 3.5, 0, Math.PI * 2);
        x.fill();
      }
    },
  },
  'wall-brick': {
    low: '#93432f', rail: '#3a3d44',
    draw: (x) => bond(x, 0, TH, 64, TH / 15, ['#b4553b', '#a84d35', '#bf5f40', '#9e4630', '#c46a48', '#b0573c'], '#d6c6b3', 4, 5),
  },
  'wall-tile': {
    low: '#cfd5d6', rail: '#ffffff',
    draw: (x) => {
      bond(x, 0, TH, 32, 16, ['#f1f3f1', '#eceeec', '#f4f5f3'], '#c3cacb', 2, 9);
      bond(x, py(1.125), py(1.0), 32, 16, ['#3fb0a5', '#45b8ac'], '#2f8e85', 2, 2);
    },
  },
  'wall-wood': {
    low: '#7b4f33', rail: '#5c3a25',
    draw: (x) => {
      const rnd = seeded(13);
      const tones = ['#b98353', '#c48d5c', '#ad774a', '#bf8a58'];
      for (let i = 0; i < 4; i++) {
        x.fillStyle = tones[i];
        x.fillRect(i * 32, 0, 32, TH);
        x.fillStyle = 'rgba(80,45,20,0.14)';
        for (let k = 0; k < 4; k++) x.fillRect(i * 32 + 4 + rnd() * 24, 0, 1.5, TH);
        x.fillStyle = 'rgba(60,30,10,0.45)';
        x.fillRect(i * 32, 0, 2, TH);
      }
    },
  },
  'wall-cream': classic('#f4ead9', '#e3cfb2', '#fff8ec', 'dots'),
  'wall-sage': classic('#d6e6cd', '#9fbf98', '#f4fbef', 'stripes'),
  'wall-peach': classic('#ffdccb', '#f2a98e', '#fff3ec', 'dots'),
  'wall-night': classic('#2f3a5f', '#1f2744', '#45527d', 'stars'),
  'wall-blush': classic('#ffdbe4', '#f2a7ba', '#fff2f6', 'hearts'),
};

function wallTexture(id: string): THREE.CanvasTexture {
  return canvasTex(TW, TH, (PAPERS[id] ?? PAPERS['wall-gym']).draw, [1, 1]);
}

interface Floor { draw: (x: CanvasRenderingContext2D) => void; edge: string; span?: number }
const FLOORS: Record<string, Floor> = {
  // Black gym rubber in square tiles, with a few grey and lime flecks.
  'floor-rubber': {
    edge: '#24262b',
    draw: (x) => {
      const rnd = seeded(21);
      x.fillStyle = '#303339';
      x.fillRect(0, 0, 128, 128);
      for (let i = 0; i < 700; i++) {
        const r = rnd();
        x.fillStyle = r < 0.45 ? '#3a3e45' : r < 0.92 ? '#272a2f' : r < 0.99 ? '#5d636c' : '#b5e33c';
        x.fillRect(rnd() * 128, rnd() * 128, 1.6, 1.6);
      }
      x.fillStyle = '#1d1f23';
      x.fillRect(0, 126, 128, 2);
      x.fillRect(126, 0, 2, 128);
    },
  },
  'floor-oak': {
    edge: '#a97446',
    draw: (x) => {
      const tones = ['#d8a774', '#d29e69', '#dcae7d', '#cf9a63'];
      for (let i = 0; i < 4; i++) {
        x.fillStyle = tones[i];
        x.fillRect(0, i * 32, 128, 32);
        x.fillStyle = 'rgba(90,50,20,0.25)';
        x.fillRect(0, i * 32 + 31, 128, 2);
        x.fillRect(((i * 53) % 96) + 16, i * 32, 2, 32);
      }
    },
  },
  // Sled turf, mown in stripes a tile wide.
  'floor-turf': {
    edge: '#3a7434', span: 2,
    draw: (x) => {
      const rnd = seeded(17);
      x.fillStyle = '#4f9f49';
      x.fillRect(0, 0, 128, 256);
      x.fillStyle = '#5aae53';
      x.fillRect(128, 0, 128, 256);
      for (let i = 0; i < 1600; i++) {
        x.fillStyle = rnd() < 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(0,40,0,0.12)';
        x.fillRect(rnd() * 256, rnd() * 256, 1.2, 3);
      }
      x.fillStyle = 'rgba(255,255,255,0.85)';
      x.fillRect(0, 0, 256, 3);
    },
  },
  'floor-concrete': {
    edge: '#8c8f92', span: 2,
    draw: (x) => {
      const rnd = seeded(29);
      x.fillStyle = '#b4b7ba';
      x.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 260; i++) {
        x.fillStyle = rnd() < 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.05)';
        x.beginPath();
        x.arc(rnd() * 256, rnd() * 256, 3 + rnd() * 16, 0, Math.PI * 2);
        x.fill();
      }
      x.fillStyle = 'rgba(0,0,0,0.22)';
      x.fillRect(0, 0, 256, 2);
      x.fillRect(0, 0, 2, 256);
    },
  },
  // Interlocking foam mats in two colours, with the jigsaw tabs showing.
  'floor-mats': {
    edge: '#24272c', span: 2,
    draw: (x) => {
      const A = '#2fb3a3', B = '#33373e';
      for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
        x.fillStyle = (i + j) % 2 ? B : A;
        x.fillRect(i * 128, j * 128, 128, 128);
      }
      // Along each square's right and lower edges, one tab pushes out and one of the neighbour's pushes
      // in. Tabs wrap round the texture's edges.
      const tab = (cx: number, cy: number, c: string) => {
        x.fillStyle = c;
        for (const ox of [0, 256, -256]) for (const oy of [0, 256, -256]) {
          x.beginPath();
          x.arc(cx + ox, cy + oy, 9, 0, Math.PI * 2);
          x.fill();
        }
      };
      for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
        const c = (i + j) % 2 ? B : A, other = c === A ? B : A;
        const ex = i * 128 + 128, ey = j * 128 + 128;
        tab(ex + 6, j * 128 + 36, c);
        tab(ex - 6, j * 128 + 92, other);
        tab(i * 128 + 36, ey + 6, c);
        tab(i * 128 + 92, ey - 6, other);
      }
    },
  },
  'floor-check': {
    edge: '#3a3d44',
    draw: (x) => {
      for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
        x.fillStyle = (i + j) % 2 ? '#3a3d44' : '#f3efe8';
        x.fillRect(i * 64, j * 64, 64, 64);
      }
    },
  },
  // Pale pink terrazzo, flecked with chips of pink, white, lilac, apricot and mint.
  'floor-terrazzo': {
    edge: '#d6a3b1', span: 2,
    draw: (x) => {
      const rnd = seeded(37);
      x.fillStyle = '#f7e0e6';
      x.fillRect(0, 0, 256, 256);
      const chips = ['#e98aa6', '#ffffff', '#c9b8f0', '#f2c38b', '#a8d5c2', '#d9667f'];
      for (let i = 0; i < 240; i++) {
        x.fillStyle = chips[Math.floor(rnd() * chips.length)];
        const cx = 6 + rnd() * 244, cy = 6 + rnd() * 244, r = 2 + rnd() * 4.5, a = rnd() * Math.PI;
        x.beginPath();
        for (let k = 0; k < 5; k++) {
          const t = a + (k / 5) * Math.PI * 2, rr = r * (0.6 + rnd() * 0.5);
          x.lineTo(cx + Math.cos(t) * rr, cy + Math.sin(t) * rr);
        }
        x.fill();
      }
      x.fillStyle = 'rgba(150,80,100,0.16)';
      x.fillRect(0, 0, 256, 2);
      x.fillRect(0, 0, 2, 256);
    },
  },
  'floor-mint': {
    edge: '#6fae97',
    draw: (x) => {
      x.fillStyle = '#bfe8d6';
      x.fillRect(0, 0, 128, 128);
      x.fillStyle = '#e8f7f0';
      x.fillRect(0, 0, 128, 4);
      x.fillRect(0, 62, 128, 4);
      x.fillRect(0, 0, 4, 128);
      x.fillRect(62, 0, 4, 128);
    },
  },
};

/** The room: a floor on a little plinth, and four walls that each come with a low stub, shown
 *  in place of the wall whenever it's between the camera and the room. */
export function buildShell(size: number, wallpaper: string, flooring: string): THREE.Group {
  const g = new THREE.Group();
  const fl = FLOORS[flooring] ?? FLOORS['floor-rubber'];
  const span = fl.span ?? 1;
  const ftex = canvasTex(128 * span, 128 * span, fl.draw, [size / span, size / span]);
  const floorTop = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshStandardMaterial({ map: ftex, roughness: 0.75 }));
  floorTop.rotation.x = -Math.PI / 2;
  floorTop.receiveShadow = true;
  g.add(floorTop);
  g.add(at(box(size + 0.36, 0.34, size + 0.36, fl.edge, 0.06), 0, -0.172, 0));
  g.add(at(box(size + 0.6, 0.12, size + 0.6, '#1c1e23', 0.05), 0, -0.4, 0));

  const paper = PAPERS[wallpaper] ?? PAPERS['wall-gym'];
  const walls: THREE.Group[] = [];
  for (let i = 0; i < 4; i++) {
    const w = new THREE.Group();
    const tex = wallTexture(wallpaper);
    tex.repeat.set(size, 1);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(size, WALL_H), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 }));
    face.receiveShadow = true;
    const full = group(
      at(box(size + 0.36, WALL_H, 0.16, paper.low, 0.03), 0, WALL_H / 2, -0.08),
      at(face, 0, WALL_H / 2, 0.002),
      at(box(size, 0.11, 0.035, paper.rail, 0.01), 0, 0.055, 0.017),
      at(box(size + 0.36, 0.05, 0.18, paper.rail, 0.02), 0, WALL_H + 0.02, -0.08),
    );
    const stub = group(at(box(size + 0.36, 0.22, 0.16, paper.low, 0.03), 0, 0.11, -0.08), at(box(size + 0.36, 0.04, 0.18, paper.rail, 0.015), 0, 0.23, -0.08));
    stub.visible = false;
    w.add(full, stub);
    w.userData = { full, stub };
    // 0 back (-z), 1 right (+x), 2 front (+z), 3 left (-x); each faces into the room.
    const h = size / 2;
    if (i === 0) at(w, 0, 0, -h, 0, 0, 0);
    if (i === 1) at(w, h, 0, 0, 0, -Math.PI / 2, 0);
    if (i === 2) at(w, 0, 0, h, 0, Math.PI, 0);
    if (i === 3) at(w, -h, 0, 0, 0, Math.PI / 2, 0);
    walls.push(w);
    g.add(w);
  }
  g.userData.walls = walls;
  g.traverse((o) => {
    if ((o as THREE.Mesh).isMesh && o !== floorTop) o.castShadow = true;
  });
  return g;
}

/** A small corner of room for a wallpaper or flooring thumbnail. */
export function buildSwatch(id: string): THREE.Group {
  const isFloor = id.startsWith('floor-');
  const shell = buildShell(2, isFloor ? 'wall-gym' : id, isFloor ? id : 'floor-rubber');
  const walls = shell.userData.walls as THREE.Group[];
  walls[1].visible = walls[2].visible = false;
  return shell;
}

// ---------- Items by id ----------

export interface ItemCtx {
  cabinet: CabinetShelf[]; // the trophy cabinet, shelf by shelf
  rankColor: string;
  rankTitle: string;
  level: number;
  flameTier: number; // the best streak's flame: 0 Spark, 1 Flame … 4 Eternal
  bestStreak: number; // weeks
  stations: Partial<Record<StationId, StationLook>>; // each earned machine's frame and load
  time: DayTime; // the light when the room opened: lamps, signs and the window follow it
  board: Board | null; // the next workout, on the whiteboard; null with no routines yet
  month: Month; // this month's gym days, on the calendar
}

const STATION_MODELS: Record<StationId, (c: string, t: Trim, l: StationLook) => THREE.Group> = {
  press: pressMachine, cable: cableTower, rack: squatRack, dumbbells: dumbbellRack, legpress: legPress, legs: gluteMachine,
  pullup: pullupTower, kettlebells: kettlebellStand, mat: floorMat, bench: benchPress, platform: deadliftPlatform,
  dbbench: adjustableBench, pecdeck: pecDeck, pulldown: latPulldown, row: seatedRow, legext: legExtension, legcurl: legCurl,
  hip: hipMachine, calf: calfRaise,
};

const MODELS: Record<string, (c: string) => THREE.Group> = {
  'plant-cactus': cactus, 'plant-monstera': monstera, 'plant-tree': fluffyTree,
  'rug-round': roundRug, 'rug-stripe': stripeRug, 'rug-big': bigRug, beanbag, bench: woodBench, lamp: floorLamp, cooler: waterCooler, fridge,
  'zone-rubber': rubberTiles, 'zone-platform': liftingPlatform, 'zone-turf': turfLane, 'zone-track': trackCorner,
  'spin-bike': spinBike, treadmill, rower, shakes: shakeStation, mate: mateSet, flag: argentineFlag, scarf: footballScarf,
  boba: bubbleTea, reformer, yoga: yogaMat, 'pastel-dbs': pastelDumbbells, tulips, 'rug-heart': heartRug,
  ball: gymBall, speaker, bag: punchingBag, plyo: plyoBoxes, lockers, ropes: battleRopes,
  window: windowFrame, clock: wallClock, poster, painting, 'plant-shelf': plantShelf, neon: neonBolt, mirror,
  stairs: stairClimber, sled: pushSled, scale: weighScale, hoop: basketballHoop, 'pr-bell': recordBell,
  'pet-cat': petCat, 'pet-dog': petDog, 'pet-capy': petCapybara,
  'xmas-tree': christmasTree, gifts: (c) => presents(c), wreath,
};

/** Builds one item. Earned things read the game through `ctx`: the shelf shows your trophies, the
 *  banner your rank, the torch your best streak, and each machine its best medal (the frame) and your
 *  heaviest set on it (the plates). A machine you haven't earned shows a bronze frame and no load. */
/** What Bro does with something he stands beside: a drink, a weight for each hand or one for both. With `face` he
 *  turns to it; otherwise he looks at you. */
export interface Gear { act?: Act; face?: boolean; drink?: Drink; each?: () => THREE.Object3D; both?: () => THREE.Object3D }
export function gearFor(id: string, color: string, look?: StationLook): Gear | null {
  const drink = drinkFor(id, color);
  if (drink) return { drink };
  if (id === 'station-dbbench') return { each: () => dumbbell(0.03 + 0.012 * Math.sqrt(Math.max(1, look?.kg ?? 5)), shade(color, -0.12)) };
  if (id === 'station-dumbbells') return { act: 'curl', each: () => dumbbell(0.075, color) };
  if (id === 'pastel-dbs') return { act: 'curl', each: () => dumbbell(0.06, '#a8e6cf') };
  if (id === 'station-kettlebells') return { act: 'swing', both: () => at(bell(color, 0.34), 0, -0.34, 0) };
  if (id === 'selfie-mirror' || id === 'mirror') return { act: 'flex' };
  if (id === 'bag') return { act: 'punch', face: true };
  return null;
}

export function buildItem(id: string, color: string, ctx: ItemCtx, on = true): THREE.Group {
  const g = buildModel(id, color, ctx, on);
  // Rugs, floor pieces and paint lie flat: their pictures look down on them, so a word can be read.
  const mount = ITEM.get(id)?.mount;
  if (mount === 'rug' || mount === 'paint') g.userData.flat = true;
  return g;
}

function buildModel(id: string, color: string, ctx: ItemCtx, on: boolean): THREE.Group {
  if (id.startsWith('paint-')) return paintedWord(ZONES[id.slice(6) as Zone]?.word ?? '', color);
  if (id.startsWith('station-')) {
    const s = id.slice(8) as StationId;
    const l = ctx.stations[s] ?? { tier: 0 };
    return STATION_MODELS[s](color, TRIMS[Math.max(0, Math.min(TRIMS.length - 1, l.tier))], l);
  }
  if (id === 'trophy-shelf') return trophyCabinet(color, ctx.cabinet);
  if (id.startsWith('poster-')) return motivationalPoster(id, color);
  if (id === 'banner') return rankBanner(ctx.rankColor, ctx.level, ctx.rankTitle);
  if (id === 'torch') return torch(ctx.flameTier, ctx.bestStreak);
  if (id === 'board') return whiteboard(color, ctx.board);
  if (id === 'calendar') return wallCalendar(color, ctx.month);
  if (id === 'led-strip') return ledStrip(color, on, ctx.time);
  if (id === 'spots') return trackLights(color, on, ctx.time);
  if (id === 'neon-bro') return neonBro(color, on, ctx.time);
  if (id === 'disco') return discoBall(color, on, ctx.time);
  if (id === 'vending') return vendingMachine(color, ctx.time);
  if (id === 'lamp') return floorLamp(color, on, ctx.time);
  if (id === 'neon') return neonBolt(color, on, ctx.time);
  if (id === 'neon-heart') return neonHeart(color, on, ctx.time);
  if (id === 'selfie-mirror') return selfieMirror(color, on, ctx.time);
  if (id === 'window') return windowFrame(color, ctx.time);
  if (id === 'xmas-grand') return grandTree(color, on, ctx.time);
  if (id === 'xmas-lights') return stringLights(color, on, ctx.time);
  return (MODELS[id] ?? cactus)(color);
}
