// Draws the pictures for the exercises written by hand in import-exercises.mjs that have no photos, as SVG,
// with no dependencies: one faceless figure, side on, at the start and the end of the movement, in the app's
// colours. Lime marks only the way it moves. `npm run drawings` writes public/ex/<id>/0.svg and 1.svg; then
// `photos: 2` on the exercise in CURATED, and run the importer.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const W = 900, H = 600;

// ---------- Geometry, in body heights: x forward (the figure faces right), y up, the floor at 0 ----------
const rad = (d) => (d * Math.PI) / 180;
const dir = (a, l = 1) => [Math.cos(rad(a)) * l, Math.sin(rad(a)) * l];
const add = (p, ...qs) => qs.reduce((a, q) => [a[0] + q[0], a[1] + q[1]], p);
const sub = (p, q) => [p[0] - q[0], p[1] - q[1]];
const dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
const angle = (p, q) => (Math.atan2(q[1] - p[1], q[0] - p[0]) * 180) / Math.PI;
const lerp = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
/** A point given in a frame turned by `a` degrees about `o`. */
const local = (o, a, x, y) => add(o, dir(a, x), dir(a + 90, y));

/** The middle joint of a two-part limb reaching from a toward b (knee or elbow). `bend` 1 puts it anticlockwise of a→b. */
function ik(a, b, l1, l2, bend) {
  const d = Math.min(Math.max(dist(a, b), Math.abs(l1 - l2) + 1e-6), l1 + l2 - 1e-6);
  const turn = (Math.acos((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)) * 180) / Math.PI;
  return add(a, dir(angle(a, b) + bend * turn, l1));
}
/** The pivot of a lever whose end passes through p and q: the point on their perpendicular bisector nearest `near`. */
function pivot(p, q, near) {
  const m = lerp(p, q, 0.5), d = sub(q, p), n = [-d[1] / Math.hypot(...d), d[0] / Math.hypot(...d)];
  const t = (near[0] - m[0]) * n[0] + (near[1] - m[1]) * n[1];
  return add(m, [n[0] * t, n[1] * t]);
}

// Segment lengths as a share of standing height (the usual anthropometric tables).
const LEN = { thigh: 0.245, shank: 0.246, upper: 0.186, fore: 0.146, trunk: 0.288, neck: 0.108 };

/**
 * A pose: the hip (or the shoulder, `sh`), the trunk's angle from hip to shoulder, the head's tilt from it, and where
 * each ankle and wrist should go, near side first. Knees and elbows are worked out.
 */
function body(p) {
  const hip = p.hip ?? sub(p.sh, dir(p.trunk, LEN.trunk));
  const sh = add(hip, dir(p.trunk, LEN.trunk));
  const leg = (l) => {
    const knee = ik(hip, l.ankle, LEN.thigh, LEN.shank, l.bend ?? 1);
    return { knee, ankle: add(knee, dir(angle(knee, l.ankle), LEN.shank)), foot: l.foot ?? 0 };
  };
  const arm = (a) => {
    const elbow = ik(sh, a.wrist, LEN.upper, LEN.fore, a.bend ?? -1);
    const wrist = add(elbow, dir(angle(elbow, a.wrist), LEN.fore));
    return { elbow, wrist, hand: a.hand ?? angle(elbow, wrist) };
  };
  return { hip, sh, trunk: p.trunk, head: add(sh, dir(p.trunk + (p.head ?? 0), LEN.neck)), legs: p.legs.map(leg), arms: p.arms.map(arm) };
}

// ---------- Colours: the app's dark greys, Bro's cast iron, and its lime ----------
const C = {
  bgTop: '#2a2c31', bgBottom: '#212327', floorTop: '#34373d', floorBottom: '#2a2c31', floorLine: '#40444b',
  ink: '#0d0e10',
  skin: '#d9dce2', skinFar: '#8c919a',
  shorts: '#5a616c', shortsFar: '#383d45',
  shoe: '#30333a', shoeFar: '#202226',
  iron: '#4d525d', ironHi: '#7c8492', ironLo: '#30343c',
  pad: '#2c2f35', padHi: '#474c55',
  plate: '#25282d', plateRim: '#5c626e',
  mat: '#474d57',
  bag: '#6b6f62', bagLo: '#4f5348',
  lime: '#c3f73a',
};
const OUT = 0.009; // outline, each side

