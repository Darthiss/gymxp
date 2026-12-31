// Bro's gym: a little 3D room that grows with your training. PROTOTYPE, on the room-prototype branch.
// This file is the pure part: the catalog, what your training has earned, the star balance and the
// floor-plan rules. The drawing lives in models.ts and scene.ts, which load only when the room opens.
//
// Two ways to get things, kept apart on purpose:
//   - Earned: your progress, shown. A machine's first medal brings it in and each better medal upgrades
//     its frame, your heaviest sets load it, trophies fill the cabinet, gym visits unlock posters, the
//     banner shows your rank, the torch burns as big as your best streak, the room grows with rank, and
//     the top ranks dress Bro in a champion belt, crown and laurel.
//   - Bought: almost all decor, walls, floors and clothes cost stars. Spending never lowers your level:
//     levels count every star ever earned, and the shop spends what's left over (`balance`). A present
//     (GIFTS) adds stars to spend and nothing else.
// Nothing here is ever taken away, nothing decays, and nothing is for a limited time.
import { flameFor, medalOf, type Flame, type GameState } from '../lib/engine';
import type { Exercise, Session } from '../lib/types';
import { today, toISODate } from '../lib/util';
import { ACHIEVEMENTS, TROPHY_GROUPS, type AchievementCategory, type AchievementDef, type Rarity } from '../lib/trophies';

// ---------- Machines: one per kind of station, earned with its first medal ----------

// Never rename an id: a room stores its machines by it. `legs` was the leg machine before leg
// extensions, curls, the hip machine and calf raises got machines of their own; it's the glute machine now.
export type StationId =
  | 'press' | 'cable' | 'rack' | 'dumbbells' | 'legpress' | 'legs' | 'pullup' | 'kettlebells' | 'mat'
  | 'bench' | 'platform' | 'dbbench' | 'pecdeck' | 'pulldown' | 'row' | 'legext' | 'legcurl' | 'hip' | 'calf';

export const STATIONS: { id: StationId; name: string; what: string }[] = [
  { id: 'bench', name: 'Bench press', what: 'a barbell bench press' },
  { id: 'rack', name: 'Squat rack', what: 'a barbell squat, press or curl' },
  { id: 'platform', name: 'Deadlift platform', what: 'a barbell deadlift or hip thrust' },
  { id: 'dumbbells', name: 'Dumbbell rack', what: 'a dumbbell exercise' },
  { id: 'dbbench', name: 'Adjustable bench', what: 'a dumbbell press or flye' },
  { id: 'press', name: 'Press machine', what: 'a machine press, row, curl or crunch' },
  { id: 'pecdeck', name: 'Pec deck', what: 'the pec deck or reverse flyes' },
  { id: 'cable', name: 'Cable tower', what: 'a cable exercise' },
  { id: 'pulldown', name: 'Lat pulldown', what: 'a lat pulldown' },
  { id: 'row', name: 'Seated row', what: 'a seated cable row' },
  { id: 'pullup', name: 'Pull-up tower', what: 'a pull-up, dip or hanging exercise' },
  { id: 'legpress', name: 'Leg press', what: 'the leg press or hack squat' },
  { id: 'legext', name: 'Leg extension', what: 'leg extensions' },
  { id: 'legcurl', name: 'Leg curl', what: 'a leg curl' },
  { id: 'hip', name: 'Hip machine', what: 'the adductor or abductor machine' },
  { id: 'calf', name: 'Calf raise', what: 'a calf raise machine' },
  { id: 'legs', name: 'Glute machine', what: 'a glute machine' },
  { id: 'kettlebells', name: 'Kettlebell stand', what: 'a kettlebell exercise or a carry' },
  { id: 'mat', name: 'Floor mat', what: 'a bodyweight exercise' },
];

// ---------- Zones: a real gym keeps its areas apart ----------

/** An area of the gym, marked by a word painted on the floor. A new machine arrives beside the word for its
 *  zone, if you've painted one; nothing already placed is ever moved. */
export type Zone = 'legs' | 'push' | 'pull' | 'core' | 'cardio';
export const ZONES: Record<Zone, { word: string; blurb: string }> = {
  legs: { word: 'LEGS', blurb: 'New leg machines and the push sled arrive beside it' },
  push: { word: 'PUSH', blurb: 'New pressing machines arrive beside it' },
  pull: { word: 'PULL', blurb: 'New pulling machines arrive beside it' },
  core: { word: 'CORE', blurb: 'A new floor mat, reformer or yoga mat arrives beside it' },
  cardio: { word: 'CARDIO', blurb: 'A new bike, treadmill, rower or stair climber arrives beside it' },
};

/** Each machine's zone, by the movement it trains. The cable tower, dumbbells and kettlebells do a bit of
 *  everything, so they have none and keep to the walls. */
const STATION_ZONE: Partial<Record<StationId, Zone>> = {
  rack: 'legs', platform: 'legs', legpress: 'legs', legext: 'legs', legcurl: 'legs', hip: 'legs', calf: 'legs', legs: 'legs',
  bench: 'push', dbbench: 'push', press: 'push', pecdeck: 'push',
  pulldown: 'pull', row: 'pull', pullup: 'pull',
  mat: 'core',
};

/** Which station in the room an exercise belongs to, or null if none fits (benchmarks, odd custom gear).
 *  Custom exercises have made-up ids, so the name is read too. */
export function stationFor(ex: Exercise): StationId | null {
  if (ex.benchmark) return null;
  const eq = ex.equipment.toLowerCase();
  const id = `${ex.id} ${ex.name}`.toLowerCase().replace(/[\s_-]+/g, ' ');
  const p = ex.pattern;
  if (/leg press|hack squat/.test(id)) return 'legpress';
  if (eq.includes('cable')) {
    if (p === 'v-pull' && /pulldown/.test(id) && !/straight arm/.test(id)) return 'pulldown';
    if (p === 'h-pull' && /\brow/.test(id)) return 'row';
    return 'cable';
  }
  if (eq.includes('smith') || eq.includes('barbell') || eq.includes('ez bar')) {
    if (p === 'h-push') return 'bench';
    if (p === 'hinge' && !eq.includes('smith')) return 'platform';
    return 'rack';
  }
  if (eq.includes('dumbbell')) return p === 'h-push' || p === 'v-push' ? 'dbbench' : 'dumbbells';
  if (eq.includes('kettlebell') || eq.includes('free weight') || p === 'carry') return 'kettlebells';
  if (eq.includes('machine') || eq.includes('plate')) {
    if (/pull up|\bdip/.test(id)) return 'pullup';
    if (/calf/.test(id)) return 'calf';
    if (/leg extension/.test(id)) return 'legext';
    if (/leg curl/.test(id)) return 'legcurl';
    if (/adductor|abductor/.test(id)) return 'hip';
    if (/butterfly|\bfly|\bflye|pec deck/.test(id)) return 'pecdeck';
    return ex.group === 'Legs' || ex.group === 'Glutes' ? 'legs' : 'press';
  }
  if (eq.includes('bodyweight') || eq.includes('bench')) return p === 'v-pull' || /\bdip|hanging|chin/.test(id) ? 'pullup' : 'mat';
  return null;
}

// ---------- Your heaviest set, loaded on the machine ----------

/** How a station shows the heaviest set you've done on it: plates on a bar or on the leg press's
 *  horns, the plates you lift off a weight stack, or a pair of dumbbells by the bench. */
export type LoadKind = 'bar' | 'horns' | 'stack' | 'pair';
export const LOAD_KIND: Partial<Record<StationId, LoadKind>> = {
  bench: 'bar', rack: 'bar', platform: 'bar', legpress: 'horns', dbbench: 'pair',
  press: 'stack', cable: 'stack', pecdeck: 'stack', pulldown: 'stack', row: 'stack',
  legext: 'stack', legcurl: 'stack', hip: 'stack', calf: 'stack', legs: 'stack',
};
/** The lift a station is known for wins its bar, even when something else there went heavier. */
const SIGNATURE: Partial<Record<StationId, RegExp>> = { rack: /squat/i, platform: /deadlift/i };

/** Competition plates in kg, heaviest first. Each has its colour in models.ts. */
export const PLATES = [25, 20, 15, 10, 5, 2.5, 1.25];
/** One plate of a weight stack. */
export const STACK_PLATE = 5;

/** The plates on one side of a bar, heaviest first, the way you'd load it. Anything under the
 *  smallest plate is left off. */
export function platesPerSide(kg: number): number[] {
  const out: number[] = [];
  let left = Math.round(kg * 100) / 100;
  for (const p of PLATES) while (left >= p - 1e-6 && out.length < 40) { out.push(p); left -= p; }
  return out;
}

