// The small things: cups, thermos and weights. The models stand them on their tables and racks, and Bro picks up
// one just like it.
import * as THREE from 'three';
import type { Drink } from './actor';
import { at, ball, box, canvasTex, CHROME, cyl, group, mesh, ring, rodX, SHINY, WHITE } from './kit';

/** A hex-headed pair-of-a-kind, `r` thick, its handle along x. */
export function dumbbell(r: number, color: string): THREE.Group {
  const g = group(at(rodX(0.016, 0.16 + r, CHROME, SHINY), 0, 0, 0));
  for (const s of [-1, 1]) g.add(at(rodX(r, 0.06 + r * 0.4, color, undefined, 6), s * (0.08 + r * 0.45), 0, 0));
  return g;
}

/** The gourd, with a silver rim, the yerba heaped up and the bombilla leaning out over the back. */
export function mateCup(): THREE.Group {
  const gourd = at(ball(0.1, '#7a4a2a', { rough: 0.6 }, 22), 0, 0.1, 0);
  gourd.scale.set(1, 1.1, 1);
  return group(
    gourd,
    at(cyl(0.068, 0.072, 0.05, '#6a3f22', { rough: 0.6 }), 0, 0.2, 0),
    at(ring(0.068, 0.009, CHROME, Math.PI * 2, SHINY), 0, 0.225, 0, Math.PI / 2),
    at(cyl(0.06, 0.064, 0.02, '#8aa23e', { rough: 0.95 }), 0, 0.225, 0),
    at(cyl(0.008, 0.008, 0.24, CHROME, SHINY, 8), 0, 0.31, -0.04, -0.35),
    at(box(0.014, 0.014, 0.05, CHROME, 0.004, SHINY), 0, 0.425, -0.095, 0.35),
  );
}

/** A thermos: a tall body, a dark cap, its pouring spout and a handle. */
export function thermos(c: string): THREE.Group {
  return group(
    at(cyl(0.07, 0.07, 0.36, c, { rough: 0.3, metal: 0.5 }), 0, 0.18, 0),
    at(cyl(0.055, 0.066, 0.07, '#2a2c31'), 0, 0.395, 0),
    at(box(0.05, 0.025, 0.035, '#2a2c31', 0.008), 0, 0.41, 0.06),
    at(ring(0.045, 0.012, '#2a2c31', Math.PI), -0.08, 0.27, 0, 0, 0, Math.PI / 2),
  );
}

/** Bubble tea: the straw through a domed lid, and pearls bulging round the bottom, so they read as pearls and not a
 *  dark band. */
export function bobaCup(tea: string, straw: string): THREE.Group {
  const cup = group(
    at(cyl(0.064, 0.056, 0.06, '#3b2418', { rough: 0.4 }, 18), 0, 0.03, 0),
    at(cyl(0.07, 0.064, 0.16, tea, { rough: 0.35 }, 18), 0, 0.14, 0),
    at(cyl(0.074, 0.074, 0.014, WHITE, { rough: 0.3 }, 18), 0, 0.225, 0),
    at(mesh(new THREE.SphereGeometry(0.068, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2), '#f6fbff', { rough: 0.15, opacity: 0.7 }), 0, 0.23, 0),
    at(cyl(0.015, 0.015, 0.25, straw, { rough: 0.4 }, 10), 0.016, 0.33, 0, 0, 0, -0.16),
  );
  for (let k = 0; k < 9; k++) {
    const a = (k / 9) * Math.PI * 2;
    cup.add(at(ball(0.017, '#2b1a12', { rough: 0.3 }, 8), Math.sin(a) * 0.056, 0.022 + (k % 2) * 0.022, Math.cos(a) * 0.056));
  }
  return cup;
}

export function shaker(cap: string): THREE.Group {
  return group(
    at(cyl(0.045, 0.04, 0.2, '#e9eef2', { rough: 0.25, opacity: 0.8 }), 0, 0.1, 0),
    at(cyl(0.048, 0.048, 0.05, cap, { rough: 0.4 }), 0, 0.225, 0),
    at(cyl(0.012, 0.016, 0.04, cap), 0.02, 0.27, 0),
  );
}

