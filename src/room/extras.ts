// More things for Bro's gym: the board, calendar and bell that make it useful, lights, pets and toys. Built
// from the same kit as models.ts, which hands these out by id. The parts that move say so in their userData
// (see kit.ts), and scene.ts plays them.
import * as THREE from 'three';
import {
  at, ball, box, canvasTex, CHROME, cyl, discZ, extrude, FRAME, glow, GLOW_BY_TIME, GRIP, grip, group, IRONY, mat, moving, pill,
  ring, rodX, running, seat, shade, SHINY, spinning, swinging, tube, unlit, wash, WHITE,
} from './kit';
import type { Board, Month } from './plan';
import type { DayTime } from './room';

const HAND = '"Marker Felt", "Segoe Print", "Bradley Hand", "Comic Sans MS", cursive';
const PLAIN = '"Arial Rounded MT Bold", "Helvetica Neue", Arial, sans-serif';

/** Writes `s` cut to `w`, with an ellipsis if it doesn't fit. */
function fitText(x: CanvasRenderingContext2D, s: string, px: number, py: number, w: number) {
  let t = s;
  while (t.length > 1 && x.measureText(t).width > w) t = t.slice(0, -2).trimEnd() + '…';
  x.fillText(t, px, py);
}

/** A flat sheet with a drawing on it, `W` units across. `dense` is how many pixels each of those gets: more for what
 *  you can bring up close and read. */
function sheet(w: number, h: number, W: number, draw: (x: CanvasRenderingContext2D, W: number, H: number) => void, rough = 0.6, dense = 1): THREE.Mesh {
  const H = Math.round((W * h) / w);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: canvasTex(Math.round(W * dense), Math.round(H * dense), (x) => {
    x.scale(dense, dense);
    draw(x, W, H);
  }), roughness: rough }));
  m.receiveShadow = true;
  return m;
}

// ---------- The useful wall ----------

/** A whiteboard with your next workout in marker, an exercise a line with its target. The colour is the frame. */
export function whiteboard(c: string, b: Board | null): THREE.Group {
  const face = sheet(1.72, 0.98, 768, (x, W, H) => {
    x.fillStyle = '#fbfcfd';
    x.fillRect(0, 0, W, H);
    // The ghost of last week's workout, never quite wiped off.
    x.strokeStyle = 'rgba(90,110,140,0.05)';
    x.lineWidth = 16;
    for (const [x0, y0, x1, y1] of [[60, 330, 420, 250], [380, 400, 700, 330], [90, 160, 330, 120]]) {
      x.beginPath();
      x.moveTo(x0, y0);
      x.quadraticCurveTo((x0 + x1) / 2, y0 - 60, x1, y1);
      x.stroke();
    }
    x.textBaseline = 'middle';
    if (!b) {
      x.fillStyle = '#2563c9';
      x.textAlign = 'center';
      x.font = `700 52px ${HAND}`;
      x.fillText('What’s the plan?', W / 2, H * 0.4);
      x.fillStyle = '#5b6470';
      x.font = `400 34px ${HAND}`;
      x.fillText('Tap to make a routine', W / 2, H * 0.6);
      return;
    }
    x.fillStyle = '#2563c9';
    x.textAlign = 'left';
    x.font = `700 46px ${HAND}`;
    fitText(x, b.title, 34, 48, W - 68);
    x.strokeStyle = '#2563c9';
    x.lineWidth = 4;
    x.lineCap = 'round';
    x.beginPath();
    x.moveTo(34, 82);
    x.quadraticCurveTo(W * 0.3, 74, W * 0.62, 82);
    x.stroke();
    const rows = b.lines.length + (b.more ? 1 : 0);
    const step = Math.min(56, (H - 112) / Math.max(1, rows));
    const size = Math.min(34, step * 0.74);
    b.lines.forEach(([name, target], i) => {
      const y = 112 + step * (i + 0.5);
      x.strokeStyle = '#2a2f38';
      x.lineWidth = 3;
      x.strokeRect(36, y - size * 0.36, size * 0.68, size * 0.68);
      x.fillStyle = '#c23b3f';
      x.textAlign = 'right';
      x.font = `700 ${size}px ${HAND}`;
      x.fillText(target, W - 34, y);
      const w = x.measureText(target).width;
      x.fillStyle = '#2a2f38';
      x.textAlign = 'left';
      x.font = `400 ${size}px ${HAND}`;
      fitText(x, name, 36 + size, y, W - 36 - size - 34 - w - 24);
    });
    if (b.more) {
      x.fillStyle = '#5b6470';
      x.fillText(`and ${b.more} more`, 36 + size, 112 + step * (rows - 0.5));
    }
  }, 0.35, 1.8);
  const g = group(at(box(1.84, 1.1, 0.04, c, 0.02, { rough: 0.35, metal: 0.4 }), 0, 0, 0.02), at(face, 0, 0, 0.0415));
  // The tray, with a marker in each colour and the wiper.
  g.add(at(box(1.1, 0.03, 0.09, c, 0.01, { rough: 0.35, metal: 0.4 }), 0, -0.55, 0.075));
  ['#2563c9', '#c23b3f', '#2a2f38'].forEach((col, i) => g.add(at(rodX(0.014, 0.14, col, undefined, 10), -0.4 + i * 0.19, -0.522, 0.09)));
  g.add(at(box(0.17, 0.045, 0.06, '#3a3d44', 0.012), 0.34, -0.513, 0.08));
  return g;
}