export interface StationLoad {
  kind: LoadKind;
  exerciseId: string;
  name: string;
  kg: number; // the heaviest set, as logged: a bar's total, the leg press's plates, a stack's pin, one dumbbell
  side: number[]; // plates on each side, for a bar or the leg press
  pins: number; // stack plates lifted
}

/** The load a station shows, from the heaviest set on any of its exercises. Assisted, timed and
 *  bodyweight-plus sets don't load anything. */
function loadFor(id: StationId, list: { ex: Exercise; kg: number }[]): StationLoad | undefined {
  const kind = LOAD_KIND[id];
  if (!kind) return undefined;
  let pool = list.filter(({ ex, kg }) => kg > 0 && !ex.assisted && !ex.hold && !ex.bwFactor);
  const sig = SIGNATURE[id];
  if (sig && pool.some(({ ex }) => sig.test(ex.id) || sig.test(ex.name))) pool = pool.filter(({ ex }) => sig.test(ex.id) || sig.test(ex.name));
  const perSide = ({ ex, kg }: { ex: Exercise; kg: number }) =>
    kind === 'bar' ? Math.max(0, (kg - (ex.barKg ?? 0)) / 2) : kind === 'horns' ? kg / 2 : kg;
  let top: { ex: Exercise; kg: number } | undefined;
  for (const x of pool) if (!top || perSide(x) > perSide(top)) top = x;
  if (!top) return undefined;
  return {
    kind,
    exerciseId: top.ex.id,
    name: top.ex.name,
    kg: top.kg,
    side: kind === 'bar' || kind === 'horns' ? platesPerSide(perSide(top)) : [],
    pins: kind === 'stack' ? Math.max(1, Math.round(top.kg / STACK_PLATE)) : 0,
  };
}

export interface StationMedal { exerciseId: string; name: string; tier: number; points: number }
export interface StationState { id: StationId; best: StationMedal; medals: StationMedal[]; load?: StationLoad }

/** Stations you've earned: each has at least one exercise with a medal. The best medal sets its frame,
 *  and the heaviest set on any of its exercises is loaded on it. */
export function stationStates(g: GameState, exMap: Map<string, Exercise>): Map<StationId, StationState> {
  const out = new Map<StationId, StationState>();
  const lifts = new Map<StationId, { ex: Exercise; kg: number }[]>();
  for (const [exerciseId, b] of g.bests) {
    const ex = exMap.get(exerciseId);
    const id = ex ? stationFor(ex) : null;
    if (!id || !ex) continue;
    lifts.set(id, [...(lifts.get(id) ?? []), { ex, kg: b.maxKg }]);
    const tier = medalOf(b.points).tier;
    if (tier < 0) continue;
    const m: StationMedal = { exerciseId, name: ex.name, tier, points: b.points };
    const s = out.get(id);
    if (!s) out.set(id, { id, best: m, medals: [m] });
    else {
      s.medals.push(m);
      if (m.points > s.best.points) s.best = m;
    }
  }
  for (const s of out.values()) {
    s.medals.sort((a, b) => b.points - a.points);
    s.load = loadFor(s.id, lifts.get(s.id) ?? []);
  }
  return out;
}

/** What the 3D model needs to draw a station: its frame and its load. */
export interface StationLook { tier: number; side?: number[]; pins?: number; kg?: number }

export const stationLook = (s: StationState): StationLook => ({
  tier: s.best.tier,
  ...(s.load?.side.length ? { side: s.load.side } : {}),
  ...(s.load?.pins ? { pins: s.load.pins } : {}),
  ...(s.load?.kind === 'pair' ? { kg: s.load.kg } : {}),
});

/** One line for a machine's card about what's loaded on it. */
export function loadLine(l: StationLoad): string {
  const kg = (n: number) => `${+n.toFixed(2)}\u00a0kg`; // never split from its number
  if (l.kind === 'pair') return `Your heaviest pair: ${kg(l.kg)} dumbbells, on ${l.name}.`;
  if (l.kind === 'stack') return `Pinned at your best: ${kg(l.kg)} on ${l.name}.`;
  const per = l.side.reduce((a, b) => a + b, 0);
  const plates = l.side.length ? `${kg(per)} a side` : l.kind === 'bar' ? 'just the bar' : 'no plates yet';
  return `Loaded with your best: ${kg(l.kg)} on ${l.name}, ${plates}.`;
}

// ---------- The room grows with your rank ----------

export const ROOM_SIZES: { minLevel: number; size: number; rank: string }[] = [
  { minLevel: 1, size: 10, rank: 'Rookie' },
  { minLevel: 15, size: 11, rank: 'Steady Lifter' },
  { minLevel: 31, size: 12, rank: 'Seasoned Lifter' },
  { minLevel: 45, size: 13, rank: 'Powerhouse' },
];

export function roomSize(level: number): number {
  let size = ROOM_SIZES[0].size;
  for (const r of ROOM_SIZES) if (level >= r.minLevel) size = r.size;
  return size;
}

export const nextRoom = (level: number) => ROOM_SIZES.find((r) => r.minLevel > level);

// ---------- The catalog ----------

/** Where a thing goes. On the floor there are three layers, each colliding only with itself: things that
 *  stand (`floor`), rugs and floor pieces under them (`rug`), and words painted on top of either (`paint`). */
export type Mount = 'floor' | 'rug' | 'paint' | 'wall' | 'wear' | 'wallpaper' | 'flooring';
export type Slot = 'head' | 'face' | 'hands' | 'waist';
export type Section = 'Plants' | 'Furniture' | 'Zones' | 'Extras' | 'Lights' | 'Pets' | 'Fun' | 'Argentina' | 'Pink' | 'Walls' | 'Posters' | 'Room' | 'Machines' | 'Earned' | 'Wardrobe' | 'Christmas';

export type Earn =
  | { station: StationId }
  | { trophies: number }
  | { visits: number } // gym days
  | { level: number }
  | { records: number } // personal records set
  | { season: string } // a gift: yours from the first time its season comes round, out every year in it
  | { always: true };

export interface ItemDef {
  id: string;
  name: string;
  mount: Mount;
  section: Section;
  w: number; // tiles across (floor, rug and wall items)
  d: number; // tiles deep (floor and rug items)
  y?: number; // a wall item's height on the wall, to its centre
  high?: boolean; // up by the top of the wall, over the pictures: it only collides with other high things
  price: number; // stars; 0 for starters and earned things
  colors: string[]; // the first is the default
  slot?: Slot;
  earn?: Earn; // earned by training, never bought
  starter?: boolean; // in the room from day one
  season?: string; // seasonal decor: out only in its season (SEASONS), packed away in its spot the rest of the year
  zone?: Zone; // a machine's area, or the area a painted word marks
  blurb?: string;
}

// ---------- Seasons: decor that comes out for a holiday, then is packed away until next year ----------

// Seasonal things are never a reason to hurry: what's for sale stays for sale all year, and everything comes
// back next time. `from` and `to` are MM-DD, both included; a season can run over New Year.
export interface SeasonDef { id: string; name: string; from: string; to: string; when: string }
export const SEASONS: SeasonDef[] = [
  // Out until Three Kings' Day, when trees come down in Argentina.
  { id: 'xmas', name: 'Christmas', from: '12-01', to: '01-06', when: '1 December to 6 January' },
];

/** The season a local YYYY-MM-DD date falls in, if any. */
export function seasonOn(date: string): string | null {
  const md = date.slice(5);
  for (const s of SEASONS) if (s.from <= s.to ? md >= s.from && md <= s.to : md >= s.from || md <= s.to) return s.id;
  return null;
}
export const seasonOf = (item: string) => SEASONS.find((s) => s.id === ITEM.get(item)?.season);
/** Whether something is out in the room now: everything is, except seasonal decor outside its season. */
export const inSeason = (item: string, season: string | null) => {
  const s = ITEM.get(item)?.season;
  return !s || s === season;
};

// ---------- Motivational posters: a new one every so many gym visits, and the best in the shop ----------

/** Bro stars in every one. The art is drawn in models.ts, keyed by id; never rename an id. The lines
 *  stay kind: they cheer, joke or say rest, and never guilt (the game design's rule for everything Bro says),
 *  and the jokes are our own: no parodies of real posters, films or brands. A poster with `visits` is earned
 *  on the visits ladder (those stay in ascending order); one with `price` is sold in the shop instead. */