// ---------- Drawing: body units in, SVG out ----------
const f = (n) => (Math.round(n * 10) / 10).toString();
class Pic {
  constructor(scale, ox, floorY) { this.s = scale; this.ox = ox; this.fy = floorY; this.out = []; }
  x(p) { return this.ox + p[0] * this.s; }
  y(p) { return this.fy - p[1] * this.s; }
  pt(p) { return `${f(this.x(p))} ${f(this.y(p))}`; }
  line(pts, w, c, cap = 'round') {
    return `<path d="M${pts.map((p) => this.pt(p)).join('L')}" fill="none" stroke="${c}" stroke-width="${f(w * this.s)}" stroke-linecap="${cap}" stroke-linejoin="round"/>`;
  }
  /** Round-ended parts drawn as one piece: every outline first, then every fill, so joints don't show. */
  part(segs) {
    for (const s of segs) {
      if (s.r) this.out.push(`<circle cx="${f(this.x(s.at))}" cy="${f(this.y(s.at))}" r="${f((s.r + OUT) * this.s)}" fill="${C.ink}"/>`);
      else this.out.push(this.line(s.cap === 'butt' ? extend(s.pts, OUT) : s.pts, s.w + 2 * OUT, C.ink, s.cap));
    }
    for (const s of segs) {
      if (s.r) this.out.push(`<circle cx="${f(this.x(s.at))}" cy="${f(this.y(s.at))}" r="${f(s.r * this.s)}" fill="${s.c}"/>`);
      else this.out.push(this.line(s.pts, s.w, s.c, s.cap));
    }
  }
  /** A box `w` long and `h` tall, centred on c and turned by a degrees, with rounded corners. */
  box(c, w, h, a, fill, r = 0.012, edge = C.ink) {
    const [cx, cy] = [this.x(c), this.y(c)];
    this.out.push(`<rect x="${f(cx - (w * this.s) / 2)}" y="${f(cy - (h * this.s) / 2)}" width="${f(w * this.s)}" height="${f(h * this.s)}" rx="${f(r * this.s)}" fill="${fill}" stroke="${edge}" stroke-width="${f(OUT * 1.6 * this.s)}" transform="rotate(${f(-a)} ${f(cx)} ${f(cy)})"/>`);
  }
  circle(c, r, fill, edge = C.ink) {
    this.out.push(`<circle cx="${f(this.x(c))}" cy="${f(this.y(c))}" r="${f(r * this.s)}" fill="${fill}"${edge ? ` stroke="${edge}" stroke-width="${f(OUT * 1.6 * this.s)}"` : ''}/>`);
  }
  raw(svg) { this.out.push(svg); }
  /** The way it moves: a lime arrow along a curve from a through b (the bend) to c. */
  arrow(a, b, c) {
    const end = this.pt(c), back = angle(b, c) + 180;
    const head = [local(c, back, 0.045, 0.026), local(c, back, 0.045, -0.026)].map((p) => this.pt(p));
    this.out.push(`<path d="M${this.pt(a)}Q${this.pt(b)} ${this.pt(local(c, back, 0.03, 0))}" fill="none" stroke="${C.lime}" stroke-width="${f(0.016 * this.s)}" stroke-linecap="round"/>`);
    this.out.push(`<path d="M${end}L${head[0]}L${head[1]}Z" fill="${C.lime}" stroke="${C.lime}" stroke-width="${f(0.008 * this.s)}" stroke-linejoin="round"/>`);
  }
  svg(title) {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img"><title>${title}</title>
<defs><linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.bgTop}"/><stop offset="1" stop-color="${C.bgBottom}"/></linearGradient>
<linearGradient id="floor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.floorTop}"/><stop offset="1" stop-color="${C.floorBottom}"/></linearGradient>
<radialGradient id="shade"><stop offset="0" stop-color="#000" stop-opacity=".55"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient></defs>
<rect width="${W}" height="${H}" fill="url(#bg)"/><rect y="${f(this.fy)}" width="${W}" height="${f(H - this.fy)}" fill="url(#floor)"/><path d="M0 ${f(this.fy)}H${W}" stroke="${C.floorLine}" stroke-width="2"/>
${this.out.join('\n')}
</svg>
`;
  }
  /** A soft shadow on the floor from x0 to x1. */
  shadow(x0, x1) {
    this.out.push(`<ellipse cx="${f(this.x([(x0 + x1) / 2, 0]))}" cy="${f(this.fy + 3)}" rx="${f(((x1 - x0) / 2) * this.s)}" ry="${f(0.03 * this.s)}" fill="url(#shade)"/>`);
  }
}
/** Lengthens a two-point line by d at each end. */
function extend([a, b], d) {
  const a2 = add(a, dir(angle(b, a), d)), b2 = add(b, dir(angle(a, b), d));
  return [a2, b2];
}

// ---------- The figure, part by part, so equipment can go between ----------
const shoeAt = (l) => [local(l.ankle, l.foot, -0.035, -0.024), local(l.ankle, l.foot, 0.118, -0.03)];
function leg(pic, b, i, far) {
  const l = b.legs[i];
  const [skin, shorts, shoe] = far ? [C.skinFar, C.shortsFar, C.shoeFar] : [C.skin, C.shorts, C.shoe];
  pic.part([
    { pts: [b.hip, l.knee], w: 0.086, c: skin },
    { pts: [l.knee, l.ankle], w: 0.062, c: skin },
    { pts: shoeAt(l), w: 0.05, c: shoe },
  ]);
  pic.part([{ r: 0.048, at: b.hip, c: shorts }, { pts: [b.hip, lerp(b.hip, l.knee, 0.5)], w: 0.096, c: shorts, cap: 'butt' }]);
}
function arm(pic, b, i, far) {
  const a = b.arms[i], skin = far ? C.skinFar : C.skin;
  pic.part([
    { pts: [b.sh, a.elbow], w: 0.058, c: skin },
    { pts: [a.elbow, a.wrist], w: 0.048, c: skin },
    { pts: [a.wrist, add(a.wrist, dir(a.hand, 0.06))], w: 0.046, c: skin },
  ]);
}
function torso(pic, b) {
  const at = (t) => add(b.hip, dir(b.trunk, LEN.trunk * t));
  pic.part([
    { pts: [b.sh, b.head], w: 0.056, c: C.skin },
    { r: 0.066, at: b.head, c: C.skin },
    { pts: [at(0.36), at(0.8)], w: 0.162, c: C.skin },
    { pts: [b.hip, at(0.28)], w: 0.136, c: C.shorts },
  ]);
}
/** The usual order, back to front, with hooks for equipment: far arm and leg, torso, near leg and arm. */
function figure(pic, b, { behind, middle, held, front, nearLegLast } = {}) {
  arm(pic, b, 1, true);
  leg(pic, b, 1, true);
  behind?.();
  torso(pic, b);
  middle?.();
  if (nearLegLast) { arm(pic, b, 0); leg(pic, b, 0); } else { leg(pic, b, 0); held?.(); arm(pic, b, 0); }
  front?.();
}

// ---------- Equipment ----------
const KB = 0.072; // a kettlebell's radius: about 28 kg
/** A kettlebell gripped at g: Bro's shape without the face, the handle drawn side on so it reads. */
function kettlebell(pic, g, r = KB) {
  const c = add(g, [0, -1.62 * r]);
  pic.part([{ pts: [local(c, 0, -0.62 * r, 0.6 * r), local(c, 0, -0.55 * r, 1.45 * r), local(c, 0, 0.55 * r, 1.45 * r), local(c, 0, 0.62 * r, 0.6 * r)], w: 0.024, c: C.iron }]);
  pic.raw(`<path d="M${pic.pt(local(c, 0, -0.8 * r, -0.6 * r))}A${f(r * pic.s)} ${f(r * pic.s)} 0 1 1 ${pic.pt(local(c, 0, 0.8 * r, -0.6 * r))}Z" fill="${C.iron}" stroke="${C.ink}" stroke-width="${f(OUT * 1.6 * pic.s)}" stroke-linejoin="round"/>`);
  pic.raw(`<path d="M${pic.pt(local(c, 0, -0.55 * r, 0.35 * r))}A${f(0.7 * r * pic.s)} ${f(0.7 * r * pic.s)} 0 0 1 ${pic.pt(local(c, 0, 0.1 * r, 0.68 * r))}" fill="none" stroke="${C.ironHi}" stroke-width="${f(0.012 * pic.s)}" stroke-linecap="round"/>`);
}
/** A weight plate seen face on. */
function plate(pic, c, r) {
  pic.circle(c, r, C.plate);
  pic.circle(c, r * 0.86, 'none', C.plateRim);
  pic.circle(c, r * 0.22, C.ironLo);
}

// ---------- The drawings, one per exercise ----------
const DRAWINGS = {
  Kettlebell_Deadlift: {
    name: 'Kettlebell Deadlift', scale: 470, ox: 425, floor: 548,
    poses: [
      // Hips back, shins near upright, back flat, arms long to the handle of the bell on the floor.
      { sh: [0.082, 0.54], trunk: 24, head: 10, grip: [0.066, 2.22 * KB + 0.004],
        legs: [{ ankle: [0, 0.042] }, { ankle: [0.025, 0.042] }], arms: [{ wrist: [0.07, 2.22 * KB + 0.058], hand: -88 }, { wrist: [0.082, 2.22 * KB + 0.058], hand: -88 }] },
      // Tall, glutes squeezed, the bell hanging in front of the thighs.
      { hip: [-0.008, 0.528], trunk: 90, grip: [0.055, 0.43],
        legs: [{ ankle: [0, 0.042] }, { ankle: [0.025, 0.042] }], arms: [{ wrist: [0.055, 0.484], hand: -90 }, { wrist: [0.067, 0.484], hand: -90 }] },
    ],
    draw(pic, p, b, i) {
      pic.shadow(-0.2, 0.25);
      figure(pic, b, { held: () => kettlebell(pic, p.grip) });
      if (i === 1) pic.arrow([0.25, 0.18], [0.26, 0.3], [0.25, 0.42]);
    },
  },

  Knee_Push_Up: {
    id: 'Knee_Push-Up', name: 'Knee Push-up', scale: 660, ox: 341, floor: 540,
    poses: [knee(true), knee(false)],
    draw(pic, p, b, i) {
      pic.shadow(-0.15, 0.65);
      pic.box([0.24, 0.011], 0.82, 0.022, 0, C.mat, 0.01);
      figure(pic, b, { nearLegLast: true });
      if (i === 1) pic.arrow([0.44, 0.44], [0.47, 0.37], [0.44, 0.3]);
    },
  },

  Front_Carry: {
    name: 'Front Carry', scale: 470, ox: 420, floor: 548,
    poses: [
      { hip: [0, 0.528], trunk: 90, bag: [0.185, 0.69],
        legs: [{ ankle: [0.02, 0.042] }, { ankle: [-0.015, 0.042] }], arms: [{ wrist: [0.27, 0.655], hand: 80 }, { wrist: [0.285, 0.663], hand: 80 }] },
      // Mid-stride: short, steady steps.
      { hip: [0.02, 0.512], trunk: 90, bag: [0.205, 0.674],
        legs: [{ ankle: [0.19, 0.06], foot: 14 }, { ankle: [-0.15, 0.09], foot: -32 }], arms: [{ wrist: [0.29, 0.639], hand: 80 }, { wrist: [0.305, 0.647], hand: 80 }] },
    ],
    draw(pic, p, b, i) {
      pic.shadow(-0.2, 0.3);
      figure(pic, b, {
        middle: () => {
          pic.box(p.bag, 0.22, 0.19, 0, C.bag, 0.07);
          pic.raw(pic.line([add(p.bag, [-0.06, 0.095]), add(p.bag, [-0.06, -0.095])], 0.012, C.bagLo, 'butt'));
          pic.raw(pic.line([add(p.bag, [0.055, 0.095]), add(p.bag, [0.055, -0.095])], 0.012, C.bagLo, 'butt'));
        },
      });
      if (i === 1) pic.arrow([0.36, 0.1], [0.45, 0.13], [0.54, 0.1]);
    },
  },

  Kettlebell_March: {
    name: 'Kettlebell March', scale: 470, ox: 410, floor: 548,
    poses: [march(false), march(true)],
    draw(pic, p, b, i) {
      pic.shadow(-0.15, 0.3);
      figure(pic, b, { held: () => kettlebell(pic, p.grip) });
      if (i === 1) pic.arrow([0.4, 0.27], [0.43, 0.4], [0.4, 0.53]);
    },
  },

  Hip_Thrust_Machine: {
    name: 'Hip Thrust Machine', scale: 600, ox: 498, floor: 540,
    poses: [holdRoller(thrust(false)), holdRoller(thrust(true))],
    draw(pic, p, b, i) {
      pic.shadow(-0.65, 0.5);
      const [lo, hi] = [thrust(false), thrust(true)].map(body).map(rollerAt);
      const piv = pivot(lo, hi, [-0.66, 0.3]);
      const roller = rollerAt(b);
      // Frame, seat and foot plate; on the far side, the lever from behind the pad to the plates at the hips.
      pic.box([-0.1, 0.016], 1.22, 0.032, 0, C.iron, 0.01);
      pic.part([{ pts: [[-0.66, 0.03], piv], w: 0.042, c: C.iron }, { pts: [[-0.36, 0.03], [-0.36, 0.2]], w: 0.04, c: C.iron }]);
      pic.box([-0.12, 0.05], 0.3, 0.035, 0, C.pad, 0.012);
      pic.box([0.27, 0.042], 0.26, 0.022, 4, C.ironHi, 0.006);
      pic.part([{ pts: [piv, roller], w: 0.034, c: C.ironLo }, { r: 0.03, at: piv, c: C.ironHi }]);
      plate(pic, roller, 0.13);
      figure(pic, b, {
        behind: () => pic.box([-0.34, 0.21], 0.2, 0.06, -4, C.pad, 0.026),
        front: () => {
          pic.circle(roller, 0.046, C.pad);
          pic.circle(roller, 0.018, C.padHi, null);
        },
      });
      if (i === 1) pic.arrow([0.2, 0.4], [0.225, 0.49], [0.2, 0.58]);
    },
  },

  Glute_Kickback_Machine: {
    name: 'Glute Kickback Machine', scale: 520, ox: 445, floor: 548,
    poses: [kick(false), kick(true)],
    draw(pic, p, b, i) {
      pic.shadow(-0.6, 0.6);
      const [lo, hi] = [kick(false), kick(true)].map(body).map(soleAt);
      const piv = pivot(lo.at, hi.at, [-0.3, 0.05]);
      const sole = soleAt(b);
      // Base, column, weight stack, chest pad and handles; the lever and foot plate swing from the base.
      pic.box([-0.03, 0.016], 1.18, 0.032, 0, C.iron, 0.01);
      pic.box([0.5, 0.39], 0.13, 0.72, 0, C.ironLo, 0.012);
      for (let k = 0; k < 9; k++) pic.raw(pic.line([[0.445, 0.07 + k * 0.03], [0.555, 0.07 + k * 0.03]], 0.004, C.ink, 'butt'));
      pic.part([{ pts: [[0.36, 0.03], [0.36, 0.6]], w: 0.045, c: C.iron }, { pts: [[0.36, 0.6], [0.28, 0.6]], w: 0.035, c: C.iron }]);
      pic.box([0.03, 0.045], 0.24, 0.03, 0, C.ironHi, 0.006);
      pic.part([{ pts: [[piv[0], 0.03], piv], w: 0.05, c: C.iron }]);
      figure(pic, b, {
        behind: () => {
          pic.part([{ pts: [piv, sole.at], w: 0.03, c: C.ironLo }, { r: 0.028, at: piv, c: C.ironHi }]);
          pic.box(sole.at, 0.17, 0.026, sole.a, C.ironHi, 0.008);
        },
        middle: () => {
          pic.part([{ pts: [[0.28, 0.6], lerp([0.28, 0.6], chestPad(b), 0.7)], w: 0.03, c: C.iron }]);
          pic.box(chestPad(b), 0.24, 0.065, b.trunk, C.padHi, 0.028);
          pic.part([{ pts: [[0.31, 0.6], [0.385, 0.6]], w: 0.03, c: C.ironLo }]);
        },
      });
      if (i === 1) pic.arrow([-0.2, 0.48], [-0.38, 0.5], [-0.5, 0.42]);
    },
  },

  Glute_Med_Kickback: {
    name: 'Glute Med Kickback', scale: 500, ox: 440, floor: 548,
    poses: [medKick(false), medKick(true)],
    draw(pic, p, b, i) {
      pic.shadow(-0.3, 0.7);
      // The cable column: base, weight stack, upright, and the low pulley the cable runs from.
      pic.box([0.55, 0.016], 0.34, 0.032, 0, C.iron, 0.01);
      pic.box([0.62, 0.5], 0.13, 0.94, 0, C.ironLo, 0.012);
      for (let k = 0; k < 10; k++) pic.raw(pic.line([[0.565, 0.08 + k * 0.03], [0.675, 0.08 + k * 0.03]], 0.004, C.ink, 'butt'));
      pic.part([{ pts: [[0.47, 0.03], [0.47, 0.95]], w: 0.04, c: C.iron }, { pts: [[0.47, 0.95], [0.66, 0.95]], w: 0.04, c: C.iron }]);
      const pulley = [0.44, 0.09], strap = lerp(b.legs[0].ankle, b.legs[0].knee, 0.14), a = angle(b.legs[0].knee, b.legs[0].ankle);
      figure(pic, b, {
        behind: () => pic.raw(pic.line([pulley, strap], 0.008, C.ironHi)),
        front: () => {
          pic.raw(pic.line([local(strap, a, 0, -0.034), local(strap, a, 0, 0.034)], 0.034, C.pad, 'butt'));
          pic.circle(pulley, 0.034, C.ironHi);
          pic.circle(pulley, 0.01, C.ink, null);
        },
      });
      if (i === 1) {
        pic.arrow([-0.3, 0.05], [-0.45, 0.1], [-0.47, 0.25]);
        fromAbove(pic);
      }
    },
  },
};

function medKick(out) {
  // Holding the column, leaning in a little; the working leg goes from beside the other to behind, almost straight.
  const hip = [0, 0.525], trunk = 72;
  return {
    hip, trunk, head: 6,
    legs: [out ? { ankle: add(hip, dir(231, LEN.thigh + LEN.shank - 0.0005)), foot: -36 } : { ankle: [0.05, 0.075], foot: -8 }, { ankle: [0.01, 0.042] }],
    arms: [{ wrist: [0.4, 0.71], hand: 10 }, { wrist: [0.41, 0.73], hand: 10 }],
  };
}
/** A corner view from above, for the part a side view can't show: the leg goes back and out, not straight back. */
function fromAbove(pic) {
  const o = [-0.565, 0.83], hip = add(o, [0.085, 0.045]);
  const at = (a, r) => add(hip, dir(a, r)); // 180 is straight back, and the near side is down
  pic.box(o, 0.56, 0.44, 0, C.bgBottom, 0.03, C.floorLine);
  pic.box(add(o, [0.215, 0.12]), 0.05, 0.15, 0, C.iron, 0.01); // the machine
  pic.raw(`<path d="M${pic.pt(hip)}L${pic.pt(at(180, 0.32))}" stroke="${C.ironHi}" stroke-width="3" stroke-dasharray="7 7" fill="none"/>`);
  pic.part([{ pts: [hip, at(220, 0.25)], w: 0.044, c: C.skin }, { pts: [at(220, 0.235), at(220, 0.265)], w: 0.05, c: C.shoe }]);
  pic.part([{ pts: [add(hip, [0.01, 0.075]), add(hip, [0.01, -0.035])], w: 0.075, c: C.skinFar }]);
  pic.circle(add(hip, [0.035, 0.02]), 0.042, C.skin);
  pic.arrow(at(181, 0.255), at(194, 0.27), at(207, 0.26));
}

function knee(top) {
  const kneeAt = [0, 0.048], hand = [0.345, 0.05];
  // Straight from knees to head; at the top the arms are straight, at the bottom the chest is a fist above the mat.
  let trunk;
  if (top) {
    let lo = 5, hi = 60;
    for (let k = 0; k < 40; k++) {
      const m = (lo + hi) / 2, sh = add(kneeAt, dir(m, LEN.thigh + LEN.trunk));
      if (dist(sh, hand) < LEN.upper + LEN.fore - 0.006) lo = m; else hi = m;
    }
    trunk = lo;
  } else trunk = (Math.asin((0.152 - kneeAt[1]) / (LEN.thigh + LEN.trunk)) * 180) / Math.PI;
  const hip = add(kneeAt, dir(trunk, LEN.thigh));
  return {
    hip, trunk, head: 2,
    legs: [{ ankle: add(kneeAt, dir(152, LEN.shank)), foot: 178 }, { ankle: add(kneeAt, [-0.015, 0.006], dir(146, LEN.shank)), foot: 172 }],
    arms: [{ wrist: hand, hand: -4, bend: -1 }, { wrist: add(hand, [0.012, 0]), hand: -4, bend: -1 }],
  };
}

function march(up) {
  // Tall, the bell upright against the chest with the hands on its horns; at the top one thigh is level with the hip.
  return {
    hip: [0, 0.528], trunk: 90, grip: [0.165, 0.8],
    legs: up ? [{ ankle: [0.22, 0.3], foot: -12 }, { ankle: [0, 0.042] }] : [{ ankle: [0.015, 0.042] }, { ankle: [-0.01, 0.042] }],
    arms: [{ wrist: [0.112, 0.733], hand: 84 }, { wrist: [0.124, 0.736], hand: 84 }],
  };
}

function thrust(top) {
  // The upper back stays on the pad; the hips rise until the body is flat from knees to shoulders.
  const sh = [-0.3, 0.32], trunk = top ? 180 : 139;
  const ankle = [0.236, 0.093];
  return {
    sh, trunk, head: top ? -22 : -12,
    legs: [{ ankle, foot: 0 }, { ankle: add(ankle, [0.02, 0]), foot: 0 }],
    arms: [],
  };
}
/** Hands on the roller, to steady it. */
function holdRoller(p) {
  const b = body(p), r = rollerAt(b), w = add(r, dir(angle(r, b.sh), 0.05));
  p.arms = [{ wrist: w, hand: angle(w, r) }, { wrist: add(w, [0.012, 0]), hand: angle(w, r) }];
  return p;
}
/** Where the hip roller sits: on the front of the hips. */
function rollerAt(b) { return add(b.hip, dir(b.trunk - 90, 0.112)); }

function kick(top) {
  // Leaning on the chest pad, one foot on the platform; the other pushes the plate back until the hip is straight.
  const hip = [-0.03, 0.56], trunk = 38;
  const knee = add(hip, dir(-78, LEN.thigh));
  const ankle = top ? add(hip, dir(212, LEN.thigh + LEN.shank - 0.004)) : add(knee, dir(196, LEN.shank));
  return {
    hip, trunk, head: 6,
    legs: [{ ankle, foot: 290 }, { ankle: [0.03, 0.1], foot: 0 }],
    arms: [{ wrist: [0.335, 0.605], hand: -10 }, { wrist: [0.35, 0.61], hand: -10 }],
  };
}
/** The foot plate, flat against the sole of the kicking foot. */
function soleAt(b) {
  const l = b.legs[0];
  return { at: local(l.ankle, l.foot, 0.05, -0.05), a: l.foot };
}
function chestPad(b) { return add(b.hip, dir(b.trunk, 0.19), dir(b.trunk - 90, 0.11)); }

for (const [key, d] of Object.entries(DRAWINGS)) {
  const id = d.id ?? key;
  const dirOut = path.join(ROOT, 'public', 'ex', id);
  fs.mkdirSync(dirOut, { recursive: true });
  d.poses.forEach((p, i) => {
    const pic = new Pic(d.scale, d.ox, d.floor);
    d.draw(pic, p, body(p), i);
    fs.writeFileSync(path.join(dirOut, `${i}.svg`), pic.svg(`${d.name}: ${i ? 'end' : 'start'} position`));
  });
  console.log(`${id}: ${d.poses.length} drawings`);
}