/** This month on the wall, every gym day ticked and today ringed. The colour is the header. */
export function wallCalendar(c: string, m: Month): THREE.Group {
  const page = sheet(0.74, 0.86, 384, (x, W, H) => {
    x.fillStyle = '#fffdf8';
    x.fillRect(0, 0, W, H);
    x.fillStyle = c;
    x.fillRect(0, 0, W, 84);
    x.fillStyle = '#ffffff';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.font = `900 44px ${PLAIN}`;
    fitText(x, m.title.toUpperCase(), W / 2, 45, W - 30);
    const cw = (W - 28) / 7, top = 126, rh = (H - top - 12) / 6;
    x.font = `700 20px ${PLAIN}`;
    x.fillStyle = '#8a8f98';
    'MTWTFSS'.split('').forEach((d, i) => x.fillText(d, 14 + cw * (i + 0.5), 106));
    const done = new Set(m.done);
    for (let d = 1; d <= m.days; d++) {
      const k = m.lead + d - 1;
      const px = 14 + cw * ((k % 7) + 0.5), py = top + rh * (Math.floor(k / 7) + 0.5);
      if (done.has(d)) {
        x.fillStyle = '#c3f73a';
        x.beginPath();
        x.arc(px, py, rh * 0.45, 0, Math.PI * 2);
        x.fill();
      }
      x.fillStyle = done.has(d) || d === m.today ? '#15171b' : '#6d737d';
      x.font = `${done.has(d) || d === m.today ? 900 : 500} 23px ${PLAIN}`;
      x.fillText(String(d), px, py + 1);
      if (d === m.today) {
        x.strokeStyle = '#e5484d';
        x.lineWidth = 4;
        x.beginPath();
        x.ellipse(px, py, rh * 0.5, rh * 0.46, -0.2, 0.3, Math.PI * 2.2);
        x.stroke();
      }
    }
  }, 0.9, 2.4);
  const g = group(at(box(0.76, 0.88, 0.016, '#e9e4da', 0.004), 0, 0, 0.008), at(page, 0, 0, 0.017));
  g.add(at(rodX(0.014, 0.7, CHROME, SHINY), 0, 0.445, 0.02)); // the wire along the top, and its nail
  g.add(at(discZ(0.02, 0.04, '#3a3d44'), 0, 0.47, 0.02));
  return g;
}

/** A brass bell on a wooden plaque, for a new record. Ring it. */
export function recordBell(): THREE.Group {
  const brass = { rough: 0.22, metal: 0.8 };
  const pts = [[0.03, 0.2], [0.09, 0.19], [0.12, 0.14], [0.135, 0.02], [0.17, -0.06], [0.2, -0.09], [0.19, -0.11], [0.15, -0.09]].map(([x, y]) => new THREE.Vector2(x, y));
  const dome = new THREE.Mesh(new THREE.LatheGeometry(pts, 32), new THREE.MeshStandardMaterial({ color: '#f0b93a', roughness: 0.22, metalness: 0.8, side: THREE.DoubleSide }));
  dome.castShadow = true;
  const plaque = sheet(0.46, 0.13, 256, (x, W, H) => {
    x.fillStyle = '#f5c451';
    x.fillRect(0, 0, W, H);
    x.fillStyle = '#4a2f12';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.font = `900 42px ${PLAIN}`;
    x.fillText('RECORD', W / 2, H / 2 + 2);
  }, 0.3);
  const g = group(
    seat(-0.5, -1.55, 0.66, { free: true, out: true }), // on the floor under it, a hand on the rope
    at(box(0.62, 0.78, 0.045, '#8a5a3b', 0.04), 0, 0, 0.022),
    at(plaque, 0, -0.29, 0.0465),
    at(box(0.09, 0.09, 0.03, '#f0b93a', 0.02, brass), 0, 0.28, 0.055),
    at(box(0.045, 0.045, 0.24, '#f0b93a', 0.02, brass), 0, 0.28, 0.16),
    swinging([0, 0.28, 0.26], { rz: 0.6 },
      at(ring(0.03, 0.01, '#f0b93a', Math.PI * 2, brass), 0, 0.255, 0.26),
      at(dome, 0, 0.04, 0.26),
      at(cyl(0.012, 0.012, 0.24, '#8a6a1e', brass, 8), 0, 0.08, 0.26),
      at(ball(0.042, '#8a6a1e', brass), 0, -0.07, 0.26),
      at(cyl(0.012, 0.012, 0.18, '#e5484d', undefined, 8), 0, -0.19, 0.26), // the rope you pull
      at(ball(0.026, '#e5484d'), 0, -0.29, 0.26),
      grip(1, 0, -0.27, 0.28),
    ),
  );
  return g;
}

/** A clock hand, drawn pointing at 12 and turned to the time by the scene. */
export function hand(kind: 'h' | 'm', len: number, w: number, z: number): THREE.Group {
  const g = at(group(at(box(w, len, 0.01, '#2a2c31', 0.004), 0, len / 2 - 0.02, 0)), 0, 0, z);
  g.userData.hand = kind;
  g.rotation.z = kind === 'h' ? 0.97 : -1.05; // ten past ten, as every clock in a shop window
  return g;
}

// ---------- Lights ----------

const lit = (c: string, on: boolean, time: DayTime, k = 1) => (on ? { glow: c, gi: (time === 'day' ? 1.5 : 2.3) * k, rough: 0.3 } : { rough: 0.5 });

/** A strip of LEDs along the top of the wall, washing it in colour. */
export function ledStrip(c: string, on: boolean, time: DayTime): THREE.Group {
  const g = group(
    at(box(1.98, 0.05, 0.035, '#26282e', 0.01), 0, 0.02, 0.018),
    at(box(1.94, 0.022, 0.02, on ? c : unlit(c), 0.006, lit(c, on, time)), 0, -0.012, 0.03),
  );
  if (on) g.add(at(wash(2.1, 1.9, c, Math.min(1, GLOW_BY_TIME[time] * 1.7)), 0, -0.95, 0.004));
  return g;
}

