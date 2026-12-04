// Bro, the mascot: a cast-iron kettlebell with a game face and a tied lime headband. Drawn on a 120×120 grid from a few
// plain shapes, so it stays crisp from a 28px avatar to a full-screen moment. scripts/make-icons.mjs
// draws the same geometry for the app icon; keep the two in step when changing the body, handle or face.
//
// Around the app he wears what he wears in his gym (`broWear()` in room.ts): his band's colour, a hat on the
// handle, glasses on his face and a belt or tutu round his base, drawn after the 3D models in room/models.ts.
// Whatever's on his hands stays in the gym. The app icon and the logo stay plain.
import { useId, type CSSProperties, type ReactNode } from 'react';
import type { BroWear } from '../room/room';
import { useBroWear } from '../room/store';

export type BroMood = 'happy' | 'hype' | 'wink' | 'focus' | 'sleep';

// Iron for the body, the app's lime for the band. The face is drawn light so it reads on dark iron.
const IRON_HI = '#7c8492', IRON = '#4d525d', IRON_LO = '#30343c', HANDLE = '#5c626e', FIST = '#737a88';
const BAND = '#c3f73a', LIGHT = '#f2f4f6', DARK = '#101216';
// Rounder on top than underneath: the flatter base is what makes it a weight on the floor, not a ball.
const BODY = 'M19 80A34 34 0 0 1 53 46H67A34 34 0 0 1 101 80V92A22 22 0 0 1 79 114H41A22 22 0 0 1 19 92Z';

const KNOT = '#a9dc2a'; // the band's knot and loose ends, a shade deeper than the band
// The game face: a half-lidded eye under an angled brow. `s` is 1 for the left eye, -1 for the right.
const eye = (cx: number, s: 1 | -1) => (
  <>
    <path d={`M${cx - 6 * s} 80L${cx + 6 * s} 83.5V86a6 6 0 0 ${s > 0 ? 1 : 0} ${-12 * s} 0Z`} fill="#fff" />
    <circle cx={cx + s} cy={86.8} r={2.7} fill={DARK} />
    <path d={`M${cx - 7.5 * s} 76.8L${cx + 7.5 * s} 81.2`} fill="none" stroke="#16181c" strokeWidth="3.4" strokeLinecap="round" />
  </>
);
const line = { fill: 'none', stroke: LIGHT, strokeWidth: 3.5, strokeLinecap: 'round' } as const;

const EYES: Record<BroMood, ReactNode> = {
  happy: <>{eye(46, 1)}{eye(74, -1)}</>,
  hype: <path d="M40 86q6-8 12 0M68 86q6-8 12 0" {...line} />,
  wink: <>{eye(46, 1)}<path d="M68 85q6-6 12 0" {...line} /></>,
  focus: <>{eye(46, 1)}{eye(74, -1)}</>,
  sleep: <path d="M40 84q6 5 12 0M68 84q6 5 12 0" {...line} />,
};

const smile = <path d="M53 95q7 6.5 14 0" {...line} />;
const MOUTH: Record<BroMood, ReactNode> = {
  happy: smile,
  wink: smile,
  hype: <><path d="M51 93h18a9 9 0 0 1-18 0z" fill={DARK} /><path d="M55.5 99.2a6 4 0 0 1 9 0a8.6 8.6 0 0 1-9 0z" fill="#ff7a6b" /></>,
  focus: <path d="M54 97q6 3.5 12 0" {...line} />,
  sleep: <ellipse cx={60} cy={97} rx={3.2} ry={3.6} fill={LIGHT} />,
};

// Each arm is a curve from the body to a fist: [path, fist x, fist y].
type Arm = [string, number, number];
const DOWN_L: Arm = ['M21 86q-11 4-11 15', 10, 101], UP_L: Arm = ['M21 80q-13-2-12-18', 9, 62];
const UP_R: Arm = ['M99 80q13-2 12-18', 111, 62];
const REST_L: Arm = ['M21 90q-9 6-8 14', 13, 104], REST_R: Arm = ['M99 90q9 6 8 14', 107, 104];
const ARMS: Record<BroMood, [Arm, Arm]> = {
  happy: [DOWN_L, UP_R], // a wave
  wink: [DOWN_L, UP_R],
  hype: [UP_L, UP_R], // both up
  focus: [UP_L, UP_R],
  sleep: [REST_L, REST_R],
};

// ---------- What he wears ----------

