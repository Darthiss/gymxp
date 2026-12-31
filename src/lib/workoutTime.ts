// When a workout started and ended, and how long it took. The saved minutes are what everything reads
// (stats, stars, trophies), so the three fields always agree: an end time fills in the minutes, and
// minutes from anywhere else (typed, or the Watch) replace the end time.
import { num } from './util';

export interface Times { startTime: string; endTime?: string; durationMin: string } // as typed in the logger

const MAX_MIN = 6 * 60; // longer than this is a mistyped time, not a workout
const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

/** Minutes from one HH:MM to another, past midnight if the end is earlier. Null if that can't be a workout. */
export function minutesBetween(start: string, end: string): number | null {
  if (!start || !end) return null;
  const min = (toMin(end) - toMin(start) + 1440) % 1440;
  return min > 0 && min <= MAX_MIN ? min : null;
}

/** The time `min` minutes after (or, if negative, before) an HH:MM. */
export function timeAfter(time: string, min: number): string {
  const t = (((toMin(time) + Math.round(min)) % 1440) + 1440) % 1440;
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
}

/** "45 min", "1 h", "1 h 5 min". */
export function fmtMinutes(min: number): string {
  const m = Math.round(min), h = Math.floor(m / 60);
  return [h && `${h} h`, (m % 60 || !h) && `${m % 60} min`].filter(Boolean).join(' ');
}

/** The end time you gave, or the one the start and the minutes add up to. */
export const endOf = (t: Times): string => t.endTime || (t.startTime && num(t.durationMin) ? timeAfter(t.startTime, num(t.durationMin)) : '');

/** Both times are there, but they can't be right. */
export const timesOff = (t: Times) => !!t.startTime && !!t.endTime && minutesBetween(t.startTime, t.endTime) === null;

const counted = <T extends Times>(t: T): T => (t.endTime ? { ...t, durationMin: String(minutesBetween(t.startTime, t.endTime) ?? '') } : t);

/** With an end time, a new start changes the minutes. Without one (minutes from the Watch), they stay. */
export const withStart = <T extends Times>(t: T, startTime: string): T => counted({ ...t, startTime });

export function withEnd<T extends Times>(t: T, endTime: string): T {
  if (!endTime) return t.endTime ? { ...t, endTime: '', durationMin: '' } : t;
  if (!t.startTime && num(t.durationMin)) return { ...t, endTime, startTime: timeAfter(endTime, -num(t.durationMin)) };
  return counted({ ...t, endTime });
}

export const withMinutes = <T extends Times>(t: T, durationMin: string): T => ({ ...t, durationMin, endTime: '' });