/** A track with three spotlights aimed down the wall, one warm pool each. The colour is the metal. */
export function trackLights(c: string, on: boolean, time: DayTime): THREE.Group {
  const g = group(at(box(1.8, 0.045, 0.05, c, 0.012, IRONY), 0, 0.06, 0.13));
  for (const s of [-1, 1]) g.add(at(box(0.05, 0.05, 0.14, c, 0.012, IRONY), s * 0.8, 0.06, 0.06));
  for (const x of [-0.6, 0, 0.6]) {
    g.add(at(cyl(0.012, 0.012, 0.08, c, IRONY, 8), x, 0.01, 0.13));
    const can = group(at(cyl(0.045, 0.06, 0.15, c, IRONY, 18), 0, 0, 0), at(cyl(0.05, 0.05, 0.012, on ? '#fff3d0' : '#77746c', lit('#ffe0a0', on, time), 18), 0, -0.077, 0));
    g.add(at(can, x, -0.06, 0.12, 0.35));
    if (on) g.add(at(wash(0.75, 1.55, '#ffd9a0', Math.min(1, GLOW_BY_TIME[time] * 1.5), true), x, -0.9, 0.0045));
  }
  return g;
}

const P2 = (pts: [number, number][]) => pts.map(([x, y]) => new THREE.Vector3((x - 60) * 0.0062, (70 - y) * 0.0062, 0));
/** One neon tube through points in Bro's own 120 × 120 drawing. */
function neonTube(pts: THREE.Vector3[], closed: boolean, r: number, c: string, on: boolean, time: DayTime): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3(pts, closed, 'centripetal');
  const m = new THREE.Mesh(new THREE.TubeGeometry(curve, Math.max(12, pts.length * 5), r, 8, closed), mat(on ? c : unlit(c), lit(c, on, time)));
  return at(m, 0, 0, 0.05);
}

/** Bro himself in neon: his outline in the colour, his band and face in others. */
export function neonBro(c: string, on: boolean, time: DayTime): THREE.Group {
  // The same outline as components/Bro.tsx, sampled.
  const body: [number, number][] = [];
  const arc = (cx: number, cy: number, r: number, a0: number, a1: number, n = 7) => {
    for (let i = 0; i <= n; i++) {
      const a = a0 + ((a1 - a0) * i) / n;
      body.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
    }
  };
  arc(53, 80, 34, Math.PI, 1.5 * Math.PI);
  arc(67, 80, 34, 1.5 * Math.PI, 2 * Math.PI);
  arc(79, 92, 22, 0, 0.5 * Math.PI, 5);
  arc(41, 92, 22, 0.5 * Math.PI, Math.PI, 5);
  const handle: [number, number][] = [[36, 50], [36, 39], [39.5, 30], [48, 26], [60, 26], [72, 26], [80.5, 30], [84, 39], [84, 50]];
  const band = c === '#ff6fb5' ? '#c3f73a' : '#ff6fb5', face = '#fff6e0';
  const g = group(
    at(box(0.72, 0.78, 0.03, '#26282e', 0.03), 0, 0, 0.015),
    neonTube(P2(body), true, 0.014, c, on, time),
    neonTube(P2(handle), false, 0.014, c, on, time),
    neonTube(P2([[22, 64], [40, 65], [60, 65.5], [80, 65], [98, 64]]), false, 0.012, band, on, time),
    neonTube(P2([[38, 78], [46, 81], [53, 85]]), false, 0.01, face, on, time),
    neonTube(P2([[82, 78], [74, 81], [67, 85]]), false, 0.01, face, on, time),
    neonTube(P2([[50, 96], [55, 100], [60, 101], [65, 100], [70, 96]]), false, 0.01, face, on, time),
  );
  for (const x of [-0.086, 0.086]) g.add(at(ball(0.017, on ? face : unlit(face), lit(face, on, time), 10), x, -0.11, 0.05));
  if (on) g.add(at(glow(1.7, c, GLOW_BY_TIME[time] * 1.1, 'flat'), 0, 0, 0.034));
  return g;
}

/** A mirror ball hanging from a stand, throwing coloured dots across the floor while it's on. The scene turns
 *  it when you tap it or play music, and hides the dots that would land outside the room. */
export function discoBall(c: string, on: boolean, time: DayTime): THREE.Group {
  const tiles = new THREE.Mesh(new THREE.SphereGeometry(0.25, 20, 13), new THREE.MeshStandardMaterial({ color: c, roughness: 0.12, metalness: 0.9, flatShading: true }));
  tiles.castShadow = true;
  const ballG = spinning([0, 1.55, 0.05], 0.3, at(tiles, 0, 1.55, 0.05), at(cyl(0.05, 0.05, 0.04, GRIP, undefined, 14), 0, 1.8, 0.05));
  // Little lit tiles, so it twinkles.
  if (on) for (let i = 0; i < 16; i++) {
    const a = i * 2.4, y = -0.8 + (i / 15) * 1.6, r = Math.sqrt(1 - y * y) * 0.248;
    ballG.children[0].add(at(ball(0.017, '#ffffff', { glow: ['#ffffff', '#ff8fd0', '#8fe3ff', '#ffe08f'][i % 4], gi: 2 }, 6), Math.cos(a) * r, 1.55 + y * 0.248, 0.05 + Math.sin(a) * r));
  }
  const g = group(
    at(cyl(0.24, 0.28, 0.06, FRAME, IRONY, 28), 0, 0.03, -0.2),
    at(cyl(0.022, 0.022, 2.05, FRAME, IRONY, 12), 0, 1.05, -0.2),
    at(box(0.045, 0.045, 0.32, FRAME, 0.015, IRONY), 0, 2.06, -0.07),
    at(cyl(0.006, 0.006, 0.26, CHROME, SHINY, 6), 0, 1.93, 0.05),
    ballG,
  );
  ballG.userData.axis = 'y';
  if (on) {
    const rays = spinning([0, 0, 0], -0.07);
    rays.userData.axis = 'y';
    const COLORS = ['#ff5fa8', '#5fd3ff', '#c3f73a', '#ffb347', '#b48cff'];
    const k = Math.min(1, GLOW_BY_TIME[time] * 1.5);
    for (let i = 0; i < 26; i++) {
      const a = i * 2.39996, r = 0.55 + Math.sqrt(i / 26) * 2.7;
      const d = at(glow(0.3 + (i % 3) * 0.07, COLORS[i % COLORS.length], k, 'flat'), Math.cos(a) * r, 0.045, Math.sin(a) * r, -Math.PI / 2);
      d.userData.inside = true;
      rays.children[0].add(d);
    }
    g.add(rays);
  }
  return g;
}