export interface PosterDef { id: string; visits?: number; price?: number; name: string; title: string[]; caption: string }
export const POSTERS: PosterDef[] = [
  { id: 'hang', visits: 1, name: 'Hang in there', title: ['HANG IN THERE'], caption: 'Day one: done.' },
  { id: 'show', visits: 5, name: 'Show up', title: ['SHOW UP'], caption: "It's most of the work." },
  { id: 'today', visits: 10, name: "Today is tomorrow's yesterday", title: ['TODAY IS', "TOMORROW'S YESTERDAY"], caption: 'Think about it.' },
  { id: 'lift', visits: 20, name: 'Just lift it', title: ['JUST LIFT IT'], caption: 'Overthinking burns no calories.' },
  { id: 'rest', visits: 30, name: 'Rest is training too', title: ['REST IS', 'TRAINING TOO'], caption: 'Muscles grow while you sleep.' },
  { id: 'hydrate', visits: 40, name: 'Stay hydrated', title: ['STAY HYDRATED'], caption: "Bro is solid iron. You're mostly water." },
  { id: 'strong', visits: 50, name: 'Strong is the new strong', title: ['STRONG IS', 'THE NEW STRONG'], caption: 'Deep.' },
  { id: 'legs', visits: 75, name: 'Leg day', title: ['LEG DAY'], caption: 'Bro has no legs. Train yours.' },
  { id: 'summit', visits: 100, name: 'Success', title: ['SUCCESS'], caption: 'A hundred visits. Enjoy the view.' },
  { id: 'believe', visits: 150, name: 'Believe', title: ['BELIEVE'], caption: 'In yourself. And in progressive overload.' },
  { id: 'repeat', visits: 250, name: 'Eat. Sleep. Lift. Repeat.', title: ['EAT. SLEEP.', 'LIFT. REPEAT.'], caption: 'The whole plan, really.' },
  { id: 'legend', visits: 500, name: 'Legendary', title: ['LEGENDARY'], caption: 'Five hundred visits. Take a bow.' },
  { id: 'cardio', visits: 750, name: 'Cardio', title: ['CARDIO'], caption: 'Bro rolls. You run.' },
  { id: 'thousand', visits: 1000, name: 'One thousand', title: ['ONE THOUSAND'], caption: "Bro lost count at 400. You didn't." },
  { id: 'zen', visits: 1500, name: 'Inner peace', title: ['INNER PEACE'], caption: 'Found it between sets.' },
  { id: 'long', visits: 2500, name: 'The long game', title: ['THE LONG GAME'], caption: 'Years of showing up. Bro is a little emotional.' },
  // For sale: the best ones.
  { id: 'sixpack', price: 40, name: 'Six-pack', title: ['SIX-PACK'], caption: 'Abs are made in the kitchen.' },
  { id: 'heavy', price: 40, name: 'Heavy day', title: ['HEAVY DAY'], caption: 'The bar gave up first.' },
  { id: 'mirror', price: 40, name: 'Form check', title: ['FORM CHECK'], caption: 'Mostly checking the arms.' },
  { id: 'spot', price: 40, name: 'Spot me', title: ['SPOT ME'], caption: "Bro's got you. Mostly emotionally." },
  { id: 'glow', price: 40, name: 'Glow up', title: ['GLOW UP'], caption: 'Progress looks good on you.' },
  { id: 'snail', price: 40, name: 'Slow progress', title: ['SLOW PROGRESS'], caption: 'Still progress. Ask the snail.' },
  { id: 'asado', price: 40, name: 'Sunday asado', title: ['SUNDAY ASADO'], caption: 'Protein has never smelled this good.' },
  { id: 'mate', price: 40, name: 'Rest between sets', title: ['REST BETWEEN', 'SETS'], caption: 'One mate. Maybe two.' },
  { id: 'cat', price: 40, name: 'Trust your spotter', title: ['TRUST YOUR', 'SPOTTER'], caption: 'Unless your spotter is a cat.' },
];
export const posterOf = (item: string) => POSTERS.find((p) => `poster-${p.id}` === item);
/** The posters earned by gym visits, in the order they come. */
export const VISIT_POSTERS = POSTERS.filter((p): p is PosterDef & { visits: number } => p.visits !== undefined);
export const nextPoster = (visits: number) => VISIT_POSTERS.find((p) => p.visits > visits);

const PADS = ['#c3f73a', '#ff8f7a', '#7cc6ff', '#b99cff', '#ffd166'];
const POTS = ['#d9805f', '#f1e6d2', '#8fb59a', '#3a3d44'];
const SOFT = ['#ff9fb2', '#7cc6ff', '#c3f73a', '#ffd166', '#b99cff'];

const floor = (id: string, name: string, section: Section, w: number, d: number, price: number, colors: string[], blurb?: string): ItemDef =>
  ({ id, name, mount: 'floor', section, w, d, price, colors, blurb });
const wall = (id: string, name: string, w: number, y: number, price: number, colors: string[], blurb?: string): ItemDef =>
  ({ id, name, mount: 'wall', section: 'Walls', w, d: 0, y, price, colors, blurb });
const wear = (id: string, name: string, slot: Slot, price: number, colors: string[], earn?: Earn): ItemDef =>
  ({ id, name, mount: 'wear', section: 'Wardrobe', w: 0, d: 0, slot, price, colors, earn });
const room = (id: string, name: string, mount: 'wallpaper' | 'flooring', price: number, starter?: boolean): ItemDef =>
  ({ id, name, mount, section: 'Room', w: 0, d: 0, price, colors: [], ...(starter ? { starter } : {}) });

/** Each machine's footprint in tiles, across and deep. */
const FOOTPRINT: Record<StationId, [number, number]> = {
  bench: [2, 2], rack: [2, 2], platform: [2, 1], dumbbells: [2, 1], dbbench: [1, 2], press: [1, 2], pecdeck: [1, 2],
  cable: [2, 1], pulldown: [1, 2], row: [1, 2], pullup: [1, 1], legpress: [1, 2], legext: [1, 2], legcurl: [1, 2],
  hip: [1, 2], calf: [1, 1], legs: [1, 2], kettlebells: [1, 1], mat: [1, 2],
};

const station = ({ id, name }: { id: StationId; name: string }): ItemDef => {
  const [w, d] = FOOTPRINT[id];
  return { id: `station-${id}`, name, mount: 'floor', section: 'Machines', w, d, price: 0, colors: PADS, earn: { station: id }, ...(STATION_ZONE[id] ? { zone: STATION_ZONE[id] } : {}) };
};

/** A floor piece: machines and furniture stand on it, as on a rug. */
const piece = (id: string, name: string, w: number, d: number, price: number, colors: string[], blurb: string): ItemDef =>
  ({ id, name, mount: 'rug', section: 'Zones', w, d, price, colors, blurb });
const PAINT = ['#f3efe8', '#c3f73a', '#ffd166', '#ff8f7a'];
/** A zone's word, painted on the floor, three tiles long. The id is `paint-` and the zone; never rename one. */
const painted = (z: Zone): ItemDef =>
  ({ id: `paint-${z}`, name: `Painted ${ZONES[z].word}`, mount: 'paint', section: 'Zones', w: 3, d: 1, price: 15, colors: PAINT, zone: z, blurb: ZONES[z].blurb });

