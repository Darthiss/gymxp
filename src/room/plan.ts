// What makes Bro's gym useful between sets: the workout on its whiteboard, the month on its calendar, the
// latest record on its bell, your best at each machine, and what's new since you last looked in.
// Pure and tested, like room.ts: it reads your data and the game, and saves nothing.
import { asLastHeld, FLAMES, MEDALS, type GameState, type PR } from '../lib/engine';
import { fmtSetList } from '../lib/exercises';
import { activeRoutines, dayNumber, fmtTarget, goUp, lastDone, routineItems, upNextRoutine, type GoUp } from '../lib/routines';
import type { AppData, Exercise, Routine } from '../lib/types';
import { fmtDate, parseDate, plural, today, toISODate } from '../lib/util';
import { posterOf, stationFor, STATIONS, VISIT_POSTERS, type Earned, type StationId, type StationState } from './room';

// ---------- The next workout, on the whiteboard ----------

export interface Last { exerciseId: string; name: string; date: string; text: string }

export interface PlanStep {
  exerciseId: string;
  name: string;
  target: string; // "4 × 8-12"
  note?: string;
  station: StationId | null; // the machine it's done on, whether or not it's in the room yet
  last?: Last;
  up?: GoUp; // the next weight, when last time hit the top of the target
}
export interface Plan { routine: Routine; day: number | null; steps: PlanStep[] }

/** The last time you did an exercise, warm-ups and all, as logged. */
export function lastTime(g: GameState, exMap: Map<string, Exercise>, exerciseId: string): Last | undefined {
  const h = g.history.get(exerciseId)?.at(-1);
  if (!h) return undefined;
  const ex = exMap.get(exerciseId);
  return { exerciseId, name: ex?.name ?? 'Exercise', date: h.date, text: fmtSetList(ex, h.sets) };
}

/** A routine laid out for the gym floor: each exercise with its target, its machine and your last time. */
export function planOf(r: Routine, all: Routine[], g: GameState, exMap: Map<string, Exercise>): Plan {
  return {
    routine: r,
    day: dayNumber(all, r),
    steps: routineItems(r).map((it) => {
      const ex = exMap.get(it.exerciseId);
      const last = lastTime(g, exMap, it.exerciseId);
      const up = goUp(ex, it, g.history.get(it.exerciseId)?.at(-1)?.sets ?? null);
      return {
        exerciseId: it.exerciseId,
        name: ex?.name ?? 'Exercise',
        target: fmtTarget(it),
        ...(it.note ? { note: it.note } : {}),
        station: ex ? stationFor(ex) : null,
        ...(last ? { last } : {}),
        ...(up ? { up } : {}),
      };
    }),
  };
}

/** The routine you're due for, as on Today. Before you've done any, or with only one, it's the first. */
export function nextRoutine(data: AppData): Routine | null {
  const all = activeRoutines(data);
  return upNextRoutine(all, lastDone(data, all)) ?? all[0] ?? null;
}

/** What the whiteboard in the room says: a heading and a line per exercise. The board fits eight. */
export interface Board { title: string; lines: [string, string][]; more: number }
export const BOARD_LINES = 8;
export function boardOf(p: Plan | null): Board | null {
  if (!p) return null;
  const lines = p.steps.map((s): [string, string] => [s.name, s.target]);
  const shown = lines.length > BOARD_LINES ? BOARD_LINES - 1 : lines.length;
  return { title: p.routine.name, lines: lines.slice(0, shown), more: lines.length - shown };
}

// ---------- The month, on the calendar ----------

export interface Month { title: string; lead: number; days: number; done: number[]; today: number }
/** This month's gym days. `lead` is how many blank squares come before the 1st in a week from Monday. */
export function monthOf(data: AppData, date = today()): Month {
  const d = parseDate(date);
  const first = new Date(d.getFullYear(), d.getMonth(), 1);
  const month = toISODate(first).slice(0, 7);
  const done = new Set(data.sessions.filter((s) => !s.deleted && s.date.startsWith(month) && s.date <= date).map((s) => Number(s.date.slice(8))));
  return {
    title: fmtDate(date, { month: 'long' }),
    lead: (first.getDay() + 6) % 7,
    days: new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(),
    done: [...done].sort((a, b) => a - b),
    today: d.getDate(),
  };
}

// ---------- The latest record, on the bell ----------

export interface LatestRecord { pr: PR; name: string; date: string; others: number }
/** The newest personal record, and how many more came in the same workout. */
export function latestRecord(g: GameState, exMap: Map<string, Exercise>): LatestRecord | undefined {
  let best: { date: string; prs: PR[] } | undefined;
  for (const s of g.sessions.values()) if (s.prs.length && (!best || s.date >= best.date)) best = s;
  if (!best) return undefined;
  const pr = best.prs[0];
  return { pr, name: exMap.get(pr.exerciseId)?.name ?? 'Exercise', date: best.date, others: best.prs.length - 1 };
}