// ---------- Gym extras ----------

/** A stair climber: steps that roll down under your feet, between two rails. The colour is the frame. You get on
 *  from the front, so the whole staircase shows. */
export function stairClimber(c: string): THREE.Group {
  const g = group(at(box(0.8, 0.1, 1.5, '#2a2c31', 0.03), 0, 0.05, -0.05));
  for (const s of [-1, 1]) {
    // The sloped side panel, and a rail that follows it up to the screen.
    const side = new THREE.Shape();
    side.moveTo(-0.72, 0);
    side.lineTo(0.68, 0);
    side.lineTo(0.68, 0.98);
    side.lineTo(0.38, 0.98);
    side.lineTo(-0.72, 0.24);
    side.closePath();
    g.add(at(group(at(extrude(side, 0.05, c, { rough: 0.4 }), 0, 0, -0.025)), s * 0.36, 0.08, -0.04, 0, -Math.PI / 2));
    g.add(tube([[s * 0.36, 0.26, -0.7], [s * 0.36, 1.0, -0.62], [s * 0.36, 1.32, -0.1], [s * 0.36, 1.62, 0.5]], 0.024, CHROME, SHINY));
    g.add(at(box(0.05, 0.7, 0.05, FRAME, 0.015, IRONY), s * 0.36, 1.33, 0.56));
  }
  const steps: THREE.Object3D[] = [];
  for (let i = 0; i < 4; i++) steps.push(at(box(0.62, 0.05, 0.27, '#3a3d44', 0.012, { rough: 0.9 }), 0, 0.3 + i * 0.2, -0.5 + i * 0.26), at(box(0.62, 0.02, 0.03, '#ffd166', 0.004), 0, 0.322 + i * 0.2, -0.625 + i * 0.26));
  // Dark behind the steps, so they read as one staircase and not as shelves.
  g.add(at(box(0.66, 0.06, 1.3, '#17181b', 0.02), 0, 0.53, -0.09, -0.655));
  g.add(running([0, -0.2, -0.26], ...steps));
  g.add(seat(0, 0.54, -0.26, { k: 0.64, act: 'run' }));
  g.add(at(box(0.74, 0.05, 0.05, FRAME, 0.015, IRONY), 0, 1.6, 0.56));
  g.add(at(box(0.56, 0.3, 0.07, '#1e2025', 0.03), 0, 1.74, 0.55, 0.45));
  g.add(at(box(0.3, 0.13, 0.01, '#7cc6ff', 0.004, { glow: '#7cc6ff', gi: 0.7 }), 0, 1.76, 0.505, 0.45));
  return group(at(g, 0, 0, 0, 0, Math.PI));
}

/** A push sled: two skis, two tall poles and a stack of plates. The colour is the plates. */
export function pushSled(c: string): THREE.Group {
  const steel = { rough: 0.4, metal: 0.4 };
  const parts: THREE.Object3D[] = [];
  for (const s of [-1, 1]) {
    parts.push(at(box(0.09, 0.05, 1.05, FRAME, 0.02, steel), s * 0.3, 0.03, 0.2));
    parts.push(at(box(0.09, 0.05, 0.2, FRAME, 0.02, steel), s * 0.3, 0.075, 0.77, -0.55)); // the ski's tip, turned up
    parts.push(at(cyl(0.028, 0.028, 1.05, CHROME, SHINY, 14), s * 0.3, 0.56, -0.24));
    parts.push(at(cyl(0.036, 0.036, 0.34, GRIP, undefined, 14), s * 0.3, 0.9, -0.24));
  }
  for (const z of [-0.24, 0.24, 0.6]) parts.push(at(box(0.62, 0.05, 0.09, FRAME, 0.02, steel), 0, 0.075, z));
  parts.push(at(box(0.3, 0.04, 0.62, FRAME, 0.02, steel), 0, 0.1, 0.3));
  parts.push(at(cyl(0.028, 0.028, 0.5, CHROME, SHINY, 14), 0, 0.35, 0.3));
  for (const [y, r, col] of [[0.15, 0.24, c], [0.205, 0.24, c], [0.255, 0.17, shade(c, 0.12)], [0.298, 0.13, WHITE]] as const) parts.push(at(cyl(r, r, 0.048, col, { rough: 0.5 }, 32), 0, y, 0.3));
  parts.push(grip(1, 0.3, 0.92, -0.26), grip(-1, -0.3, 0.92, -0.26), seat(0, 0, -0.76, { k: 0.85, rx: 0.16, act: 'push' }));
  return group(moving([0, 0, 0], [{ z: 0.3 }], ...parts));
}