export const ITEMS: ItemDef[] = [
  // Bro lives here.
  { id: 'bro', name: 'Bro', mount: 'floor', section: 'Earned', w: 1, d: 1, price: 0, colors: [], earn: { always: true } },

  // Earned by training.
  ...STATIONS.map(station),
  { id: 'banner', name: 'Rank banner', mount: 'wall', section: 'Earned', w: 1, d: 0, y: 1.45, price: 0, colors: [], earn: { always: true }, blurb: 'Shows your rank and level' },
  // The id is from when it was a shelf; never rename it.
  { id: 'trophy-shelf', name: 'Trophy cabinet', mount: 'wall', section: 'Earned', w: 2, d: 0, y: 1.25, price: 0, colors: ['#3a3d44', '#c89263', '#f1e6d2'], earn: { trophies: 1 }, blurb: 'A shelf for each kind of trophy, filling up as you earn them' },
  // Three things that make the room useful: plan.ts writes on them, and tapping one opens what it's for.
  { id: 'board', name: 'Whiteboard', mount: 'wall', section: 'Earned', w: 2, d: 0, y: 1.5, price: 0, colors: ['#9aa3ad', '#3a3d44', '#c89263', '#ff9fb2'], earn: { always: true }, blurb: 'Your next workout is always on it' },
  { id: 'calendar', name: 'Gym calendar', mount: 'wall', section: 'Earned', w: 1, d: 0, y: 1.5, price: 0, colors: ['#e5484d', '#3d6fd8', '#2f8f4e', '#3a3d44', '#ff9fb2'], earn: { always: true }, blurb: 'This month, with every gym day ticked off' },
  { id: 'pr-bell', name: 'Record bell', mount: 'wall', section: 'Earned', w: 1, d: 0, y: 1.55, price: 0, colors: [], earn: { records: 1 }, blurb: 'Ring it for your latest record' },
  ...POSTERS.map((p): ItemDef => ({
    id: `poster-${p.id}`, name: `“${p.name}”`, mount: 'wall', w: 1, d: 0, y: 1.45, colors: ['#16181c', '#f3efe8', '#c89263'],
    ...(p.visits !== undefined ? { section: 'Earned', price: 0, earn: { visits: p.visits } } : { section: 'Posters', price: p.price ?? 40 }),
  })),
  { id: 'torch', name: 'Streak torch', mount: 'floor', section: 'Earned', w: 1, d: 1, price: 0, colors: [], earn: { always: true }, blurb: 'Burns as big as your best streak, and never goes out' },

  // Plants.
  floor('plant-cactus', 'Cactus', 'Plants', 1, 1, 15, POTS),
  { ...floor('plant-monstera', 'Monstera', 'Plants', 1, 1, 30, POTS), starter: true },
  floor('plant-tree', 'Fluffy tree', 'Plants', 1, 1, 45, POTS),

  // Furniture.
  { id: 'rug-round', name: 'Round rug', mount: 'rug', section: 'Furniture', w: 2, d: 2, price: 20, colors: ['#5d6b7d', '#f2b5a0', '#a8d5c2', '#c9b8f0', '#f6d98b'], starter: true },
  { id: 'rug-stripe', name: 'Striped rug', mount: 'rug', section: 'Furniture', w: 3, d: 2, price: 30, colors: ['#7cc6ff', '#ff9fb2', '#c3f73a', '#ffd166'] },
  { id: 'rug-big', name: 'Big rug', mount: 'rug', section: 'Furniture', w: 4, d: 3, price: 40, colors: ['#5d6b7d', '#b4574a', '#5f8f7a', '#c9a45c'] },
  floor('beanbag', 'Beanbag', 'Furniture', 1, 1, 25, SOFT),
  floor('bench', 'Wooden bench', 'Furniture', 2, 1, 35, ['#c89263', '#e3b98a', '#8a5a3b']),
  floor('fridge', 'Smoothie fridge', 'Furniture', 1, 1, 60, ['#f3efe8', '#ff9fb2', '#a8d5c2', '#3a3d44']),

  floor('lockers', 'Lockers', 'Furniture', 1, 1, 50, ['#3d6fd8', '#3a3d44', '#e5484d', '#8fb59a']),

  // Zones: floor pieces that say what an area is for, and words painted on the floor.
  // Grey first: the room starts on black rubber, and tiles the same colour wouldn't mark anything out.
  piece('zone-rubber', 'Rubber tiles', 3, 3, 40, ['#565b63', '#303339', '#2f4f7d', '#7d3434'], 'Heavy tiles for the free weights'),
  piece('zone-platform', 'Lifting platform', 3, 3, 60, ['#d8a774', '#b07a4c', '#e6c99c'], 'Boards down the middle and rubber either side, for a rack or a bar'),
  piece('zone-turf', 'Turf lane', 2, 5, 55, ['#4f9f49', '#2f6e3a', '#3a3d44', '#b8453a'], 'For carries and sled pushes, with a line every metre'),
  piece('zone-track', 'Cardio corner', 3, 3, 45, ['#c4553b', '#3d6fd8', '#3a3d44'], 'A bend of running track that fits a corner'),
  ...(Object.keys(ZONES) as Zone[]).map(painted),

  // Gym extras. Cardio machines are decor, not machines: they hold no medals, since cardio only counts
  // through watch minutes. They belong to the cardio zone, so once CARDIO is painted they arrive beside it.
  { ...floor('spin-bike', 'Spin bike', 'Extras', 1, 1, 50, ['#e5484d', '#3d6fd8', '#c3f73a', '#3a3d44', '#ff9fb2']), zone: 'cardio' },
  { ...floor('treadmill', 'Treadmill', 'Extras', 1, 2, 70, ['#3d6fd8', '#e5484d', '#c3f73a', '#9aa3ad', '#ff9fb2']), zone: 'cardio' },
  { ...floor('rower', 'Rowing machine', 'Extras', 1, 2, 60, ['#3a3d44', '#c89263', '#3d6fd8']), zone: 'cardio' },
  { ...floor('stairs', 'Stair climber', 'Extras', 1, 2, 65, ['#3a3d44', '#e5484d', '#3d6fd8', '#c3f73a', '#ff9fb2']), zone: 'cardio' },
  { ...floor('sled', 'Push sled', 'Extras', 1, 2, 45, ['#e5484d', '#3d6fd8', '#ffc43d', '#3a3d44'], 'At home on a turf lane'), zone: 'legs' },
  floor('scale', 'Weigh-in scale', 'Extras', 1, 1, 20, ['#f3efe8', '#3a3d44', '#ff9fb2', '#a8d5c2'], 'A shortcut to your weigh-ins'),
  floor('shakes', 'Shake station', 'Extras', 1, 1, 25, ['#3a3d44', '#e5484d', '#7cc6ff', '#c3f73a'], 'A tub of protein and a shaker or two'),
  floor('cooler', 'Water cooler', 'Extras', 1, 1, 45, ['#7cc6ff', '#a8e6cf']),
  floor('bag', 'Punching bag', 'Extras', 1, 1, 70, ['#e5484d', '#3a3d44', '#7cc6ff', '#ff9fb2']),

  // Lights: all of them switch with a tap and glow brightest after dark. The strip and the track run along the
  // top of a wall, over whatever hangs there.
  floor('lamp', 'Floor lamp', 'Lights', 1, 1, 30, ['#ffe2a8', '#ffb8c4', '#c9f0ff']),
  { ...wall('led-strip', 'LED strip', 2, 2.36, 30, ['#c3f73a', '#ff4fa3', '#38d6ff', '#a06bff', '#ffb347']), section: 'Lights', high: true, blurb: 'Washes the wall in colour from the top down' },
  { ...wall('spots', 'Track lights', 2, 2.3, 45, ['#3a3d44', '#f3efe8', '#c89263']), section: 'Lights', high: true, blurb: 'Three spotlights for whatever hangs underneath' },
  { ...wall('neon', 'Neon bolt', 1, 1.5, 50, ['#c3f73a', '#ff6fb5', '#5fd3ff']), section: 'Lights' },
  { ...wall('neon-bro', 'Neon Bro', 1, 1.5, 55, ['#c3f73a', '#ff6fb5', '#5fd3ff', '#ffb347']), section: 'Lights' },
  floor('disco', 'Disco ball', 'Lights', 1, 1, 60, ['#d5dae1', '#ffc43d', '#ff9fb2'], 'Turns when you switch it on, and all night if there’s music'),

  // Pets. They only ever want company: nothing to feed, nothing to forget.
  floor('pet-cat', 'Cat', 'Pets', 1, 1, 50, ['#e79a4e', '#3a3d44', '#f3efe8', '#9aa3ad'], 'Supervises'),
  floor('pet-dog', 'Dog', 'Pets', 1, 1, 50, ['#c08a55', '#f3efe8', '#3a3d44', '#8a5a3b'], 'Follows Bro around the gym'),
  floor('pet-capy', 'Carpincho', 'Pets', 1, 1, 70, ['#a9764b', '#7d5436'], 'With a mandarin on its head, as is tradition'),

  // Fun.
  floor('hoop', 'Basketball hoop', 'Fun', 1, 1, 55, ['#e5484d', '#3d6fd8', '#3a3d44', '#ff9fb2'], 'Shoot a few between sets'),
  floor('vending', 'Vending machine', 'Fun', 1, 1, 55, ['#e5484d', '#3d6fd8', '#3a3d44', '#a8d5c2'], 'Everything in it comes with a training tip'),
  floor('ball', 'Gym ball', 'Fun', 1, 1, 15, SOFT),
  floor('plyo', 'Plyo boxes', 'Fun', 1, 1, 30, ['#e5484d', '#3d6fd8', '#c3f73a', '#3a3d44', '#ff9fb2']),
  floor('speaker', 'Speaker', 'Fun', 1, 1, 40, ['#3a3d44', '#f3efe8', '#ff8f7a']),
  floor('ropes', 'Battle ropes', 'Fun', 1, 2, 45, ['#3d6fd8', '#2a2c31', '#e5484d']),

  // An Argentine corner. No club crests, logos or brand names, here or anywhere in the room.
  floor('mate', 'Mate and thermos', 'Argentina', 1, 1, 35, ['#c8ccd2', '#2f8f4e', '#e5484d', '#3a3d44'], 'A mate with its bombilla, and hot water for the next round'),
  { ...wall('flag', 'Argentine flag', 2, 1.5, 40, ['#74acdf']), section: 'Argentina' },
  { ...wall('scarf', 'Football scarf', 2, 1.8, 25, ['#74acdf', '#e5484d', '#3d6fd8', '#2f8f4e', '#3a3d44']), section: 'Argentina', blurb: 'In plain colours, so it backs whoever you back' },

  // A pink corner: Pilates, bubble tea and a mirror for the progress pics. Pink first, and other pastels too.
  // The reformer and the yoga mat are decor, like the cardio machines: they belong to the core zone.
  floor('boba', 'Bubble tea', 'Pink', 1, 1, 30, ['#ff9fb2', '#c9b8f0', '#a8e6cf', '#f3efe8'], 'Milk tea, taro and strawberry, pearls at the bottom'),
  { ...floor('reformer', 'Pilates reformer', 'Pink', 1, 2, 60, ['#ffc2d1', '#c9b8f0', '#a8d5c2', '#f3efe8', '#3a3d44'], 'A padded carriage on springs, with a foot bar and straps'), zone: 'core' },
  { ...floor('yoga', 'Yoga mat', 'Pink', 1, 2, 25, ['#c9b8f0', '#ff9fb2', '#a8d5c2', '#7cc6ff'], 'With two blocks and a strap'), zone: 'core' },
  floor('pastel-dbs', 'Pastel dumbbells', 'Pink', 1, 1, 30, ['#f3efe8', '#ffc2d1', '#3a3d44'], 'Three pairs, in pink, lilac and mint'),
  floor('selfie-mirror', 'Selfie mirror', 'Pink', 1, 1, 50, ['#ffb8c8', '#f3efe8', '#e3b98a', '#3a3d44'], 'Ringed with bulbs that switch, for the progress pics'),
  floor('tulips', 'Tulips', 'Pink', 1, 1, 20, ['#ff8fb1', '#e5484d', '#ffd166', '#f3efe8'], 'In a glass vase, on a little table'),
  { id: 'rug-heart', name: 'Heart rug', mount: 'rug', section: 'Pink', w: 2, d: 2, price: 25, colors: ['#ffb8c8', '#c9b8f0', '#e5484d', '#f3efe8'] },
  { ...wall('neon-heart', 'Neon heart', 1, 1.5, 50, ['#ff6fb5', '#ff4d6d', '#b99cff', '#f3efe8']), section: 'Pink' },

  // On the walls.
  { ...wall('window', 'Window', 2, 1.45, 40, ['#f3efe8', '#c89263', '#3a3d44']), starter: true },
  wall('clock', 'Clock', 1, 1.6, 15, ['#f3efe8', '#ffd166', '#7cc6ff']),
  wall('poster', 'Poster', 1, 1.4, 20, ['#ff9fb2', '#7cc6ff', '#c3f73a']),
  wall('painting', 'Painting', 1, 1.4, 30, ['#f6d98b', '#a8d5c2', '#c9b8f0']),
  wall('plant-shelf', 'Plant shelf', 2, 1.55, 35, POTS),
  wall('mirror', 'Gym mirror', 2, 1.15, 60, ['#f3efe8', '#c89263', '#3a3d44']),

  // Christmas. The tree and the Santa hat are a gift; the best of it is bought.
  { ...floor('xmas-tree', 'Christmas tree', 'Christmas', 1, 1, 0, ['#2f8f4e']), earn: { season: 'xmas' }, season: 'xmas', blurb: 'A gift every Christmas' },
  { ...floor('xmas-grand', 'Grand tree', 'Christmas', 1, 1, 60, ['#2f8f4e', '#eef3f4', '#b9c3cc']), season: 'xmas', blurb: 'Lights you can switch, a gold star and presents underneath' },
  { ...floor('gifts', 'Pile of presents', 'Christmas', 1, 1, 25, ['#e5484d', '#3d6fd8', '#c3f73a']), season: 'xmas' },
  { ...wall('xmas-lights', 'String lights', 2, 2.32, 35, ['#ffd27a', '#ff6b6b']), section: 'Christmas', season: 'xmas', high: true, blurb: 'Warm white or every colour, and they switch off and on' },
  { ...wall('wreath', 'Wreath', 1, 1.55, 20, ['#2f8f4e', '#c89263']), section: 'Christmas', season: 'xmas' },

  // Walls and floors change the whole room. It starts as a gym: painted block and black rubber.
  room('wall-gym', 'Gym block', 'wallpaper', 0, true),
  room('wall-concrete', 'Concrete', 'wallpaper', 40),
  room('wall-brick', 'Brick', 'wallpaper', 50),
  room('wall-tile', 'White tiles', 'wallpaper', 45),
  room('wall-wood', 'Wood panels', 'wallpaper', 50),
  room('wall-cream', 'Cream walls', 'wallpaper', 30),
  room('wall-sage', 'Sage walls', 'wallpaper', 40),
  room('wall-peach', 'Peach walls', 'wallpaper', 40),
  room('wall-night', 'Night walls', 'wallpaper', 60),
  room('wall-blush', 'Blush walls', 'wallpaper', 40),
  room('floor-rubber', 'Gym rubber', 'flooring', 0, true),
  room('floor-oak', 'Oak floor', 'flooring', 50),
  room('floor-turf', 'Sled turf', 'flooring', 60),
  room('floor-concrete', 'Polished concrete', 'flooring', 45),
  room('floor-mats', 'Puzzle mats', 'flooring', 55),
  room('floor-check', 'Checkerboard', 'flooring', 60),
  room('floor-mint', 'Mint tiles', 'flooring', 50),
  room('floor-terrazzo', 'Pink terrazzo', 'flooring', 55),

  // Bro's wardrobe. The sweatband is his from the start and the clothes are bought; only the top ranks
  // earn something to wear, so they mean something when you see them.
  wear('band', 'Sweatband', 'head', 0, ['#c3f73a', '#ff6fb5', '#5fd3ff', '#ffd166', '#ff8a1f', '#f3efe8'], { always: true }),
  wear('cap', 'Cap', 'head', 20, ['#e5484d', '#3a3d44', '#7cc6ff', '#c3f73a', '#ff9fb2']),
  wear('beanie', 'Beanie', 'head', 20, ['#ffd166', '#ff9fb2', '#8fb59a', '#7cc6ff']),
  wear('bucket-hat', 'Bucket hat', 'head', 25, ['#f1e6d2', '#8fb59a', '#ff9fb2', '#3a3d44']),
  wear('party-hat', 'Party hat', 'head', 15, ['#ff6fb5', '#5fd3ff', '#c3f73a']),
  wear('headphones', 'Headphones', 'head', 40, ['#3a3d44', '#f3efe8', '#ff8f7a', '#ffb8c8']),
  wear('viking', 'Horned helmet', 'head', 50, ['#9aa3ad', '#ffc43d']),
  wear('bow', 'Bow', 'head', 20, ['#ff8fb1', '#e5484d', '#f3efe8', '#b99cff', '#16181c']),
  wear('cat-ears', 'Cat ears', 'head', 25, ['#ffb8c8', '#16181c', '#f3efe8', '#c9b8f0']),
  wear('flower-crown', 'Flower crown', 'head', 30, ['#ff9fb2', '#c9b8f0', '#ffd166', '#f3efe8']),
  wear('shades', 'Sunglasses', 'face', 25, ['#16181c', '#ff6fb5', '#ffd166']),
  wear('heart-shades', 'Heart sunglasses', 'face', 25, ['#ff6fb5', '#e5484d', '#b99cff', '#16181c']),
  wear('cat-eye', 'Cat-eye glasses', 'face', 20, ['#ff6fb5', '#16181c', '#a0522d', '#f3efe8']),
  wear('visor', 'Sport visor', 'face', 30, ['#ff6fb5', '#5fd3ff', '#c3f73a']),
  wear('mustache', 'Moustache', 'face', 15, ['#3b2a20', '#c8a06a', '#f3efe8']),
  wear('wraps', 'Wrist wraps', 'hands', 15, ['#c3f73a', '#ff6fb5', '#f3efe8']),
  wear('scrunchies', 'Scrunchies', 'hands', 15, ['#ffb8c8', '#c9b8f0', '#f3efe8', '#ffd166']),
  wear('gloves', 'Lifting gloves', 'hands', 25, ['#3a3d44', '#e5484d', '#7cc6ff', '#ff9fb2']),
  wear('boxing', 'Boxing gloves', 'hands', 40, ['#e5484d', '#3d6fd8', '#f3efe8', '#ff9fb2']),
  wear('belt', 'Lifting belt', 'waist', 30, ['#8a5a3b', '#3a3d44', '#e5484d', '#ff9fb2']),
  wear('tutu', 'Tutu', 'waist', 30, ['#ffc2d1', '#c9b8f0', '#f3efe8', '#16181c']),
  wear('champ-belt', 'Champion belt', 'waist', 0, ['#ffc43d'], { level: 31 }),
  wear('crown', 'Crown', 'head', 0, ['#ffc43d'], { level: 70 }),
  wear('laurel', 'Olympian laurel', 'head', 0, ['#ffc43d', '#7bd389'], { level: 125 }),
  { ...wear('santa', 'Santa hat', 'head', 0, ['#e5484d', '#3d6fd8'], { season: 'xmas' }), season: 'xmas' },
];

