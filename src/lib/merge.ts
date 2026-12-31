import type { AppData, Profile, Rec } from './types';

/** The newer profile, carrying the newer room. Bro's gym keeps its own clock, so decorating on one phone
 *  and changing the profile on another both survive. Presents opened on either phone stay opened. */
function mergeProfile(a: Profile, b: Profile): Profile {
  const p = b.updatedAt > a.updatedAt ? b : a;
  const ra = a.room, rb = b.room;
  const newer = !ra ? rb : !rb ? ra : rb.updatedAt > ra.updatedAt ? rb : ra;
  const older = newer === ra ? rb : ra;
  const missing = (older?.gifts ?? []).filter((x) => !newer?.gifts?.some((y) => y.id === x.id));
  const room = newer && missing.length ? { ...newer, gifts: [...(newer.gifts ?? []), ...missing] } : newer;
  return room === p.room ? p : { ...p, room };
}

function mergeList<T extends Rec>(a: T[], b: T[]): T[] {
  const m = new Map<string, T>();
  for (const r of a) m.set(r.id, r);
  for (const r of b) {
    const cur = m.get(r.id);
    if (!cur || r.updatedAt > cur.updatedAt) m.set(r.id, r);
  }
  return [...m.values()];
}

/**
 * Merge two copies of the data (e.g. phone edits made offline + desktop edits).
 * Record-level last-writer-wins by `updatedAt`; deletions are tombstones so they propagate.
 * On equal timestamps `a` wins.
 */
export function mergeData(a: AppData, b: AppData): AppData {
  return {
    schema: 1,
    profile: mergeProfile(a.profile, b.profile),
    sessions: mergeList(a.sessions, b.sessions),
    weights: mergeList(a.weights, b.weights),
    customExercises: mergeList(a.customExercises, b.customExercises),
    routines: mergeList(a.routines, b.routines),
    exerciseSettings: mergeList(a.exerciseSettings, b.exerciseSettings),
  };
}

/** Fill in any fields missing from older/partial files. */
export function normalizeData(raw: unknown): AppData {
  const d = (raw ?? {}) as Partial<AppData>;
  return {
    schema: 1,
    profile: {
      id: 'profile', updatedAt: 0, name: '', sex: '', heightCm: null, birthYear: null, weeklyGoal: 3, goalWeightKg: null,
      ...(d.profile ?? {}),
    },
    sessions: d.sessions ?? [],
    weights: d.weights ?? [],
    customExercises: d.customExercises ?? [],
    routines: d.routines ?? [],
    exerciseSettings: d.exerciseSettings ?? [],
  };
}