// ---------- At each machine ----------

/** Your best at a machine, as its card says it: "45", "kg", on which exercise. It's the weight you see loaded on it,
 *  or without one, the best on whatever earned its medal. */
export interface Best { exerciseId: string; name: string; value: string; unit: string }
export function bestAt(s: StationState, g: GameState, exMap: Map<string, Exercise>): Best | undefined {
  const exerciseId = s.load?.exerciseId ?? s.best.exerciseId;
  const ex = exMap.get(exerciseId), b = g.bests.get(exerciseId);
  if (!b) return undefined;
  const kg = asLastHeld(b, b.maxKg);
  const [n, unit] = ex?.benchmark ? [b.maxReps, ex.benchmark === 'ladder' ? 'rungs' : 'rounds']
    : ex?.assisted && kg > 0 ? [kg, 'kg assist']
    : kg > 0 ? [kg, ex?.loadFactor === 2 && !b.one ? 'kg each' : 'kg']
    : [b.maxReps, ex?.hold ? 's' : b.maxReps === 1 ? 'rep' : 'reps'];
  return { exerciseId, name: ex?.name ?? 'Exercise', value: `${ex?.bwFactor && kg > 0 ? '+' : ''}${+n.toFixed(2)}`, unit };
}

// ---------- What's new since your last visit ----------

/** What the room looked like when you last left it. Kept on this phone, sealed, only to say what changed. */
export interface Glimpse {
  stations: Partial<Record<StationId, { tier: number; kg: number }>>;
  trophies: number;
  visits: number;
  size: number;
  flame: number; // the torch's stage, as a place in FLAMES
  level: number;
  rank: string;
  records: number;
}
/** What this phone keeps under GYM_KEY: that, and a picture of the room for the card on Today. */
export interface GymPeek { was: Glimpse; photo?: string }

export const glimpse = (e: Earned): Glimpse => ({
  stations: Object.fromEntries([...e.stations].map(([id, s]) => [id, { tier: s.best.tier, kg: s.load?.kg ?? 0 }])),
  trophies: e.trophies.length, visits: e.visits, size: e.size, flame: FLAMES.indexOf(e.flame), level: e.level, rank: e.rankTitle, records: e.records,
});

export interface News { icon: string; text: string; item?: string } // `item` is the one in the room to go and see

/** What your training has changed in the room since then, the biggest first. It only ever tells good news: a
 *  workout deleted or a rule changed says nothing. */
export function gymNews(was: Glimpse, e: Earned): News[] {
  const out: News[] = [];
  if (e.size > was.size) out.push({ icon: '📐', text: `Your room grew to ${e.size}×${e.size}.` });
  if (e.rankTitle !== was.rank && e.level > was.level) out.push({ icon: '🎽', text: `The banner says ${e.rankTitle} now.`, item: 'banner' });
  const heavier: News[] = [], posters: News[] = [];
  for (const { id, name } of STATIONS) {
    const s = e.stations.get(id);
    if (!s) continue;
    const old = was.stations[id];
    const item = `station-${id}`;
    if (!old) out.push({ icon: '🏋️', text: `The ${name.toLowerCase()} is in your gym.`, item });
    else if (s.best.tier > old.tier) out.push({ icon: MEDALS[s.best.tier].icon, text: `The ${name.toLowerCase()} has a ${MEDALS[s.best.tier].name} frame.`, item });
    else if (s.load && old.kg > 0 && s.load.kg > old.kg) heavier.push({ icon: '💪', text: `There’s more weight on the ${name.toLowerCase()}: ${+s.load.kg.toFixed(2)} kg.`, item });
  }
  if (e.records && !was.records) out.push({ icon: '🔔', text: 'You set a record, so you have a bell to ring.', item: 'pr-bell' });
  if (FLAMES.indexOf(e.flame) > was.flame) out.push({ icon: '🔥', text: `The torch burns as ${/^[AEIOU]/.test(e.flame.name) ? 'an' : 'a'} ${e.flame.name}.`, item: 'torch' });
  for (const p of VISIT_POSTERS) if (p.visits > was.visits && p.visits <= e.visits) posters.push({ icon: '🖼️', text: `You unlocked a poster: “${posterOf(`poster-${p.id}`)!.name}”.`, item: `poster-${p.id}` });
  const n = e.trophies.length - was.trophies;
  if (n > 0) out.push({ icon: '🏆', text: `${n === 1 ? 'A new trophy is' : `${n} new trophies are`} in the cabinet.`, item: 'trophy-shelf' });
  // Posters come out one at a time, so several at once are one line.
  if (posters.length > 1) out.push({ icon: '🖼️', text: `You unlocked ${plural(posters.length, 'poster')}.`, item: posters.at(-1)!.item });
  else out.push(...posters);
  return [...out, ...heavier];
}