export const ITEM = new Map(ITEMS.map((i) => [i.id, i]));
export const def = (id: string): ItemDef => ITEM.get(id) ?? ITEM.get('bro')!;

/** What's new in the shop, shown first there. Swap this list when the next things arrive. */
export const NEW_IN_SHOP = ['led-strip', 'neon-bro', 'disco', 'spots', 'pet-cat', 'pet-dog', 'pet-capy', 'hoop', 'vending', 'stairs', 'sled', 'scale', 'poster-snail', 'poster-asado', 'poster-mate', 'poster-cat'];

/** What comes out of the vending machine: a snack and a training tip. Plain good sense, and no health numbers. */
export const TIPS = [
  'Do a lighter set or two before your first big lift. Your joints like an introduction.',
  'Take your time between heavy sets. A good rest is what makes the next one good.',
  'If your last rep looked just like your first, try a little more weight next time.',
  'The way down counts too. Lower the weight slowly and don’t waste it.',
  'Write down your seat setting once and the logger remembers it for you.',
  'A small jump in weight is still a jump. They add up.',
  'Someone on your machine? Do the next exercise first and come back to it.',
  'Sleep is when the work turns into muscle. Lie down with confidence.',
  'Drink some water. Bro doesn’t need any, but Bro is a kettlebell.',
  'One more rep than last time counts as progress. So does the same weight done better.',
  'Exhale on the hard part. It helps, and you sound very professional.',
  'Put the big lifts first, while you’re fresh, and the small ones after.',
];