/** A colour lightened (k > 0) toward white or darkened (k < 0) toward black. */
function tint(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const ch = [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k));
  return `#${ch.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}
/** A line drawn on something of colour `c`: a shade darker, or lighter on something nearly black. */
function edge(c: string): string {
  const n = parseInt(c.slice(1), 16);
  const lum = (0.3 * (n >> 16) + 0.59 * ((n >> 8) & 255) + 0.11 * (n & 255)) / 255;
  return lum < 0.2 ? tint(c, 0.3) : tint(c, -0.18);
}
const CREAM = '#f6f4ef';

/** Points round an ellipse resting on the handle's top, for a laurel or a flower crown: `back` is the half
 *  behind the handle. */
const ringAround = (n: number, rx: number, ry: number, offset: number) =>
  Array.from({ length: n }, (_, i) => {
    const a = ((i + offset) / n) * Math.PI * 2;
    const x = 60 + rx * Math.cos(a), y = 22.5 + ry * Math.sin(a);
    const turn = (Math.atan2(ry * Math.cos(a), -rx * Math.sin(a)) * 180) / Math.PI;
    return { i, a, x, y, turn, back: Math.sin(a) < 0 };
  });
const LAUREL = ringAround(22, 22, 7, 0.5);
const CROWN_FLOWERS = ringAround(10, 22, 6.5, 0.25);
const CROWN_LEAVES = ringAround(10, 23, 6.8, 0.75);

function leaf(p: { i: number; x: number; y: number; turn: number }, fill: string, rx: number, ry: number) {
  return <ellipse key={p.i} cx={p.x} cy={p.y} rx={rx} ry={ry} fill={fill} transform={`rotate(${p.turn} ${p.x} ${p.y})`} />;
}
/** A laurel's leaf: off the stem, in and out by turns, angled like a herringbone. */
function laurelLeaf(p: { i: number; a: number; x: number; y: number; turn: number }, fill: string) {
  const s = p.i % 2 ? 1 : -1;
  const x = p.x + s * 2.4 * Math.cos(p.a), y = p.y + s * 1.8 * Math.sin(p.a);
  return <ellipse key={p.i} cx={x} cy={y} rx={4.4} ry={1.9} fill={fill} transform={`rotate(${p.turn + s * 32} ${x} ${y})`} />;
}
function flower(p: { i: number; x: number; y: number }, petals: string, k: number, middle: string) {
  return (
    <g key={p.i} transform={`translate(${p.x} ${p.y}) scale(${k})`}>
      {[0, 1, 2, 3, 4].map((j) => {
        const a = (j / 5) * Math.PI * 2 - Math.PI / 2;
        return <circle key={j} cx={2.5 * Math.cos(a)} cy={2.5 * Math.sin(a)} r={2.6} fill={petals} />;
      })}
      <circle r={1.7} fill={middle} />
    </g>
  );
}

/** What goes on his head, sitting on the handle as it does in the gym. `back` is drawn behind the handle
 *  and body, `front` over them. */
function headwear(id: string, c: string): { back?: ReactNode; front: ReactNode } | null {
  const d = edge(c);
  switch (id) {
    case 'cap':
      return {
        front: (
          <>
            <path d="M40 27.5A20 20 0 0 1 80 27.5Z" fill={c} />
            <path d="M60 8.5V27M50 11.5Q46.5 19 46 27M70 11.5Q73.5 19 74 27" fill="none" stroke={d} strokeWidth="1.3" />
            <circle cx="60" cy="8" r="2.6" fill={d} />
            <path d="M37 27Q60 41 83 27Q60 31.5 37 27Z" fill={tint(c, -0.1)} />
          </>
        ),
      };
    case 'beanie':
      return {
        front: (
          <>
            <path d="M39 27A21 22 0 0 1 81 27Z" fill={c} />
            <path d="M46 12V22M53 8V22M60 7V22M67 8V22M74 12V22" stroke={tint(c, -0.07)} strokeWidth="1.6" strokeLinecap="round" />
            <rect x="37.5" y="21" width="45" height="9" rx="4.5" fill={tint(c, -0.08)} />
            <path d="M43 22.5V28.5M49 22.5V28.5M55 22.5V28.5M61 22.5V28.5M67 22.5V28.5M73 22.5V28.5M79 23V28" stroke={tint(c, -0.17)} strokeWidth="1.2" />
            <circle cx="60" cy="5" r="6" fill={CREAM} />
          </>
        ),
      };
    case 'bucket-hat':
      return {
        front: (
          <>
            <path d="M41.5 27L43 13Q43.5 9 48 9H72Q76.5 9 77 13L78.5 27Z" fill={c} />
            <rect x="41.8" y="21.5" width="36.4" height="5" fill={tint(c, -0.12)} />
            <path d="M40 25.5Q60 30 80 25.5L91 33.5Q60 42 29 33.5Z" fill={tint(c, -0.04)} />
          </>
        ),
      };
    case 'party-hat':
      return {
        front: (
          <>
            <path d="M44 26Q60 31 76 26L56.5 -2Z" fill={c} />
            <path d="M46.4 21.3Q59 25 72.4 21.3" fill="none" stroke="#fff" strokeWidth="2.6" />
            <circle cx="58" cy="10.5" r="1.7" fill="#fff" opacity="0.85" />
            <circle cx="63.5" cy="15.5" r="1.5" fill="#fff" opacity="0.85" />
            <circle cx="56.5" cy="-2" r="4" fill="#ffd166" />
          </>
        ),
      };
    case 'headphones':
      return {
        back: <path d="M17 67A43 43 0 0 1 103 67" fill="none" stroke={c} strokeWidth="5" />,
        front: (
          <>
            <rect x="19" y="60.5" width="5.5" height="18" rx="2.75" fill="#1e2025" />
            <rect x="95.5" y="60.5" width="5.5" height="18" rx="2.75" fill="#1e2025" />
            <rect x="9.5" y="58" width="13" height="23" rx="6.5" fill={c} />
            <rect x="97.5" y="58" width="13" height="23" rx="6.5" fill={c} />
            <path d="M13 63V70M101 63V70" stroke="#fff" strokeOpacity="0.4" strokeWidth="2" strokeLinecap="round" />
          </>
        ),
      };
    case 'viking':
      return {
        front: (
          <>
            <path d="M42 22Q25 22 22 3Q31 11 45 11Z" fill="#f1e6d2" />
            <path d="M78 22Q95 22 98 3Q89 11 75 11Z" fill="#f1e6d2" />
            <path d="M39 27.5A21 22.5 0 0 1 81 27.5Z" fill={c} />
            <path d="M47 13Q52 8.5 58 8" fill="none" stroke="#fff" strokeOpacity="0.45" strokeWidth="2.5" strokeLinecap="round" />
            <rect x="37.5" y="24.5" width="45" height="6" rx="3" fill={tint(c, -0.15)} />
            {[42, 51, 60, 69, 78].map((x) => <circle key={x} cx={x} cy="27.5" r="1.4" fill={tint(c, 0.25)} />)}
          </>
        ),
      };
    case 'crown':
      return {
        front: (
          <>
            <path d="M38 24L36 4L49 15L60 -1L71 15L84 4L82 24Z" fill={c} stroke={tint(c, -0.18)} strokeWidth="2" strokeLinejoin="round" />
            <circle cx="48" cy="19.5" r="2.4" fill="#e5484d" />
            <circle cx="60" cy="19.5" r="2.6" fill="#5fd3ff" />
            <circle cx="72" cy="19.5" r="2.4" fill="#e5484d" />
          </>
        ),
      };
    case 'laurel':
      return {
        back: (
          <>
            <path d="M38 22.5A22 7 0 0 1 82 22.5" fill="none" stroke={tint(c, -0.25)} strokeWidth="1.4" />
            {LAUREL.filter((p) => p.back).map((p) => laurelLeaf(p, p.i % 2 ? tint(c, -0.18) : tint(c, -0.08)))}
          </>
        ),
        front: (
          <>
            <path d="M38 22.5A22 7 0 0 0 82 22.5" fill="none" stroke={tint(c, -0.2)} strokeWidth="1.4" />
            {LAUREL.filter((p) => !p.back).map((p) => laurelLeaf(p, p.i % 2 ? tint(c, -0.1) : c))}
          </>
        ),
      };
    case 'santa':
      return {
        front: (
          <>
            <path d="M41 24Q43 6 63 4.5Q80 4 87 15Q77 10.5 70.5 12.5Q76 17 79 24Z" fill={c} />
            <circle cx="87.5" cy="16.5" r="5.5" fill={CREAM} />
            <rect x="37.5" y="21" width="45" height="9.5" rx="4.75" fill={CREAM} />
          </>
        ),
      };
    case 'bow':
      return {
        front: (
          <>
            <path d="M57.5 22L50.5 35.5L54.5 34L57 38L61 23Z" fill={tint(c, -0.06)} />
            <path d="M62.5 22L69.5 35.5L65.5 34L63 38L59 23Z" fill={tint(c, -0.06)} />
            <path d="M60 19C52 9 37.5 8 38.5 18.5C39.5 27.5 52 26 60 19Z" fill={c} />
            <path d="M60 19C68 9 82.5 8 81.5 18.5C80.5 27.5 68 26 60 19Z" fill={c} />
            <path d="M57 18C51 13.5 44 13.5 43 17.5M63 18C69 13.5 76 13.5 77 17.5" fill="none" stroke={d} strokeWidth="1.6" strokeLinecap="round" />
            <rect x="54.5" y="13.5" width="11" height="11" rx="4" fill={tint(c, -0.1)} />
          </>
        ),
      };
    case 'cat-ears':
      return {
        front: (
          <>
            <path d="M35.5 29Q34 15 38 4.5Q47.5 11 53 21.5Z" fill={c} />
            <path d="M84.5 29Q86 15 82 4.5Q72.5 11 67 21.5Z" fill={c} />
            <path d="M39.5 23.5Q39 15.5 40.8 10Q46.5 14.5 49.5 21Z" fill="#ff8fb1" />
            <path d="M80.5 23.5Q81 15.5 79.2 10Q73.5 14.5 70.5 21Z" fill="#ff8fb1" />
            <path d="M36.5 33A13.5 13.5 0 0 1 49 21H71A13.5 13.5 0 0 1 83.5 33" fill="none" stroke={c} strokeWidth="4.5" strokeLinecap="round" />
          </>
        ),
      };
    case 'flower-crown': {
      const other = c === '#f3efe8' ? '#ffb8c8' : CREAM;
      const middle = c === '#ffd166' ? '#ff8f7a' : '#ffd166';
      const ring = (back: boolean) => (
        <>
          {CROWN_LEAVES.filter((p) => p.back === back).map((p) => leaf(p, back ? '#3f8f4a' : '#5cb85c', 3.2, 1.5))}
          {CROWN_FLOWERS.filter((p) => p.back === back).map((p) => flower(p, p.i % 3 === 2 ? other : back ? tint(c, -0.08) : c, back ? 0.8 : 1, middle))}
        </>
      );
      return { back: ring(true), front: ring(false) };
    }
    default:
      return null; // the sweatband is always on, and anything newer than this build stays in the gym
  }
}

/** A heart round (cx, cy), about 0.8 × `w` across and 0.74 × `w` tall, as `heartShape()` in models.ts. */
const heart = (cx: number, cy: number, w: number) =>
  `M${cx} ${cy + 0.37 * w}C${cx - 0.62 * w} ${cy - 0.1 * w} ${cx - 0.42 * w} ${cy - 0.6 * w} ${cx} ${cy - 0.25 * w}C${cx + 0.42 * w} ${cy - 0.6 * w} ${cx + 0.62 * w} ${cy - 0.1 * w} ${cx} ${cy + 0.37 * w}Z`;
/** A cat-eye lens, its outer corner swept up. `s` is 1 for the left eye, -1 for the right. */
const catEye = (s: 1 | -1) => {
  const X = (dx: number) => (s > 0 ? 46 : 74) + s * dx;
  return `M${X(-8.5)} 83Q${X(-10)} 79.5 ${X(-13)} 77Q${X(-3)} 77 ${X(8)} 80Q${X(10.5)} 81 ${X(10)} 84.5Q${X(9)} 91.5 ${X(1)} 91.8Q${X(-7)} 91.8 ${X(-8.5)} 85Z`;
};

/** What goes on his face, over his eyes as in the gym. */
function facewear(id: string, c: string, clip: string): ReactNode {
  switch (id) {
    case 'shades':
      return (
        <>
          <rect x="36.5" y="79" width="19" height="13" rx="5.5" fill={c} />
          <rect x="64.5" y="79" width="19" height="13" rx="5.5" fill={c} />
          <path d="M55.5 82.5Q60 80 64.5 82.5" fill="none" stroke={c} strokeWidth="2.6" />
          <path d="M40 83l4-2.5M68 83l4-2.5" stroke="#fff" strokeOpacity="0.5" strokeWidth="2" strokeLinecap="round" />
        </>
      );
    case 'visor':
      return (
        <>
          <rect x="4" y="82" width="112" height="3.4" fill="#1e2025" clipPath={clip} />
          <rect x="25" y="78.5" width="70" height="11.5" rx="5.75" fill={c} opacity="0.93" />
          <path d="M31 81.5H52" stroke="#fff" strokeOpacity="0.55" strokeWidth="2" strokeLinecap="round" />
        </>
      );
    case 'mustache':
      return <path d="M52.5 92.3Q54.5 95.6 57.5 95Q59.3 94.6 60 93.6Q60.7 94.6 62.5 95Q65.5 95.6 67.5 92.3" fill="none" stroke={c} strokeWidth="3.8" strokeLinecap="round" strokeLinejoin="round" />;
    case 'heart-shades':
      return (
        <>
          <path d="M54 81Q60 78.5 66 81" fill="none" stroke={edge(c)} strokeWidth="2.2" />
          <path d={heart(46, 85.5, 20)} fill={c} stroke={edge(c)} strokeWidth="1.6" strokeLinejoin="round" />
          <path d={heart(74, 85.5, 20)} fill={c} stroke={edge(c)} strokeWidth="1.6" strokeLinejoin="round" />
          <path d="M41 82.5q1.5-2 4-2.5M69 82.5q1.5-2 4-2.5" fill="none" stroke="#fff" strokeOpacity="0.6" strokeWidth="1.8" strokeLinecap="round" />
        </>
      );
    case 'cat-eye':
      return (
        <g stroke={c} strokeWidth="2.4" strokeLinejoin="round">
          <path d={catEye(1)} fill="#dff1ff" fillOpacity="0.28" />
          <path d={catEye(-1)} fill="#dff1ff" fillOpacity="0.28" />
          <path d="M55.6 82Q60 80 64.4 82" fill="none" strokeWidth="2.2" />
        </g>
      );
    default:
      return null;
  }
}

/** A tutu's ruffled hem: scallops from `x0` back to `x1` along `y`. */
const hem = (x0: number, x1: number, y: number, n: number, dip: number) => {
  const w = (x0 - x1) / n;
  let d = '';
  for (let i = 0; i < n; i++) d += `Q${x0 - w * (i + 0.5)} ${y + dip} ${x0 - w * (i + 1)} ${y}`;
  return d;
};
const TUTU_BACK = `M21 99.5Q60 106 99 99.5L113 112${hem(113, 7, 112, 12, 4.5)}Z`;
const TUTU_FRONT = `M23 100.5Q60 107.5 97 100.5L107 110.5${hem(107, 13, 110.5, 10, 4)}Z`;

/** What goes round his base, under his face so it never hides the mouth. */
function waistwear(id: string, c: string, clip: string): ReactNode {
  switch (id) {
    case 'belt':
      return (
        <>
          <g clipPath={clip}>
            <rect x="4" y="102.5" width="112" height="8.5" fill={c} />
            <rect x="4" y="102.5" width="112" height="1.3" fill="#000" opacity="0.18" />
            <rect x="4" y="109.7" width="112" height="1.3" fill="#000" opacity="0.18" />
          </g>
          <rect x="53.5" y="101" width="13" height="11.5" rx="2" fill="#d5dae1" />
          <rect x="56.5" y="103.8" width="7" height="6" rx="1" fill={tint(c, -0.1)} />
        </>
      );
    case 'champ-belt':
      return (
        <>
          <rect x="4" y="102.5" width="112" height="9" fill="#2a2c31" clipPath={clip} />
          <circle cx="38" cy="107" r="4" fill={c} />
          <circle cx="82" cy="107" r="4" fill={c} />
          <ellipse cx="60" cy="107" rx="12.5" ry="8" fill={c} stroke={tint(c, -0.22)} strokeWidth="1.5" />
          <circle cx="60" cy="107" r="3.3" fill="#e5484d" />
        </>
      );
    case 'tutu':
      return (
        <>
          <path d={TUTU_BACK} fill={tint(c, -0.08)} />
          <path d={TUTU_FRONT} fill={c} opacity="0.94" />
          <path d="M36 104.5L28 111M48 106L45 112.5M60 106.8V113M72 106L75 112.5M84 104.5L92 111" stroke="#fff" strokeOpacity="0.35" strokeWidth="1.4" strokeLinecap="round" />
          <path d="M21 99.5Q60 106 99 99.5" fill="none" stroke={tint(c, -0.15)} strokeWidth="3.2" strokeLinecap="round" />
        </>
      );
    default:
      return null;
  }
}

/** The mascot. `arms` adds the little arms (best from about 48px up); `alive` adds a slow bob and a blink.
 *  He wears what he wears in his gym, unless he's `plain`, as on the logo; `wear` picks something else. */
export function Bro({ mood = 'happy', size = 64, arms = false, alive = false, plain = false, wear, className = '', style }: {
  mood?: BroMood;
  size?: number;
  arms?: boolean;
  alive?: boolean;
  plain?: boolean;
  wear?: BroWear;
  className?: string;
  style?: CSSProperties;
}) {
  const id = useId();
  const mine = useBroWear();
  const w: BroWear | null = plain ? null : wear ?? mine;
  const [l, r] = ARMS[mood];
  const band = w?.band ?? BAND;
  const knot = band === BAND ? KNOT : tint(band, -0.13);
  const clip = `url(#${id}c)`;
  const head = w?.head ? headwear(...w.head) : null;
  const fists = arms && (
    <>
      <circle cx={l[1]} cy={l[2]} r="7" fill={FIST} />
      <circle cx={r[1]} cy={r[2]} r="7" fill={FIST} />
    </>
  );
  return (
    <svg className={`bro${alive ? ' alive' : ''} ${className}`} width={size} height={size} viewBox="0 0 120 120" aria-hidden="true" style={style}>
      <defs>
        <linearGradient id={`${id}b`} x1="0" y1="0" x2="0.6" y2="1">
          <stop offset="0" stopColor={IRON_HI} />
          <stop offset="0.45" stopColor={IRON} />
          <stop offset="1" stopColor={IRON_LO} />
        </linearGradient>
        <clipPath id={`${id}c`}><path d={BODY} /></clipPath>
      </defs>
      {/* The headband's loose ends hang behind the body; its knot sits on top. */}
      <g fill="none" stroke={knot} strokeWidth="5.5" strokeLinecap="round"><path d="M24 62q-9-2-12-11" /><path d="M25 60q-4-7-2-14" /></g>
      {head?.back}
      {arms && <g fill="none" stroke={IRON} strokeWidth="9" strokeLinecap="round"><path d={l[0]} /><path d={r[0]} /></g>}
      {fists}
      <path d="M35 60V39a13 13 0 0 1 13-13h24a13 13 0 0 1 13 13V60" fill="none" stroke={HANDLE} strokeWidth="11" strokeLinecap="round" strokeLinejoin="round" />
      {/* The hairline rim keeps dark iron from melting into dark sheets and cards. */}
      <path d={BODY} fill={`url(#${id}b)`} stroke="#fff" strokeOpacity="0.16" strokeWidth="1" />
      <g clipPath={clip}>
        <rect x="4" y="57" width="112" height="11" fill={band} />
        <rect x="4" y="65.5" width="112" height="2.5" fill="#000" opacity="0.14" />
        <ellipse cx="60" cy="121" rx="46" ry="12" fill="#000" opacity="0.12" />
      </g>
      <circle cx="24.5" cy="62.5" r="4.6" fill={knot} />
      <path d="M28 89q-1.5-8 2.5-14" fill="none" stroke="#fff" strokeOpacity="0.4" strokeWidth="4.5" strokeLinecap="round" />
      {w?.waist && waistwear(w.waist[0], w.waist[1], clip)}
      {w?.waist?.[0] === 'tutu' && fists /* hands resting on the tutu, not behind it */}
      <g className="bro-eyes">{EYES[mood]}</g>
      {/* A moustache needs the room the smile usually has, so the mouth moves down a little under it. */}
      {w?.face?.[0] === 'mustache' ? <g transform="translate(0 2.5)">{MOUTH[mood]}</g> : MOUTH[mood]}
      {w?.face && facewear(w.face[0], w.face[1], clip)}
      {head?.front}
      {mood === 'sleep' && (
        <g className="bro-zz" fill="#fff" opacity="0.85" fontFamily="ui-rounded, system-ui" fontWeight="900">
          <text x="94" y="34" fontSize="15">z</text>
          <text x="105" y="21" fontSize="11">z</text>
        </g>
      )}
    </svg>
  );
}