/** A weigh-in scale: somewhere to stand and a big round dial on a post. */
export function weighScale(c: string): THREE.Group {
  const dial = sheet(0.4, 0.4, 192, (x, W) => {
    x.fillStyle = '#ffffff';
    x.fillRect(0, 0, W, W);
    x.translate(W / 2, W / 2);
    x.strokeStyle = '#2a2c31';
    for (let i = 0; i <= 24; i++) {
      const a = -Math.PI * 1.25 + (i / 24) * Math.PI * 1.5;
      x.lineWidth = i % 4 ? 2 : 5;
      x.beginPath();
      x.moveTo(Math.cos(a) * 72, Math.sin(a) * 72);
      x.lineTo(Math.cos(a) * (i % 4 ? 62 : 56), Math.sin(a) * (i % 4 ? 62 : 56));
      x.stroke();
    }
    x.fillStyle = '#6d737d';
    x.font = `800 26px ${PLAIN}`;
    x.textAlign = 'center';
    x.fillText('kg', 0, 52);
  });
  dial.geometry.dispose();
  dial.geometry = new THREE.CircleGeometry(0.17, 40);
  const needle = at(group(at(box(0.014, 0.15, 0.008, '#e5484d', 0.003), 0, 0.055, 0)), 0, 1.2, -0.105);
  needle.userData.needle = true;
  needle.rotation.z = 2.1;
  return group(
    at(box(0.56, 0.07, 0.6, c, 0.03, { rough: 0.45 }), 0, 0.035, 0.02),
    at(box(0.44, 0.012, 0.42, '#2a2c31', 0.004, { rough: 0.95 }), 0, 0.074, 0.06),
    at(cyl(0.035, 0.04, 1.0, CHROME, SHINY, 16), 0, 0.55, -0.2),
    seat(0, 0.075, 0.16, { k: 0.7, free: true, act: 'sit', leave: true }),
    at(discZ(0.21, 0.09, c, { rough: 0.45 }, 40), 0, 1.2, -0.165),
    at(ring(0.185, 0.016, CHROME, Math.PI * 2, SHINY), 0, 1.2, -0.118),
    at(dial, 0, 1.2, -0.1185),
    needle,
    at(discZ(0.018, 0.014, '#e5484d', undefined, 14), 0, 1.2, -0.102),
  );
}

// ---------- Fun ----------

/** Where the hoop's ball waits, and where the middle of the rim is, for the throw in scene.ts. */
export const HOOP_RIM: [number, number, number] = [0, 1.72, 0.32];

/** A basketball hoop on wheels: a clear board, a net and the ball waiting by its foot. The colour is the board's. */
export function basketballHoop(c: string): THREE.Group {
  const orange = '#f08a3c';
  const theBall = group(at(ball(0.13, orange, { rough: 0.75 }, 24), 0, 0, 0), ring(0.131, 0.004, '#3b2418'), at(ring(0.131, 0.004, '#3b2418'), 0, 0, 0, 0, Math.PI / 2), at(ring(0.131, 0.004, '#3b2418'), 0, 0, 0, Math.PI / 2));
  theBall.userData.ball = true;
  theBall.userData.loose = true;
  const g = group(
    at(box(0.7, 0.16, 0.42, '#2a2c31', 0.05), 0, 0.09, -0.26),
    at(cyl(0.04, 0.045, 1.9, FRAME, IRONY, 16), 0, 1.05, -0.32),
    at(box(0.06, 0.06, 0.32, FRAME, 0.02, IRONY), 0, 1.92, -0.2),
    at(box(0.96, 0.66, 0.035, WHITE, 0.03, { rough: 0.3 }), 0, 2.0, -0.04),
    at(theBall, 0.3, 0.13, 0.3),
  );
  // The board's edge and the square you aim for.
  const lines = (w: number, h: number, t: number, y: number) => {
    for (const s of [-1, 1]) {
      g.add(at(box(w, t, 0.012, c, 0.004), 0, y + (s * (h - t)) / 2, -0.02));
      g.add(at(box(t, h, 0.012, c, 0.004), (s * (w - t)) / 2, y, -0.02));
    }
  };
  lines(0.96, 0.66, 0.045, 2.0);
  lines(0.36, 0.28, 0.03, 1.92);
  const [, ry, rz] = HOOP_RIM;
  g.add(at(box(0.1, 0.05, 0.2, orange, 0.015), 0, ry, 0.06));
  g.add(at(ring(0.19, 0.016, orange, Math.PI * 2, IRONY), 0, ry, rz, Math.PI / 2));
  // The net: cords crossing as they narrow.
  const cord = mat('#f6f3ec', { rough: 0.9 });
  for (let i = 0; i < 12; i++) for (const s of [-1, 1]) {
    const pts = [0, 0.5, 1].map((t) => {
      const a = (i / 12) * Math.PI * 2 + s * t * 0.8, r = 0.185 - t * 0.075;
      return new THREE.Vector3(Math.cos(a) * r, ry - t * 0.3, rz + Math.sin(a) * r);
    });
    const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 6, 0.0055, 4), cord);
    m.castShadow = true;
    g.add(m);
  }
  return g;
}