/** What the pets are up to, on their cards. */
export const PET_LINES: Record<string, string[]> = {
  'pet-cat': ['The cat has counted your reps. The cat isn’t saying.', 'The cat is guarding the warmest spot in the gym.', 'The cat did one stretch and called it a day.'],
  'pet-dog': ['The dog thinks that was your best set ever. Every set is.', 'The dog follows Bro everywhere. Tap the floor and see.', 'The dog would like to help carry something.'],
  'pet-capy': ['The carpincho is between sets. It has been between sets all day.', 'Nothing bothers the carpincho. Learn from the carpincho.', 'The mandarin stays on. Nobody knows how.'],
};

// ---------- What your training has earned ----------

const RARITY_ORDER: Rarity[] = ['mythic', 'legendary', 'epic', 'rare', 'common'];

export interface Earned {
  level: number;
  rankTitle: string;
  rankColor: string;
  size: number;
  stations: Map<StationId, StationState>;
  trophies: Rarity[]; // every unlocked trophy, rarest first
  cabinet: CabinetShelf[];
  visits: number; // gym days
  flame: Flame; // the best streak's flame: Spark under 4 weeks, then Flame, Blaze, Inferno, Eternal
  bestStreak: number;
  records: number; // personal records set, ever
  owned: Set<string>; // earned item ids
  season: string | null; // the season today falls in, whose decor is out (SEASONS)
}

export function earnedFrom(g: GameState, exMap: Map<string, Exercise>, date = today()): Earned {
  const stations = stationStates(g, exMap);
  const trophies = g.unlocked.map((a) => a.rarity).sort((a, b) => RARITY_ORDER.indexOf(a) - RARITY_ORDER.indexOf(b));
  const best = g.streak.best;
  const e: Earned = {
    level: g.level.level,
    rankTitle: g.level.rank.title,
    rankColor: g.level.rank.color,
    size: roomSize(g.level.level),
    stations,
    trophies,
    cabinet: trophyCabinet(g),
    visits: g.visits,
    flame: flameFor(best),
    bestStreak: best,
    records: g.prCount,
    owned: new Set(),
    season: seasonOn(date),
  };
  for (const it of ITEMS) if (it.earn && isEarned(it.earn, e)) e.owned.add(it.id);
  return e;
}

function isEarned(x: Earn, e: Earned): boolean {
  if ('station' in x) return e.stations.has(x.station);
  if ('trophies' in x) return e.trophies.length >= x.trophies;
  if ('visits' in x) return e.visits >= x.visits;
  if ('level' in x) return e.level >= x.level;
  if ('records' in x) return e.records >= x.records;
  return true; // always, and seasonal gifts: they're only out in their season
}

/** How to earn something, for its locked card. */
export function howToEarn(it: ItemDef): string {
  const x = it.earn;
  if (!x) return '';
  if ('station' in x) return `Earn a Bronze medal on ${STATIONS.find((s) => s.id === x.station)!.what}`;
  if ('trophies' in x) return 'Unlock your first trophy';
  if ('visits' in x) return x.visits === 1 ? 'Go to the gym once' : `Go to the gym ${x.visits} times`;
  if ('level' in x) return `Reach level ${x.level}`;
  if ('records' in x) return 'Set your first personal record';
  if ('season' in x) {
    const s = SEASONS.find((y) => y.id === x.season)!;
    return `A gift every ${s.name}, out from ${s.when}`;
  }
  return '';
}

// ---------- The trophy cabinet: a shelf for each group on the Trophies tab ----------

/** Each trophy is a figure on a base, like a real one: the figure says what it's for, its colour how
 *  rare it is. Every category has its own, so a glance at a shelf tells you what you've done. */
export type TrophyShape =
  | 'sneaker' | 'torch' | 'calendar' | 'laurel' | 'cup' | 'stars' | 'podium' | 'chart' | 'medal' | 'barbell'
  | 'plates' | 'kettlebell' | 'hourglass' | 'flame' | 'globe' | 'umbrella' | 'gift' | 'bolt' | 'scales' | 'shield';
export const TROPHY_SHAPES: Record<AchievementCategory, TrophyShape> = {
  Visits: 'sneaker', Streaks: 'torch', 'Perfect Weeks': 'calendar', Seasons: 'laurel', Habits: 'cup',
  'All-Stars': 'stars', Records: 'podium', Stronger: 'chart', Medals: 'medal', Strength: 'barbell',
  Volume: 'plates', Sets: 'kettlebell', Time: 'hourglass', Burn: 'flame', Explorer: 'globe',
  Weather: 'umbrella', Holidays: 'gift', Special: 'bolt', Body: 'scales', Hero: 'shield', Legends: 'cup',
};
/** What each rarity is cast in, on the shelf and in its close-up: bronze, then blue, purple, gold and pink. */
export const RARITY_COLORS: Record<Rarity, string> = { common: '#cd8a4f', rare: '#64b5ff', epic: '#bf8bff', legendary: '#ffc43d', mythic: '#ff7ad9' };
/** Spots on each shelf. */
export const CABINET_SLOTS = 7;

export interface CabinetTrophy {
  id: string; // the best tier you have, for its name and icon
  shape: TrophyShape;
  rarity: Rarity;
  tiers: number;
}
export interface CabinetShelf {
  name: string; // the group's name on the Trophies tab
  done: number; // trophies unlocked, every tier counted: the shelf's progress bar
  total: number;
  shown: CabinetTrophy[]; // rarest first; a ladder of tiers stands once, as its best tier, a little bigger per tier
  next: TrophyShape[]; // the faint outlines in the spots left: one of each figure still to earn
}

/** The cabinet, shelf by shelf: what's on each and how far along it is. */
export function trophyCabinet(g: GameState): CabinetShelf[] {
  const rank = (r: Rarity) => RARITY_ORDER.length - RARITY_ORDER.indexOf(r);
  return TROPHY_GROUPS.map(({ name, categories }) => {
    const all = ACHIEVEMENTS.filter((a) => categories.includes(a.category));
    const got = g.unlocked.filter((u) => categories.includes(u.category));
    const byKey = new Map<string, CabinetTrophy>();
    for (const u of got) {
      const key = u.family ?? u.id;
      const t = byKey.get(key);
      if (!t) byKey.set(key, { id: u.id, shape: TROPHY_SHAPES[u.category], rarity: u.rarity, tiers: 1 });
      else {
        t.tiers++;
        if (rank(u.rarity) >= rank(t.rarity)) Object.assign(t, { id: u.id, rarity: u.rarity });
      }
    }
    const shown = [...byKey.values()].sort((a, b) => rank(b.rarity) - rank(a.rarity) || b.tiers - a.tiers).slice(0, CABINET_SLOTS);
    const toCome = new Map<string, TrophyShape>();
    for (const a of all) if (!byKey.has(a.family ?? a.id)) toCome.set(a.family ?? a.id, TROPHY_SHAPES[a.category]);
    // One outline of each figure still missing from the shelf first, so the spots hint at something new.
    const onShelf = new Set(shown.map((t) => t.shape));
    const kinds = [...new Set(toCome.values())];
    const next = [...kinds.filter((s) => !onShelf.has(s)), ...kinds.filter((s) => onShelf.has(s))].slice(0, CABINET_SLOTS - shown.length);
    return { name, done: got.length, total: all.length, shown, next };
  });
}

