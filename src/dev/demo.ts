// Dev-only demo mode (http://localhost:5173/?demo): opens the app on generated sample data
// with no vault, no GitHub and no writes to the real encrypted cache. Used to preview UI.
// Imported dynamically behind import.meta.env.DEV, so it never ships in the build.
import { Store } from '../lib/store';
import { memoryRemote } from '../lib/remote';
import type { Unlocked } from '../lib/vault';
import { addDays, today, uid } from '../lib/util';
import { emptyData, type AppData, type Session } from '../lib/types';
import { earnedFrom, emptyRoom, ITEM } from '../room/room';
import { glimpse } from '../room/plan';
import { computeGame } from '../lib/engine';
import { exerciseMap } from '../lib/exercises';

const PLANS: Record<string, [string, number, number][]> = {
  // exercise id, start kg, end kg
  Push: [['Machine_Bench_Press', 30, 45], ['Leverage_Shoulder_Press', 20, 30], ['Butterfly', 25, 40], ['Triceps_Pushdown_-_Rope_Attachment', 15, 22.5], ['Side_Lateral_Raise', 5, 8]],
  Pull: [['Wide-Grip_Lat_Pulldown', 35, 50], ['Seated_Cable_Rows', 30, 45], ['Assisted_Pull-Up_Machine', 45, 32], ['Face_Pull', 15, 20], ['Machine_Bicep_Curl', 15, 25]],
  Legs: [['Barbell_Deadlift', 60, 85], ['Goblet_Squat', 14, 22], ['Leg_Press', 80, 130], ['Seated_Leg_Curl', 25, 40], ['Front_Carry', 16, 28], ['Hanging_Leg_Raise', 0, 0]],
};
// ?demo&full adds these, so every machine in Bro's gym is earned and loaded.
const EVERY_MACHINE: [string, number, number][] = [
  ['Barbell_Bench_Press_-_Medium_Grip', 40, 72.5], ['Barbell_Squat', 50, 100], ['Incline_Dumbbell_Press', 12, 24], ['Dumbbell_Bicep_Curl', 8, 14],
  ['Leg_Extensions', 30, 55], ['Thigh_Adductor', 30, 50], ['Standing_Calf_Raises', 40, 70], ['Hip_Thrust_Machine', 40, 80], ['Plank', 0, 0],
];
const WARM_UP = new Set(['Barbell_Deadlift', 'Machine_Bench_Press']); // demo warm-ups: one set at half the weight first

function rng(seed: number) {
  return () => ((seed = (seed * 1664525 + 1013904223) >>> 0), seed / 2 ** 32);
}