/** A vending machine, its snacks behind glass and lit from inside. Tap it and one drops into the tray. */
export function vendingMachine(c: string, time: DayTime): THREE.Group {
  const g = group(
    at(box(0.86, 1.78, 0.06, c, 0.02, { rough: 0.45 }), 0, 0.9, -0.33),
    at(box(0.86, 0.42, 0.68, c, 0.03, { rough: 0.45 }), 0, 0.22, -0.02),
    at(box(0.86, 0.2, 0.68, c, 0.03, { rough: 0.45 }), 0, 1.7, -0.02),
    at(box(0.05, 1.4, 0.68, c, 0.02, { rough: 0.45 }), -0.405, 1.0, -0.02),
    at(box(0.24, 1.4, 0.68, c, 0.02, { rough: 0.45 }), 0.31, 1.0, -0.02),
    at(box(0.58, 1.2, 0.02, '#eaf2f7', 0.004, { glow: '#e9f6ff', gi: time === 'day' ? 0.3 : 0.55 }), -0.1, 1.02, -0.29),
    at(box(0.58, 1.2, 0.012, '#bfe8ff', 0.004, { opacity: 0.18, rough: 0.05 }), -0.1, 1.01, 0.3),
  );
  const SNACKS = ['#ffd166', '#ff6fb5', '#7cc6ff', '#c3f73a', '#b99cff', '#ff8f7a', '#a8e6cf', '#f3efe8'];
  for (let row = 0; row < 4; row++) {
    const y = 0.44 + row * 0.3;
    g.add(at(box(0.58, 0.018, 0.5, '#aeb7c0', 0.004, { metal: 0.4, rough: 0.4 }), -0.1, y, -0.04));
    for (let i = 0; i < 3; i++) {
      const col = SNACKS[(row * 3 + i) % SNACKS.length], x = -0.28 + i * 0.18;
      const make = () => (row % 2 ? at(cyl(0.05, 0.05, 0.16, col, { rough: 0.35, metal: 0.2 }, 16), 0, 0.088, 0) : at(box(0.13, 0.19, 0.06, col, 0.02, { rough: 0.5 }), 0, 0.103, 0));
      g.add(at(group(make()), x, y, 0.02));
      const front = at(group(make()), x, y, 0.13);
      if (row === 2 && i === 1) {
        front.userData.drop = true; // this is the one that falls
        front.userData.loose = true;
      }
      g.add(front);
    }
  }
  // The keypad and its little screen, and the tray the snack falls into.
  g.add(at(box(0.15, 0.08, 0.012, '#0d1a12', 0.004, { glow: '#5dff9b', gi: 0.35 }), 0.31, 1.36, 0.32));
  for (let i = 0; i < 9; i++) g.add(at(box(0.034, 0.034, 0.012, '#eef1f4', 0.006), 0.26 + (i % 3) * 0.05, 1.24 - Math.floor(i / 3) * 0.05, 0.322));
  g.add(at(box(0.02, 0.09, 0.012, '#15171b', 0.004), 0.31, 1.0, 0.322));
  g.add(at(box(0.5, 0.16, 0.02, '#15171b', 0.01), -0.1, 0.24, 0.322));
  g.add(at(box(0.5, 0.025, 0.05, CHROME, 0.008, SHINY), -0.1, 0.15, 0.33));
  if (time !== 'day') g.add(at(glow(1.5, '#dff1ff', GLOW_BY_TIME[time] * 0.7, 'camera'), -0.1, 1.0, 0.4));
  return g;
}

// ---------- Pets ----------

/** Eyes and a nose on a pet's head, in the head's own space: `z` is how far out its face is. */
function petFace(z: number, y: number, gap: number, nose: string, r = 0.02): THREE.Object3D[] {
  const eyes = group(at(ball(r, '#101216', { rough: 0.2 }, 10), -gap, y, z), at(ball(r, '#101216', { rough: 0.2 }, 10), gap, y, z));
  for (const s of [-1, 1]) eyes.add(at(ball(r * 0.35, '#ffffff', { glow: '#ffffff', gi: 0.6 }, 6), s * gap + r * 0.3, y + r * 0.45, z + r * 0.8));
  return [eyes, at(ball(r * 0.85, nose, { rough: 0.4 }, 10), 0, y - 0.045, z + 0.022)];
}
/** A pet's head, which the scene tilts when you say hello. */
function petHead(x: number, y: number, z: number, ...kids: THREE.Object3D[]): THREE.Group {
  const g = at(group(...kids), x, y, z);
  g.userData.head = true;
  return g;
}

/** Closed eyes: two little curves. */
function shutEyes(z: number, y: number, gap: number, color = '#101216'): THREE.Object3D[] {
  return [-1, 1].map((s) => tube([[s * gap - 0.026, y, z - 0.004], [s * gap, y - 0.014, z + 0.004], [s * gap + 0.026, y, z - 0.004]], 0.0065, color));
}
/** A pet up and about, and the same one asleep. The scene shows one or the other (`doze()`). */
function pet(awake: THREE.Group, asleep: THREE.Group): THREE.Group {
  awake.userData.awake = true;
  asleep.userData.asleep = true;
  asleep.visible = false;
  return group(awake, asleep);
}
/** Puts a pet to sleep, or wakes it. */
export function doze(model: THREE.Object3D, asleep: boolean) {
  model.traverse((o) => {
    if (o.userData.asleep) o.visible = asleep;
    if (o.userData.awake) o.visible = !asleep;
  });
}