/** The locked trophy you're closest to, for the cabinet's card. */
export function closestTrophy(g: GameState): { a: AchievementDef; have: number; pct: number } | undefined {
  let best: { a: AchievementDef; have: number; pct: number } | undefined;
  for (const a of ACHIEVEMENTS) {
    const have = g.progress[a.id] ?? 0;
    if (!a.target || g.unlockedIds.has(a.id) || have <= 0) continue;
    const pct = Math.min(1, have / a.target);
    if (!best || pct > best.pct) best = { a, have, pct };
  }
  return best;
}

// ---------- Your room: what you bought and where everything is ----------

/** One copy of something in the room. Floor items: (x, z) is the corner tile of their footprint.
 *  Wall items: `wall` is the side and x the tile along it. Walls 0 and 3 are the two you see first. */
export interface Placed {
  uid: string;
  item: string;
  color: number;
  rot: number; // quarter turns; 0 faces into the room from the back wall. One-tile items can be half way (turnStep)
  off?: boolean; // a lamp or sign switched off (SWITCHABLE); missing means on
  x: number;
  z: number;
  wall?: number;
}

export interface Purchase { id: string; item: string; price: number }

/** Saved as `profile.room`: an optional field on a record every build already has, so an older build
 *  that saves keeps it. It merges as a whole, the newest by its own `updatedAt` (see `mergeData`). */
export interface RoomData {
  updatedAt: number;
  purchases: Purchase[]; // the price paid is kept, so a later price change never rewrites the past
  placed: Placed[];
  seen: string[]; // earned and starter things already offered once: putting one away keeps it away
  wear: Partial<Record<Slot, string>>;
  colors: Record<string, number>; // chosen colour of each wardrobe item
  wallpaper: string;
  flooring: string;
  gifts?: Opened[]; // presents opened. They merge on their own, so one opened on any phone stays opened
}

export const emptyRoom = (): RoomData => ({
  updatedAt: 0, purchases: [], placed: [], seen: [], wear: {}, colors: {}, wallpaper: 'wall-gym', flooring: 'floor-rubber',
});

/** A saved room with anything missing filled in, so a room saved by an older build still opens. */
export const normalizeRoom = (saved?: Partial<RoomData> | null): RoomData => {
  const r = { ...emptyRoom(), ...(saved ?? {}) };
  return {
    ...r,
    purchases: r.purchases ?? [], placed: r.placed ?? [], seen: r.seen ?? [], wear: r.wear ?? {}, colors: r.colors ?? {},
    wallpaper: r.wallpaper || 'wall-gym', flooring: r.flooring || 'floor-rubber',
  };
};

/** Whether two rooms look the same, whenever they were saved. */
export const sameRoom = (a: RoomData, b: RoomData) => {
  const key = (r: RoomData) => JSON.stringify([r.purchases, r.placed, r.seen, r.wear, r.colors, r.wallpaper, r.flooring]);
  return key(a) === key(b);
};

export const spent = (r: RoomData) => r.purchases.reduce((n, p) => n + p.price, 0);

/** Stars left to spend. Levels never see this: they count every star you've earned. If a rules change
 *  ever re-scores the log below what's been spent, this stops at 0 and everything bought stays. */
export const balance = (g: GameState, r: RoomData) => Math.max(0, g.totalStars + gifted(r) - spent(r));

// ---------- Presents: stars to spend from the owner, now and then ----------

/** Stars for the shop only: they never count towards levels, trophies or seasons. `from` and `until` are the
 *  days it's handed out. Whoever was training by then can open it whenever they come back, so nobody loses one
 *  by being away. Never rename an id or take one off the list. */
export interface Gift { id: string; stars: number; from: string; until: string; title: string; text: string }
export const GIFTS: Gift[] = [
  { id: 'holidays-2026', stars: 50, from: '2026-12-31', until: '2027-01-06', title: 'Happy holidays!', text: 'Thanks for training with Bro this year. Get something nice for your gym.' },
];

/** One that's been opened, with what was in it, so changing the list later never rewrites the past. */
export interface Opened { id: string; stars: number }

export const gifted = (r: RoomData) => (r.gifts ?? []).reduce((n, x) => n + x.stars, 0);

/** The present waiting for you, if there is one. */
export function giftFor(r: RoomData, sessions: Session[], date = today()): Gift | undefined {
  // Workouts imported from memory carry their own old date, so they don't say when somebody joined.
  const here = (until: string) => date <= until || sessions.some((s) => !s.estimated && toISODate(new Date(s.createdAt)) <= until);
  return GIFTS.find((x) => date >= x.from && !r.gifts?.some((o) => o.id === x.id) && here(x.until));
}

export interface Copy { uid: string; item: string }

/** Everything you have: earned things (one each), starters, and each bought copy. */
export function owned(r: RoomData, e: Earned): Copy[] {
  const out: Copy[] = [];
  for (const it of ITEMS) {
    if (it.mount === 'wear' || it.mount === 'wallpaper' || it.mount === 'flooring') continue;
    if ((it.earn && e.owned.has(it.id)) || it.starter) out.push({ uid: it.id, item: it.id });
  }
  for (const p of r.purchases) out.push({ uid: p.id, item: p.item });
  return out;
}

export const has = (r: RoomData, e: Earned, id: string) =>
  e.owned.has(id) || !!ITEM.get(id)?.starter || r.purchases.some((p) => p.item === id);

/** Owned but not in the room. Something only a newer build knows stays out of it. */
export function stored(r: RoomData, e: Earned): Copy[] {
  const placed = new Set(r.placed.map((p) => p.uid));
  return owned(r, e).filter((c) => !placed.has(c.uid) && ITEM.has(c.item) && ITEM.get(c.item)?.mount !== 'wear' && inSeason(c.item, e.season));
}

// ---------- Bro around the app ----------

/** What Bro wears outside his gym, on Today, the end screen and everywhere else he turns up: his band's
 *  colour, and the hat, glasses and belt he has on in the gym. Whatever's on his hands stays in the gym: the
 *  little arms elsewhere are too small to show it, and often aren't drawn at all. */
export interface BroWear { band: string; head?: [string, string]; face?: [string, string]; waist?: [string, string] }
const WEAR_2D = ['head', 'face', 'waist'] as const;

export function broWear(saved: Partial<RoomData> | null | undefined, date = today()): BroWear {
  const r = normalizeRoom(saved);
  const season = seasonOn(date);
  const color = (id: string) => def(id).colors[r.colors[id] ?? 0] ?? def(id).colors[0];
  const out: BroWear = { band: color('band') };
  for (const s of WEAR_2D) {
    const id = r.wear[s];
    // As in the gym: seasonal things wait for their season, and something only a newer build knows is left off.
    if (id && ITEM.get(id)?.slot === s && inSeason(id, season)) out[s] = [id, color(id)];
  }
  return out;
}

// ---------- The floor plan ----------

/** The room's light, from the phone's clock when it opens: daylight, the low warm light of dawn and dusk,
 *  or night, when lamps and signs light the room. */
export type DayTime = 'day' | 'dusk' | 'night';
export const dayTime = (hour: number): DayTime => (hour >= 7 && hour < 18 ? 'day' : (hour >= 18 && hour < 21) || (hour >= 5 && hour < 7) ? 'dusk' : 'night');

/** The light you asked for from the window: the clock's, or one of the three. */
export type LightChoice = 'clock' | DayTime;

/** Things with a light: a tap switches them off and on. */
export const SWITCHABLE = new Set(['lamp', 'neon', 'xmas-grand', 'xmas-lights', 'selfie-mirror', 'neon-heart', 'led-strip', 'spots', 'neon-bro', 'disco']);

/** The same item, switched the other way. Kept as `off: true` or no field at all, so saved rooms stay small. */
export const switched = (p: Placed): Placed => {
  const { off, ...rest } = p;
  return off ? rest : { ...rest, off: true };
};

export const footprint = (it: ItemDef, rot: number): [number, number] => (rot % 2 ? [it.d, it.w] : [it.w, it.d]);

/** How far one tap of Turn goes, in quarter turns. A one-tile floor item fills the same tile at any angle,
 *  so it turns by eighths and can stand diagonally in a corner (the streak torch); anything bigger keeps to
 *  quarter turns, so its footprint stays on the grid. */
export const turnStep = (it: ItemDef) => (it.mount === 'floor' && it.w === 1 && it.d === 1 ? 0.5 : 1);

/** Whether two things on the floor share a tile. */
const overlap = (a: Placed, b: Placed) => {
  const [aw, ad] = footprint(def(a.item), a.rot);
  const [bw, bd] = footprint(def(b.item), b.rot);
  return a.x < b.x + bw && b.x < a.x + aw && a.z < b.z + bd && b.z < a.z + ad;
};