function sampleData(): AppData {
  const d = emptyData();
  // ?demo&new is somebody's first day: no workouts and no routines.
  if (new URLSearchParams(location.search).has('new')) return { ...d, profile: { ...d.profile, name: 'Alex', updatedAt: 1 } };
  const r = rng(42);
  const t = today();
  d.profile = {
    ...d.profile, name: 'Alex', sex: 'male', heightCm: 173, birthYear: 1995, weeklyGoal: 3, goalWeightKg: 73, updatedAt: 1,
    phases: [{ type: 'gain', start: addDays(t, -70) }], liftGoal: { name: 'Sam', kg: 55 },
  };
  const names = Object.keys(PLANS);
  const start = addDays(t, -76);
  const days: string[] = [];
  for (let day = start; day < t; day = addDays(day, 1)) {
    const dow = new Date(day + 'T12:00').getDay();
    if ((dow === 1 || dow === 3 || dow === 5) && r() > 0.08) days.push(day);
    else if (dow === 6 && r() > 0.8) days.push(day);
  }
  days.forEach((date, i) => {
    const prog = i / Math.max(1, days.length - 1);
    const plan = PLANS[names[i % 3]];
    const s: Session = {
      id: uid(), updatedAt: 1, createdAt: 1, date, startTime: `${18 + Math.floor(r() * 2)}:${String(Math.floor(r() * 6) * 10).padStart(2, '0')}`,
      exercises: plan.map(([exerciseId, a, b]) => {
        const step = exerciseId === 'Goblet_Squat' || exerciseId === 'Front_Carry' ? 2 : 2.5;
        const kg = Math.max(0, Math.round((a + (b - a) * prog + (r() - 0.5) * 2.5) / step) * step);
        const reps = (k: number) => exerciseId === 'Hanging_Leg_Raise' ? 6 + Math.round(prog * 6) : exerciseId === 'Front_Carry' ? 25 + Math.round(prog * 10) : 12 - k - (r() > 0.6 ? 1 : 0);
        const warm = WARM_UP.has(exerciseId) ? [{ kg: Math.round(kg / 5) * 2.5, reps: 8, warmup: true }] : [];
        return { exerciseId, sets: [...warm, ...Array.from({ length: 3 }, (_, k) => ({ kg, reps: reps(k) }))] };
      }),
      watch: { durationMin: 55 + Math.round(r() * 25), kcal: 320 + Math.round(r() * 160), avgHr: 115 + Math.round(r() * 20) },
      ...(r() > 0.7 ? { weather: { tempC: 8 + Math.round(r() * 14), rain: r() > 0.6 } } : {}),
    };
    d.sessions.push(s);
  });
  if (new URLSearchParams(location.search).has('full')) {
    for (let i = 0; i < 9; i++) {
      d.sessions.push({
        id: uid(), updatedAt: 1, createdAt: 2, date: addDays(t, -75 + i * 8), startTime: '08:00',
        exercises: EVERY_MACHINE.map(([exerciseId, a, b]) => ({ exerciseId, sets: Array.from({ length: 3 }, () => ({ kg: Math.round((a + ((b - a) * i) / 8) / 2.5) * 2.5, reps: exerciseId === 'Plank' ? 30 + i * 5 : 8 })) })),
        watch: { durationMin: 60 },
      });
    }
  }
  // A lean gain: three mornings a week, about +0.9 kg a month, the waist every 2 weeks and the rest monthly.
  // ?demo&female shows a woman's body tab instead: her measurements, about +0.5 kg a month.
  const female = location.search.includes('female');
  if (female) d.profile = { ...d.profile, sex: 'female', heightCm: 163, goalWeightKg: null };
  const r1 = (n: number) => Math.round(n * 10) / 10;
  for (let day = -70; day <= -1; day++) {
    const dow = new Date(addDays(t, day) + 'T12:00').getDay();
    if (dow !== 1 && dow !== 3 && dow !== 6) continue;
    const week = Math.floor((day + 70) / 7);
    const monthly = week % 4 === 0;
    const tape = dow !== 1 || week % 2 ? {} : female
      ? { waistCm: r1(68 + week * 0.05), ...(monthly ? { hipCm: r1(96 + week * 0.1), neckCm: 31.5, armCm: r1(26.5 + week * 0.04), thighCm: r1(55 + week * 0.08) } : {}) }
      : { waistCm: r1(76 + week * 0.12), ...(monthly ? { neckCm: 37.5, armCm: r1(33 + week * 0.06), chestCm: r1(97 + week * 0.1) } : {}) };
    const kg = female ? 57 + (day + 70) * 0.016 : 70 + (day + 70) * 0.03;
    d.weights.push({ id: uid(), updatedAt: 1, date: addDays(t, day), kg: r1(kg + (r() - 0.5) * 0.9), ...tape });
  }
  const reps = ['12/10/8', '10', '10', '12', '15', '10'];
  d.routines = names.map((n, i) => ({
    id: `r${i}`, updatedAt: 1, name: `Day ${'ABC'[i]} · ${n}`, exerciseIds: PLANS[n].map((x) => x[0]),
    items: PLANS[n].map(([exerciseId], k) => ({ exerciseId, sets: k === 0 ? 4 : 3, reps: reps[k], ...(k < 3 ? { restSec: k === 0 ? 120 : 90 } : {}), ...(k === 1 ? { note: 'Slow on the way down' } : {}) })),
    ...(i === 0 ? { note: '10 min on the bike to warm up' } : {}),
  }));
  d.exerciseSettings = [{ id: 'Leg_Press', updatedAt: 1, note: 'Seat 5 · feet high on the plate' }];
  // ?demo&room=bow,heart-shades:2,band:1,boba,wall-blush buys those for the gym: Bro wears the clothes, also
  // around the app, walls and floors go up and decor finds a spot. `:n` picks the nth colour.
  const buy = new URLSearchParams(location.search).get('room');
  if (buy) {
    const room = emptyRoom();
    for (const part of buy.split(',')) {
      const [id, n] = part.split(':');
      const it = ITEM.get(id);
      if (!it) continue;
      const uidOf = uid();
      if (it.mount === 'wear') {
        if (id !== 'band') room.wear[it.slot!] = id;
        if (n) room.colors[id] = Number(n);
      } else if (it.mount === 'wallpaper') room.wallpaper = id;
      else if (it.mount === 'flooring') room.flooring = id;
      else if (n) room.placed.push({ uid: uidOf, item: id, color: Number(n), rot: 0, x: -99, z: -99 }); // re-placed where it fits
      if (it.price) room.purchases.push({ id: uidOf, item: id, price: it.price });
    }
    d.profile.room = { ...room, updatedAt: 1 };
  }
  return d;
}