/** A cat, sitting, its tail round its side; asleep, it's curled up in a ring. */
export function petCat(c: string): THREE.Group {
  const o = { rough: 0.9 }, light = c === '#f3efe8' ? '#ffffff' : shade(c, 0.18), stripe = shade(c, -0.12);
  const body = at(ball(0.17, c, o, 24), 0, 0.2, -0.04);
  body.scale.set(0.95, 1.18, 1.05);
  const chest = at(ball(0.115, light, o, 18), 0, 0.21, 0.065);
  chest.scale.set(0.85, 1.15, 0.8);
  const skull = at(ball(0.145, c, o, 24), 0, 0, 0);
  skull.scale.set(1.08, 0.95, 0.95);
  const muzzle = at(ball(0.052, light, o, 14), 0, -0.045, 0.115);
  muzzle.scale.set(1.35, 0.8, 0.8);
  const head = petHead(0, 0.46, 0.05, skull, muzzle, ...petFace(0.13, 0.015, 0.055, '#ff8fb1', 0.021));
  for (const s of [-1, 1]) {
    head.add(at(cyl(0.004, 0.052, 0.11, c, o, 4), s * 0.085, 0.14, 0, 0, Math.PI / 4, -s * 0.22));
    head.add(at(cyl(0.003, 0.03, 0.07, '#ffb8c8', o, 4), s * 0.085, 0.13, 0.022, 0, Math.PI / 4, -s * 0.22));
    for (const y of [-0.035, -0.055]) head.add(at(rodX(0.0025, 0.12, '#f6f3ec', undefined, 4), s * 0.11, y, 0.125, 0, -s * 0.35, s * (y < -0.04 ? -0.12 : 0.05)));
  }
  for (const x of [-0.045, 0, 0.045]) head.add(at(box(0.016, 0.05, 0.02, stripe, 0.006, o), x, 0.112, 0.082, -0.65));
  const g = group(body, chest, head);
  for (const s of [-1, 1]) {
    g.add(at(pill(0.036, 0.16, c, o), s * 0.06, 0.12, 0.12));
    g.add(at(ball(0.043, light, o, 14), s * 0.06, 0.035, 0.145));
    const thigh = at(ball(0.09, c, o, 16), s * 0.12, 0.1, -0.03);
    thigh.scale.set(0.8, 1, 1.25);
    g.add(thigh);
  }
  g.add(swinging([0.1, 0.08, -0.17], { rz: 0.35, rx: 0.25 }, tube([[0.06, 0.09, -0.16], [0.2, 0.07, -0.17], [0.27, 0.16, -0.12], [0.24, 0.3, -0.1], [0.28, 0.36, -0.1]], 0.03, c, o), at(ball(0.033, light, o, 12), 0.28, 0.365, -0.1)));

  const curl = at(ball(0.2, c, o, 26), 0, 0.105, -0.02);
  curl.scale.set(1.2, 0.55, 1.05);
  const skull2 = at(ball(0.13, c, o, 24), 0, 0, 0);
  skull2.scale.set(1.08, 0.85, 0.95);
  const muzzle2 = at(ball(0.046, light, o, 14), 0, -0.04, 0.1);
  muzzle2.scale.set(1.35, 0.8, 0.8);
  const rest = at(group(skull2, muzzle2, ...shutEyes(0.112, 0.01, 0.055), at(ball(0.015, '#ff8fb1', undefined, 10), 0, -0.022, 0.138)), 0.09, 0.115, 0.17, 0.12, 0.35, 0.16);
  for (const s of [-1, 1]) rest.add(at(cyl(0.004, 0.048, 0.1, c, o, 4), s * 0.078, 0.115, 0, 0, Math.PI / 4, -s * 0.3));
  for (const x of [-0.04, 0, 0.04]) rest.add(at(box(0.014, 0.045, 0.018, stripe, 0.006, o), x, 0.09, 0.07, -0.75));
  return pet(g, group(curl, rest, tube([[-0.2, 0.06, -0.08], [-0.25, 0.05, 0.08], [-0.16, 0.045, 0.22], [0.0, 0.045, 0.28]], 0.034, c, o), at(ball(0.036, light, o, 12), 0.01, 0.045, 0.28)));
}

/** A dog, standing, with a collar and a tail that wags. */
export function petDog(c: string): THREE.Group {
  const o = { rough: 0.9 }, light = c === '#f3efe8' ? '#ffffff' : shade(c, 0.22), dark = shade(c, -0.14);
  const skull = at(ball(0.145, c, o, 24), 0, 0, 0);
  skull.scale.set(1, 0.95, 1);
  const snout = at(ball(0.075, light, o, 18), 0, -0.05, 0.13);
  snout.scale.set(0.95, 0.75, 1.15);
  const head = petHead(0, 0.55, 0.22, skull, snout, ...petFace(0.13, 0.025, 0.058, '#101216', 0.022), at(ball(0.028, '#101216', { rough: 0.3 }, 12), 0, -0.02, 0.21));
  const tongue = at(box(0.045, 0.012, 0.07, '#ff7f96', 0.005), 0, -0.098, 0.185, 0.5);
  head.add(tongue);
  for (const s of [-1, 1]) {
    const ear = at(pill(0.045, 0.1, dark, o), s * 0.145, 0.0, -0.01, 0, 0, s * 0.28);
    ear.scale.set(0.6, 1, 1);
    head.add(ear);
  }
  const g = group(
    at(group(at(pill(0.15, 0.26, c, o), 0, 0, 0, Math.PI / 2)), 0, 0.32, -0.02),
    at(pill(0.09, 0.1, c, o), 0, 0.44, 0.16, 0.5),
    at(ring(0.1, 0.02, '#e5484d'), 0, 0.445, 0.165, Math.PI / 2 + 0.5),
    at(ball(0.026, '#ffc43d', SHINY, 12), 0, 0.4, 0.27),
    head,
    swinging([0, 0.4, -0.24], { rz: 0.6 }, at(pill(0.028, 0.18, c, o), 0, 0.5, -0.3, -0.45), at(ball(0.036, light, o, 12), 0, 0.605, -0.35)),
  );
  for (const s of [-1, 1]) for (const z of [-0.16, 0.14]) {
    g.add(at(pill(0.043, 0.17, c, o), s * 0.085, 0.15, z));
    g.add(at(ball(0.05, light, o, 14), s * 0.085, 0.04, z + 0.018));
  }

  // Asleep: flat out on its belly, chin on its paws.
  const skull2 = at(ball(0.14, c, o, 24), 0, 0, 0);
  skull2.scale.set(1, 0.85, 1);
  const snout2 = at(ball(0.072, light, o, 18), 0, -0.045, 0.125);
  snout2.scale.set(0.95, 0.7, 1.15);
  const rest = at(group(skull2, snout2, ...shutEyes(0.124, 0.02, 0.058), at(ball(0.027, '#101216', { rough: 0.3 }, 12), 0, -0.02, 0.2)), 0, 0.15, 0.24, 0.06, 0.18, 0.05);
  for (const s of [-1, 1]) {
    const ear = at(pill(0.043, 0.09, dark, o), s * 0.14, -0.02, 0, 0, 0, s * 0.55);
    ear.scale.set(0.6, 1, 1);
    rest.add(ear);
  }
  const flat = at(group(at(pill(0.16, 0.26, c, o), 0, 0, 0, Math.PI / 2)), 0, 0.15, -0.08);
  const down = group(flat, rest, at(pill(0.028, 0.18, c, o), 0.05, 0.06, -0.42, Math.PI / 2 - 0.1, 0, 0.4), at(ball(0.034, light, o, 12), 0.1, 0.055, -0.52));
  for (const s of [-1, 1]) {
    down.add(at(pill(0.043, 0.16, c, o), s * 0.13, 0.045, 0.2, Math.PI / 2), at(ball(0.048, light, o, 14), s * 0.13, 0.045, 0.33));
    down.add(at(pill(0.05, 0.12, c, o), s * 0.17, 0.05, -0.2, Math.PI / 2));
  }
  return pet(g, down);
}