/** Whether a placement is inside the room and clear of everything else. On the floor each layer only
 *  collides with itself, so furniture stands on rugs and words are painted under both; wall items only
 *  collide with wall items on the same wall, and the lights along its top only with each other. */
export function fits(p: Placed, all: Placed[], size: number): boolean {
  const it = def(p.item);
  if (it.mount === 'wall') {
    if (p.wall === undefined || p.x < 0 || p.x + it.w > size) return false;
    return all.every((o) => {
      if (o.uid === p.uid || o.wall !== p.wall || def(o.item).mount !== 'wall' || !!def(o.item).high !== !!it.high) return true;
      const ow = def(o.item).w;
      return p.x + it.w <= o.x || o.x + ow <= p.x;
    });
  }
  const [w, d] = footprint(it, p.rot);
  if (p.x < 0 || p.z < 0 || p.x + w > size || p.z + d > size) return false;
  return all.every((o) => o.uid === p.uid || def(o.item).mount !== it.mount || !overlap(p, o));
}

/** The free spot nearest a painted word, never on it, preferring the side its letters point to, so the word
 *  stays in front where you can read it. The machine faces the word. Nothing more than a few tiles away. */
function besideWord(uid: string, item: string, word: Placed, all: Placed[], size: number): Placed | null {
  const it = def(item);
  const [ww, wd] = footprint(def(word.item), word.rot);
  const cx = word.x + ww / 2, cz = word.z + wd / 2;
  const a = (word.rot * Math.PI) / 2;
  const up = [-Math.sin(a), -Math.cos(a)]; // the way the tops of the letters point
  const words = all.filter((p) => def(p.item).mount === 'paint');
  const facing = Math.round(word.rot) % 4;
  const tries: { p: Placed; score: number }[] = [];
  for (const rot of [facing, (facing + 1) % 4]) {
    const [w, d] = footprint(it, rot);
    for (let x = 0; x + w <= size; x++) for (let z = 0; z + d <= size; z++) {
      const dx = x + w / 2 - cx, dz = z + d / 2 - cz;
      const dist = Math.hypot(dx, dz);
      if (dist > 4) continue;
      tries.push({ p: { uid, item, color: 0, rot, x, z }, score: dist - 0.6 * (dx * up[0] + dz * up[1]) + (rot === facing ? 0 : 0.3) });
    }
  }
  tries.sort((m, n) => m.score - n.score);
  return tries.find(({ p }) => fits(p, all, size) && !words.some((w) => overlap(p, w)))?.p ?? null;
}

/** A free spot for something new. A machine goes beside the word for its zone, if you've painted one;
 *  otherwise machines line the walls, the way you'd fill a real gym, starting with the left one so the back
 *  wall stays free for pictures. Bro, rugs and painted words start in the middle, decor in the corner by
 *  the window. */
export function findSpot(uid: string, item: string, all: Placed[], size: number): Placed | null {
  const it = def(item);
  if (it.zone && it.mount !== 'paint') {
    for (const word of all.filter((p) => def(p.item).mount === 'paint' && def(p.item).zone === it.zone)) {
      const spot = besideWord(uid, item, word, all, size);
      if (spot) return spot;
    }
  }
  if (it.mount === 'wall') {
    // Pictures fill the back wall from its far end, since machines fill it from the corner.
    for (const w of [0, 3, 1, 2]) {
      for (let x = size - it.w; x >= 0; x--) {
        const p: Placed = { uid, item, color: 0, rot: 0, x, z: 0, wall: w };
        if (fits(p, all, size)) return p;
      }
    }
    return null;
  }
  const along = it.section === 'Machines';
  const tries: Placed[] = [];
  if (along) {
    for (let i = 0; i < size; i++) tries.push({ uid, item, color: 0, rot: 1, x: 0, z: i }); // left wall, facing in
    for (let i = 0; i < size; i++) tries.push({ uid, item, color: 0, rot: 0, x: i, z: 0 }); // back wall
    const [w3] = footprint(it, 3);
    const [, d2] = footprint(it, 2);
    for (let i = 0; i < size; i++) {
      tries.push({ uid, item, color: 0, rot: 3, x: size - w3, z: i }); // right wall
      tries.push({ uid, item, color: 0, rot: 2, x: i, z: size - d2 }); // front
    }
  }
  // Bro, rugs and words start in the middle, and pets beside Bro; decor starts in the corner by the window and
  // spreads from there.
  const middle = item === 'bro' || it.section === 'Pets' || it.mount === 'rug' || it.mount === 'paint' || along;
  const [cx, cz] = middle ? [(size - 1) / 2, (size - 1) / 2] : [size - 1, 0];
  const cells: [number, number][] = [];
  for (let x = 0; x < size; x++) for (let z = 0; z < size; z++) cells.push([x, z]);
  cells.sort((a, b) => Math.hypot(a[0] - cx, a[1] - cz) - Math.hypot(b[0] - cx, b[1] - cz));
  for (const [x, z] of cells) tries.push({ uid, item, color: 0, rot: 0, x: Math.min(x, size - it.w), z: Math.min(z, size - it.d) });
  return tries.find((p) => fits(p, all, size)) ?? null;
}

/** Brings the room up to date with your training: places newly earned things once, moves anything
 *  that no longer fits (a smaller room after a rules change) and drops what you no longer own. */
export function syncRoom(r: RoomData, e: Earned): RoomData {
  const mine = new Set(owned(r, e).map((c) => c.uid));
  // Something a newer build added, which this one doesn't know, stays exactly where it was put and takes no
  // space here: this build can't tell how big it is or whether it's still yours.
  const unknown = r.placed.filter((p) => !ITEM.has(p.item));
  let placed = r.placed.filter((p) => ITEM.has(p.item) && mine.has(p.uid));
  // Seasonal decor out of its season is packed away: it keeps its spot in the saved room, but takes no space
  // and isn't drawn. When the season comes back it goes back there, or somewhere else if that's been taken.
  const away = placed.filter((p) => !inSeason(p.item, e.season));
  placed = placed.filter((p) => inSeason(p.item, e.season));
  const seen = new Set(r.seen);
  const out: Placed[] = [];
  // Keep what fits, then re-place the rest. Seasonal decor is checked last, so whatever was put on its tile
  // while it was packed away keeps it, and the decor finds another spot.
  const misfits: Placed[] = [];
  const seasonal = (p: Placed) => Number(!!ITEM.get(p.item)?.season);
  for (const p of [...placed].sort((a, b) => seasonal(a) - seasonal(b))) (fits(p, out, e.size) ? out : misfits).push(p);
  out.sort((a, b) => placed.indexOf(a) - placed.indexOf(b)); // in their saved order, so an unchanged room stays unchanged
  for (const p of misfits) {
    const spot = findSpot(p.uid, p.item, out, e.size);
    if (spot) out.push({ ...spot, color: p.color, ...(p.off ? { off: true } : {}) });
  }
  placed = out;
  // Bro first, in the middle, then machines (beside their zone's word, or along the walls) and the torch in
  // the corner, then the rest.
  // A seasonal gift first comes out in its season, so out of season it isn't marked as seen yet.
  const fresh = owned(r, e).filter((c) => ITEM.has(c.item) && !seen.has(c.uid) && !placed.some((p) => p.uid === c.uid) && inSeason(c.item, e.season));
  const rankOf = (c: Copy) => (c.item === 'bro' ? 0 : def(c.item).section === 'Machines' || c.item === 'torch' ? 1 : def(c.item).mount === 'wall' ? 2 : 3);
  fresh.sort((a, b) => rankOf(a) - rankOf(b));
  // Posters wait in storage, except the newest: unlocking six at once shouldn't paper the walls.
  const newest = fresh.filter((c) => posterOf(c.item)?.visits).sort((a, b) => posterOf(b.item)!.visits! - posterOf(a.item)!.visits!)[0];
  for (const c of fresh) {
    seen.add(c.uid);
    if (posterOf(c.item) && c !== newest) continue;
    const spot = findSpot(c.uid, c.item, placed, e.size);
    if (spot) placed = [...placed, spot];
  }
  // In the order they were saved, new things last, so a room that hasn't changed saves nothing.
  const at = new Map(r.placed.map((p, i) => [p.uid, i]));
  const all = [...placed, ...away, ...unknown].sort((a, b) => (at.get(a.uid) ?? r.placed.length) - (at.get(b.uid) ?? r.placed.length));
  return { ...r, placed: all, seen: [...seen] };
}

/** What's out in the room now: the saved room less seasonal decor outside its season, and less anything
 *  only a newer build knows. Placement checks (fits, findSpot) take this, so neither ever blocks a tile. */
export const outNow = (placed: Placed[], e: Earned) => placed.filter((p) => ITEM.has(p.item) && inSeason(p.item, e.season));