function sampleDraft() {
  const ids = PLANS.Push.map((x) => x[0]);
  const now = new Date(Date.now() - 34 * 60_000);
  return {
    id: uid(), date: today(), startTime: `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`,
    exercises: ids.slice(0, 3).map((exerciseId, i) => ({
      exerciseId,
      sets: i === 0 ? [{ kg: '47.5', reps: '10' }, { kg: '47.5', reps: '9' }, { kg: '47.5', reps: '' }] : i === 1 ? [{ kg: '30', reps: '' }, { kg: '30', reps: '' }, { kg: '30', reps: '' }] : [{ kg: '', reps: '' }, { kg: '', reps: '' }, { kg: '', reps: '' }],
    })),
    durationMin: '', kcal: '', avgHr: '', note: '', createdAt: Date.now(),
  };
}

export async function openDemo(): Promise<{ unlocked: Unlocked; store: Store }> {
  const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  const unlocked: Unlocked = { key, cfg: { owner: 'demo', repo: 'gymxp-data', token: 'demo' } };
  const store = new Store(key, memoryRemote());
  const drafts = new Map<string, unknown>();
  if (location.search.includes('draft')) drafts.set('gymxp:draft', sampleDraft());
  // ?demo&news: the gym as it looked a month of workouts ago, so it has something new to say.
  if (new URLSearchParams(location.search).has('news')) {
    const d = sampleData();
    d.sessions = d.sessions.sort((a, b) => a.date.localeCompare(b.date)).slice(0, -12);
    const exMap = exerciseMap(d);
    drafts.set('gymxp:gym', { was: glimpse(earnedFrom(computeGame(d, exMap), exMap)) });
  }
  // Keep everything in memory: never touch GitHub or the real encrypted cache.
  const s = store as unknown as Record<string, unknown>;
  s.pull = async () => {};
  s.push = async () => {};
  s.writeCache = async () => {};
  s.readCache = async () => null;
  s.saveDraft = async (v: unknown, slot = 'gymxp:draft') => void (v === null ? drafts.delete(slot) : drafts.set(slot, v));
  s.loadDraft = async (slot = 'gymxp:draft') => drafts.get(slot) ?? null;
  s.photoUrl = async () => { throw new Error('demo'); };
  return { unlocked, store };
}

export const demoData = sampleData;