/** A carpincho, lying down, entirely at peace, a mandarin balanced on its head. */
export function petCapybara(c: string): THREE.Group {
  const o = { rough: 0.95 }, dark = shade(c, -0.1);
  const body = at(ball(0.26, c, o, 26), 0, 0.24, -0.1);
  body.scale.set(0.95, 0.88, 1.38);
  const skull = at(box(0.24, 0.23, 0.32, c, 0.09, o), 0, 0, 0.02);
  const snout = at(box(0.21, 0.17, 0.12, dark, 0.055, o), 0, -0.02, 0.17);
  // The mandarin, with its leaf: a second one if you ask nicely.
  const mandarin = group(at(ball(0.062, '#ff9a2e', { rough: 0.55 }, 18), 0, 0.05, 0), at(cyl(0.006, 0.008, 0.02, '#5a7a2a', undefined, 6), 0, 0.112, 0), at(box(0.05, 0.006, 0.026, '#4f9f49', 0.002), 0.026, 0.117, 0, 0, 0.4, 0.2));
  const head = petHead(0, 0.47, 0.26, skull, snout, at(mandarin, 0, 0.108, 0.0));
  for (const s of [-1, 1]) {
    head.add(at(ball(0.036, dark, o, 12), s * 0.105, 0.115, -0.09));
    // Eyes half closed: nothing here is urgent.
    head.add(at(ball(0.02, '#101216', { rough: 0.3 }, 10), s * 0.118, 0.045, 0.07));
    head.add(at(box(0.012, 0.02, 0.05, c, 0.005, o), s * 0.13, 0.062, 0.07));
    head.add(at(ball(0.012, '#2b1a12', undefined, 8), s * 0.04, 0.01, 0.228));
  }
  const g = group(body, at(ball(0.17, c, o, 20), 0, 0.32, 0.14), head);
  for (const s of [-1, 1]) {
    const paw = at(pill(0.045, 0.12, dark, o), s * 0.12, 0.05, 0.15, Math.PI / 2);
    const foot = at(pill(0.05, 0.12, dark, o), s * 0.17, 0.055, -0.24, Math.PI / 2);
    g.add(paw, foot);
  }

  // Asleep: the same, with its chin on the floor. The mandarin stays where it is.
  const skull2 = at(box(0.24, 0.21, 0.32, c, 0.09, o), 0, 0, 0.02);
  const fruit = group(at(ball(0.062, '#ff9a2e', { rough: 0.55 }, 18), 0, 0.05, 0), at(cyl(0.006, 0.008, 0.02, '#5a7a2a', undefined, 6), 0, 0.112, 0), at(box(0.05, 0.006, 0.026, '#4f9f49', 0.002), 0.026, 0.117, 0, 0, 0.4, 0.2));
  const rest = at(group(skull2, at(box(0.21, 0.16, 0.12, dark, 0.055, o), 0, -0.015, 0.17), at(fruit, 0, 0.098, 0)), 0, 0.125, 0.36, 0.04);
  for (const s of [-1, 1]) {
    rest.add(at(ball(0.036, dark, o, 12), s * 0.105, 0.105, -0.09), at(box(0.012, 0.012, 0.055, '#101216', 0.005), s * 0.121, 0.035, 0.07));
    rest.add(at(ball(0.012, '#2b1a12', undefined, 8), s * 0.04, 0.01, 0.228));
  }
  const lump = at(ball(0.26, c, o, 26), 0, 0.215, -0.1);
  lump.scale.set(1, 0.8, 1.4);
  const down = group(lump, at(ball(0.16, c, o, 20), 0, 0.2, 0.18), rest);
  for (const s of [-1, 1]) down.add(at(pill(0.045, 0.12, dark, o), s * 0.17, 0.05, 0.2, Math.PI / 2), at(pill(0.05, 0.12, dark, o), s * 0.2, 0.055, -0.24, Math.PI / 2));
  return pet(g, down);
}