const paperCup = (c: string) => group(
  at(cyl(0.062, 0.046, 0.15, WHITE, { rough: 0.8 }, 20), 0, 0.075, 0),
  at(cyl(0.0595, 0.054, 0.045, c, { rough: 0.8 }, 20), 0, 0.075, 0),
  at(cyl(0.054, 0.054, 0.006, '#bfe4ff', { rough: 0.1 }, 20), 0, 0.149, 0),
);
const can = (c: string) => group(
  at(cyl(0.05, 0.05, 0.17, c, { rough: 0.35, metal: 0.2 }, 20), 0, 0.095, 0),
  at(cyl(0.04, 0.05, 0.02, CHROME, SHINY, 20), 0, 0.19, 0),
  at(cyl(0.05, 0.04, 0.02, CHROME, SHINY, 20), 0, 0.01, 0),
  at(cyl(0.0515, 0.0515, 0.05, WHITE, { rough: 0.5 }, 20), 0, 0.1, 0),
);
const big = (g: THREE.Group, k: number) => {
  g.scale.setScalar(k);
  return group(g);
};
const oneOf = <T>(list: T[]) => list[Math.floor(Math.random() * list.length)];

/** What Bro drinks from this, if it's somewhere to get a drink. `color` is the thing's own. */
export function drinkFor(item: string, color: string): Drink | null {
  if (item === 'mate') return { cup: mateCup(), tip: [0, 0.43, -0.11], tilt: 0, lean: 0.35, hold: 0.1, steam: true, left: thermos(color) };
  if (item === 'boba') return { cup: big(bobaCup(...oneOf<[string, string]>([['#d9b48f', '#ff8fb1'], ['#c3a2e8', '#7cc6ff'], ['#ffb7c9', '#c3f73a']])), 0.95), tip: [0.035, 0.43, 0], tilt: -0.22, lean: 0.25, hold: 0.13 };
  if (item === 'shakes') return { cup: big(shaker(oneOf(['#c3f73a', '#ff6fb5'])), 1.25), tip: [0.02, 0.36, -0.01], tilt: -1.15, lean: 1, hold: 0.13 };
  if (item === 'cooler') return { cup: big(paperCup(color), 1.15), tip: [0, 0.17, -0.07], tilt: -0.85, lean: 0.9, hold: 0.09 };
  if (item === 'fridge') return { cup: big(can(oneOf(['#ff9fb2', '#c3f73a', '#ffd166', '#7cc6ff', '#b99cff'])), 1.1), tip: [0, 0.21, -0.04], tilt: -0.95, lean: 1, hold: 0.1 };
  if (item === 'vending') return { cup: big(can(oneOf(['#ff6fb5', '#7cc6ff', '#c3f73a', '#ff8f7a'])), 1.1), tip: [0, 0.21, -0.04], tilt: -0.95, lean: 1, hold: 0.1 };
  return null;
}

/** Something light that floats up and fades: a heart, the steam off a mate, a snore. It always faces you. */
export type Puff = 'heart' | 'steam' | 'z';
export function puff(kind: Puff): THREE.Sprite {
  const tex = canvasTex(64, 64, (x) => {
    x.translate(32, 32);
    if (kind === 'heart') {
      x.translate(0, 2);
      x.scale(1.5, 1.5);
      x.fillStyle = '#ff5f8f';
      x.beginPath();
      x.moveTo(0, 14);
      x.bezierCurveTo(-26, -4, -14, -22, 0, -9);
      x.bezierCurveTo(14, -22, 26, -4, 0, 14);
      x.fill();
    } else if (kind === 'steam') {
      const fade = x.createRadialGradient(0, 0, 0, 0, 0, 28);
      fade.addColorStop(0, 'rgba(255,255,255,.75)');
      fade.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = fade;
      x.fillRect(-32, -32, 64, 64);
    } else {
      x.font = '900 50px "Arial Rounded MT Bold", Arial, sans-serif';
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      x.lineWidth = 9;
      x.lineJoin = 'round';
      x.strokeStyle = '#1b1d22';
      x.strokeText('z', 0, -4);
      x.fillStyle = '#ffffff';
      x.fillText('z', 0, -4);
    }
  });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
  s.scale.setScalar(kind === 'heart' ? 0.26 : kind === 'steam' ? 0.2 : 0.17);
  s.renderOrder = 3;
  s.raycast = () => {};
  return s;
}
