import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  beatsNeeded, compareToLast, computeGame, flameFor, goalAt, levelForStars, levelInfo, medalOf, perfectWeekStars, rankFor, RANKS, RULES, seasonOf, starsForLevel, withWeeklyGoal,
} from './engine';
import { ACHIEVEMENTS, RARITY_STARS, rarityOf, TROPHY_GROUPS } from './trophies';
import { allExercises, BUILTIN, exerciseMap, fmtBeat, fmtPr, fmtSet, fmtSetList, searchExercises, toBeatText } from './exercises';
import { careerClock, LEGENDS, timesMoved } from './legends';
import { FEATURES } from './features';
import { bigMoments, careerStory, closestToWin, trophyShelves } from './career';
import { gameFor } from './game';
import { emptyData, type AppData, type Exercise, type Routine, type Session } from './types';
import { withExercise, withDays, dayNumber, activeRoutines, firstReps, fmtRest, fmtTarget, goUp, hitTarget, inOrder, lastDone, moveTo, nextPosition, planFor, repsForSet, routineItems, upNextRoutine, weightStep } from './routines';
import {
  bodyFatBand, compositionAt, currentKg, currentPhase, ffmiLabel, FFMI_MARKS, ffmiOf, gainQuality, kgNear, liveWeights, measureNear, measuresFor, monthlyRate,
  navyBodyFat, phaseSummary, rateBand, weeklyAverages, withPhase,
} from './body';
import { CARRY_SECONDS, gobletTarget, liftBenchmarks, liftGoalPct, squatTarget } from './liftGoal';
import type { WeightEntry } from './types';
import { mergeData, normalizeData } from './merge';
import { addDays, parseDuration, parseWatchText, parseWorkoutLine, weekKey } from './util';
import { deriveKey, seal, unseal } from './crypto';
import { endOf, fmtMinutes, minutesBetween, timesOff, withEnd, withMinutes, withStart } from './workoutTime';
import { broSays, seasonTrack, sessionTitle, upNext, weekMessage } from './today';
import { hardSets, MAJOR_MUSCLES, MINOR_MUSCLES, averageVolume, bandOf, fmtSets, MUSCLES, muscleShares, ranked, relativeBands, routineEntries, sessionEntries, volumeOf, weeklyBands, weekVolume } from './muscles';
import { MAPPED } from '../components/BodyMap';
import { checkRotation, planVolume } from './routineCheck';
import { bmiApplies, goalAllowed, goalReached, hardHeartRate, minGoalKg, trendKg, whtrLabel, whtrOf } from './body';
import { asLastHeld, e1rm, heldAs, MEDALS } from './engine';
import { Store } from './store';
import { AuthError, ConflictError, memoryRemote } from './remote';
import { balance, broWear, CABINET_SLOTS, def, earnedFrom, emptyRoom, findSpot, fits, footprint, giftFor, GIFTS, howToEarn, ITEMS, MEDAL_COLORS, nextPoster, nextRoom, normalizeRoom, NEW_IN_SHOP, PET_LINES, platesPerSide, POSTERS, VISIT_POSTERS, roomSize, sameRoom, stationFor, stationLook, stored, switched, SWITCHABLE, syncRoom, seasonOn, inSeason, outNow, trophyCabinet, TROPHY_SHAPES, turnStep, dayTime, ZONES, type Placed, type RoomData } from '../room/room';
import { bestAt, BOARD_LINES, boardOf, glimpse, gymNews, latestRecord, monthOf, nextRoutine, planOf } from '../room/plan';
import { createAccountKeys, isRecoveryKey, newRecoveryKey, openBytes, openWithPassword, openWithRecovery, passwordKeys, replaceRecoveryKey, rewrapPassword, sealBytes, sealedRemote, WrongKeyError } from './e2e';

let n = 0;
const sess = (date: string, exercises: Session['exercises'], extra: Partial<Session> = {}): Session => ({
  id: `s${++n}`, updatedAt: 1, createdAt: n, date, exercises, ...extra,
});
const game = (d: AppData) => computeGame(d, exerciseMap(d));
const ex = (exerciseId: string, kg: number, ...reps: number[]) => ({ exerciseId, sets: reps.map((r) => ({ kg, reps: r })) });
const result = (g: ReturnType<typeof game>, s: Session) => g.sessions.get(s.id)!;
const TEN_SETS = [12, 12, 12, 12, 12, 12, 12, 12, 12, 12];
const add = (d: AppData, date: string, exercises: Session['exercises'], extra: Partial<Session> = {}) => {
  const s = sess(date, exercises, extra);
  d.sessions.push(s);
  return s;
};

/** Pin "today" for tests that look at where a streak stands now. */
const atDate = (date: string) => {
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date(`${date}T12:00:00`)); });
  afterEach(() => { vi.useRealTimers(); });
};

describe('levels and ranks', () => {
  it('reaching level n takes n² − 1 stars', () => {
    expect(starsForLevel(1)).toBe(0);
    expect(starsForLevel(2)).toBe(3);
    expect(starsForLevel(10)).toBe(99);
    expect(starsForLevel(100)).toBe(9999);
    for (let l = 1; l < 200; l++) {
      expect(levelForStars(starsForLevel(l))).toBe(l);
      expect(levelForStars(starsForLevel(l + 1) - 1)).toBe(l);
    }
  });

  it('reports progress inside a level', () => {
    const L = levelInfo(starsForLevel(23) + 31);
    expect(L).toMatchObject({ level: 23, into: 31, span: 47 });
    expect(L.rank.title).toBe('Strong Lifter');
    expect(L.nextRank?.title).toBe('Seasoned Lifter');
  });

  it('ranks come from the level alone', () => {
    expect(rankFor(1).title).toBe('Rookie');
    expect(rankFor(2).title).toBe('Beginner');
    expect(rankFor(31).title).toBe('Seasoned Lifter');
    expect(rankFor(100).title).toBe('Titan');
    expect(rankFor(124).title).toBe('Demigod');
    expect(rankFor(125).title).toBe('Olympian');
    expect(RANKS).toHaveLength(18);
  });

  it('keeps Olympian out of reach for years, even with a flawless log', () => {
    const d = emptyData();
    d.profile.weeklyGoal = 5;
    let date = '2010-01-04'; // a Monday
    for (let week = 0; week < 8 * 52; week++, date = addDays(date, 7)) {
      for (let day = 0; day < 5; day++) add(d, addDays(date, day), [ex('Leg_Press', 100, 10, 10, 10, 10, 10), ex('Leg_Extensions', 50, 10, 10, 10, 10, 10 + ((week + day) % 2))]);
    }
    expect(game(d).level.rank.title).not.toBe('Olympian'); // about 2,000 workouts, no week missed
  });
});

describe('workout stars', () => {
  it('the first workout ever earns all 3, whatever its size', () => {
    const d = emptyData();
    const s = add(d, '2026-01-05', [ex('Leg_Press', 100, 5)]);
    const r = result(game(d), s);
    expect(r.dayStars).toBe(3);
    expect(r.firstEver).toBe(true);
    expect(levelInfo(r.starsAfter).level).toBeGreaterThanOrEqual(2);
  });

  it('showing up alone earns 1', () => {
    const d = emptyData();
    add(d, '2026-01-05', [ex('Leg_Press', 100, 12, 12, 12)]);
    const s = add(d, '2026-01-07', [ex('Leg_Press', 100, 10)]);
    expect(result(game(d), s).dayStars).toBe(1);
    expect(result(game(d), s).checks).toEqual({ show: true, work: false, beat: false });
  });

  it('10+ sets earn the second star', () => {
    const d = emptyData();
    add(d, '2026-01-05', [ex('Leg_Press', 100, ...TEN_SETS)]);
    const s = add(d, '2026-01-07', [ex('Leg_Press', 100, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10)]);
    const r = result(game(d), s);
    expect(r.checks).toEqual({ show: true, work: true, beat: false });
    expect(r.dayStars).toBe(2);
  });

  it('a cardio day counts minutes as the work, and has nothing to beat', () => {
    const d = emptyData();
    add(d, '2026-01-05', [ex('Leg_Press', 100, 10)]);
    const s = add(d, '2026-01-07', [], { watch: { durationMin: 45 } });
    const r = result(game(d), s);
    expect(r.checks).toEqual({ show: true, work: true, beat: false });
    expect(r.dayStars).toBe(2);
  });

  it('beating last time on half your exercises, rounded up, earns the third star', () => {
    expect(beatsNeeded(1)).toBe(1);
    expect(beatsNeeded(4)).toBe(2);
    expect(beatsNeeded(5)).toBe(3);
    const ids = ['Leg_Press', 'Leg_Extensions', 'Seated_Leg_Curl', 'Butterfly', 'Face_Pull'];
    const base = () => {
      const d = emptyData();
      add(d, '2026-01-05', ids.map((id) => ex(id, 50, 10, 10)));
      return d;
    };
    const two = base();
    const s2 = add(two, '2026-01-07', ids.map((id, i) => ex(id, i < 2 ? 55 : 50, 10, 10)));
    expect(result(game(two), s2).checks.beat).toBe(false);
    const three = base();
    const s3 = add(three, '2026-01-07', ids.map((id, i) => ex(id, i < 3 ? 55 : 50, 10, 10)));
    expect(result(game(three), s3).checks.beat).toBe(true);
    expect(result(game(three), s3).beats.filter((b) => b.beat)).toHaveLength(3);
  });

  it('a new exercise counts as a beat, because it sets your baseline', () => {
    const d = emptyData();
    add(d, '2026-01-05', [ex('Leg_Press', 100, 10)]);
    const s = add(d, '2026-01-07', [ex('Butterfly', 30, 10)]);
    const r = result(game(d), s);
    expect(r.beats[0]).toMatchObject({ first: true, beat: true });
    expect(r.checks.beat).toBe(true);
  });

  it('two workouts in a day score as one gym day, capped at 3', () => {
    const d = emptyData();
    add(d, '2026-01-05', [ex('Leg_Press', 100, ...TEN_SETS)]);
    const a = add(d, '2026-01-07', [ex('Leg_Press', 100, 10, 10, 10, 10, 10, 10)]);
    const b = add(d, '2026-01-07', [ex('Leg_Press', 100, 10, 10, 10, 10)]);
    const g = game(d);
    expect(g.visits).toBe(2);
    expect(result(g, a).dayStars).toBe(1);
    expect(result(g, b).dayStars).toBe(2); // 6 + 4 sets reach the work star together
    expect(result(g, b).items.find((i) => i.kind === 'workout')?.stars).toBe(1);
    const c = add(d, '2026-01-07', [ex('Butterfly', 30, 10)]);
    const g2 = game(d);
    expect(result(g2, c).dayStars).toBeLessThanOrEqual(3);
  });

  it('imported workouts never earn the third star or pay for records', () => {
    const d = emptyData();
    add(d, '2026-01-05', [ex('Leg_Press', 100, 10)], { estimated: true });
    const s = add(d, '2026-01-07', [ex('Leg_Press', 120, 10)], { estimated: true });
    const g = game(d);
    const r = result(g, s);
    expect(r.checks.beat).toBe(false);
    expect(r.prs).toHaveLength(1);
    expect(r.items.filter((i) => i.kind === 'record').every((i) => i.stars === 0)).toBe(true);
    expect(result(g, d.sessions[0]).firstEver).toBe(false);
  });

  it('deleted sessions are ignored', () => {
    const d = emptyData();
    add(d, '2026-01-05', [ex('Leg_Press', 100, 10)], { deleted: true });
    expect(game(d).totalStars).toBe(0);
  });

  it('stars do not depend on how much weight a machine moves, or on watch data', () => {
    const run = (id: string, kg: number, watch?: Session['watch']) => {
      const d = emptyData();
      add(d, '2026-01-05', [ex(id, kg, 10, 10, 10)]);
      const s = add(d, '2026-01-07', [ex(id, kg, 11, 10, 10)], watch ? { watch } : {});
      return result(game(d), s).dayStars;
    };
    expect(run('Leg_Press', 200)).toBe(run('Side_Lateral_Raise', 5));
    expect(run('Leg_Press', 200, { durationMin: 20, kcal: 900 })).toBe(run('Leg_Press', 200));
  });
});

describe('beating your last time', () => {
  const byId = (id: string) => BUILTIN.find((e) => e.id === id) as Exercise;
  const sets = (kg: number, ...reps: number[]) => reps.map((r) => ({ kg, reps: r }));

  it('more weight, or the same weight and more reps', () => {
    const m = byId('Leg_Press');
    const last = sets(100, 12, 12, 11);
    expect(compareToLast(m, 'x', sets(105, 8, 8, 7), last)).toMatchObject({ beat: true, kg: 5 });
    expect(compareToLast(m, 'x', sets(100, 12, 12, 12), last)).toMatchObject({ beat: true, kg: 0, reps: 1 });
    expect(compareToLast(m, 'x', sets(100, 12, 12, 11), last)).toMatchObject({ beat: false, kg: 0, reps: 0 });
    expect(compareToLast(m, 'x', sets(95, 15, 15, 15), last).beat).toBe(false); // lighter doesn't count
    expect(compareToLast(m, 'x', sets(100, 10, 10, 10), undefined)).toMatchObject({ beat: true, first: true });
  });

  it('assisted machines: less assistance is heavier', () => {
    const m = byId('Assisted_Pull-Up_Machine');
    expect(compareToLast(m, 'x', sets(30, 8), sets(40, 8))).toMatchObject({ beat: true, kg: 10 });
    expect(compareToLast(m, 'x', sets(50, 12), sets(40, 8)).beat).toBe(false);
    expect(fmtBeat(m, compareToLast(m, 'x', sets(30, 8), sets(40, 8)))).toBe('−10 kg assist');
  });

  it('timed holds compare seconds, bodyweight moves compare reps', () => {
    const plank = byId('Plank');
    expect(compareToLast(plank, 'x', sets(0, 70), sets(0, 60))).toMatchObject({ beat: true, reps: 10 });
    expect(fmtBeat(plank, compareToLast(plank, 'x', sets(0, 70), sets(0, 60)))).toBe('+10s');
    const pull = byId('Pullups');
    expect(compareToLast(pull, 'x', sets(0, 6, 5), sets(0, 5, 5))).toMatchObject({ beat: true, reps: 1 });
    expect(fmtBeat(pull, compareToLast(pull, 'x', sets(0, 6, 5), sets(0, 5, 5)))).toBe('+1 rep');
  });

  it('benchmarks compare rounds or rungs, or a faster full ladder', () => {
    const cindy = byId('Hero_Cindy');
    expect(compareToLast(cindy, 'x', sets(0, 11), sets(0, 9))).toMatchObject({ beat: true, reps: 2 });
    const ladder = byId('Hero_Ladder');
    expect(compareToLast(ladder, 'x', sets(50, 19), sets(55, 19))).toMatchObject({ beat: true, kg: 5 });
    expect(compareToLast(ladder, 'x', sets(60, 19), sets(55, 19)).beat).toBe(false);
  });

  it('says what it would take', () => {
    expect(toBeatText(byId('Leg_Press'), sets(55, 12, 11, 8))).toBe('To beat: 55 kg for 32+ reps, or go heavier for 16+');
    expect(toBeatText(byId('Assisted_Pull-Up_Machine'), sets(30, 8, 8))).toBe('To beat: 30 kg assist for 17+ reps, or less assist for 8+');
    expect(toBeatText(byId('Plank'), sets(0, 60))).toBe('To beat: 61+ s in total, or add weight for 30+ s');
    expect(toBeatText(byId('Pullups'), sets(0, 5, 5))).toBe('To beat: 11+ reps in total, or add weight for 5+');
    expect(fmtBeat(byId('Leg_Press'), { exerciseId: 'x', beat: false, first: false, kg: 0, reps: 0 })).toBe('Same');
    expect(fmtBeat(byId('Leg_Press'), { exerciseId: 'x', beat: false, first: false, kg: -5, reps: 2 })).toBe('Next time');
  });
});

describe('bonus stars', () => {
  it('records pay +1 each, up to 3 per workout', () => {
    const ids = ['Leg_Press', 'Leg_Extensions', 'Seated_Leg_Curl', 'Butterfly', 'Face_Pull'];
    const d = emptyData();
    add(d, '2026-01-05', ids.map((id) => ex(id, 50, 10)));
    const s = add(d, '2026-01-07', ids.map((id) => ex(id, 60, 10)));
    const records = result(game(d), s).items.filter((i) => i.kind === 'record');
    expect(records).toHaveLength(5);
    expect(records.reduce((a, i) => a + i.stars, 0)).toBe(RULES.recordCap);
  });

  it('detects weight PRs only after the baseline session', () => {
    const d = emptyData();
    d.sessions.push(sess('2026-01-05', [{ exerciseId: 'Leg_Press', sets: [{ kg: 100, reps: 10 }] }]));
    d.sessions.push(sess('2026-01-07', [{ exerciseId: 'Leg_Press', sets: [{ kg: 110, reps: 8 }] }]));
    d.sessions.push(sess('2026-01-09', [{ exerciseId: 'Leg_Press', sets: [{ kg: 110, reps: 12 }] }]));
    const g = game(d);
    expect(g.sessions.get(d.sessions[0].id)!.prs).toHaveLength(0);
    expect(g.sessions.get(d.sessions[1].id)!.prs.map((p) => p.kind)).toEqual(['weight']);
    expect(g.sessions.get(d.sessions[2].id)!.prs.map((p) => p.kind)).toEqual(['e1rm']);
    expect(g.prCount).toBe(2);
  });

  it('assisted machines: less assistance is a PR and volume uses bodyweight minus assist', () => {
    const d = emptyData();
    d.weights.push({ id: 'w1', updatedAt: 1, date: '2026-01-01', kg: 80 });
    d.sessions.push(sess('2026-01-05', [{ exerciseId: 'Assisted_Pull-Up_Machine', sets: [{ kg: 40, reps: 10 }] }]));
    d.sessions.push(sess('2026-01-08', [{ exerciseId: 'Assisted_Pull-Up_Machine', sets: [{ kg: 30, reps: 10 }] }]));
    const g = game(d);
    expect(g.sessions.get(d.sessions[0].id)!.volume).toBe(400);
    const r2 = g.sessions.get(d.sessions[1].id)!;
    expect(r2.volume).toBe(500);
    expect(r2.prs[0].kind).toBe('assist');
  });

  it('one surprise star per gym day, and the conditions still count toward trophies', () => {
    const d = emptyData();
    const wet = { weather: { tempC: 3, rain: true } };
    const a = add(d, '2026-07-09', [ex('Leg_Press', 50, 10)], wet); // a feriado, raining and cold
    const b = add(d, '2026-07-09', [ex('Leg_Extensions', 20, 10)], wet);
    const g = game(d);
    const surprises = result(g, a).items.filter((i) => i.kind === 'surprise');
    expect(surprises).toHaveLength(1);
    expect(surprises[0]).toMatchObject({ stars: RULES.surpriseStars });
    expect(surprises[0].label).toContain('Feriado');
    expect(result(g, b).items.some((i) => i.kind === 'surprise')).toBe(false);
    expect(g.unlockedIds.has('hol-1') && g.unlockedIds.has('wx-rain-1') && g.unlockedIds.has('wx-cold')).toBe(true);
  });

  it('coming back after a missed week earns the surprise star', () => {
    const d = emptyData();
    add(d, '2026-01-05', [ex('Leg_Press', 50, 10)]);
    const next = add(d, '2026-01-12', [ex('Leg_Press', 50, 10)]);
    const back = add(d, '2026-01-26', [ex('Leg_Press', 50, 10)]);
    const g = game(d);
    expect(result(g, next).items.some((i) => i.kind === 'surprise')).toBe(false);
    expect(result(g, back).items.find((i) => i.kind === 'surprise')?.label).toContain('Welcome back');
  });

  it('weigh-ins pay only through trophies and the challenge', () => {
    const d = emptyData();
    d.weights.push({ id: 'a', updatedAt: 1, date: '2026-01-05', kg: 80 });
    const g = game(d);
    expect(g.unlockedIds.has('body-first')).toBe(true);
    expect(g.totalStars).toBeGreaterThanOrEqual(RARITY_STARS.common);
  });
});

describe('streak, shields and Perfect Weeks', () => {
  atDate('2026-03-30'); // a Monday

  const weekly = (d: AppData, weeks: string[]) => weeks.map((date) => add(d, date, [ex('Leg_Press', 50, 10)]));

  it('one workout a week keeps the streak, even when the goal is missed', () => {
    const d = emptyData();
    d.profile.weeklyGoal = 3;
    const ss = weekly(d, ['2026-03-02', '2026-03-09', '2026-03-16', '2026-03-23']);
    const g = game(d);
    expect(result(g, ss[3]).streakWeeks).toBe(4);
    expect(g.perfectWeeks).toBe(0);
    expect(g.streak.weeks).toBe(4);
    expect(g.streak.flame.name).toBe('Flame');
  });

  it('a second workout in the same week does not add to the streak', () => {
    const d = emptyData();
    weekly(d, ['2026-03-23', '2026-03-25']);
    expect(game(d).streak.weeks).toBe(1);
  });

  it('a shield covers an empty week automatically, then the streak ends', () => {
    const d = emptyData();
    d.profile.weeklyGoal = 3;
    weekly(d, ['2026-02-02', '2026-02-09']);
    const shielded = add(d, '2026-02-23', [ex('Leg_Press', 50, 10)]); // missed the week of Feb 16
    const after = game(d);
    expect(result(after, shielded).streakWeeks).toBe(3); // the protected week doesn't add to it
    const ended = add(d, '2026-03-09', [ex('Leg_Press', 50, 10)]); // missed Mar 2, no shield left
    weekly(d, ['2026-03-16', '2026-03-23']);
    const g = game(d);
    expect(result(g, ended).streakWeeks).toBe(1);
    expect(g.streak.lastBreak).toMatchObject({ weeks: 3 });
    expect(g.streak.best).toBe(3);
  });

  it('weeks that passed with no workout are settled when you look today', () => {
    const d = emptyData();
    d.profile.weeklyGoal = 3;
    weekly(d, ['2026-03-02']);
    const g = game(d); // Mar 9 and Mar 16 and Mar 23 are all empty: one shield, then it ends
    expect(g.streak.weeks).toBe(0);
    expect(g.streak.shields).toBe(0);
    expect(g.streak.lastBreak?.weeks).toBe(1);
  });

  it('backdating a real workout repairs the week', () => {
    const d = emptyData();
    d.profile.weeklyGoal = 3;
    weekly(d, ['2026-02-16', '2026-03-02', '2026-03-16', '2026-03-23']); // two gaps, and only one shield
    expect(game(d).streak.lastBreak).toBeDefined();
    weekly(d, ['2026-03-09']);
    const g = game(d);
    expect(g.streak.lastBreak).toBeUndefined();
    expect(g.streak.weeks).toBe(5);
  });

  it('earns a shield every 4 Perfect Weeks, holding 2 at most', () => {
    const d = emptyData();
    d.profile.weeklyGoal = 1;
    const mondays = Array.from({ length: 12 }, (_, i) => new Date(Date.UTC(2026, 0, 5 + i * 7)).toISOString().slice(0, 10));
    weekly(d, mondays);
    const g = game(d);
    expect(g.perfectWeeks).toBe(12);
    expect(g.streak.shields).toBe(RULES.maxShields);
  });

  it('a Perfect Week pays goal × flame, on the visit that completes it', () => {
    expect(flameFor(1).mult).toBe(1);
    expect(flameFor(4).mult).toBe(1.5);
    expect(flameFor(12).mult).toBe(2);
    expect(flameFor(26).mult).toBe(2.5);
    expect(flameFor(52).mult).toBe(3);
    expect(perfectWeekStars(3, 1)).toBe(3);
    expect(perfectWeekStars(3, 4)).toBe(5); // 4.5 rounds up
    expect(perfectWeekStars(3, 26)).toBe(8);
    expect(perfectWeekStars(5, 52)).toBe(15);
    expect(perfectWeekStars(1, 1)).toBe(1);
    expect(perfectWeekStars(7, 52)).toBe(perfectWeekStars(5, 52)); // nothing pays for skipping rest days
    const d = emptyData();
    d.profile.weeklyGoal = 2;
    const [a, b, c] = weekly(d, ['2026-03-23', '2026-03-25', '2026-03-27']);
    const g = game(d);
    expect(result(g, a).perfectWeek).toBe(false);
    expect(result(g, b).perfectWeek).toBe(true);
    expect(result(g, b).items.find((i) => i.kind === 'perfect')?.stars).toBe(2);
    expect(result(g, c).perfectWeek).toBe(false); // a third visit doesn't pay twice
    expect(g.perfectWeeks).toBe(1);
  });

  it('changing the weekly goal never rewrites past weeks', () => {
    const d = emptyData();
    d.profile.weeklyGoal = 2;
    weekly(d, ['2026-03-02', '2026-03-04', '2026-03-09', '2026-03-11']);
    expect(game(d).perfectWeeks).toBe(2);
    d.profile = withWeeklyGoal(d.profile, 5, '2026-03-11', true);
    expect(d.profile.weeklyGoal).toBe(5);
    expect(goalAt(d.profile, '2026-03-09')).toBe(2);
    expect(goalAt(d.profile, '2026-03-16')).toBe(5);
    expect(game(d).perfectWeeks).toBe(2);
  });

  it('setting the goal back before it takes effect cancels the change', () => {
    const d = emptyData();
    d.profile.weeklyGoal = 2;
    const up = withWeeklyGoal(d.profile, 5, '2026-03-11', true);
    const back = withWeeklyGoal(up, 2, '2026-03-12', true);
    expect(goalAt(back, '2026-03-16')).toBe(2);
    expect(back.goalHistory).toHaveLength(1);
  });

  it('with no workouts yet, a new goal applies right away', () => {
    const d = emptyData();
    const p = withWeeklyGoal(d.profile, 4, '2026-03-11', false);
    expect(p.goalHistory).toBeUndefined();
    expect(goalAt(p, '2026-03-09')).toBe(4);
  });

  it('warns calmly only when the week is at risk', () => {
    const d = emptyData();
    d.profile.weeklyGoal = 3;
    weekly(d, ['2026-03-23']);
    const g = game(d); // today is Monday Mar 30
    expect(weekMessage(g, '2026-03-30').tone).toBe('calm');
    expect(weekMessage(g, '2026-04-02').tone).toBe('risk'); // Thursday, nothing yet
    expect(weekMessage(g, '2026-04-02').text).toContain('shield');
    const noWorkouts = game(emptyData());
    expect(weekMessage(noWorkouts, '2026-04-02').tone).toBe('calm');
  });

  it('Bro cheers you on without guilt, and never asks for more than the week needs', () => {
    const idle = { trainedToday: false, draft: false };
    expect(broSays(game(emptyData()), idle).text).toContain('first workout');

    const d = emptyData();
    d.profile.weeklyGoal = 1;
    weekly(d, ['2026-03-09', '2026-03-16', '2026-03-23']);
    const streak = game(d); // three weeks running, nothing yet this week
    expect(broSays(streak, idle).text).toBe('3 weeks in a row. One visit this week keeps it rolling.');
    expect(broSays(streak, { trainedToday: false, draft: true }).mood).toBe('focus');

    weekly(d, ['2026-03-30']); // today: the goal of 1 is met
    const done = game(d);
    expect(broSays(done, { trainedToday: true, draft: false }).text).toContain('Enjoy the rest');

    const every = [broSays(game(emptyData()), idle), broSays(streak, idle), broSays(streak, { trainedToday: false, draft: true }), broSays(done, { trainedToday: true, draft: false }), broSays(done, idle)];
    for (const day of ['2026-03-30', '2026-03-31', '2026-04-01']) {
      const one = emptyData();
      weekly(one, ['2026-03-23']);
      every.push(broSays(game(one), idle, day));
    }
    for (const line of every) expect(line.text).not.toMatch(/miss|skip|lazy|behind|should|only|still haven|more than/i);
  });
});

describe('workout times', () => {
  const t = (startTime: string, durationMin = '', endTime = '') => ({ startTime, durationMin, endTime });

  it('works out the minutes from the start and the end', () => {
    expect(minutesBetween('18:30', '19:35')).toBe(65);
    expect(minutesBetween('23:30', '00:15')).toBe(45); // past midnight
    expect(minutesBetween('18:30', '17:30')).toBeNull(); // 23 hours: a typo
    expect(minutesBetween('18:30', '18:30')).toBeNull();
    expect(minutesBetween('', '19:35')).toBeNull();
    expect([5, 60, 65, 120].map(fmtMinutes)).toEqual(['5 min', '1 h', '1 h 5 min', '2 h']);
  });

  it('keeps the start, the end and the minutes in step', () => {
    const typed = withEnd(t('18:30'), '19:35');
    expect(typed).toMatchObject({ endTime: '19:35', durationMin: '65' });
    expect(withStart(typed, '18:45').durationMin).toBe('50'); // the end stays put
    expect(withEnd(typed, '')).toMatchObject({ endTime: '', durationMin: '' });
    // Typed or Watch minutes win over an end time, and show one of their own.
    const watch = withMinutes(typed, '58');
    expect(watch).toMatchObject({ endTime: '', durationMin: '58' });
    expect(endOf(watch)).toBe('19:28');
    expect(withStart(watch, '18:00').durationMin).toBe('58');
    // An end time first: the minutes wait for a start, or give you one.
    expect(withStart(withEnd(t(''), '19:35'), '18:30').durationMin).toBe('65');
    expect(withEnd(t('', '60'), '19:35')).toMatchObject({ startTime: '18:35', durationMin: '60' });
  });

  it("doesn't count times that can't be right", () => {
    const bad = withEnd(t('18:30'), '17:30');
    expect(timesOff(bad)).toBe(true);
    expect(bad.durationMin).toBe('');
    expect(timesOff(withEnd(t('18:30'), '19:30'))).toBe(false);
  });
});

describe('the rank names', () => {
  it('never reuse the medals', () => {
    for (const r of RANKS) for (const m of ['Bronze', 'Silver', 'Gold', 'Platinum', 'Diamond']) expect(r.title).not.toContain(m);
  });
});

describe('seasons', () => {
  atDate('2026-11-30');

  it('are calendar quarters', () => {
    const s = seasonOf('2026-10-12');
    expect(s).toMatchObject({ key: '2026-Q4', label: 'Spring 2026', weeks: 13, perfect: 0, tier: -1 });
    expect(seasonOf('2026-11-30').weeks).toBe(13);
  });

  it('medals count Perfect Weeks and pay stars', () => {
    const d = emptyData();
    d.profile.weeklyGoal = 1;
    const mondays = ['2026-10-05', '2026-10-12', '2026-10-19', '2026-10-26'];
    const ss = mondays.map((date) => add(d, date, [ex('Leg_Press', 50, 10)]));
    const g = game(d);
    const q4 = g.seasons.find((x) => x.key === '2026-Q4')!;
    expect(q4.perfect).toBe(4);
    expect(q4.tier).toBe(0); // Bronze at 4
    expect(result(g, ss[3]).items.find((i) => i.kind === 'season')).toMatchObject({ stars: RULES.seasonMedalStars });
    expect(g.season.key).toBe('2026-Q4');
  });

  const track = (perfect: number, tier: number, date: string, perfectThisWeek = false) =>
    seasonTrack({ season: { ...seasonOf('2026-10-12'), perfect, tier }, perfectThisWeek }, date);

  it('say where you are: one current medal, one next, and what it takes', () => {
    const none = track(1, -1, '2026-10-20');
    expect(none.current).toBeUndefined();
    expect(none.medals.map((m) => m.state)).toEqual(['next', 'later', 'later', 'later', 'later']);
    const gold = track(10, 2, '2026-12-14');
    expect(gold.medals.map((m) => [m.tier.name, m.need, m.state])).toEqual([
      ['Bronze', 4, 'won'], ['Silver', 7, 'won'], ['Gold', 10, 'current'], ['Platinum', 12, 'next'], ['Champion', 13, 'later'],
    ]);
    expect(gold).toMatchObject({ left: 2, weeksLeft: 3, inReach: true });
    const champion = track(13, 4, '2026-12-31', true);
    expect(champion.next).toBeUndefined();
    expect(champion.inReach).toBe(false);
  });

  it("don't dangle a medal there's no time left for", () => {
    expect(track(10, 2, '2026-12-22')).toMatchObject({ weeksLeft: 2, inReach: true }); // this week and the last one
    expect(track(10, 2, '2026-12-22', true)).toMatchObject({ weeksLeft: 1, inReach: false }); // this week is already counted
    expect(track(10, 2, '2026-12-31')).toMatchObject({ weeksLeft: 1, inReach: false });
  });
});

describe('weekly challenge', () => {
  atDate('2026-10-07');

  it('picks one deterministically and pays when done', () => {
    const d = emptyData();
    d.sessions.push(sess('2026-10-05', [{ exerciseId: 'Leg_Press', sets: [{ kg: 50, reps: 10 }] }]));
    const g1 = game(d), g2 = game(d);
    expect(g1.challenge?.id).toBe(g2.challenge?.id);
    expect(g1.challenge?.stars).toBe(RULES.challengeStars);
    expect(g1.challenge?.done).toBe(false);
  });

  it('a done challenge adds stars on the workout that finishes it', () => {
    // Every week picks some challenge; find a week where it's "train legs" or "weekend" and prove it pays once.
    const d = emptyData();
    for (let i = 0; i < 26; i++) {
      const date = new Date(Date.UTC(2026, 0, 3 + i * 7)).toISOString().slice(0, 10); // Saturdays
      d.sessions.push(sess(date, [{ exerciseId: 'Leg_Press', sets: [{ kg: 50, reps: 10 }] }]));
    }
    const items = [...game(d).sessions.values()].flatMap((r) => r.items.filter((i) => i.kind === 'challenge'));
    expect(items.length).toBeGreaterThan(0);
    expect(items.every((i) => i.stars === RULES.challengeStars)).toBe(true);
  });
});

describe('machine medals', () => {
  it('have fixed thresholds', () => {
    expect(medalOf(9).current).toBeNull();
    expect(medalOf(10).current!.name).toBe('Bronze');
    expect(medalOf(30).current!.name).toBe('Silver');
    expect(medalOf(75).current!.name).toBe('Gold');
    expect(medalOf(600).current!.name).toBe('Master');
    expect(medalOf(600).next).toBeUndefined();
  });

  it('pay 1 point per workout, 3 when you beat your last time, and show strength gained', () => {
    const d = emptyData();
    add(d, '2026-01-05', [ex('Leg_Press', 100, 10)]); // first time: a beat, 3 points
    add(d, '2026-01-07', [ex('Leg_Press', 100, 10)]); // same: 1 point
    add(d, '2026-01-09', [ex('Leg_Press', 110, 10)]); // heavier: 3 points
    const best = game(d).bests.get('Leg_Press')!;
    expect(best.points).toBe(7);
    expect(best.gain).toBeCloseTo(0.1);
  });

  it('report a new medal on the workout that earns it', () => {
    const d = emptyData();
    let last: Session | undefined;
    for (let i = 0; i < 4; i++) last = add(d, `2026-01-0${i + 1}`, [ex('Leg_Press', 100 + i * 5, 10)]);
    const r = result(game(d), last!); // 3 points × 4 workouts crosses 10
    expect(r.medalUps).toEqual([{ exerciseId: 'Leg_Press', name: 'Bronze', icon: '🥉' }]);
  });
});

describe('trophies', () => {
  it('rarity follows value, and rarity sets the stars', () => {
    expect(rarityOf(50)).toBe('common');
    expect(rarityOf(300)).toBe('rare');
    expect(rarityOf(1000)).toBe('epic');
    expect(rarityOf(2500)).toBe('legendary');
    expect(rarityOf(10000)).toBe('mythic');
    for (const a of ACHIEVEMENTS) expect(a.stars).toBe(RARITY_STARS[a.rarity]);
  });

  it('has a Habit Formed trophy at 26 weeks', () => {
    expect(ACHIEVEMENTS.find((a) => a.id === 'streak-26')?.title).toBe('Habit Formed');
  });

  it('strength standards and habit awards', () => {
    const d = emptyData();
    d.weights.push({ id: 'w', updatedAt: 1, date: '2026-01-01', kg: 70 });
    d.sessions.push(sess('2026-01-03', [{ exerciseId: 'Barbell_Bench_Press_-_Medium_Grip', sets: [{ kg: 72.5, reps: 1 }] }])); // Saturday
    d.sessions.push(sess('2026-01-04', [{ exerciseId: 'Barbell_Squat', sets: [{ kg: 105, reps: 3 }] }])); // Sunday
    d.sessions.push(sess('2026-01-06', [{ exerciseId: 'Leg_Press', sets: [{ kg: 50, reps: 10 }] }]));
    d.sessions.push(sess('2026-01-30', [{ exerciseId: 'Leg_Press', sets: [{ kg: 50, reps: 10 }] }])); // 24-day gap
    const g = game(d);
    for (const id of ['str-bench-60', 'str-bench-bw', 'str-squat-100', 'str-squat-1.5', 'hab-weekend', 'hab-comeback', 'hol-newyear'])
      expect(g.unlockedIds.has(id), id).toBe(true);
    expect(g.unlockedIds.has('str-bench-100')).toBe(false);
  });

  it('volume milestones still count', () => {
    const d = emptyData();
    d.sessions.push(sess('2026-01-13', [{ exerciseId: 'Leg_Press', sets: [{ kg: 100, reps: 10 }, { kg: 100, reps: 10 }] }]));
    const g = game(d);
    expect(g.unlockedIds.has('volume-1000')).toBe(true);
    expect(g.unlockedIds.has('visits-1')).toBe(true);
    expect(g.sessions.get(d.sessions[0].id)!.volume).toBe(2000);
    expect(g.visits).toBe(1);
  });

  it('is a big collection with no loose ends', () => {
    expect(ACHIEVEMENTS).toHaveLength(124); // 136 with the 12 legend challenges, shelved for now
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(ACHIEVEMENTS.length);
    const grouped = new Set(TROPHY_GROUPS.flatMap((g) => g.categories));
    for (const a of ACHIEVEMENTS) expect(grouped.has(a.category) || a.category === 'Legends', a.id).toBe(true);
    for (const f of new Set(ACHIEVEMENTS.flatMap((a) => (a.family ? [a.family] : [])))) {
      const targets = ACHIEVEMENTS.filter((a) => a.family === f).map((a) => a.target!);
      expect(targets.length, f).toBeGreaterThanOrEqual(3);
      expect([...targets].sort((x, y) => x - y), f).toEqual(targets);
    }
    for (const id of ['hab-monday', 'visits-75', 'sets-100']) expect(ACHIEVEMENTS.some((a) => a.id === id), id).toBe(false);
  });

  it('rewards Perfect Weeks, 3-star workouts, medals and getting stronger', () => {
    const d = emptyData();
    d.profile.weeklyGoal = 1;
    for (let i = 0; i < 12; i++) add(d, new Date(Date.UTC(2026, 0, 5 + i * 7)).toISOString().slice(0, 10), [ex('Leg_Press', 100 + i * 5, ...TEN_SETS)]);
    const g = game(d);
    expect(g.unlockedIds.has('perfect-1') && g.unlockedIds.has('perfect-4')).toBe(true);
    expect(g.unlockedIds.has('perfect-13')).toBe(false);
    expect(g.progress['perfect-13']).toBe(12);
    expect(g.unlockedIds.has('allstar-10')).toBe(true); // every workout here beats the last
    expect(g.unlockedIds.has('medal-10')).toBe(true);
    expect(g.progress['medal-75']).toBe(36); // 12 workouts × 3 points
    expect(g.unlockedIds.has('gain-25')).toBe(true); // 100 → 155 kg
    expect(g.unlockedIds.has('gain-50')).toBe(true);
    expect(g.unlockedIds.has('gain-100')).toBe(false);
  });

  it('does not count strength gained until 5 workouts on a machine', () => {
    const d = emptyData();
    add(d, '2026-01-05', [ex('Leg_Press', 50, 10)]);
    add(d, '2026-01-07', [ex('Leg_Press', 150, 10)]);
    expect(game(d).unlockedIds.has('gain-100')).toBe(false);
  });

  it('sorts the Trophies tab into what to win next and what is won', () => {
    const d = emptyData();
    d.profile.weeklyGoal = 1;
    for (let i = 0; i < 6; i++) add(d, addDays('2026-01-05', i * 7), [ex('Leg_Press', 50 + i * 5, 10, 10)]);
    const g = game(d);
    const shelves = trophyShelves(g);
    expect(shelves.map((s) => s.name)).toEqual(TROPHY_GROUPS.map((t) => t.name));
    // Nothing is lost or counted twice.
    expect(shelves.reduce((n, s) => n + s.done, 0)).toBe(g.unlocked.length);
    expect(shelves.reduce((n, s) => n + s.total, 0)).toBe(ACHIEVEMENTS.length);
    for (const s of shelves) {
      expect(s.won.reduce((n, i) => n + i.won.length, 0)).toBe(s.done);
      expect(new Set([...s.toWin, ...s.won].flatMap((i) => i.tiers)).size).toBe(s.total);
      expect(s.toWin.every((i) => i.next && !g.unlockedIds.has(i.next.id))).toBe(true);
      for (let i = 1; i < s.toWin.length; i++) expect(s.toWin[i - 1].pct).toBeGreaterThanOrEqual(s.toWin[i].pct);
    }
    // A ladder names the tier to win next, and its bar matches its numbers.
    const visits = shelves[0].toWin.find((i) => i.name === 'Gym visits')!;
    expect(visits).toMatchObject({ have: 6, pct: 6 / 10 });
    expect([visits.won.length, visits.next!.title]).toEqual([2, 'Double Digits']);
    const close = closestToWin(shelves);
    expect(close).toHaveLength(3);
    const part = (a: { id: string; target?: number }) => (g.progress[a.id] ?? 0) / a.target!;
    const nearest = ACHIEVEMENTS.filter((a) => a.target && !g.unlockedIds.has(a.id)).sort((a, b) => part(b) - part(a))[0];
    expect(close[0].next!.id).toBe(nearest.id);
  });

  it('awards season trophies', () => {
    const d = emptyData();
    d.profile.weeklyGoal = 1;
    for (let i = 0; i < 9; i++) add(d, new Date(Date.UTC(2026, 3, 6 + i * 7)).toISOString().slice(0, 10), [ex('Leg_Press', 50, 10)]);
    expect(game(d).unlockedIds.has('season-gold')).toBe(false);
    add(d, '2026-06-08', [ex('Leg_Press', 50, 10)]);
    expect(game(d).unlockedIds.has('season-gold')).toBe(true);
    expect(game(d).unlockedIds.has('season-champion')).toBe(false);
  });
});

describe('legends, while shelved', () => {
  it('have no trophies, pay no stars and have no tab', () => {
    expect(FEATURES.legends).toBe(false);
    expect(ACHIEVEMENTS.some((a) => a.category === 'Legends' || a.legend)).toBe(false);
    const d = emptyData();
    const s = add(d, '2026-01-05', [ex('Leg_Press', 200, 10, 10, 10)]); // 2,000 kg sets: The 500, if legends were on
    add(d, '2026-01-07', [ex('Farmers_Walk', 30, 60)]); // Strongman Carry
    const g = game(d);
    expect([...g.unlockedIds].some((id) => id.startsWith('leg-'))).toBe(false);
    expect(result(g, s).items.some((i) => i.label.includes('The 500'))).toBe(false);
  });
});

describe('legends, switched back on', () => {
  const byId = (id: string) => LEGENDS.find((l) => l.id === id)!;
  let has: (d: AppData, id: string) => boolean;
  let ach: typeof ACHIEVEMENTS;
  beforeEach(async () => {
    vi.resetModules();
    vi.doMock('./features', () => ({ FEATURES: { hero: false, legends: true } }));
    const engine = await import('./engine');
    const exercises = await import('./exercises');
    ach = (await import('./trophies')).ACHIEVEMENTS;
    has = (d, id) => engine.computeGame(d, exercises.exerciseMap(d)).unlockedIds.has(id);
  });
  afterEach(() => {
    vi.doUnmock('./features');
    vi.resetModules();
  });

  it('each has three challenges', () => {
    expect(ach).toHaveLength(136);
    for (const l of LEGENDS) expect(ach.filter((a) => a.legend === l.id), l.id).toHaveLength(3);
  });

  it('tell your gym days as a story', () => {
    const arnold = byId('arnold');
    expect(careerClock(1, arnold)).toBe("You've trained as many days as Arnold's first week.");
    expect(careerClock(18, arnold)).toBe("You've trained as many days as Arnold's first 3 weeks.");
    expect(careerClock(156, arnold)).toBe("You've trained as many days as Arnold's first 6 months.");
    expect(careerClock(1000, arnold)).toBe("You've trained as many days as Arnold's first 3.2 years.");
    expect(careerClock(6000, arnold)).toBe("You've trained more days than Arnold's whole estimated career.");
  });

  it('count how many times you have moved their famous lift', () => {
    expect(timesMoved(1600, byId('eddie'))).toBe(3);
    expect(timesMoved(100, byId('eddie'))).toBe(0);
  });

  it('Eddie: moving 500 kg in a set, on a machine, then more', () => {
    const d = emptyData();
    add(d, '2026-01-05', [ex('Leg_Press', 40, 12)]);
    expect(has(d, 'leg-eddie-500')).toBe(false);
    add(d, '2026-01-07', [ex('Leg_Press', 50, 10)]);
    expect(has(d, 'leg-eddie-500')).toBe(true);
    expect(has(d, 'leg-eddie-ten')).toBe(false);
    add(d, '2026-01-09', [ex('Leg_Press', 100, 10, 10, 10, 10, 10)]);
    expect(has(d, 'leg-eddie-ten')).toBe(true);
    expect(has(d, 'leg-eddie-week')).toBe(false);
    add(d, '2026-01-10', [ex('Leg_Press', 200, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10)]);
    expect(has(d, 'leg-eddie-week')).toBe(true);
  });

  it('Thor: a heavy farmer\'s walk, a heavy short set, a big month', () => {
    const d = emptyData();
    add(d, '2026-01-05', [ex('Farmers_Walk', 30, 45)]);
    expect(has(d, 'leg-thor-carry')).toBe(false);
    add(d, '2026-01-07', [ex('Farmers_Walk', 30, 60)]);
    expect(has(d, 'leg-thor-carry')).toBe(true);
    add(d, '2026-01-08', [ex('Leg_Press', 50, 12)]); // 600 kg, but 12 reps
    expect(has(d, 'leg-thor-501')).toBe(false);
    add(d, '2026-01-09', [ex('Leg_Press', 110, 5)]);
    expect(has(d, 'leg-thor-501')).toBe(true);
    expect(has(d, 'leg-thor-mountain')).toBe(false);
    for (const date of ['2026-01-12', '2026-01-14', '2026-01-16', '2026-01-19', '2026-01-21']) add(d, date, [ex('Leg_Press', 200, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10)]);
    expect(has(d, 'leg-thor-mountain')).toBe(true);
  });

  it('Ronnie: light weight for reps, records in a week', () => {
    const d = emptyData();
    add(d, '2026-01-05', [ex('Leg_Press', 100, 11)]);
    expect(has(d, 'leg-ronnie-light')).toBe(false);
    add(d, '2026-01-07', [ex('Leg_Press', 100, 12)]);
    expect(has(d, 'leg-ronnie-light')).toBe(true);
    const ids = ['Leg_Extensions', 'Seated_Leg_Curl', 'Butterfly', 'Face_Pull', 'Machine_Bicep_Curl', 'Wide-Grip_Lat_Pulldown', 'Seated_Cable_Rows', 'Machine_Bench_Press'];
    add(d, '2026-01-09', ids.map((id) => ex(id, 20, 10)));
    add(d, '2026-01-12', ids.slice(0, 7).map((id) => ex(id, 30, 10)));
    expect(has(d, 'leg-ronnie-records')).toBe(false);
    add(d, '2026-01-14', [ex(ids[7], 30, 10)]);
    expect(has(d, 'leg-ronnie-records')).toBe(true);
  });

  it('Arnold: sets in a day, six days in a week, seven Perfect Weeks in a row', () => {
    const d = emptyData();
    d.profile.weeklyGoal = 1;
    const twelve = [10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10];
    add(d, '2026-01-05', [ex('Leg_Press', 50, ...twelve)]);
    expect(has(d, 'leg-arnold-pump')).toBe(false);
    add(d, '2026-01-05', [ex('Butterfly', 30, 10, 10, 10, 10, 10, 10, 10, 10)]); // 20 across two workouts
    expect(has(d, 'leg-arnold-pump')).toBe(true);
    for (const date of ['2026-01-06', '2026-01-07', '2026-01-08', '2026-01-09']) add(d, date, [ex('Leg_Press', 50, 10)]);
    expect(has(d, 'leg-arnold-split')).toBe(false);
    add(d, '2026-01-10', [ex('Leg_Press', 50, 10)]);
    expect(has(d, 'leg-arnold-split')).toBe(true);
    for (let i = 1; i < 6; i++) add(d, new Date(Date.UTC(2026, 0, 5 + i * 7)).toISOString().slice(0, 10), [ex('Leg_Press', 50, 10)]);
    expect(has(d, 'leg-arnold-seven')).toBe(false);
    add(d, '2026-02-16', [ex('Leg_Press', 50, 10)]);
    expect(has(d, 'leg-arnold-seven')).toBe(true);
  });

  it('challenges need real workouts', () => {
    const d = emptyData();
    add(d, '2026-01-05', [ex('Leg_Press', 100, 12)], { estimated: true });
    expect(has(d, 'leg-eddie-500')).toBe(false);
    expect(has(d, 'leg-ronnie-light')).toBe(false);
  });
});

describe('imported history', () => {
  const importYears = (d: ReturnType<typeof emptyData>, years: number) => {
    d.profile.weeklyGoal = 3;
    let date = '2015-01-05'; // a Monday
    for (let week = 0; week < years * 52; week++, date = addDays(date, 7)) {
      for (const day of [0, 2, 4]) {
        add(d, addDays(date, day), [ex('Leg_Press', 100, ...TEN_SETS)]);
        d.sessions[d.sessions.length - 1].estimated = true;
      }
    }
    return date;
  };

  it('is a head start, not a shortcut: stars stop at the cap', () => {
    const d = emptyData();
    importYears(d, 10);
    const g = game(d);
    expect(g.totalStars).toBe(RULES.importedStarCap);
    expect(g.level.rank.title).toBe('Seasoned Lifter');
    expect(g.unlockedIds.has('visits-1000')).toBe(true); // still counts for trophies
    expect(g.streak.best).toBeGreaterThan(500); // and for the streak
    for (const r of g.sessions.values()) expect(r.items.reduce((n, i) => n + i.stars, 0)).toBe(r.stars);
  });

  it('leaves real workouts paying in full after the cap', () => {
    const d = emptyData();
    const after = importYears(d, 3);
    const before = game(d).totalStars;
    const real = add(d, after, [ex('Leg_Press', 110, ...TEN_SETS)]);
    const g = game(d);
    expect(result(g, real).dayStars).toBe(3);
    expect(g.totalStars).toBeGreaterThan(before + 2);
  });
});

describe('big moments', () => {
  it('gives Epic trophies and above and a new rank the full screen, biggest last', () => {
    const d = emptyData();
    const before = game(d);
    add(d, '2026-01-05', [ex('Leg_Press', 200000, 300)]); // 60,000 tonnes in one go
    const moments = bigMoments(before, game(d));
    const kinds = moments.map((m) => m.kind);
    expect(kinds).toContain('Epic trophy');
    expect(kinds).toContain('Legendary trophy');
    expect(kinds[kinds.length - 1]).toBe('New rank');
    expect(kinds.indexOf('Legendary trophy')).toBeGreaterThan(kinds.lastIndexOf('Epic trophy'));
    expect(kinds.indexOf('Mythic trophy')).toBeGreaterThan(kinds.lastIndexOf('Legendary trophy'));
    expect(moments.find((m) => m.id === 'volume-7300000')).toMatchObject({ rarity: 'legendary', stars: RARITY_STARS.legendary });
    expect(moments.find((m) => m.id === 'volume-53000000')).toMatchObject({ rarity: 'mythic', stars: RARITY_STARS.mythic });
  });

  it('stays quiet for common and rare unlocks, and when nothing new happened', () => {
    const d = emptyData();
    add(d, '2026-01-05', [ex('Leg_Press', 50, 10)]);
    const before = game(d);
    add(d, '2026-01-07', [ex('Leg_Press', 50, 10)]);
    const after = game(d);
    expect(after.unlocked.filter((a) => !before.unlockedIds.has(a.id)).every((a) => a.rarity === 'common' || a.rarity === 'rare')).toBe(true);
    expect(bigMoments(before, after).filter((m) => m.rarity)).toEqual([]);
    expect(bigMoments(after, after)).toEqual([]);
  });

  it('never celebrates a rank you only dropped into', () => {
    const d = emptyData();
    add(d, '2026-01-05', [ex('Leg_Press', 20000, 50)]);
    expect(bigMoments(game(d), game(emptyData())).some((m) => m.kind === 'New rank')).toBe(false);
  });
});

describe('your story', () => {
  it('collects the first workout, ranks and rare trophies, newest first', () => {
    const d = emptyData();
    d.profile.weeklyGoal = 1;
    for (let i = 0; i < 16; i++) add(d, new Date(Date.UTC(2026, 0, 5 + i * 7)).toISOString().slice(0, 10), [ex('Leg_Press', 100 + i * 5, ...TEN_SETS)]);
    const events = careerStory(game(d));
    expect(events[events.length - 1]).toMatchObject({ id: 'first', title: 'Your first workout' });
    expect(events.some((e) => e.kind.startsWith('New rank'))).toBe(true); // a big first day can skip early ranks
    expect(events.some((e) => e.rarity === 'rare')).toBe(true);
    expect(events.some((e) => e.rarity === 'common')).toBe(false);
    for (let i = 1; i < events.length; i++) expect(events[i - 1].date >= events[i].date).toBe(true);
    expect(careerStory(game(emptyData()))).toEqual([]);
  });

  it('shows records as old → new', () => {
    expect(fmtPr({ exerciseId: 'x', kind: 'weight', value: 125, prev: 120 })).toBe('120 → 125 kg');
    expect(fmtPr({ exerciseId: 'x', kind: 'hold', value: 70, prev: 60 })).toBe('60 → 70 s');
    expect(fmtPr({ exerciseId: 'x', kind: 'assist', value: 30, prev: 40 })).toBe('40 → 30 kg assist');
    expect(fmtPr({ exerciseId: 'x', kind: 'e1rm', value: 133.3333, prev: 130 })).toBe('Best set yet');
  });
});

describe('calibration report', () => {
  const log = (weeks: number) => {
    const d = emptyData();
    for (let i = 0; i < weeks; i++) d.sessions.push(sess(new Date(Date.UTC(2025, 0, 6 + i * 7)).toISOString().slice(0, 10), [ex('Leg_Press', 50 + i, ...TEN_SETS)]));
    return d;
  };

  it('holds its verdict on the third star until there is enough history', async () => {
    const { calibrationReport } = await import('../dev/calibrate');
    expect(calibrationReport(log(10))).toContain('WAIT 3-star');
    expect(calibrationReport(log(40))).toMatch(/(OK {2}|LOOK) 3-star/);
    expect(calibrationReport(emptyData())).toBe('No workouts in this file.');
  });

  it('leaves imported workouts out of the rates', async () => {
    const { calibrationReport } = await import('../dev/calibrate');
    const d = log(4);
    d.sessions[0].estimated = true;
    expect(calibrationReport(d)).toContain('(1 imported from memory');
  });
});

describe('the shared game', () => {
  it('is computed once per data object', () => {
    const d = emptyData();
    d.sessions.push(sess('2026-01-05', [ex('Leg_Press', 100, 10)]));
    expect(gameFor(d)).toBe(gameFor(d));
    expect(gameFor({ ...d })).not.toBe(gameFor(d));
  });

  it('suggests the closest long-term goal', () => {
    const d = emptyData();
    d.sessions.push(sess('2026-01-05', [ex('Leg_Press', 100, 10)]));
    const goals = upNext(game(d));
    expect(goals.length).toBeGreaterThan(0);
    for (let i = 1; i < goals.length; i++) expect(goals[i - 1].pct).toBeGreaterThanOrEqual(goals[i].pct);
    expect(goals.every((x) => x.pct >= 0 && x.pct <= 1)).toBe(true);
  });
});

describe('merge', () => {
  it('keeps edits from both devices and propagates deletions', () => {
    const base = emptyData();
    const a: AppData = { ...base, sessions: [sess('2026-01-01', []), { ...sess('2026-01-02', []), id: 'shared', updatedAt: 5 }] };
    const b: AppData = { ...base, sessions: [sess('2026-01-03', []), { ...sess('2026-01-02', []), id: 'shared', updatedAt: 9, deleted: true }] };
    const m = mergeData(a, b);
    expect(m.sessions).toHaveLength(3); // 2 unique + the shared one
    expect(m.sessions.find((s) => s.id === 'shared')!.deleted).toBe(true);
  });

  it('keeps the goal history on the profile', () => {
    const a = emptyData();
    const b = emptyData();
    b.profile = { ...withWeeklyGoal(b.profile, 5, '2026-03-11', true), updatedAt: 9 };
    expect(mergeData(a, b).profile.goalHistory).toHaveLength(2);
  });
});

describe('util', () => {
  it('weekKey returns Monday', () => {
    expect(weekKey('2026-10-12')).toBe('2026-10-12'); // Monday
    expect(weekKey('2026-10-18')).toBe('2026-10-12'); // Sunday
  });
  it('parses durations', () => {
    expect(parseDuration('62')).toBe(62);
    expect(parseDuration('1:02:00')).toBe(62);
    expect(parseDuration('3720')).toBe(62);
    expect(parseDuration('1h 2m')).toBe(62);
    expect(parseDuration('62 min')).toBe(62);
  });
  it('parses shortcut and free text', () => {
    expect(parseWatchText('dur=1:02:00 kcal=410.6 kcal hr=128 count/min start=18:05')).toEqual({ dur: 62, kcal: 411, hr: 128, start: '18:05' });
    expect(parseWatchText('Traditional Strength Training 58 min 380 kcal avg 121 bpm')).toEqual({ dur: 58, kcal: 380, hr: 121 });
  });
});

describe('backfill line parsing', () => {
  const T = '2026-10-12';
  it('understands common date formats', () => {
    expect(parseWorkoutLine('2026-09-02 62 410 128', T)).toEqual({ date: '2026-09-02', dur: 62, kcal: 410, hr: 128 });
    expect(parseWorkoutLine('2/9 62 410 128', T)).toEqual({ date: '2026-09-02', dur: 62, kcal: 410, hr: 128 });
    expect(parseWorkoutLine('02/09/2026 1:02:15 410 128', T)).toEqual({ date: '2026-09-02', dur: 62, kcal: 410, hr: 128 });
    expect(parseWorkoutLine('Sep 4 · 58 min · 380 kcal · 121 bpm', T)).toEqual({ date: '2026-09-04', dur: 58, kcal: 380, hr: 121 });
    expect(parseWorkoutLine('5 sept 70 min 455 kcal', T)).toEqual({ date: '2026-09-05', dur: 70, kcal: 455 });
    expect(parseWorkoutLine('Tuesday, September 9th, 2026', T)).toEqual({ date: '2026-09-09' });
  });
  it('picks last year for dates that would be in the future', () => {
    expect(parseWorkoutLine('20/12 60', T)?.date).toBe('2025-12-20');
  });
  it('returns null without a date', () => {
    expect(parseWorkoutLine('62 min 410 kcal', T)).toBeNull();
  });
});

describe('crypto', () => {
  it('round-trips and rejects the wrong key', async () => {
    const salt = btoa('0123456789abcdef');
    const k1 = await deriveKey('correct horse', salt, 1000);
    const k2 = await deriveKey('wrong horse', salt, 1000);
    const s = await seal(k1, { token: 'github_pat_x' });
    expect(await unseal(k1, s)).toEqual({ token: 'github_pat_x' });
    await expect(unseal(k2, s)).rejects.toThrow();
  });
});

describe('backfill', () => {
  it('spreads weights from start to end over each plan and tags sessions as estimated', async () => {
    const { buildSessions } = await import('./backfill');
    const draft = {
      plans: [
        { id: 'A', name: 'A', items: [{ exerciseId: 'Leg_Press', sets: '3', reps: '10', startKg: '80', endKg: '100' }] },
        { id: 'B', name: 'B', items: [{ exerciseId: 'Butterfly', sets: '3', reps: '12', startKg: '30', endKg: '' }] },
      ],
      rows: [
        { id: '1', date: '2026-09-01', planId: 'A', dur: '60', kcal: '400', hr: '125' },
        { id: '2', date: '2026-09-03', planId: 'B', dur: '1:05:00', kcal: '', hr: '' },
        { id: '3', date: '2026-09-05', planId: 'A', dur: '', kcal: '', hr: '' },
        { id: '4', date: '2026-09-08', planId: 'A', dur: '', kcal: '', hr: '' },
      ],
    };
    const ss = buildSessions(draft);
    expect(ss.map((s) => s.date)).toEqual(['2026-09-01', '2026-09-03', '2026-09-05', '2026-09-08']);
    const lp = ss.filter((s) => s.exercises[0].exerciseId === 'Leg_Press').map((s) => s.exercises[0].sets[0].kg);
    expect(lp).toEqual([80, 90, 100]);
    expect(ss[1].exercises[0].sets).toHaveLength(3);
    expect(ss[1].exercises[0].sets[0]).toEqual({ kg: 30, reps: 12 });
    expect(ss[1].watch?.durationMin).toBe(65);
    expect(ss.every((s) => s.estimated)).toBe(true);
    // PRs show up as the weight climbs
    const d = emptyData();
    d.sessions = ss;
    const g = game(d);
    expect(g.prCount).toBe(2);
    expect(g.visits).toBe(4);
  });
});

describe('backfill weight steps', () => {
  it('snaps in-between weights to 5 / 2.5 kg machine steps', async () => {
    const { buildSessions } = await import('./backfill');
    const rows = Array.from({ length: 6 }, (_, i) => ({ id: String(i), date: `2026-09-0${i + 1}`, planId: 'A', dur: '', kcal: '', hr: '' }));
    const kgs = (startKg: string, endKg: string) =>
      buildSessions({ plans: [{ id: 'A', name: 'A', items: [{ exerciseId: 'Leg_Press', sets: '1', reps: '10', startKg, endKg }] }], rows }).map((s) => s.exercises[0].sets[0].kg);
    expect(kgs('80', '110')).toEqual([80, 85, 90, 100, 105, 110]);
    expect(kgs('20', '27.5')).toEqual([20, 22.5, 22.5, 25, 25, 27.5]);
  });
});

describe('dumbbells', () => {
  it('two-dumbbell exercises count both dumbbells toward volume, PRs use the per-dumbbell weight', () => {
    const d = emptyData();
    d.sessions.push(sess('2026-10-01', [{ exerciseId: 'Dumbbell_Bicep_Curl', sets: [{ kg: 10, reps: 10 }] }]));
    d.sessions.push(sess('2026-10-03', [{ exerciseId: 'Dumbbell_Bicep_Curl', sets: [{ kg: 12, reps: 10 }] }]));
    d.sessions.push(sess('2026-10-05', [{ exerciseId: 'Standing_Dumbbell_Triceps_Extension', sets: [{ kg: 15, reps: 10 }] }]));
    const g = game(d);
    expect(g.sessions.get(d.sessions[0].id)!.volume).toBe(200);
    expect(g.sessions.get(d.sessions[1].id)!.prs[0]).toMatchObject({ kind: 'weight', value: 12, prev: 10 });
    expect(g.sessions.get(d.sessions[2].id)!.volume).toBe(150); // one dumbbell held with both hands
  });
});

describe('one dumbbell in both hands', () => {
  const FR = 'Front_Dumbbell_Raise';
  const one = (kg: number, ...reps: number[]) => ({ exerciseId: FR, sets: reps.map((r) => ({ kg, reps: r, one: true })) });
  const pr = (r: { prs: { kind: string; value: number; prev: number }[] }) => r.prs.map((p) => [p.kind, p.value, p.prev]);

  it('is offered on the front raise, still logged per dumbbell otherwise', () => {
    expect(exerciseMap(emptyData()).get(FR)).toMatchObject({ loadFactor: 2, oneDumbbell: true });
    expect(BUILTIN.filter((e) => e.oneDumbbell && e.loadFactor !== 2)).toEqual([]); // the choice only means something there
  });

  it('counts the dumbbell once, where one in each hand counts twice', () => {
    const d = emptyData();
    const pair = add(d, '2026-01-05', [ex(FR, 5, 10, 10)]);
    const single = add(d, '2026-01-07', [one(10, 10, 10)]);
    const g = game(d);
    expect(result(g, pair).volume).toBe(200); // 5 kg in each hand × 20
    expect(result(g, single).volume).toBe(200); // one of 10 kg × 20
  });

  it('switching hands is neither a record nor a step back', () => {
    const d = emptyData();
    add(d, '2026-01-05', [ex(FR, 5, 10, 10)]);
    const single = add(d, '2026-01-07', [one(10, 10, 10)]);
    const back = add(d, '2026-01-09', [ex(FR, 5, 10, 10)]);
    const g = game(d);
    for (const s of [single, back]) {
      expect(result(g, s).beats[0]).toMatchObject({ beat: false, kg: 0, reps: 0 });
      expect(result(g, s).prs).toEqual([]);
    }
  });

  it('says what improved in the terms of how you held it', () => {
    const d = emptyData();
    add(d, '2026-01-05', [ex(FR, 5, 10, 10)]);
    const single = add(d, '2026-01-07', [one(12, 10, 10)]);
    const heavier = add(d, '2026-01-09', [one(14, 10, 10)]);
    const pair = add(d, '2026-01-12', [ex(FR, 8, 10, 10)]);
    const g = game(d);
    expect([single, heavier, pair].map((s) => result(g, s).beats[0].kg)).toEqual([2, 2, 1]); // 10 → 12 → 14, then 7 → 8 in each hand
    expect(pr(result(g, single))).toEqual([['weight', 12, 10]]);
    expect(pr(result(g, heavier))).toEqual([['weight', 14, 12]]);
    expect(pr(result(g, pair))).toEqual([['weight', 8, 7]]);
  });

  it('keeps bests per dumbbell, and shows them the way you last held it', () => {
    const d = emptyData();
    add(d, '2026-01-05', [ex(FR, 5, 10)]);
    add(d, '2026-01-07', [one(12, 10)]);
    const b = game(d).bests.get(FR)!;
    expect([b.maxKg, b.one, asLastHeld(b, b.maxKg)]).toEqual([6, true, 12]);
    add(d, '2026-01-09', [ex(FR, 5, 10)]);
    const after = game(d);
    expect(asLastHeld(after.bests.get(FR), after.bests.get(FR)!.maxKg)).toBe(6);
    expect(after.history.get(FR)!.map((h) => fmtSetList(undefined, h.sets))).toEqual(['5×10', '12×10 (one dumbbell)', '5×10']); // as logged
  });

  it('converts there and back, and leaves other sets alone', () => {
    const s = { kg: 7.5, reps: 10, warmup: true };
    expect(heldAs(s, false)).toBe(s);
    expect(heldAs(s, true)).toEqual({ kg: 15, reps: 10, warmup: true, one: true });
    expect(heldAs(heldAs(s, true), false)).toEqual(s);
  });
});

describe('exercise search', () => {
  it('ranks name matches first', async () => {
    const { searchExercises } = await import('./exercises');
    const r = searchExercises(BUILTIN, 'bench press').map((e) => e.name);
    expect(r.indexOf('Barbell Bench Press')).toBeLessThan(r.indexOf('Chest Press Machine'));
    expect(r[0]).toMatch(/Bench Press/);
  });

  it('has a picture of every exercise', () => {
    expect(BUILTIN.filter((e) => !e.images.length).map((e) => e.id)).toEqual([]);
    expect(BUILTIN.filter((e) => e.images.some((src) => !/^ex\/[^/]+\/\d\.(jpg|svg)$/.test(src))).map((e) => e.id)).toEqual([]);
  });

  it('has the glute med kickback: a cable exercise for the side of the hip, apart from the straight kickback', () => {
    const exMap = exerciseMap(emptyData());
    const k = exMap.get('Glute_Med_Kickback')!;
    expect(k).toMatchObject({ name: 'Glute Med Kickback', group: 'Glutes', equipment: 'Cable', images: ['ex/Glute_Med_Kickback/0.svg', 'ex/Glute_Med_Kickback/1.svg'] });
    expect(k.pattern).toBeUndefined(); // isolation work
    expect(stationFor(k)).toBe('cable');
    expect(volumeOf([{ exerciseId: k.id, sets: 3 }], exMap).sets).toMatchObject({ Abductors: 3, Glutes: 3, Hamstrings: 1.5 });
    const top = (q: string) => searchExercises(allExercises(emptyData()), q)[0].id;
    for (const q of ['glute med kickback', 'glute medius', 'diagonal kickback', 'patada de gluteo medio']) expect(top(q), q).toBe(k.id);
    for (const q of ['cable kickback', 'glute kickback']) expect(top(q), q).toBe('One-Legged_Cable_Kickback');
  });

  it('has the kettlebell march: one kettlebell and seconds, as core work on the kettlebell rack', () => {
    const exMap = exerciseMap(emptyData());
    const m = exMap.get('Kettlebell_March')!;
    expect(m).toMatchObject({ hold: true, pattern: 'core', group: 'Core', equipment: 'Kettlebell', primaryMuscles: ['Abdominals'], images: ['ex/Kettlebell_March/0.svg', 'ex/Kettlebell_March/1.svg'] });
    expect(m.loadFactor).toBeUndefined(); // one kettlebell, logged as itself
    expect(fmtSet(m, { kg: 16, reps: 40 })).toBe('16 kg · 40 s');
    expect(stationFor(m)).toBe('kettlebells');
    expect(volumeOf([{ exerciseId: 'Kettlebell_March', sets: 3 }], exMap).sets).toMatchObject({ Abdominals: 3, Abductors: 1.5 });
    for (const q of ['kettlebell march', 'kb march', 'suitcase march', 'marcha con pesa rusa', 'marcha en el lugar']) {
      expect(searchExercises(allExercises(emptyData()), q)[0].id).toBe('Kettlebell_March');
    }
  });
});

describe('holidays', () => {
  it('knows Argentine holidays, incl. Easter-based and moved ones', async () => {
    const { holidayOn } = await import('./holidays');
    expect(holidayOn('2026-07-09')).toBe('Día de la Independencia');
    expect(holidayOn('2026-04-03')).toBe('Viernes Santo'); // Easter 2026 = Apr 5
    expect(holidayOn('2026-02-16')).toBe('Carnaval');
    expect(holidayOn('2026-10-12')).toBe('Día de la Diversidad Cultural');
    expect(holidayOn('2026-11-20')).toBe('Día de la Soberanía Nacional'); // Friday…
    expect(holidayOn('2026-11-23')).toContain('trasladado'); // …moved to Monday
    expect(holidayOn('2026-10-13')).toBeUndefined();
  });

  it('applies one-time holidays only on their exact dates', async () => {
    const { holidayOn } = await import('./holidays');
    expect(holidayOn('2026-11-09')).toBe('Visita del Papa');
    expect(holidayOn('2026-11-10')).toBe('Visita del Papa');
    expect(holidayOn('2026-11-11')).toBeUndefined();
    expect(holidayOn('2026-12-07')).toBe('Feriado puente');
    expect(holidayOn('2025-12-07')).toBeUndefined();
    expect(holidayOn('2025-11-09')).toBeUndefined();
    expect(holidayOn('2027-11-10')).toBeUndefined();
  });
});

describe('hero physique, while shelved', () => {
  it('leaves no Hero trophies or exercises to pick, but old workouts still display', () => {
    expect(ACHIEVEMENTS.some((a) => a.category === 'Hero')).toBe(false);
    const d = emptyData();
    expect(allExercises(d).some((e) => e.benchmark)).toBe(false);
    expect(exerciseMap(d).get('Hero_Ladder')?.benchmark).toBe('ladder');
    d.sessions.push(sess('2026-02-02', [{ exerciseId: 'Hero_Cindy', sets: [{ kg: 0, reps: 12 }] }]));
    const g = game(d);
    expect(g.sessions.get(d.sessions[0].id)!.sets).toBe(1);
    expect(g.unlockedIds.has('hero-cindy-10')).toBe(false);
  });

  it('keeps plain strength milestones, as Strength trophies', () => {
    expect(ACHIEVEMENTS.find((a) => a.id === 'hero-push-50')?.category).toBe('Strength');
    expect(ACHIEVEMENTS.find((a) => a.id === 'hero-dip-20')?.category).toBe('Strength');
    const d = emptyData();
    d.weights.push({ id: 'w', updatedAt: 1, date: '2026-01-01', kg: 68 });
    d.sessions.push(sess('2026-02-02', [{ exerciseId: 'Pullups', sets: [{ kg: 0, reps: 3 }] }]));
    const g = game(d);
    expect(g.maxPullups).toBe(3);
    expect(g.unlockedIds.has('str-pullup')).toBe(true);
  });

  it('never picks a Hero challenge', () => {
    const d = emptyData();
    for (let i = 0; i < 60; i++) {
      const date = new Date(Date.UTC(2025, 0, 6 + i * 7)).toISOString().slice(0, 10);
      d.sessions.push(sess(date, [{ exerciseId: 'Leg_Press', sets: [{ kg: 50, reps: 10 }] }]));
    }
    const items = [...game(d).sessions.values()].flatMap((r) => r.items);
    expect(items.some((i) => i.label.includes('Hero benchmark'))).toBe(false);
  });
});

describe('hero physique, switched back on', () => {
  afterEach(() => {
    vi.doUnmock('./features');
    vi.resetModules();
  });

  const withHero = async () => {
    vi.resetModules();
    vi.doMock('./features', () => ({ FEATURES: { hero: true } }));
    const engine = await import('./engine');
    const exercises = await import('./exercises');
    const trophies = await import('./trophies');
    return { game: (d: AppData) => engine.computeGame(d, exercises.exerciseMap(d)), exercises, trophies };
  };

  it('restores its trophies and exercises', async () => {
    const { exercises, trophies } = await withHero();
    expect(trophies.ACHIEVEMENTS.some((a) => a.category === 'Hero')).toBe(true);
    expect(exercises.allExercises(emptyData()).some((e) => e.benchmark)).toBe(true);
  });

  it('engine tracks bodyweight reps, benchmark PRs and hero stages', async () => {
    const { game: heroGame } = await withHero();
    const d = emptyData();
    d.weights.push({ id: 'w', updatedAt: 1, date: '2026-01-01', kg: 68 });
    d.sessions.push(sess('2026-02-02', [{ exerciseId: 'Pullups', sets: [{ kg: 0, reps: 3 }] }, { exerciseId: 'Hero_Cindy', sets: [{ kg: 0, reps: 9 }] }]));
    d.sessions.push(sess('2026-02-04', [{ exerciseId: 'Pullups', sets: [{ kg: 0, reps: 5 }] }, { exerciseId: 'Hero_Cindy', sets: [{ kg: 0, reps: 11 }] }, { exerciseId: 'Hero_Ladder', sets: [{ kg: 52, reps: 19 }] }]));
    const g = heroGame(d);
    const r2 = g.sessions.get(d.sessions[1].id)!;
    expect(r2.prs.map((p) => p.kind).sort()).toEqual(['reps', 'rounds']);
    expect(g.maxPullups).toBe(5);
    expect(g.unlockedIds.has('str-pullup')).toBe(true);
    expect(g.unlockedIds.has('hero-cindy-10')).toBe(true);
    expect(g.unlockedIds.has('hero-ladder')).toBe(true);
    expect(g.unlockedIds.has('hero-ladder-45')).toBe(false);
    const bm = g.hero.pillars.find((p) => p.id === 'benchmarks')!;
    expect(bm.score).toBeGreaterThan(0.6);
    // pull-up volume uses bodyweight
    expect(r2.volume).toBeGreaterThan(5 * 68);
  });
});

describe('hero scoring', () => {
  it('capacity estimates: assisted pull-ups approach the first rep, estimates cap at 80%', async () => {
    const { capacityFrom, repScore, ESTIMATE_CAP } = await import('./hero');
    // 70 kg, 40 kg assist x 8 reps → e1RM 30*(1+8/30)=38 → 54% of a first rep
    const c1 = capacityFrom(30 * (1 + 8 / 30), 70);
    expect(c1.est).toBe(0);
    expect(c1.frac).toBeCloseTo(38 / 70);
    // huge estimated capacity still capped
    const s = repScore({ strict: 0, est: 40, frac: 1 }, 15);
    expect(s.score).toBe(ESTIMATE_CAP);
    expect(s.estimated).toBe(true);
    // real strict reps win
    expect(repScore({ strict: 15, est: 40, frac: 1 }, 15).score).toBe(1);
  });

  it('ladder work adds up to 1,500 reps', async () => {
    const { ladderWork } = await import('./hero');
    expect(ladderWork(19).reps).toBe(1500);
    expect(ladderWork(10).reps).toBe(825); // 15 × (1+…+10)
  });

  it('stronger pillar uses the median gain on most-trained lifts', () => {
    const d = emptyData();
    ['2026-03-02', '2026-03-04', '2026-03-06', '2026-03-09'].forEach((date, i) =>
      d.sessions.push(sess(date, [
        { exerciseId: 'Leg_Press', sets: [{ kg: 100 + i * 10, reps: 10 }] },
        { exerciseId: 'Machine_Bench_Press', sets: [{ kg: 40 + i * 5, reps: 10 }] },
      ])));
    const p = game(d).hero.pillars.find((x) => x.id === 'stronger')!;
    // leg press +30%, chest press +37.5% → median ≈ 33.75% → score ≈ 0.675
    expect(p.score).toBeCloseTo(0.675, 2);
  });
});

describe('routines', () => {
  const routine = (id: string, name: string, exerciseIds: string[], extra: Partial<Routine> = {}): Routine => ({ id, updatedAt: 1, name, exerciseIds, ...extra });

  it('older routines without targets default to 3 sets', () => {
    const r = routine('a', 'Day A', ['Leg_Press', 'Leg_Extensions']);
    expect(routineItems(r)).toEqual([{ exerciseId: 'Leg_Press', sets: 3, reps: '' }, { exerciseId: 'Leg_Extensions', sets: 3, reps: '' }]);
    expect(fmtTarget(routineItems(r)[0])).toBe('3 sets');
  });

  it('formats and splits rep targets', () => {
    expect(fmtTarget({ sets: 3, reps: '10' })).toBe('3 × 10');
    expect(repsForSet('12/10/8', 0)).toBe('12');
    expect(repsForSet('12/10/8', 2)).toBe('8');
    expect(repsForSet('12/10/8', 3)).toBe('8'); // extra sets repeat the last target
    expect(repsForSet('8-12', 1)).toBe('8-12');
    expect(firstReps('8-12')).toBe(8);
    expect(firstReps('max')).toBeNull();
    expect(fmtRest(90)).toBe('90 s');
    expect(fmtRest(150)).toBe('2.5 min');
  });

  it('suggests more weight only when every planned set hit the top of its target', () => {
    const set = (...reps: number[]) => reps.map((r) => ({ kg: 40, reps: r }));
    expect(hitTarget({ exerciseId: 'x', sets: 3, reps: '10' }, set(10, 10, 10))).toBe(true);
    expect(hitTarget({ exerciseId: 'x', sets: 3, reps: '10' }, set(10, 10, 9))).toBe(false);
    expect(hitTarget({ exerciseId: 'x', sets: 3, reps: '10' }, set(12, 12))).toBe(false); // missed a set
    expect(hitTarget({ exerciseId: 'x', sets: 3, reps: '8-12' }, set(12, 11, 10))).toBe(false);
    expect(hitTarget({ exerciseId: 'x', sets: 3, reps: '12/10/8' }, set(12, 10, 8))).toBe(true);
    expect(hitTarget({ exerciseId: 'x', sets: 3, reps: '' }, set(20, 20, 20))).toBe(false);
    expect(hitTarget({ exerciseId: 'x', sets: 3, reps: '10' }, null)).toBe(false);
  });

  it('tracks last done and picks the routine you are due for', () => {
    const a = routine('a', 'Day A', ['Leg_Press', 'Leg_Extensions', 'Seated_Leg_Curl']);
    const b = routine('b', 'Day B', ['Butterfly', 'Machine_Bench_Press']);
    const d = emptyData();
    d.routines = [b, a];
    d.sessions = [
      sess('2026-10-01', [{ exerciseId: 'Leg_Press', sets: [{ kg: 80, reps: 10 }] }, { exerciseId: 'Seated_Leg_Curl', sets: [{ kg: 30, reps: 10 }] }]),
      sess('2026-10-03', [{ exerciseId: 'Butterfly', sets: [{ kg: 30, reps: 10 }] }]),
      sess('2026-10-05', [{ exerciseId: 'Leg_Extensions', sets: [{ kg: 30, reps: 10 }] }]), // 1/3 of Day A: doesn't count
    ];
    const rs = activeRoutines(d);
    expect(rs.map((r) => r.name)).toEqual(['Day A', 'Day B']);
    const done = lastDone(d, rs);
    expect(done.get('a')).toBe('2026-10-01');
    expect(done.get('b')).toBe('2026-10-03');
    expect(upNextRoutine(rs, done)?.id).toBe('a');
    expect(upNextRoutine([a], done)).toBeNull(); // nothing to rotate
  });

  it('numbers routines as days: by the order you set, then by name', () => {
    const d = emptyData();
    d.routines = [routine('p', 'Push', []), routine('l', 'Legs', []), routine('u', 'Pull', []), { ...routine('x', 'Old', []), deleted: true }];
    const names = () => activeRoutines(d).map((r) => r.name);
    expect(names()).toEqual(['Legs', 'Pull', 'Push']); // no order set yet: by name, as before
    expect(dayNumber(activeRoutines(d), activeRoutines(d)[1])).toBe(2);
    d.routines = withDays(d.routines, ['p', 'u', 'l'], 5);
    expect(names()).toEqual(['Push', 'Pull', 'Legs']);
    expect(d.routines.find((r) => r.id === 'x')).toMatchObject({ updatedAt: 1 }); // deleted ones aren't touched
    expect(d.routines.find((r) => r.id === 'x')!.order).toBeUndefined();
    // A new routine, with no day yet, goes last.
    d.routines.push(routine('a', 'Arms', []));
    expect(names()).toEqual(['Push', 'Pull', 'Legs', 'Arms']);
    // Moving one only re-saves the routines whose day changed.
    const moved = withDays(d.routines, ['p', 'l', 'u', 'a'], 9);
    expect(moved.filter((r) => r.updatedAt === 9).map((r) => r.id).sort()).toEqual(['a', 'l', 'u']);
    expect(moved.find((r) => r.id === 'p')).toBe(d.routines.find((r) => r.id === 'p')); // unchanged, same object
    // One routine needs no number.
    expect(dayNumber([d.routines[0]], d.routines[0])).toBeNull();
  });

  it('suggests the earliest day first when routines tie', () => {
    const d = emptyData();
    d.routines = withDays([routine('a', 'A', ['Leg_Press']), routine('b', 'B', ['Butterfly']), routine('c', 'C', ['Face_Pull'])], ['c', 'b', 'a'], 2);
    d.sessions = [sess('2026-10-01', [{ exerciseId: 'Face_Pull', sets: [{ kg: 20, reps: 10 }] }])]; // day 1 done; days 2 and 3 never
    const rs = activeRoutines(d);
    expect(upNextRoutine(rs, lastDone(d, rs))?.id).toBe('b'); // day 2, not day 3
  });
});

describe('reordering exercises', () => {
  const started = (x: string) => x.endsWith('*');

  it('moves an item to a new position', () => {
    expect(moveTo(['a', 'b', 'c', 'd'], 3, 1)).toEqual(['a', 'd', 'b', 'c']);
    expect(moveTo(['a', 'b', 'c', 'd'], 0, 2)).toEqual(['b', 'c', 'a', 'd']);
  });

  it('"do next" lands right after the last exercise you started', () => {
    const l = ['a*', 'b*', 'c', 'd', 'e'];
    expect(nextPosition(l, 3, started)).toBe(2);
    expect(moveTo(l, 3, nextPosition(l, 3, started))).toEqual(['a*', 'b*', 'd', 'c', 'e']);
    expect(nextPosition(l, 2, started)).toBe(2); // already next: nothing to do
    expect(nextPosition(['a', 'b', 'c'], 2, started)).toBe(0); // nothing started: goes first
    expect(nextPosition(['a', 'b*', 'c*'], 0, started)).toBe(2); // stays after what's been done
  });

  it('applies today\'s order, with anything new at the end', () => {
    const items = ['a', 'b', 'c'].map((exerciseId) => ({ exerciseId, sets: 3, reps: '' }));
    expect(inOrder(items, null).map((i) => i.exerciseId)).toEqual(['a', 'b', 'c']);
    expect(inOrder(items, ['c', 'a', 'b']).map((i) => i.exerciseId)).toEqual(['c', 'a', 'b']);
    expect(inOrder(items, ['c', 'gone']).map((i) => i.exerciseId)).toEqual(['c', 'a', 'b']);
  });

  it('order does not change a workout\'s stars', () => {
    const run = (ids: string[]) => {
      const d = emptyData();
      add(d, '2026-01-05', ids.map((id) => ex(id, 50, 10, 10)));
      const s = add(d, '2026-01-07', ids.map((id) => ex(id, id === 'Butterfly' ? 50 : 55, 10, 10)));
      return result(game(d), s).dayStars;
    };
    expect(run(['Leg_Press', 'Butterfly', 'Face_Pull'])).toBe(run(['Face_Pull', 'Leg_Press', 'Butterfly']));
  });
});

describe("farmer's walk", () => {
  const walk = BUILTIN.find((e) => e.id === 'Farmers_Walk') as Exercise;

  it('is a timed exercise with the weight logged per hand', () => {
    expect(walk).toMatchObject({ name: "Farmer's Walk", hold: true, loadFactor: 2, equipment: 'Dumbbell', group: 'Core' });
    expect(walk.images).toHaveLength(2);
    expect(walk.primaryMuscles).toContain('Forearms');
    expect(allExercises(emptyData()).some((e) => e.id === 'Farmers_Walk')).toBe(true);
  });

  it('counts both hands toward volume, at one rep per 3 seconds', () => {
    const d = emptyData();
    add(d, '2026-01-05', [ex('Farmers_Walk', 30, 60, 45)]);
    expect(game(d).history.get('Farmers_Walk')![0].volume).toBeCloseTo(2 * 30 * (105 / 3));
  });

  it('counts heavier as a weight record, and longer at the same weight as a time record', () => {
    const d = emptyData();
    add(d, '2026-01-05', [ex('Farmers_Walk', 30, 60)]);
    const heavier = add(d, '2026-01-07', [ex('Farmers_Walk', 35, 40)]);
    const longer = add(d, '2026-01-09', [ex('Farmers_Walk', 35, 75)]);
    const same = add(d, '2026-01-12', [ex('Farmers_Walk', 35, 75)]);
    const g = game(d);
    expect(result(g, heavier).prs).toEqual([{ exerciseId: 'Farmers_Walk', kind: 'weight', value: 35, prev: 30 }]);
    expect(result(g, longer).prs).toEqual([{ exerciseId: 'Farmers_Walk', kind: 'hold', value: 75, prev: 60 }]);
    expect(result(g, same).prs).toEqual([]);
    expect(g.bests.get('Farmers_Walk')).toMatchObject({ maxKg: 35, maxReps: 75 });
  });

  it('beats last time with more weight or more seconds, and says so', () => {
    const d = emptyData();
    add(d, '2026-01-05', [ex('Farmers_Walk', 30, 60)]);
    const s = add(d, '2026-01-07', [ex('Farmers_Walk', 30, 70)]);
    const r = result(game(d), s);
    expect(r.beats[0]).toMatchObject({ beat: true, kg: 0, reps: 10 });
    expect(fmtBeat(walk, r.beats[0])).toBe('+10s');
    expect(fmtBeat(walk, compareToLast(walk, 'x', [{ kg: 32.5, reps: 40 }], [{ kg: 30, reps: 60 }]))).toBe('+2.5 kg');
    expect(toBeatText(walk, [{ kg: 30, reps: 60 }])).toBe('To beat: 30 kg for 61+ s in total, or more weight for 30+ s');
    expect(fmtSet(walk, { kg: 30, reps: 60 })).toBe('30 kg · 60 s');
  });
});

describe('big-session trophies', () => {
  it('Rep Factory counts reps in one workout, and Volume Beast counts its tonnage', () => {
    const d = emptyData();
    const sets = Array.from({ length: 25 }, () => 20);
    add(d, '2026-01-05', [ex('Leg_Press', 10, ...sets.slice(0, 24))]); // 480 reps, 4,800 kg
    expect(game(d).unlockedIds.has('hab-reps')).toBe(false);
    expect(game(d).unlockedIds.has('special-beast')).toBe(false);
    add(d, '2026-01-07', [ex('Leg_Press', 20, ...sets)]); // 500 reps, 10,000 kg
    expect(game(d).unlockedIds.has('hab-reps')).toBe(true);
    expect(game(d).unlockedIds.has('special-beast')).toBe(true);
  });
});

describe('timed holds (plank)', () => {
  it('logs seconds: gentle volume, no reps, hold PRs instead of rep PRs', () => {
    const d = emptyData();
    d.weights = [{ id: 'w', updatedAt: 1, date: '2026-01-01', kg: 70 }];
    const plank = (date: string, secs: number[]) => sess(date, [{ exerciseId: 'Plank', sets: secs.map((reps) => ({ kg: 0, reps })) }]);
    d.sessions = [plank('2026-01-05', [60, 60, 60]), plank('2026-01-07', [90, 60])];
    const g = game(d);
    // 3 × 60 s = 60 rep-equivalents at 50 % of 70 kg
    expect(g.history.get('Plank')![0].volume).toBeCloseTo(60 * 0.5 * 70);
    const second = g.sessions.get(d.sessions[1].id)!;
    expect(second.prs).toEqual([{ exerciseId: 'Plank', kind: 'hold', value: 90, prev: 60 }]);
    expect(g.bests.get('Plank')!.maxReps).toBe(90);
  });

  it('long holds do not count toward the 500-rep award', () => {
    const d = emptyData();
    d.sessions = [sess('2026-01-05', [{ exerciseId: 'Plank', sets: [{ kg: 0, reps: 300 }, { kg: 0, reps: 300 }] }])];
    expect(game(d).unlocked.some((a) => a.id === 'hab-reps')).toBe(false); // 600 s would be 600 "reps"
  });

});

describe('muscle volume', () => {
  const custom = (d: AppData, id: string, group: Exercise['group']) => d.customExercises.push({ id, updatedAt: 1, name: id, group, aliases: [], look: '' });

  it('the catalog only uses the 18 known muscles, and trains every one of them', () => {
    const known = new Set<string>(MUSCLES);
    const primary = new Set<string>();
    for (const e of BUILTIN) {
      for (const m of [...e.primaryMuscles, ...e.secondaryMuscles]) expect(known.has(m), `${e.id}: ${m}`).toBe(true);
      e.primaryMuscles.forEach((m) => primary.add(m));
    }
    expect(MUSCLES.filter((m) => !primary.has(m))).toEqual([]);
  });

  it('a set counts 1 for a primary muscle and half for a secondary one', () => {
    const exMap = exerciseMap(emptyData());
    const v = volumeOf([{ exerciseId: 'Machine_Bench_Press', sets: 4 }], exMap);
    expect(v.sets.Chest).toBe(4);
    expect(v.sets['Front Delts']).toBe(2);
    expect(v.sets.Triceps).toBe(2);
    expect(v.sets.Quadriceps).toBe(0);
    expect(v.by.Chest).toEqual([{ exerciseId: 'Machine_Bench_Press', sets: 4, share: 1 }]);
    expect(v.by.Triceps[0].share).toBe(0.5);
  });

  it('a planned routine and the workout that follows it measure the same', () => {
    const d = emptyData();
    const routine: Routine = { id: 'r', updatedAt: 1, name: 'Push', exerciseIds: ['Machine_Bench_Press', 'Leg_Press'], items: [{ exerciseId: 'Machine_Bench_Press', sets: 4, reps: '10' }, { exerciseId: 'Leg_Press', sets: 3, reps: '12' }] };
    const done = sess('2026-03-02', [ex('Machine_Bench_Press', 40, 10, 10, 10, 10), ex('Leg_Press', 80, 12, 12, 12)]);
    const exMap = exerciseMap(d);
    expect(volumeOf(sessionEntries(done, exMap), exMap).sets).toEqual(volumeOf(routineEntries(routine), exMap).sets);
    // A routine saved before targets existed counts 3 sets per exercise.
    const old: Routine = { id: 'o', updatedAt: 1, name: 'Old', exerciseIds: ['Machine_Bench_Press'] };
    expect(volumeOf(routineEntries(old), exMap).sets.Chest).toBe(3);
  });

  it('skips empty sets, benchmarks and exercises it cannot find', () => {
    const exMap = exerciseMap(emptyData());
    const s1 = sess('2026-03-02', [ex('Machine_Bench_Press', 40, 10, 0, 10), ex('Hero_Cindy', 0, 12), ex('Gone_Forever', 10, 10)]);
    const v = volumeOf(sessionEntries(s1, exMap), exMap);
    expect(v.sets.Chest).toBe(2);
    expect(Object.values(v.sets).reduce((a, b) => a + b, 0)).toBe(4); // 2 chest + 1 front delts + 1 triceps
    expect(muscleShares(exMap.get('Hero_Cindy'))).toEqual([]);
  });

  it("a custom exercise shares each set across its group's muscles", () => {
    const d = emptyData();
    custom(d, 'my-curl-thing', 'Arms');
    custom(d, 'my-ab-wheel', 'Core');
    const v = volumeOf([{ exerciseId: 'my-curl-thing', sets: 4 }, { exerciseId: 'my-ab-wheel', sets: 3 }], exerciseMap(d));
    expect(v.sets.Biceps).toBe(2);
    expect(v.sets.Triceps).toBe(2);
    expect(v.sets.Abdominals).toBe(3);
  });

  it('counts one Monday-to-Sunday week, ignoring deleted workouts', () => {
    const d = emptyData();
    add(d, '2026-03-01', [ex('Machine_Bench_Press', 40, 10, 10)]); // Sunday of the week before
    add(d, '2026-03-02', [ex('Machine_Bench_Press', 40, 10, 10, 10)]); // Monday
    add(d, '2026-03-08', [ex('Machine_Bench_Press', 40, 10)]); // Sunday
    add(d, '2026-03-04', [ex('Machine_Bench_Press', 40, 10, 10)], { deleted: true });
    add(d, '2026-03-09', [ex('Machine_Bench_Press', 40, 10)]); // next Monday
    expect(weekVolume(d.sessions, exerciseMap(d), '2026-03-05').sets.Chest).toBe(4);
  });

  it('averages the last 4 weeks, without diluting a log that is younger than that', () => {
    const d = emptyData();
    for (const date of ['2026-03-02', '2026-03-09', '2026-03-16', '2026-03-23']) add(d, date, [ex('Machine_Bench_Press', 40, 10, 10, 10, 10, 10, 10, 10, 10)]);
    const exMap = exerciseMap(d);
    const avg = averageVolume(d.sessions, exMap, 4, '2026-03-29');
    expect(avg.sets.Chest).toBe(8); // 32 sets over 4 weeks
    expect(avg.weeks).toBe(4);
    expect(avg.by.Chest[0].sets).toBe(32); // sources are real totals, so they add up
    // Workouts older than the window drop out.
    expect(averageVolume(d.sessions, exMap, 4, '2026-04-12').sets.Chest).toBe(4); // only Mar 16 and 23 are inside
    // Ten days into a new log, the average is over 2 weeks, not 4.
    const fresh = emptyData();
    add(fresh, '2026-03-02', [ex('Machine_Bench_Press', 40, 10, 10, 10, 10)]);
    add(fresh, '2026-03-09', [ex('Machine_Bench_Press', 40, 10, 10, 10, 10)]);
    const young = averageVolume(fresh.sessions, exerciseMap(fresh), 4, '2026-03-11');
    expect(young.sets.Chest).toBe(4);
    expect(young.weeks).toBe(2);
    expect(averageVolume([], exMap, 4, '2026-03-11').sets.Chest).toBe(0);
  });

  it('bands weekly sets: under 4 low, 4–9 building, 10–20 on target, over 20 high', () => {
    expect([0, 0.5, 3.5, 4, 9.5, 10, 20, 20.5].map(bandOf)).toEqual(['none', 'low', 'low', 'building', 'building', 'target', 'target', 'high']);
    expect([7, 7.5, 7.25, 0.5].map(fmtSets)).toEqual(['7', '7.5', '7.5', '0.5']);
    const v = volumeOf([{ exerciseId: 'Machine_Bench_Press', sets: 12 }], exerciseMap(emptyData())).sets;
    expect(weeklyBands(v).Chest).toBe('target');
    expect(weeklyBands(v).Triceps).toBe('building');
    expect(weeklyBands(v).Calves).toBe('none');
  });

  it('shades one workout relative to its most-trained muscle, and ranks muscles by sets', () => {
    const v = volumeOf([{ exerciseId: 'Machine_Bench_Press', sets: 4 }], exerciseMap(emptyData())).sets; // chest 4, front delts 2, triceps 2
    const b = relativeBands(v);
    expect([b.Chest, b['Front Delts'], b.Triceps, b.Lats]).toEqual(['target', 'building', 'building', 'none']);
    expect(Object.values(relativeBands(volumeOf([], new Map()).sets)).every((x) => x === 'none')).toBe(true);
    expect(ranked(v).slice(0, 4)).toEqual(['Chest', 'Front Delts', 'Triceps', 'Traps']); // ties keep head-to-toe order
  });

  it('the body map draws every muscle', () => {
    expect(MUSCLES.filter((m) => !MAPPED.has(m))).toEqual([]);
  });
});

describe('routine check', () => {
  const routine = (id: string, name: string, items: [string, number][]): Routine => ({
    id, name, updatedAt: 1, exerciseIds: items.map(([e]) => e), items: items.map(([exerciseId, sets]) => ({ exerciseId, sets, reps: '10' })),
  });
  const PUSH = routine('push', 'Push', [['Machine_Bench_Press', 4], ['Machine_Shoulder_Military_Press', 3], ['Triceps_Pushdown', 3]]);
  const PULL = routine('pull', 'Pull', [['Wide-Grip_Lat_Pulldown', 4], ['Seated_Cable_Rows', 3], ['Machine_Bicep_Curl', 3]]);
  const LEGS = routine('legs', 'Legs', [['Leg_Extensions', 4], ['Standing_Calf_Raises', 3], ['Cable_Crunch', 3]]);
  const check = (d: AppData, routines: Routine[], weekGoal = 3, extra: { date?: string; limit?: number } = {}) =>
    checkRotation({ data: d, routines, weekGoal, exMap: exerciseMap(d), pickable: allExercises(d), ...extra });

  it('plans weekly sets by cycling through the routines at your weekly goal', () => {
    const d = emptyData();
    expect(planVolume([PUSH, PULL, LEGS], 3, exerciseMap(d)).sets.Chest).toBe(4); // each routine once a week
    expect(planVolume([PUSH, PULL, LEGS], 6, exerciseMap(d)).sets.Chest).toBe(8); // each twice
    expect(planVolume([PUSH, PULL], 3, exerciseMap(d)).sets.Chest).toBe(6);
  });

  it('flags missing muscles first, with an exercise for the routine it fits', () => {
    const f = check(emptyData(), [PUSH, PULL, LEGS]);
    expect(f.map((x) => x.id)).toEqual(['missing:Hamstrings', 'missing:Glutes', 'low:Side Delts']);
    expect(f[0]).toMatchObject({ title: 'No hamstring work', add: { exerciseId: 'Seated_Leg_Curl', routineId: 'legs' } });
    expect(f[1].add).toEqual({ exerciseId: 'Barbell_Hip_Thrust', routineId: 'legs' });
    // The overhead press only half-counts for side delts, and a raise belongs on the push day.
    expect(f[2]).toMatchObject({ title: 'Light on side delts', add: { exerciseId: 'Side_Lateral_Raise', routineId: 'push' } });
    // Abs are light too, and Cable Crunch is already in the plan, so the suggestion is the next one.
    const all = check(emptyData(), [PUSH, PULL, LEGS], 3, { limit: 99 });
    expect(all.find((x) => x.id === 'low:Abdominals')?.add).toEqual({ exerciseId: 'Plank', routineId: 'legs' });
    // A missing hinge starts with the easiest one to learn.
    expect(all.find((x) => x.id === 'pattern:hinge')?.add?.exerciseId).toBe('Hyperextensions_Back_Extensions');
  });

  it('adding the suggestions clears them, and keeps exercise ids in sync', () => {
    const d = emptyData();
    const exMap = exerciseMap(d);
    let legs = LEGS;
    for (const f of check(d, [PUSH, PULL, LEGS]).filter((x) => x.add?.routineId === 'legs')) legs = withExercise(legs, exMap.get(f.add!.exerciseId)!, 5);
    expect(legs.exerciseIds).toEqual(routineItems(legs).map((it) => it.exerciseId));
    expect(legs.exerciseIds).toHaveLength(5);
    expect(legs.updatedAt).toBe(5);
    legs = withExercise(legs, exMap.get('Plank')!, 6);
    expect(routineItems(legs).find((it) => it.exerciseId === 'Plank')).toMatchObject({ sets: 3, reps: '30' }); // a hold
    expect(withExercise(legs, exMap.get('Plank')!)).toBe(legs); // never twice
    const ids = check(d, [PUSH, PULL, legs], 3, { limit: 99 }).map((x) => x.id);
    expect(ids.filter((id) => id.startsWith('missing:'))).toEqual([]);
  });

  it('prefers an exercise you already know', () => {
    const d = emptyData();
    for (const date of ['2026-01-05', '2026-01-12', '2026-01-19']) add(d, date, [ex('Lying_Leg_Curls', 30, 10)]);
    expect(check(d, [PUSH, PULL, LEGS]).find((x) => x.id === 'missing:Hamstrings')?.add?.exerciseId).toBe('Lying_Leg_Curls');
  });

  it('weighs pushing against pulling and quads against hamstrings', () => {
    const d = emptyData();
    const heavyPush = routine('a', 'Upper', [['Machine_Bench_Press', 4], ['Butterfly', 4], ['Machine_Shoulder_Military_Press', 4], ['Wide-Grip_Lat_Pulldown', 3]]);
    const quads = routine('b', 'Lower', [['Leg_Press', 4], ['Leg_Extensions', 4], ['Seated_Leg_Curl', 1]]);
    const f = check(d, [heavyPush, quads], 2, { limit: 99 });
    expect(f.find((x) => x.id === 'balance:push')).toMatchObject({ title: 'More pushing than pulling', add: { exerciseId: 'Seated_Cable_Rows', routineId: 'a' } });
    const legs = f.find((x) => x.id === 'balance:legs');
    expect(legs?.reason).toBe('About 8 sets a week for quads against 1 for hamstrings.'); // the leg press no longer counts for hamstrings
    expect(legs?.add?.routineId).toBe('b');
  });

  it('notices an exercise in a routine you do that has not been logged in 4 weeks', () => {
    const d = emptyData();
    add(d, '2026-03-02', [ex('Machine_Bench_Press', 40, 10, 10, 10, 10), ex('Machine_Shoulder_Military_Press', 30, 10, 10, 10)]);
    add(d, '2026-03-09', [ex('Machine_Bench_Press', 40, 10, 10, 10, 10), ex('Machine_Shoulder_Military_Press', 30, 10, 10, 10)]);
    const f = check(d, [PUSH, PULL, LEGS], 3, { date: '2026-03-11', limit: 99 });
    const stale = f.filter((x) => x.kind === 'stale');
    expect(stale.map((x) => x.id)).toEqual(['stale:push:Triceps_Pushdown']); // Pull and Legs weren't done, so nothing to say
    expect(stale[0].reason).toContain('part of Push');
    expect(stale[0].add).toBeUndefined();
    // A week of history isn't enough to call it.
    expect(check(d, [PUSH, PULL, LEGS], 3, { date: '2026-03-03', limit: 99 }).some((x) => x.kind === 'stale')).toBe(false);
    // Nor is a routine edited since its last workout: whatever was just added hasn't had a chance.
    const edited = { ...PUSH, updatedAt: new Date('2026-03-10T09:00:00').getTime() };
    expect(check(d, [edited, PULL, LEGS], 3, { date: '2026-03-11', limit: 99 }).some((x) => x.kind === 'stale')).toBe(false);
    const editedSameDay = { ...PUSH, updatedAt: new Date('2026-03-09T08:00:00').getTime() }; // before that day's workout ended
    expect(check(d, [editedSameDay, PULL, LEGS], 3, { date: '2026-03-11', limit: 99 }).some((x) => x.kind === 'stale')).toBe(true);
  });

  it('a well-rounded plan has nothing to say, and every finding is unique and at most 3', () => {
    const d = emptyData();
    const full = routine('f', 'Full body', [
      ['Machine_Bench_Press', 4], ['Machine_Shoulder_Military_Press', 4], ['Wide-Grip_Lat_Pulldown', 4], ['Seated_Cable_Rows', 4], ['Leg_Press', 4], ['Romanian_Deadlift', 4],
      ['Dumbbell_Lunges', 2], ['Machine_Bicep_Curl', 4], ['Triceps_Pushdown', 2], ['Side_Lateral_Raise', 4], ['Standing_Calf_Raises', 4], ['Cable_Crunch', 4], ['Farmers_Walk', 2], ['Barbell_Hip_Thrust', 2],
    ]);
    expect(check(d, [full], 1, { limit: 99 })).toEqual([]);
    expect(check(d, [], 3)).toEqual([]);
    const thin = routine('t', 'Just arms', [['Machine_Bicep_Curl', 3]]);
    const f = check(d, [thin], 3);
    expect(f).toHaveLength(3);
    const added = f.map((x) => x.add?.exerciseId).filter(Boolean);
    expect(new Set(added).size).toBe(added.length);
    expect(added).not.toContain('Machine_Bicep_Curl');
  });
});

describe('health review: muscle data', () => {
  const byId = (id: string) => BUILTIN.find((e) => e.id === id)!;
  const share = (id: string, m: string) => Object.fromEntries(muscleShares(byId(id)))[m] ?? 0;

  it('splits shoulders: presses train the front, raises the side, rows and pulls the rear', () => {
    expect(share('Machine_Bench_Press', 'Front Delts')).toBe(0.5);
    expect(share('Machine_Shoulder_Military_Press', 'Front Delts')).toBe(1);
    expect(share('Machine_Shoulder_Military_Press', 'Side Delts')).toBe(0.5);
    expect(share('Side_Lateral_Raise', 'Side Delts')).toBe(1);
    expect(share('Seated_Cable_Rows', 'Rear Delts')).toBe(0.5);
    expect(share('Reverse_Machine_Flyes', 'Rear Delts')).toBe(1);
    expect(share('Wide-Grip_Lat_Pulldown', 'Front Delts')).toBe(0);
    // The two upright rows used to disagree with each other.
    expect(muscleShares(byId('Upright_Cable_Row'))).toEqual(muscleShares(byId('Upright_Barbell_Row')));
    // A custom shoulder exercise can't say which head it trains, so its sets are shared.
    const d = emptyData();
    d.customExercises.push({ id: 'my-shoulder-thing', updatedAt: 1, name: 'x', group: 'Shoulders', aliases: [], look: '' });
    const v = volumeOf([{ exerciseId: 'my-shoulder-thing', sets: 6 }], exerciseMap(d)).sets;
    expect([v['Front Delts'], v['Side Delts'], v['Rear Delts']]).toEqual([2, 2, 2]);
  });

  it('only credits muscles that do real work', () => {
    for (const id of ['Leg_Press', 'Hack_Squat', 'Smith_Machine_Squat', 'Barbell_Squat', 'Bodyweight_Squat', 'Dumbbell_Lunges', 'Barbell_Lunge']) {
      expect(share(id, 'Hamstrings'), id).toBe(0); // squats and leg presses barely train them
      expect(share(id, 'Calves'), id).toBe(0);
    }
    expect(share('Leg_Press', 'Adductors')).toBe(0.5);
    // Calves only count from calf work.
    expect(BUILTIN.filter((e) => [...e.primaryMuscles, ...e.secondaryMuscles].includes('Calves')).every((e) => e.primaryMuscles[0] === 'Calves')).toBe(true);
    // A deadlift is mainly glutes, hamstrings and lower back, not lower back with eight helpers.
    expect(byId('Barbell_Deadlift').primaryMuscles).toEqual(['Glutes', 'Hamstrings', 'Lower Back']);
    for (const e of BUILTIN) expect(e.secondaryMuscles.length, e.id).toBeLessThanOrEqual(4);
    expect(share('Hammer_Curls', 'Forearms')).toBe(0.5);
    expect(muscleShares(byId('Pallof_Press'))).toEqual([['Abdominals', 1]]);
    expect(muscleShares(byId('Thigh_Adductor'))).toEqual([['Adductors', 1]]);
  });

  it('every muscle is either a main one or a smaller one', () => {
    expect(MAJOR_MUSCLES).toHaveLength(13);
    expect([...MAJOR_MUSCLES, ...MINOR_MUSCLES].sort()).toEqual([...MUSCLES].sort());
    expect(MINOR_MUSCLES).toEqual(['Traps', 'Lower Back', 'Forearms', 'Abductors', 'Adductors']);
  });

  it('leaves warm-ups out of the hard sets', () => {
    const set = (kg: number, reps: number) => ({ kg, reps });
    const press = byId('Machine_Bench_Press');
    expect(hardSets(press, [set(20, 12), set(30, 8), set(50, 10), set(50, 9), set(50, 8)])).toBe(4); // 20 kg is under 60% of 50; 30 kg is exactly 60%
    expect(hardSets(press, [set(40, 12), set(45, 10), set(50, 8)])).toBe(3); // a pyramid is all work
    expect(hardSets(press, [set(50, 10), set(0, 0)])).toBe(1);
    // Where the weight column isn't a plain load, every set with reps counts.
    expect(hardSets(byId('Assisted_Pull-Up_Machine'), [set(40, 8), set(10, 5)])).toBe(2);
    expect(hardSets(byId('Pullups'), [set(0, 8), set(10, 5)])).toBe(2);
    expect(hardSets(byId('Plank'), [set(0, 60), set(10, 30)])).toBe(2);
    const d = emptyData();
    const s1 = sess('2026-03-02', [ex('Machine_Bench_Press', 50, 10, 10, 10)]);
    s1.exercises[0].sets.unshift({ kg: 20, reps: 15 });
    expect(volumeOf(sessionEntries(s1, exerciseMap(d)), exerciseMap(d)).sets.Chest).toBe(3);
  });

  it('fixes the dated cues in the instructions', () => {
    const text = (id: string) => byId(id).instructions.join(' ');
    for (const id of ['Upright_Cable_Row', 'Upright_Barbell_Row']) {
      expect(text(id)).not.toContain('chin');
      expect(text(id)).toContain('level with your shoulders');
    }
    for (const id of ['Barbell_Squat', 'Smith_Machine_Squat', 'Hack_Squat']) expect(text(id)).not.toContain('undue stress on the knee');
    for (const e of BUILTIN) {
      expect(e.instructions.join(' '), e.id).not.toMatch(/wrist wraps|foot (stances|positioning) section/);
      expect(e.instructions.every((t) => t.trim().length > 0), e.id).toBe(true);
    }
  });
});

describe('health review: how progress is measured', () => {
  it('estimates a 1RM only from sets it can trust', () => {
    expect(e1rm(100, 1)).toBe(100); // a single is the lift itself
    expect(e1rm(50, 12)).toBe(70);
    expect(e1rm(50, 20)).toBe(70); // long sets count as 12 reps
    expect(e1rm(50, 30)).toBe(70);
    expect(e1rm(60, 8)).toBeCloseTo(76);
    // So a light, long set can no longer out-rank a heavy one as a record.
    const d = emptyData();
    add(d, '2026-01-05', [ex('Leg_Press', 60, 8)]);
    const light = add(d, '2026-01-07', [ex('Leg_Press', 40, 28)]);
    expect(result(game(d), light).prs).toEqual([]);
  });

  it('counts heavier as a beat only with at least half of last time’s reps', () => {
    const press = exerciseMap(emptyData()).get('Machine_Bench_Press');
    const last = [{ kg: 40, reps: 10 }, { kg: 40, reps: 10 }, { kg: 40, reps: 10 }];
    const single = compareToLast(press, 'x', [{ kg: 60, reps: 1 }], last);
    expect(single).toMatchObject({ beat: false, kg: 20 });
    expect(fmtBeat(press, single)).toBe('Heavier, too few reps');
    expect(compareToLast(press, 'x', [{ kg: 42.5, reps: 8 }, { kg: 42.5, reps: 7 }], last).beat).toBe(true); // 15 of 30
    expect(compareToLast(press, 'x', [{ kg: 42.5, reps: 8 }, { kg: 42.5, reps: 6 }], last).beat).toBe(false); // 14 of 30
    expect(compareToLast(press, 'x', [{ kg: 40, reps: 11 }, { kg: 40, reps: 10 }, { kg: 40, reps: 10 }], last).beat).toBe(true); // more reps, as before
    expect(toBeatText(press, last)).toBe('To beat: 40 kg for 31+ reps, or go heavier for 15+');
    // Less assistance follows the same rule.
    const assisted = exerciseMap(emptyData()).get('Assisted_Pull-Up_Machine');
    const less = compareToLast(assisted, 'x', [{ kg: 20, reps: 2 }], [{ kg: 30, reps: 8 }, { kg: 30, reps: 8 }]);
    expect(less.beat).toBe(false);
    expect(fmtBeat(assisted, less)).toBe('Less assist, too few reps');
  });

  it('names a workout by its split', () => {
    const exMap = exerciseMap(emptyData());
    const title = (...items: [string, number][]) => sessionTitle(sess('2026-03-02', items.map(([id, n]) => ex(id, 20, ...Array(n).fill(10)))), exMap);
    expect(title(['Machine_Bench_Press', 4], ['Machine_Shoulder_Military_Press', 3], ['Side_Lateral_Raise', 3], ['Triceps_Pushdown', 3])).toBe('Push');
    expect(title(['Wide-Grip_Lat_Pulldown', 4], ['Seated_Cable_Rows', 3], ['Face_Pull', 3], ['Machine_Bicep_Curl', 3])).toBe('Pull');
    expect(title(['Leg_Press', 4], ['Seated_Leg_Curl', 3], ['Standing_Calf_Raises', 3])).toBe('Legs');
    expect(title(['Leg_Press', 4], ['Seated_Leg_Curl', 3], ['Standing_Calf_Raises', 3], ['Cable_Crunch', 3])).toBe('Legs & Core');
    expect(title(['Leg_Press', 4], ['Barbell_Deadlift', 3], ['Romanian_Deadlift', 3])).toBe('Legs'); // a deadlift doesn't make it a back day
    expect(title(['Machine_Bench_Press', 4], ['Seated_Cable_Rows', 4], ['Machine_Bicep_Curl', 2])).toBe('Upper body');
    expect(title(['Machine_Bench_Press', 4], ['Seated_Cable_Rows', 4], ['Leg_Press', 4])).toBe('Full body');
    expect(title(['Machine_Bicep_Curl', 4], ['Triceps_Pushdown', 4], ['Hammer_Curls', 3])).toBe('Arms');
    expect(title(['Side_Lateral_Raise', 4], ['Reverse_Machine_Flyes', 4], ['Machine_Shoulder_Military_Press', 4])).toBe('Shoulders');
    expect(title(['Cable_Crunch', 3], ['Plank', 3])).toBe('Core');
    expect(sessionTitle(sess('2026-03-02', [], { watch: { durationMin: 40 } }), exMap)).toBe('Cardio & conditioning');
    expect(sessionTitle(sess('2026-03-02', []), exMap)).toBe('Gym visit');
  });
});

describe('health review: body and safety', () => {
  const weigh = (d: AppData, date: string, kg: number) => d.weights.push({ id: `w${date}`, updatedAt: 1, date, kg });

  it('reads weight as a trend, and never tracks a goal below a healthy weight', () => {
    expect(trendKg([80, 79])).toBeNull();
    expect(trendKg([82, 80, 79, 78])).toBe(79);
    expect(goalReached([80, 76, 74.5], 75, 175)).toBe(false); // one low reading isn't the goal
    expect(goalReached([80, 76, 74.5, 74, 74], 75, 175)).toBe(true);
    expect(goalReached([60, 64, 66, 66, 66], 65, 175)).toBe(true); // gaining works the same way
    expect(minGoalKg(180)).toBe(60); // BMI 18.5 at 1.80 m is 59.94 kg
    expect(minGoalKg(null)).toBeNull();
    expect(goalAllowed(55, 180)).toBe(false);
    expect(goalAllowed(55, null)).toBe(true); // without a height there's nothing to judge it by
    expect(goalReached([60, 56, 54, 54, 54], 55, 180)).toBe(false);
    expect(bmiApplies(17)).toBe(false);
    expect(bmiApplies(null)).toBe(true);
    expect(whtrOf(84, 175)).toBeCloseTo(0.48);
    expect([0.38, 0.48, 0.52, 0.65].map(whtrLabel)).toEqual(['on the low side', 'in the healthy range', 'above the healthy range', 'well above the healthy range']);
  });

  it('awards Goal Weight on the trend, not on one weigh-in', () => {
    const d = emptyData();
    d.profile.goalWeightKg = 75;
    d.profile.heightCm = 175;
    weigh(d, '2026-01-01', 80);
    weigh(d, '2026-01-08', 76);
    weigh(d, '2026-01-15', 74.5);
    expect(game(d).unlockedIds.has('body-goal')).toBe(false);
    weigh(d, '2026-01-22', 74);
    weigh(d, '2026-01-29', 74);
    expect(game(d).unlockedIds.has('body-goal')).toBe(true);
    const low = emptyData();
    low.profile.goalWeightKg = 55;
    low.profile.heightCm = 180;
    [60, 56, 54, 54, 54].forEach((kg, i) => weigh(low, `2026-02-0${i + 1}`, kg));
    expect(game(low).unlockedIds.has('body-goal')).toBe(false);
  });

  it('judges a hard heart rate by age', () => {
    expect(hardHeartRate(30)).toBe(140);
    expect(hardHeartRate(60)).toBe(125);
    expect(hardHeartRate(null)).toBe(140); // until a birth year is set
    const at = (birthYear: number | null) => {
      const d = emptyData();
      d.profile.birthYear = birthYear;
      add(d, '2026-03-02', [ex('Leg_Press', 50, 10)], { watch: { durationMin: 50, avgHr: 130 } });
      return game(d).unlockedIds.has('hab-heart');
    };
    expect(at(1966)).toBe(true); // 130 bpm is hard work at 60
    expect(at(1996)).toBe(false); // and moderate at 30
    expect(at(null)).toBe(false);
  });

  it('pays no star for training in the heat, though the trophy stays', () => {
    const d = emptyData();
    add(d, '2026-01-05', [ex('Leg_Press', 50, 10)]);
    const hot = add(d, '2026-01-07', [ex('Leg_Press', 50, 10)], { weather: { tempC: 36 } });
    const cold = add(d, '2026-01-09', [ex('Leg_Press', 50, 10)], { weather: { tempC: 2 } });
    const g = game(d);
    expect(result(g, hot).items.some((i) => i.kind === 'surprise')).toBe(false);
    expect(result(g, cold).items.some((i) => i.kind === 'surprise')).toBe(true);
    expect(g.unlockedIds.has('wx-heat')).toBe(true);
  });
});

describe('body: weekly average, rate and phases', () => {
  const w = (date: string, kg: number, extra: Partial<WeightEntry> = {}): WeightEntry => ({ id: `w${date}`, updatedAt: 1, date, kg, ...extra });
  // Mondays and Thursdays for 10 weeks from 7 Sep 2026, rising 2 kg in a straight line.
  const gain = (last: Partial<WeightEntry> = {}) => {
    const out: WeightEntry[] = [];
    for (let k = 0; k <= 9; k++) {
      const kg = 66 + (2 * k) / 9;
      out.push(w(addDays('2026-09-07', 7 * k), kg), w(addDays('2026-09-10', 7 * k), kg));
    }
    Object.assign(out[0], { waistCm: 74, neckCm: 36 });
    Object.assign(out[out.length - 2], { waistCm: 75, neckCm: 36, ...last }); // Monday 9 Nov
    return out;
  };
  const man = { sex: 'male' as const, heightCm: 169 };

  it('averages each Monday–Sunday week', () => {
    const weeks = weeklyAverages([w('2026-11-02', 66), w('2026-11-05', 67), w('2026-11-08', 68), w('2026-11-09', 70)]);
    expect(weeks).toEqual([{ week: '2026-11-02', kg: 67, n: 3 }, { week: '2026-11-09', kg: 70, n: 1 }]);
    expect(currentKg([w('2026-11-02', 66), w('2026-11-05', 68), { ...w('2026-11-06', 90), deleted: true }])).toBe(67);
    expect(currentKg([])).toBe(0);
  });

  it('gives a monthly rate from weekly averages about 4 weeks apart', () => {
    const entries = gain();
    const r = monthlyRate(weeklyAverages(entries))!;
    expect(r.weeks).toBe(4);
    expect(r.from.week).toBe('2026-10-12');
    expect(r.to.week).toBe('2026-11-09');
    expect(r.kgPerMonth).toBeCloseTo(((8 / 9) / 28) * 30.44, 5);
    expect(rateBand('gain', r.pctPerMonth)).toBe('good');
    // One weigh-in so far this week: the full week before is steadier to end on.
    const monday = [...entries, w('2026-11-16', 70)];
    expect(monthlyRate(weeklyAverages(monday))!.to.week).toBe('2026-11-09');
    expect(monthlyRate(weeklyAverages([...monday, w('2026-11-18', 68.2)]))!.to.week).toBe('2026-11-16');
    // Not enough history yet.
    expect(monthlyRate(weeklyAverages(entries.slice(0, 6)))).toBeNull();
    expect(monthlyRate([])).toBeNull();
  });

  it('judges the rate against the phase', () => {
    expect(['gain', 'gain', 'gain', 'gain'].map((t, i) => rateBand(t as 'gain', [1, 0.5, 0.2, 2.5][i]))).toEqual(['good', 'ok', 'low', 'high']);
    expect(rateBand('cut', -3)).toBe('good');
    expect(rateBand('cut', -0.5)).toBe('high'); // barely moving
    expect(rateBand('cut', -6)).toBe('low'); // faster than about 1% a week
    expect(rateBand('maintain', 0.5)).toBe('good');
    expect(rateBand('maintain', -3)).toBe('low');
  });

  it('keeps phases in order, replacing any that start on or after the new one', () => {
    const p = emptyData().profile;
    expect(currentPhase(p)).toBeNull();
    const a = withPhase(p, { type: 'gain', start: '2026-09-07' });
    const b = withPhase(a, { type: 'maintain', start: '2026-12-01' });
    expect(currentPhase(b)).toEqual({ type: 'maintain', start: '2026-12-01' });
    expect(withPhase(b, { type: 'cut', start: '2026-09-07' }).phases).toEqual([{ type: 'cut', start: '2026-09-07' }]);
  });

  it('finds readings around a date', () => {
    const es = liveWeights([w('2026-10-20', 66, { waistCm: 74 }), w('2026-10-01', 65, { waistCm: 73 }), w('2026-10-28', 67)]);
    expect(es.map((e) => e.date)).toEqual(['2026-10-01', '2026-10-20', '2026-10-28']);
    expect(measureNear(es, 'waistCm', '2026-10-25')).toEqual({ date: '2026-10-20', cm: 74 });
    expect(measureNear(es, 'waistCm', '2026-09-25')).toEqual({ date: '2026-10-01', cm: 73 }); // first one after
    expect(measureNear(es, 'waistCm', '2026-12-25')).toBeNull(); // too long ago
    expect(kgNear(es, '2026-10-22')).toBe(66);
    expect(kgNear(es, '2026-10-17')).toBe(66); // the week after, when the week before is empty
  });

  it('estimates body fat with the US Navy formula', () => {
    expect(navyBodyFat('male', 169, { waistCm: 75, neckCm: 35 })).toBeCloseTo(12.14, 1); // the plan's worked example: about 12%
    expect(navyBodyFat('female', 165, { waistCm: 70, neckCm: 32, hipCm: 95 })).toBeCloseTo(24.86, 1);
    expect(navyBodyFat('female', 165, { waistCm: 70, neckCm: 32 })).toBeNull(); // needs hips
    expect(navyBodyFat('other', 169, { waistCm: 75, neckCm: 35 })).toBeNull(); // sex-specific formulas
    expect(navyBodyFat('', 169, { waistCm: 75, neckCm: 35 })).toBeNull();
    expect(navyBodyFat('male', 169, { waistCm: 35, neckCm: 40 })).toBeNull();
    expect(navyBodyFat('male', null, { waistCm: 75, neckCm: 35 })).toBeNull();
  });

  it('gives FFMI adjusted to 1.80 m', () => {
    expect(ffmiOf(64.8, 180)).toBeCloseTo(20, 5);
    expect(ffmiOf(58, 169)).toBeCloseTo(58 / 1.69 ** 2 + 6.1 * 0.11, 5);
    const c = compositionAt(gain(), man)!;
    expect(c.date).toBe('2026-11-09');
    expect(c.leanKg + c.fatKg).toBeCloseTo(c.kg, 5);
    expect(compositionAt(gain(), { sex: 'male', heightCm: null })).toBeNull();
  });

  it('summarises a gain: rate, changes since the start, and gain quality from week 8', () => {
    const s = phaseSummary(gain(), { type: 'gain', start: '2026-09-07' }, man, '2026-11-12');
    expect(s.startKg).toBe(66);
    expect(s.nowKg).toBeCloseTo(68, 5);
    expect([s.startWaist, s.nowWaist]).toEqual([74, 75]);
    expect(s.band).toBe('good');
    expect(s.waistCheck).toBeNull();
    const expected = gainQuality({ kg: 66, bf: navyBodyFat('male', 169, { waistCm: 74, neckCm: 36 })! }, { kg: 68, bf: navyBodyFat('male', 169, { waistCm: 75, neckCm: 36 })! })!;
    expect(s.quality).toBeCloseTo(expected, 5);
    expect(s.quality).toBeGreaterThan(0.5); // 2 kg up for 1 cm of waist: mostly lean
    // Too early, or too little gained, to tell.
    expect(phaseSummary(gain(), { type: 'gain', start: '2026-09-07' }, man, '2026-10-30').quality).toBeNull();
    expect(gainQuality({ kg: 66, bf: 12 }, { kg: 67, bf: 12 })).toBeNull();
    // Not a gain: no check-in or gain quality.
    expect(phaseSummary(gain({ waistCm: 80 }), { type: 'maintain', start: '2026-09-07' }, man, '2026-11-12')).toMatchObject({ waistCheck: null, quality: null });
  });

  it('asks for a check-in when the waist grows 4 cm, or reaches half your height', () => {
    const up = phaseSummary(gain({ waistCm: 78 }), { type: 'gain', start: '2026-09-07' }, man, '2026-11-12');
    expect(up.waistCheck).toBe('up');
    expect(up.quality!).toBeLessThan(0.25);
    const es = gain({ waistCm: 85 });
    es[0].waistCm = 83; // 0.49 of 169 cm, then 0.50
    expect(phaseSummary(es, { type: 'gain', start: '2026-09-07' }, man, '2026-11-12').waistCheck).toBe('whtr');
  });
});

describe('warm-up sets', () => {
  const warm = (kg: number, reps: number) => ({ kg, reps, warmup: true });

  it('count toward nothing: sets, volume, beats or records', () => {
    const d = emptyData();
    add(d, '2026-03-02', [ex('Leg_Press', 100, 10, 10, 10)]);
    const s = add(d, '2026-03-04', [{ exerciseId: 'Leg_Press', sets: [warm(60, 10), warm(120, 3), ...ex('Leg_Press', 100, 11, 10, 10).sets] }]);
    const g = game(d);
    const r = result(g, s);
    expect(r.sets).toBe(3);
    expect(r.volume).toBe(100 * 31);
    expect(r.prs.some((p) => p.kind === 'weight')).toBe(false); // the 120 kg warm-up isn't a record
    expect(r.beats[0]).toMatchObject({ beat: true, kg: 0, reps: 1 });
    expect(g.bests.get('Leg_Press')!.maxKg).toBe(100);
    expect(g.history.get('Leg_Press')![1].sets).toHaveLength(3);
  });

  it("don't count toward the 10 sets for the second star", () => {
    const d = emptyData();
    add(d, '2026-03-02', [ex('Leg_Press', 100, 10)]);
    const sets = [warm(40, 10), warm(70, 5), ...ex('Leg_Press', 100, 10, 10, 10, 10, 10, 10, 10, 10).sets];
    const s = add(d, '2026-03-04', [{ exerciseId: 'Leg_Press', sets }]);
    expect(result(game(d), s).checks.work).toBe(false);
    s.exercises[0].sets = sets.map((x) => ({ kg: x.kg, reps: x.reps })); // the same sets, unmarked
    expect(result(game(d), s).checks.work).toBe(true);
  });

  it('are left out of muscle sets, and an exercise of only warm-ups is skipped', () => {
    const exMap = exerciseMap(emptyData());
    const lp = exMap.get('Leg_Press');
    expect(hardSets(lp, [warm(100, 10), { kg: 100, reps: 10 }, { kg: 100, reps: 10 }])).toBe(2);
    expect(hardSets(exMap.get('Plank'), [warm(0, 20), { kg: 0, reps: 60 }])).toBe(1);
    const d = emptyData();
    const s = add(d, '2026-03-02', [{ exerciseId: 'Leg_Press', sets: [warm(60, 10)] }, ex('Leg_Extensions', 30, 10)]);
    expect(result(game(d), s).beats.map((b) => b.exerciseId)).toEqual(['Leg_Extensions']);
  });

  it('show as W in a set list', () => {
    const exMap = exerciseMap(emptyData());
    expect(fmtSet(exMap.get('Leg_Press'), warm(60, 10))).toBe('W 60×10');
    expect(fmtSet(exMap.get('Front_Carry'), warm(10, 20))).toBe('W 10 kg · 20 s');
  });
});

describe('go up', () => {
  const exMap = exerciseMap(emptyData());
  const at = (id: string) => exMap.get(id)!;
  const sets = (kg: number, ...reps: number[]) => reps.map((r) => ({ kg, reps: r }));
  const item = (reps: string, n = 3) => ({ exerciseId: 'x', sets: n, reps });

  it('suggests the next weight once every working set reached the top of the range', () => {
    expect(goUp(at('Leg_Press'), item('8-12'), sets(100, 12, 12, 12))).toEqual({ from: 100, to: 105 });
    expect(goUp(at('Leg_Press'), item('8-12'), sets(100, 12, 12, 11))).toBeNull();
    expect(goUp(at('Leg_Press'), undefined, sets(100, 12, 12, 12))).toBeNull(); // no plan, no range
    // Warm-ups before the working sets don't count either way.
    expect(hitTarget(item('8-12'), [{ kg: 40, reps: 5, warmup: true }, ...sets(100, 12, 12, 12)])).toBe(true);
    expect(hitTarget(item('8-12'), [...sets(100, 12, 12), { kg: 40, reps: 12, warmup: true }])).toBe(false);
  });

  it('steps by what the equipment allows', () => {
    expect(goUp(at('Barbell_Squat'), item('5'), sets(60, 5, 5, 5))!.to).toBe(62.5);
    expect(goUp(at('Dumbbell_Bench_Press'), item('10'), sets(8, 10, 10, 10))!.to).toBe(9);
    expect(goUp(at('Dumbbell_Bench_Press'), item('10'), sets(12, 10, 10, 10))!.to).toBe(14);
    expect(goUp(at('Triceps_Pushdown_-_Rope_Attachment'), item('12'), sets(20, 12, 12, 12))!.to).toBe(22.5);
    expect(weightStep(at('Leg_Press'), 100)).toBe(5);
    // Assisted machines go up by taking help away, and stop at zero.
    expect(goUp(at('Assisted_Pull-Up_Machine'), item('8'), sets(30, 8, 8, 8))).toEqual({ from: 30, to: 25 });
    expect(goUp(at('Assisted_Pull-Up_Machine'), item('8'), sets(0, 8, 8, 8))).toBeNull();
    // Timed and bodyweight work progress some other way.
    expect(goUp(at('Plank'), item('30'), sets(0, 30, 30, 30))).toBeNull();
    expect(goUp(at('Pushups'), item('10'), sets(0, 10, 10, 10))).toBeNull();
  });

  it('finds the plan in the routine you loaded first, then any other', () => {
    const r = (id: string, reps: string): Routine => ({ id, updatedAt: 1, name: id, exerciseIds: ['Leg_Press'], items: [{ exerciseId: 'Leg_Press', sets: 3, reps }] });
    const a = r('a', '10'), b = r('b', '8-12');
    expect(planFor([a, b], 'Leg_Press')?.reps).toBe('10');
    expect(planFor([a, b], 'Leg_Press', b)?.reps).toBe('8-12');
    expect(planFor([a, b], 'Butterfly')).toBeUndefined();
  });
});

describe('lift goal', () => {
  const goal = { name: 'Sam', kg: 55 };
  const weighed = (d: AppData, kg: number) => d.weights.push({ id: 'w1', updatedAt: 1, date: '2026-03-02', kg });
  const by = (d: AppData) => Object.fromEntries(liftBenchmarks(game(d), goal, currentKg(d.weights)).map((b) => [b.id, b]));

  it('sets the goblet squat at half their weight, to the nearest 2 kg', () => {
    expect(gobletTarget(55)).toBe(28);
    expect(gobletTarget(50)).toBe(26);
    expect(gobletTarget(60)).toBe(30);
    expect(gobletTarget(10)).toBe(8);
    expect(squatTarget(55)).toBe(55);
    expect(squatTarget(57)).toBe(57.5);
    expect(squatTarget(51)).toBe(50);
  });

  it('starts at zero and needs a weigh-in for the deadlift target', () => {
    const b = by(emptyData());
    expect([b.deadlift.pct, b.goblet.pct, b.carry.pct]).toEqual([0, 0, 0]);
    expect(b.deadlift.target).toContain('log a weigh-in');
    expect(b.goblet.target).toBe('Goblet squat 28 kg × 10, half of Sam\'s weight');
    expect(b.goblet.also).toEqual(['back squat']);
    expect(b.deadlift.also).toEqual(['sumo deadlift', 'Romanian deadlift', 'kettlebell deadlift']);
    expect(b.carry.best).toBeNull();
  });

  it('measures the deadlift as estimated 1RM against 1.5× bodyweight', () => {
    const d = emptyData();
    weighed(d, 66);
    add(d, '2026-03-02', [ex('Barbell_Deadlift', 80, 5)]);
    const b = by(d).deadlift;
    expect(b.pct).toBeCloseTo((80 * (1 + 5 / 30)) / 99, 5);
    expect(b.done).toBe(false);
    add(d, '2026-03-09', [ex('Barbell_Deadlift', 100, 1)]);
    expect(by(d).deadlift.done).toBe(true);
  });

  it('needs a real set of 10 for the goblet squat, warm-ups aside', () => {
    const d = emptyData();
    add(d, '2026-03-02', [ex('Goblet_Squat', 24, 10)]);
    expect(by(d).goblet.pct).toBeCloseTo(24 / 28, 5);
    add(d, '2026-03-04', [{ exerciseId: 'Goblet_Squat', sets: [{ kg: 28, reps: 10, warmup: true }, { kg: 30, reps: 9 }] }]);
    const b = by(d).goblet;
    expect(b.done).toBe(false); // 30 × 9 is close, but not 10 reps
    expect(b.pct).toBeLessThan(1);
    expect(b.best).toBe('30 kg × 9');
    add(d, '2026-03-06', [ex('Goblet_Squat', 28, 10)]);
    expect(by(d).goblet).toMatchObject({ done: true, pct: 1 });
  });

  it('scores the front carry on weight and time, up to their weight for 20 s', () => {
    const d = emptyData();
    add(d, '2026-03-02', [{ exerciseId: 'Front_Carry', sets: [{ kg: 30, reps: 30 }, { kg: 55, reps: 10 }] }]);
    const b = by(d).carry;
    expect(b.pct).toBeCloseTo(30 / 55, 5);
    expect(b.best).toBe('30 kg · 30 s');
    add(d, '2026-03-04', [{ exerciseId: 'Front_Carry', sets: [{ kg: 56, reps: CARRY_SECONDS }] }]);
    expect(by(d).carry).toMatchObject({ done: true, pct: 1 });
    expect(liftGoalPct(liftBenchmarks(game(d), goal, 0))).toBeCloseTo(1 / 3, 5);
  });

  it('counts a goblet carry with half their weight for 40 s, whichever is closer', () => {
    const d = emptyData();
    add(d, '2026-03-02', [{ exerciseId: 'Front_Carry', sets: [{ kg: 20, reps: 30 }] }]);
    add(d, '2026-03-04', [{ exerciseId: 'Goblet_Carry', sets: [{ kg: 40, reps: 10, warmup: true }, { kg: 20, reps: 40 }] }]);
    const b = by(d).carry;
    expect(b.pct).toBeCloseTo(20 / 28, 5); // the warm-up doesn't count; the front carry is only 20/55
    expect(b.best).toBe('20 kg · 40 s (goblet carry)');
    expect(b.target).toBe('Goblet carry 28 kg for 40 s, half of Sam\'s weight');
    expect(b.exerciseId).toBe('Goblet_Carry');
    add(d, '2026-03-06', [{ exerciseId: 'Goblet_Carry', sets: [{ kg: 28, reps: 45 }] }]);
    expect(by(d).carry).toMatchObject({ done: true, pct: 1 });
  });

  it('counts a Romanian deadlift at 1.1× bodyweight, and a sumo deadlift like a deadlift', () => {
    const d = emptyData();
    weighed(d, 66); // deadlift target 99 kg, RDL 72.6 kg
    add(d, '2026-03-02', [ex('Barbell_Deadlift', 60, 5), ex('Romanian_Deadlift', 50, 10)]);
    let b = by(d).deadlift;
    expect(b.exerciseId).toBe('Romanian_Deadlift'); // 66.7 of 72.6 beats 70 of 99
    expect(b.pct).toBeCloseTo((50 * (1 + 10 / 30)) / 72.6, 5);
    expect(b.target).toBe('Romanian deadlift 72.6 kg, 1.1× your bodyweight');
    expect(b.best).toBe('66.7 kg estimated 1RM (Romanian deadlift)');
    expect(b.also).toEqual(['deadlift', 'sumo deadlift', 'kettlebell deadlift']);
    add(d, '2026-03-09', [ex('Romanian_Deadlift', 55, 10)]);
    expect(by(d).deadlift).toMatchObject({ done: true, pct: 1 });
    const e = emptyData();
    weighed(e, 66);
    add(e, '2026-03-02', [ex('Sumo_Deadlift', 100, 1)]);
    expect(by(e).deadlift).toMatchObject({ done: true, exerciseId: 'Sumo_Deadlift' });
  });

  it('counts a back squat with their weight for 5', () => {
    const d = emptyData();
    add(d, '2026-03-02', [ex('Barbell_Squat', 50, 5)]);
    let b = by(d).goblet;
    expect(b.title).toBe('Squat');
    expect(b.exerciseId).toBe('Barbell_Squat');
    expect(b.target).toBe('Back squat 55 kg × 5, Sam\'s weight');
    expect(b.pct).toBeCloseTo(50 / 55, 5);
    expect(b.best).toBe('50 kg × 5 (back squat)');
    add(d, '2026-03-04', [ex('Barbell_Squat', 60, 4)]);
    expect(by(d).goblet.done).toBe(false); // heavier, but not 5 reps
    add(d, '2026-03-06', [ex('Barbell_Squat', 55, 5)]);
    expect(by(d).goblet).toMatchObject({ done: true, pct: 1 });
  });

  it('counts a kettlebell deadlift as a deadlift, which tops out with the kettlebells', () => {
    const d = emptyData();
    weighed(d, 66); // target 99 kg
    add(d, '2026-03-02', [ex('Kettlebell_Deadlift', 24, 10)]);
    const b = by(d).deadlift;
    expect(b.exerciseId).toBe('Kettlebell_Deadlift');
    expect(b.pct).toBeCloseTo((24 * (1 + 10 / 30)) / 99, 5);
    expect(b.best).toBe('32 kg estimated 1RM (kettlebell deadlift)');
    expect(b.target).toBe('Kettlebell deadlift, counted as a deadlift: 99 kg, 1.5× your bodyweight');
    add(d, '2026-03-04', [ex('Kettlebell_Deadlift', 32, 20)]);
    expect(by(d).deadlift.pct).toBeCloseTo((32 * (1 + 12 / 30)) / 99, 5); // reps past 12 don't inflate it
    add(d, '2026-03-06', [ex('Romanian_Deadlift', 60, 8)]);
    expect(by(d).deadlift.exerciseId).toBe('Romanian_Deadlift'); // 76 of 72.6 beats 44.8 of 99
  });

  it("doesn't count the leg press or farmer's walk", () => {
    const d = emptyData();
    weighed(d, 66);
    add(d, '2026-03-02', [ex('Leg_Press', 200, 10), { exerciseId: 'Farmers_Walk', sets: [{ kg: 40, reps: 60 }] }]);
    const b = by(d);
    expect([b.deadlift.pct, b.goblet.pct, b.carry.pct]).toEqual([0, 0, 0]);
    expect([b.deadlift.best, b.goblet.best, b.carry.best]).toEqual([null, null, null]);
  });

  it('has its exercises in the catalog', () => {
    const exMap = exerciseMap(emptyData());
    expect(exMap.get('Front_Carry')).toMatchObject({ hold: true, pattern: 'carry', group: 'Core', images: ['ex/Front_Carry/0.svg', 'ex/Front_Carry/1.svg'] });
    expect(exMap.get('Front_Carry')!.loadFactor).toBeUndefined(); // one load, logged as the total
    expect(exMap.get('Goblet_Squat')).toMatchObject({ pattern: 'squat', group: 'Legs', primaryMuscles: ['Quadriceps', 'Glutes'] });
    expect(exMap.get('Goblet_Squat')!.loadFactor).toBeUndefined();
    expect(exMap.get('Goblet_Carry')).toMatchObject({ hold: true, pattern: 'carry', group: 'Core', equipment: 'Dumbbell', images: ['ex/Goblet_Carry/0.jpg'] });
    expect(exMap.get('Goblet_Carry')!.loadFactor).toBeUndefined(); // one dumbbell, logged as itself
    expect(searchExercises(allExercises(emptyData()), 'mancuerna al pecho')[0].id).toBe('Goblet_Carry');
    expect(searchExercises(allExercises(emptyData()), 'goblet carry')[0].id).toBe('Goblet_Carry');
    expect(exMap.get('Kettlebell_Deadlift')).toMatchObject({ pattern: 'hinge', group: 'Legs', equipment: 'Kettlebell', primaryMuscles: ['Glutes', 'Hamstrings'], images: ['ex/Kettlebell_Deadlift/0.svg', 'ex/Kettlebell_Deadlift/1.svg'] });
    expect(exMap.get('Kettlebell_Deadlift')!.loadFactor).toBeUndefined(); // one kettlebell, logged as itself
    for (const q of ['kettlebell deadlift', 'single kettlebell deadlift', 'peso muerto con kettlebell', 'peso muerto con pesa rusa']) {
      expect(searchExercises(allExercises(emptyData()), q)[0].id).toBe('Kettlebell_Deadlift');
    }
  });
});

describe('sex-specific health', () => {
  it('estimates max heart rate for women with the Gulati formula', () => {
    expect(hardHeartRate(30, 'female')).toBe(135); // 75% of 206 − 0.88 × 30
    expect(hardHeartRate(50, 'female')).toBe(122);
    expect(hardHeartRate(30, 'male')).toBe(140);
    expect(hardHeartRate(30, 'other')).toBe(140);
    const trophy = (sex: 'male' | 'female') => {
      const d = emptyData();
      d.profile.birthYear = 1996;
      d.profile.sex = sex;
      add(d, '2026-03-02', [ex('Leg_Press', 50, 10)], { watch: { durationMin: 50, avgHr: 137 } });
      return game(d).unlockedIds.has('hab-heart');
    };
    expect(trophy('female')).toBe(true); // 137 bpm is hard work for a woman of 30
    expect(trophy('male')).toBe(false);
  });

  it('sets a smaller lean-gain pace for women, and the same cut', () => {
    expect([0.4, 1.0, 1.4, 2.0].map((pct) => rateBand('gain', pct, 'female'))).toEqual(['ok', 'good', 'ok', 'high']);
    expect(rateBand('gain', 1.4, 'male')).toBe('good');
    expect(rateBand('gain', 1.4)).toBe('good');
    expect(rateBand('cut', -3, 'female')).toBe(rateBand('cut', -3, 'male'));
  });

  it('reads body fat against healthy ranges by sex and age (Gallagher 2000)', () => {
    expect([19, 25, 35, 40].map((bf) => bodyFatBand(bf, 'female', 30)?.band)).toEqual(['low', 'healthy', 'high', 'very high']);
    expect(bodyFatBand(25, 'female', 30)!.healthy).toEqual([21, 33]);
    expect(bodyFatBand(22, 'female', 45)!.band).toBe('low'); // the range moves up with age
    expect([7, 12, 22, 26].map((bf) => bodyFatBand(bf, 'male', 30)?.band)).toEqual(['low', 'healthy', 'high', 'very high']);
    expect(bodyFatBand(12, 'male', 65)!.band).toBe('low');
    expect(bodyFatBand(25, 'female', null)!.band).toBe('healthy'); // no birth year: read as an adult of 30
    expect(bodyFatBand(25, 'female', 17)).toBeNull(); // the ranges are for adults
    expect(bodyFatBand(25, 'other', 30)).toBeNull();
  });

  it('gives women plain FFMI with their own marks', () => {
    const w = (date: string, kg: number, extra: Partial<WeightEntry> = {}): WeightEntry => ({ id: `w${date}`, updatedAt: 1, date, kg, ...extra });
    const c = compositionAt([w('2026-11-02', 58, { waistCm: 70, hipCm: 95, neckCm: 32 })], { sex: 'female', heightCm: 165 })!;
    expect(c.bf).toBeCloseTo(navyBodyFat('female', 165, { waistCm: 70, hipCm: 95, neckCm: 32 })!, 5);
    expect(c.ffmi).toBeCloseTo(c.leanKg / 1.65 ** 2, 5); // not adjusted to 1.80 m
    expect(ffmiOf(50, 165, false)).toBeCloseTo(50 / 1.65 ** 2, 5);
    expect([15, 17, 19, 24.5].map((f) => ffmiLabel(f, FFMI_MARKS.female))).toEqual(['about average', 'trained', 'well trained', 'near the natural limit']);
    expect(ffmiLabel(21, FFMI_MARKS.male)).toBe('trained');
  });

  it('asks each body for the measurements that mean something on it', () => {
    expect(measuresFor('female')).toEqual(['waistCm', 'hipCm', 'neckCm', 'armCm', 'thighCm']);
    expect(measuresFor('male')).toEqual(['waistCm', 'neckCm', 'armCm', 'chestCm']);
    expect(measuresFor('')).toHaveLength(6);
  });

  it('judges a woman\'s gain on her own pace', () => {
    const es: WeightEntry[] = [];
    for (let k = 0; k <= 9; k++) es.push({ id: `w${k}`, updatedAt: 1, date: addDays('2026-09-07', 7 * k), kg: 60 + (0.75 * k) / 9 }, { id: `t${k}`, updatedAt: 1, date: addDays('2026-09-10', 7 * k), kg: 60 + (0.75 * k) / 9 });
    const phase = { type: 'gain' as const, start: '2026-09-07' };
    const her = phaseSummary(es, phase, { sex: 'female', heightCm: 165 }, '2026-11-12');
    const him = phaseSummary(es, phase, { sex: 'male', heightCm: 165 }, '2026-11-12');
    expect(her.rate!.pctPerMonth).toBeCloseTo(0.6, 1); // about 0.36 kg a month at 60 kg
    expect([her.band, him.band]).toEqual(['good', 'ok']); // on pace for her, a little slow for him
  });
});

describe('glutes and lower body', () => {
  const exMap = exerciseMap(emptyData());
  const NEW = ['Hip_Thrust_Machine', 'Glute_Kickback_Machine', 'Butt_Lift_Bridge', 'Single_Leg_Glute_Bridge', 'Glute_Kickback', 'One-Arm_Kettlebell_Swings',
    'Split_Squat_with_Dumbbells', 'Dumbbell_Rear_Lunge', 'Dumbbell_Step_Ups', 'Plie_Dumbbell_Squat', 'Kettlebell_One-Legged_Deadlift', 'Sumo_Deadlift'];

  it('are in the catalog, all crediting the glutes as a main muscle', () => {
    for (const id of NEW) expect(exMap.get(id)?.primaryMuscles, id).toContain('Glutes');
    expect(BUILTIN.filter((e) => e.group === 'Glutes').length).toBeGreaterThanOrEqual(10);
  });

  it('log the way you lift them', () => {
    expect(exMap.get('Split_Squat_with_Dumbbells')).toMatchObject({ loadFactor: 2, pattern: 'lunge' }); // one dumbbell, both count
    expect(exMap.get('Plie_Dumbbell_Squat')!.loadFactor).toBeUndefined(); // one dumbbell held between the legs
    expect(exMap.get('Sumo_Deadlift')).toMatchObject({ barKg: 20, pattern: 'hinge' });
    expect(exMap.get('Butt_Lift_Bridge')).toMatchObject({ bwFactor: 0.4, pattern: 'hinge' });
    expect(exMap.get('Hip_Thrust_Machine')).toMatchObject({ pattern: 'hinge', images: ['ex/Hip_Thrust_Machine/0.svg', 'ex/Hip_Thrust_Machine/1.svg'] });
    expect(exMap.get('Knee_Push-Up')).toMatchObject({ bwFactor: 0.49, pattern: 'h-push' }); // Ebben et al. 2011
    expect(exMap.get('Incline_Push-Up')).toMatchObject({ bwFactor: 0.45, pattern: 'h-push' });
  });

  it('can be found by their gym names, in English and Spanish', () => {
    const top = (q: string) => searchExercises(allExercises(emptyData()), q)[0]?.id;
    expect(top('bulgarian')).toBe('Split_Squat_with_Dumbbells');
    expect(top('sentadilla búlgara')).toBe('Split_Squat_with_Dumbbells');
    expect(top('glute drive')).toBe('Hip_Thrust_Machine');
    expect(top('patada de burro')).toBe('Glute_Kickback');
    expect(top('peso muerto sumo')).toBe('Sumo_Deadlift');
    expect(top('flexiones de rodillas')).toBe('Knee_Push-Up');
  });
});
describe('sync through a Remote', () => {
  // Store runs in the browser: give it just enough of one.
  beforeEach(() => {
    const mem = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => void mem.set(k, v),
      removeItem: (k: string) => void mem.delete(k),
    });
    vi.stubGlobal('window', {
      setTimeout: (fn: () => void, ms: number) => setTimeout(fn, ms),
      clearTimeout: (t: ReturnType<typeof setTimeout>) => clearTimeout(t),
      addEventListener: () => {},
      removeEventListener: () => {},
    });
    vi.stubGlobal('document', { addEventListener: () => {}, removeEventListener: () => {}, visibilityState: 'visible' });
    vi.stubGlobal('navigator', { onLine: true });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  const weighIn = (id: string, kg: number) => ({ id, date: '2026-11-20', kg, updatedAt: 1 });
  const withWeights = (...ws: ReturnType<typeof weighIn>[]) => JSON.stringify({ ...emptyData(), weights: ws });
  const kgs = (text?: string) => (JSON.parse(text ?? '{}').weights ?? []).map((w: { kg: number }) => w.kg).sort();
  async function opened(remote: ReturnType<typeof memoryRemote>) {
    const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    const store = new Store(key, remote);
    await store.open();
    return store;
  }

  it('creates the data on first sync', async () => {
    const remote = memoryRemote();
    const store = await opened(remote);
    expect(remote.saves).toBe(1);
    expect(JSON.parse(remote.text!).sessions).toEqual([]);
    expect(store.getState().status).toBe('synced');
    store.dispose();
  });

  it('loads what was saved and saves edits on top', async () => {
    const remote = memoryRemote(withWeights(weighIn('a', 80)));
    const store = await opened(remote);
    expect(store.getState().data.weights.map((w) => w.kg)).toEqual([80]);
    store.update((d) => void d.weights.push(weighIn('b', 81)), 'Weigh-in');
    await store.syncNow();
    expect(kgs(remote.text)).toEqual([80, 81]);
    expect(store.getState().dirty).toBe(false);
    store.dispose();
  });

  it("merges another device's save instead of overwriting it", async () => {
    const remote = memoryRemote(withWeights(weighIn('a', 80)));
    const store = await opened(remote);
    remote.otherDeviceSaves(withWeights(weighIn('a', 80), weighIn('phone', 79)));
    store.update((d) => void d.weights.push(weighIn('laptop', 82)), 'Weigh-in');
    await store.syncNow();
    expect(kgs(remote.text)).toEqual([79, 80, 82]);
    expect(store.getState().data.weights.map((w) => w.kg).sort()).toEqual([79, 80, 82]);
    expect(store.getState().status).toBe('synced');
    store.dispose();
  });

  it('stops retrying when the credentials are rejected', async () => {
    const remote = memoryRemote(withWeights());
    const store = await opened(remote);
    let tries = 0;
    remote.save = async () => {
      tries++;
      throw new AuthError('Rejected', 401);
    };
    vi.useFakeTimers();
    store.update((d) => void d.weights.push(weighIn('b', 81)), 'Weigh-in');
    await store.syncNow();
    await vi.advanceTimersByTimeAsync(120_000);
    expect(tries).toBe(1);
    expect(store.getState()).toMatchObject({ status: 'error', dirty: true, error: 'Rejected' });
    store.dispose();
  });

  it('syncs and merges the same way when everything is sealed', async () => {
    const { dataKey } = await createAccountKeys('sam@example.com', 'a long passphrase', 1000);
    const inner = memoryRemote();
    const store = await opened(sealedRemote(inner, dataKey) as ReturnType<typeof memoryRemote>);
    store.update((d) => void d.weights.push(weighIn('a', 80)), 'Weigh-in');
    await store.syncNow();
    expect(inner.text).not.toContain('weights');
    // Another device, with the same key, saves in between.
    const other = sealedRemote(inner, dataKey);
    const now = await other.load();
    const theirs = JSON.parse(now!.text);
    theirs.weights.push(weighIn('phone', 79));
    await other.save(JSON.stringify(theirs), now!.version, 'Weigh-in');
    store.update((d) => void d.weights.push(weighIn('laptop', 82)), 'Weigh-in');
    await store.syncNow();
    expect(kgs((await other.load())!.text)).toEqual([79, 80, 82]);
    store.dispose();
  });

  it('reads photos through the remote', async () => {
    const remote = memoryRemote(withWeights());
    const store = await opened(remote);
    await remote.putFile('photos/a.jpg', new Blob(['jpeg']));
    expect(await store.photoUrl('photos/a.jpg')).toMatch(/^blob:/);
    await expect(store.photoUrl('photos/none.jpg')).rejects.toThrow('Photo not found');
    store.dispose();
  });
});

describe('end-to-end encryption', () => {
  const IT = 1000; // PBKDF2 rounds: the real 600,000 would make these slow
  const email = 'sam@example.com';
  const pw = 'a long passphrase';
  const bytes = (t: string) => new TextEncoder().encode(t);
  const text = (b: Uint8Array) => new TextDecoder().decode(b);
  async function opens(key: CryptoKey, sealed: Uint8Array<ArrayBuffer>) {
    return text(await openBytes(key, sealed, 'data'));
  }

  it('turns a password into a login and a wrap key, salted by the email', async () => {
    const a = await passwordKeys(' Sam@Example.com', pw, IT);
    const b = await passwordKeys('sam@example.com', pw, IT);
    const c = await passwordKeys('alex@example.com', pw, IT);
    expect(a.login).toBe(b.login);
    expect(a.login).not.toBe(c.login);
    expect(a.login).not.toBe((await passwordKeys(email, pw + '!', IT)).login);
    expect(a.wrap.extractable).toBe(false);
  });

  it('opens the data key with the password or the recovery key, and nothing else', async () => {
    const acc = await createAccountKeys(email, pw, IT);
    expect(acc.dataKey.extractable).toBe(false);
    expect(acc.login).toBe((await passwordKeys(email, pw, IT)).login);
    const sealed = await sealBytes(acc.dataKey, bytes('80 kg'), 'data');
    expect(await opens(await openWithPassword(acc.bundle, email, pw), sealed)).toBe('80 kg');
    expect(await opens(await openWithRecovery(acc.bundle, acc.recoveryKey), sealed)).toBe('80 kg');
    await expect(openWithPassword(acc.bundle, email, 'a long passphrasE')).rejects.toThrow(WrongKeyError);
    await expect(openWithPassword(acc.bundle, 'alex@example.com', pw)).rejects.toThrow(WrongKeyError);
    await expect(openWithRecovery(acc.bundle, newRecoveryKey())).rejects.toThrow(WrongKeyError);
    expect(JSON.stringify(acc.bundle)).not.toContain(acc.login);
  });

  it('formats recovery keys and reads them back however they were saved', async () => {
    const key = newRecoveryKey();
    expect(key).toMatch(/^([0-9A-HJKMNP-TV-Z]{4}-){7}[0-9A-HJKMNP-TV-Z]{4}$/);
    expect(newRecoveryKey()).not.toBe(key);
    expect(isRecoveryKey(key.toLowerCase().replace(/-/g, ' '))).toBe(true);
    expect(isRecoveryKey(key.replace(/0/g, 'O').replace(/1/g, 'l'))).toBe(true);
    expect(isRecoveryKey('ABCD-EFGH')).toBe(false);
    expect(isRecoveryKey(key.replace(/.$/, 'U'))).toBe(false);
    const acc = await createAccountKeys(email, pw, IT);
    const typed = acc.recoveryKey.toLowerCase().replace(/-/g, '').replace(/0/g, 'o');
    await expect(openWithRecovery(acc.bundle, typed)).resolves.toBeDefined();
  });

  it('a new password keeps the data and the recovery key', async () => {
    const acc = await createAccountKeys(email, pw, IT);
    const sealed = await sealBytes(acc.dataKey, bytes('80 kg'), 'data');
    const next = await rewrapPassword(acc.bundle, { email, password: pw }, { email, password: 'another passphrase' }, IT);
    expect(next.login).toBe((await passwordKeys(email, 'another passphrase', IT)).login);
    await expect(openWithPassword(next.bundle, email, pw)).rejects.toThrow(WrongKeyError);
    expect(await opens(await openWithPassword(next.bundle, email, 'another passphrase'), sealed)).toBe('80 kg');
    expect(await opens(await openWithRecovery(next.bundle, acc.recoveryKey), sealed)).toBe('80 kg');
    await expect(rewrapPassword(acc.bundle, { email, password: 'guess' }, { email, password: 'x' }, IT)).rejects.toThrow(WrongKeyError);
  });

  it('a new email wraps the key again under the new salt', async () => {
    const acc = await createAccountKeys(email, pw, IT);
    const next = await rewrapPassword(acc.bundle, { email, password: pw }, { email: 'sam@new.com', password: pw }, IT);
    await expect(openWithPassword(next.bundle, 'sam@new.com', pw)).resolves.toBeDefined();
    await expect(openWithPassword(next.bundle, email, pw)).rejects.toThrow(WrongKeyError);
  });

  it('a forgotten password is reset with the recovery key', async () => {
    const acc = await createAccountKeys(email, pw, IT);
    const sealed = await sealBytes(acc.dataKey, bytes('80 kg'), 'data');
    const next = await rewrapPassword(acc.bundle, { recoveryKey: acc.recoveryKey }, { email, password: 'a fresh passphrase' }, IT);
    expect(await opens(await openWithPassword(next.bundle, email, 'a fresh passphrase'), sealed)).toBe('80 kg');
    await expect(rewrapPassword(acc.bundle, { recoveryKey: newRecoveryKey() }, { email, password: 'x' }, IT)).rejects.toThrow(WrongKeyError);
  });

  it('a new recovery key retires the old one', async () => {
    const acc = await createAccountKeys(email, pw, IT);
    const next = await replaceRecoveryKey(acc.bundle, email, pw);
    expect(next.recoveryKey).not.toBe(acc.recoveryKey);
    await expect(openWithRecovery(next.bundle, acc.recoveryKey)).rejects.toThrow(WrongKeyError);
    await expect(openWithRecovery(next.bundle, next.recoveryKey)).resolves.toBeDefined();
    await expect(openWithPassword(next.bundle, email, pw)).resolves.toBeDefined();
  });

  it('a sealed remote stores nothing readable, and refuses the wrong key or a swapped file', async () => {
    const { dataKey } = await createAccountKeys(email, pw, IT);
    const inner = memoryRemote();
    const remote = sealedRemote(inner, dataKey);
    const v1 = await remote.save('{"bodyweight":"80 kg"}', undefined, 'Sync');
    expect(inner.text).not.toContain('80 kg');
    expect((await remote.load())!.text).toBe('{"bodyweight":"80 kg"}');
    await expect(remote.save('{}', undefined, 'Sync')).rejects.toThrow(ConflictError);
    await remote.save('{"bodyweight":"81 kg"}', v1, 'Sync');

    await remote.putFile('photos/a.jpg', new Blob(['a photo of the machine']));
    const stored = new Uint8Array(await (await inner.getFile('photos/a.jpg'))!.arrayBuffer());
    expect(text(stored)).not.toContain('machine');
    expect(await (await remote.getFile('photos/a.jpg'))!.text()).toBe('a photo of the machine');
    expect(await remote.getFile('photos/none.jpg')).toBeNull();

    const other = (await createAccountKeys('alex@example.com', pw, IT)).dataKey;
    await expect(sealedRemote(inner, other).load()).rejects.toThrow(WrongKeyError);
    await inner.putFile('photos/b.jpg', (await inner.getFile('photos/a.jpg'))!);
    await expect(remote.getFile('photos/b.jpg')).rejects.toThrow(WrongKeyError);
  });
});

describe('account passwords', () => {
  it('asks for 12+ characters and not the email', async () => {
    const { passwordProblem } = await import('./account');
    expect(passwordProblem('short one')).toMatch(/12 characters/);
    expect(passwordProblem('sam@example.com', 'Sam@Example.com')).toMatch(/email/);
    expect(passwordProblem('a long passphrase', 'sam@example.com')).toBeNull();
  });
});

describe("Bro's gym (prototype)", () => {
  const exMap = exerciseMap(emptyData());
  const station = (id: string) => stationFor(exMap.get(id)!);
  const latDays = () => {
    const d = emptyData();
    // 3 medal points a workout on the pulldown (always a beat); the face pull repeats, so stays under Bronze.
    for (let i = 0; i < 4; i++) add(d, `2026-01-0${i + 1}`, [ex('Wide-Grip_Lat_Pulldown', 40 + i * 5, 10), ex('Face_Pull', 15, 10)]);
    return d;
  };

  it('lays floor pieces, paint and machines in layers that only collide with themselves', () => {
    const tiles: Placed = { uid: 'r', item: 'zone-rubber', color: 0, rot: 0, x: 0, z: 0 };
    const word: Placed = { uid: 'w', item: 'paint-legs', color: 0, rot: 0, x: 0, z: 1 };
    const rack: Placed = { uid: 'k', item: 'station-rack', color: 0, rot: 0, x: 0, z: 0 };
    expect(fits(word, [tiles, rack], 10)).toBe(true); // painted on the tiles, under the rack
    expect(fits(rack, [tiles, word], 10)).toBe(true);
    expect(fits({ ...word, uid: 'w2', x: 2 }, [word], 10)).toBe(false);
    expect(fits({ ...word, uid: 'w2', z: 2 }, [word], 10)).toBe(true);
    expect(fits({ ...tiles, uid: 'r2', x: 2 }, [tiles], 10)).toBe(false);
    expect(fits({ ...word, rot: 1, x: 9, z: 7 }, [], 10)).toBe(true); // turned, a word is a tile wide
    // Every zone has its word in the shop, and every machine's zone has one.
    for (const z of Object.keys(ZONES)) expect(def(`paint-${z}`)).toMatchObject({ mount: 'paint', zone: z, section: 'Zones' });
    for (const i of ITEMS.filter((x) => x.zone)) expect(ZONES[i.zone!]).toBeDefined();
    expect(def('station-legpress').zone).toBe('legs');
    expect(def('station-cable').zone).toBeUndefined();
  });

  it('brings a new machine in beside the word for its zone, facing it, and never moves what is placed', () => {
    const d = latDays(); // earns the lat pulldown, a pull machine
    const e = earnedFrom(game(d), exerciseMap(d));
    const withWord = (word: Placed) => syncRoom({ ...emptyRoom(), purchases: [{ id: word.uid, item: word.item, price: 15 }], placed: [word], seen: [word.uid] }, e);
    // With no word, machines line the walls.
    expect(syncRoom(emptyRoom(), e).placed.find((p) => p.item === 'station-pulldown')).toMatchObject({ x: 0, rot: 1 });
    // A PULL word reading from the front: the machine stands behind it, over the letters, and faces it.
    const pull: Placed = { uid: 'w', item: 'paint-pull', color: 0, rot: 0, x: 1, z: 7 };
    let r = withWord(pull);
    let m = r.placed.find((p) => p.item === 'station-pulldown')!;
    expect(m.rot).toBe(0);
    expect(m.z + 2).toBeLessThanOrEqual(pull.z);
    expect(m.x).toBeGreaterThanOrEqual(pull.x);
    expect(m.x).toBeLessThan(pull.x + 3);
    expect(r.placed.find((p) => p.uid === 'w')).toEqual(pull);
    // Turned a quarter, the letters point left, so the machine stands to its left, turned the same way.
    const turned: Placed = { ...pull, rot: 1, x: 6, z: 2 };
    r = withWord(turned);
    m = r.placed.find((p) => p.item === 'station-pulldown')!;
    expect(m.rot).toBe(1);
    expect(m.x + 2).toBeLessThanOrEqual(turned.x);
    // A word for another zone changes nothing.
    r = withWord({ ...pull, item: 'paint-legs' });
    expect(r.placed.find((p) => p.item === 'station-pulldown')).toMatchObject({ x: 0, rot: 1 });
    // Bought cardio machines go to CARDIO the same way, and without it to the corner by the window, as decor does.
    const cardio: Placed = { uid: 'c', item: 'paint-cardio', color: 0, rot: 0, x: 2, z: 6 };
    const tread = findSpot('t', 'treadmill', [cardio], 10)!;
    expect(tread.z + 2).toBeLessThanOrEqual(cardio.z);
    expect([tread.x >= 2, tread.x <= 4]).toEqual([true, true]);
    expect(findSpot('t', 'treadmill', [], 10)).toMatchObject({ x: 9, z: 0 });
    expect(def('treadmill').earn).toBeUndefined(); // decor you buy: no medals for cardio
  });

  it('keeps something only a newer build knows exactly where it is, taking no space', () => {
    const d = latDays();
    const e = earnedFrom(game(d), exerciseMap(d));
    const bought: Placed = { uid: 'g', item: 'zone-sauna', color: 1, rot: 0, x: 0, z: 0 };
    const earnedLater: Placed = { uid: 'station-sled', item: 'station-sled', color: 0, rot: 2, x: 0, z: 1 };
    const r = syncRoom({ ...emptyRoom(), purchases: [{ id: 'g', item: 'zone-sauna', price: 30 }], placed: [bought, earnedLater], seen: ['g', 'station-sled'] }, e);
    expect(r.placed.find((p) => p.uid === 'g')).toEqual(bought);
    expect(r.placed.find((p) => p.uid === 'station-sled')).toEqual(earnedLater);
    expect(outNow(r.placed, e).some((p) => p.uid === 'g' || p.uid === 'station-sled')).toBe(false);
    expect(stored(r, e).some((c) => c.uid === 'g')).toBe(false);
    // Its tiles are free here: the pulldown takes the first spot on the left wall.
    expect(r.placed.find((p) => p.item === 'station-pulldown')).toMatchObject({ x: 0, z: 0 });
    // Synced again, nothing changes, so nothing is saved.
    expect(sameRoom(syncRoom(r, e), r)).toBe(true);
  });

  it('turns one-tile things by eighths and everything else by quarters', () => {
    expect(turnStep(def('torch'))).toBe(0.5);
    for (const it of ITEMS.filter((i) => i.mount === 'floor' && (i.w > 1 || i.d > 1))) expect(turnStep(it)).toBe(1);
    // A diagonal torch still fills just its own tile.
    expect(footprint(def('torch'), 0.5)).toEqual([1, 1]);
    const torch: Placed = { uid: 't', item: 'torch', color: 0, rot: 1.5, x: 0, z: 0 };
    expect(fits(torch, [], 10)).toBe(true);
    expect(fits({ ...torch, uid: 'u' }, [torch], 10)).toBe(false);
  });

  it('brings Christmas out from 1 December to 6 January, and packs it away in its spot', () => {
    expect(['2026-11-30', '2026-12-01', '2026-12-25', '2027-01-06', '2027-01-07', '2027-07-01'].map(seasonOn)).toEqual([null, 'xmas', 'xmas', 'xmas', null, null]);
    const g = computeGame(emptyData(), exMap);
    const dec = earnedFrom(g, exMap, '2026-12-03');
    const jan = earnedFrom(g, exMap, '2027-01-07');
    expect([dec.season, jan.season]).toEqual(['xmas', null]);
    // Out of season the free tree waits: not placed and not marked as seen, so it comes out in December.
    const july = syncRoom(emptyRoom(), earnedFrom(g, exMap, '2026-07-01'));
    expect(july.placed.some((p) => p.item === 'xmas-tree')).toBe(false);
    expect(july.seen).not.toContain('xmas-tree');
    const december = syncRoom(july, dec);
    const tree = december.placed.find((p) => p.item === 'xmas-tree')!;
    expect(tree).toBeDefined();
    // In January it's packed away: still saved where it stood, but out of the floor plan and out of storage.
    const january = syncRoom(december, jan);
    expect(january.placed.find((p) => p.uid === tree.uid)).toEqual(tree);
    expect(outNow(january.placed, jan).some((p) => p.uid === tree.uid)).toBe(false);
    expect(stored(january, jan).some((c) => c.uid === tree.uid)).toBe(false);
    expect([inSeason('santa', null), inSeason('santa', 'xmas'), inSeason('lamp', null)]).toEqual([false, true, true]);
    // Something new on its tile meanwhile keeps it; the tree comes back somewhere else next December.
    const squatter: Placed = { uid: 'c', item: 'plant-cactus', color: 0, rot: 0, x: tree.x, z: tree.z };
    const taken = { ...january, purchases: [...january.purchases, { id: 'c', item: 'plant-cactus', price: 15 }], placed: [...january.placed, squatter], seen: [...january.seen, 'c'] };
    const back = syncRoom(taken, dec).placed;
    expect(back.find((p) => p.uid === 'c')).toMatchObject({ x: tree.x, z: tree.z });
    const moved = back.find((p) => p.uid === tree.uid)!;
    expect([moved.x, moved.z]).not.toEqual([tree.x, tree.z]);
  });

  it('lights the room by the clock, and keeps a switched-off lamp off', () => {
    expect([0, 4, 5, 6, 7, 12, 17, 18, 20, 21, 23].map(dayTime)).toEqual(['night', 'night', 'dusk', 'dusk', 'day', 'day', 'day', 'dusk', 'dusk', 'night', 'night']);
    const lamp: Placed = { uid: 'l', item: 'lamp', color: 0, rot: 0, x: 3, z: 3 };
    expect(switched(lamp)).toEqual({ ...lamp, off: true });
    expect(switched(switched(lamp))).toEqual(lamp); // on again, with no field left behind
    expect(SWITCHABLE.has('lamp') && SWITCHABLE.has('neon')).toBe(true);
    // Re-placed when it no longer fits (here, a smaller room), it stays off.
    const e = earnedFrom(computeGame(emptyData(), exMap), exMap);
    const r = { ...emptyRoom(), purchases: [{ id: 'l', item: 'lamp', price: 30 }], placed: [{ ...lamp, x: 40, off: true }], seen: ['l'] };
    expect(syncRoom(r, e).placed.find((p) => p.uid === 'l')?.off).toBe(true);
  });

  it('sells a pink corner, with the reformer and the yoga mat in the core zone', () => {
    const pink = ITEMS.filter((i) => i.section === 'Pink');
    expect(pink.map((i) => i.id).sort()).toEqual(['boba', 'neon-heart', 'pastel-dbs', 'reformer', 'rug-heart', 'selfie-mirror', 'tulips', 'yoga']);
    for (const i of pink) expect([i.price > 0, i.earn, i.colors.length > 1], i.id).toEqual([true, undefined, true]);
    expect([def('reformer').zone, def('yoga').zone]).toEqual(['core', 'core']);
    expect(SWITCHABLE.has('selfie-mirror') && SWITCHABLE.has('neon-heart')).toBe(true);
    // With CORE painted, a new reformer arrives beside it, as a machine would.
    const core: Placed = { uid: 'w', item: 'paint-core', color: 0, rot: 0, x: 3, z: 6 };
    const reformer = findSpot('r', 'reformer', [core], 10)!;
    expect(reformer.z + footprint(def('reformer'), reformer.rot)[1]).toBeLessThanOrEqual(core.z);
    expect([reformer.x >= 3, reformer.x <= 5]).toEqual([true, true]);
    // Bro's new clothes are bought, never earned, and pink joins colours that keep their old order.
    for (const id of ['bow', 'cat-ears', 'flower-crown', 'heart-shades', 'cat-eye', 'scrunchies', 'tutu']) expect([def(id).mount, def(id).price > 0, def(id).earn], id).toEqual(['wear', true, undefined]);
    expect(def('cap').colors.slice(0, 4)).toEqual(['#e5484d', '#3a3d44', '#7cc6ff', '#c3f73a']);
  });

  it('dresses Bro around the app as in his gym, all but his hands', () => {
    expect(broWear(undefined)).toEqual({ band: '#c3f73a' });
    const room: RoomData = { ...emptyRoom(), wear: { head: 'bow', face: 'heart-shades', hands: 'scrunchies', waist: 'tutu' }, colors: { band: 1, bow: 3 } };
    expect(broWear(room, '2026-07-01')).toEqual({
      band: def('band').colors[1], head: ['bow', def('bow').colors[3]], face: ['heart-shades', def('heart-shades').colors[0]], waist: ['tutu', def('tutu').colors[0]],
    });
    // The Santa hat waits for Christmas, as in the gym. Something only a newer build knows, or in the wrong
    // slot, is left off.
    const odd = { ...room, wear: { head: 'santa', face: 'tiara', waist: 'cap' } };
    expect(broWear(odd, '2026-07-01')).toEqual({ band: def('band').colors[1] });
    expect(broWear(odd, '2026-12-24').head).toEqual(['santa', '#e5484d']);
  });

  it('gives every catalog exercise a machine, except the benchmarks', () => {
    for (const e of BUILTIN) expect(stationFor(e) === null).toBe(!!e.benchmark);
    expect(station('Leg_Press')).toBe('legpress');
    expect(station('Calf_Press_On_The_Leg_Press_Machine')).toBe('legpress');
    expect(station('Wide-Grip_Lat_Pulldown')).toBe('pulldown');
    expect(station('Straight-Arm_Pulldown')).toBe('cable');
    expect(station('Seated_Cable_Rows')).toBe('row');
    expect(station('Face_Pull')).toBe('cable');
    expect(station('Triceps_Pushdown_-_Rope_Attachment')).toBe('cable');
    expect(station('Barbell_Bench_Press_-_Medium_Grip')).toBe('bench');
    expect(station('Smith_Machine_Bench_Press')).toBe('bench');
    expect(station('Barbell_Squat')).toBe('rack');
    expect(station('Barbell_Deadlift')).toBe('platform');
    expect(station('Incline_Dumbbell_Press')).toBe('dbbench');
    expect(station('Dumbbell_Bicep_Curl')).toBe('dumbbells');
    expect(station('Butterfly')).toBe('pecdeck');
    expect(station('Reverse_Machine_Flyes')).toBe('pecdeck');
    expect(station('Leg_Extensions')).toBe('legext');
    expect(station('Lying_Leg_Curls')).toBe('legcurl');
    expect(station('Seated_Leg_Curl')).toBe('legcurl');
    expect(station('Thigh_Adductor')).toBe('hip');
    expect(station('Standing_Calf_Raises')).toBe('calf');
    expect(station('Hip_Thrust_Machine')).toBe('legs');
    expect(station('Assisted_Pull-Up_Machine')).toBe('pullup');
    expect(station('Machine_Bench_Press')).toBe('press');
    expect(station('Front_Carry')).toBe('kettlebells');
    // Custom exercises have made-up ids, so the name decides.
    expect(stationFor({ ...exMap.get('Leg_Extensions')!, id: 'c_x1', name: 'Leg curl (Technogym)' })).toBe('legcurl');
  });

  it('loads a bar the way you would: the same plates each side, heaviest first', () => {
    expect(platesPerSide(0)).toEqual([]);
    expect(platesPerSide(7.5)).toEqual([5, 2.5]);
    expect(platesPerSide(45)).toEqual([25, 20]);
    expect(platesPerSide(61.25)).toEqual([25, 25, 10, 1.25]);
    expect(platesPerSide(1)).toEqual([]); // under the smallest plate
  });

  it('puts your heaviest set on each machine', () => {
    const d = emptyData();
    for (let i = 0; i < 4; i++) {
      add(d, `2026-02-0${i + 1}`, [
        ex('Barbell_Bench_Press_-_Medium_Grip', 30 + i * 5, 5),
        ex('Barbell_Squat', 45 + i * 5, 5),
        ex('Barbell_Shrug', 100 + i * 5, 10),
        ex('Leg_Press', 60 + i * 10, 10),
        ex('Leg_Extensions', 20 + i * 5, 10),
        ex('Incline_Dumbbell_Press', 7 + i, 10),
      ]);
    }
    const e = earnedFrom(game(d), exerciseMap(d));
    const look = (id: Parameters<typeof e.stations.get>[0]) => stationLook(e.stations.get(id)!);
    // 45 kg on a 20 kg bar is 12.5 a side.
    expect(look('bench')).toEqual({ tier: 0, side: [10, 2.5] });
    // The rack shows your squat, even though the shrugs went heavier.
    expect(e.stations.get('rack')!.load).toMatchObject({ exerciseId: 'Barbell_Squat', kg: 60, side: [20] });
    // The leg press logs its plates, so half goes on each horn.
    expect(look('legpress').side).toEqual([25, 20]);
    // 35 kg pins seven 5 kg plates of the stack.
    expect(look('legext').pins).toBe(7);
    expect(look('dbbench').kg).toBe(10);
  });

  it("doesn't load assisted, timed or bodyweight sets", () => {
    const d = emptyData();
    for (let i = 0; i < 4; i++) add(d, `2026-02-0${i + 1}`, [ex('Assisted_Pull-Up_Machine', 40 - i * 5, 8)]);
    const s = earnedFrom(game(d), exerciseMap(d)).stations.get('pullup')!;
    expect(s.best.exerciseId).toBe('Assisted_Pull-Up_Machine');
    expect(s.load).toBeUndefined();
  });

  it('earns a machine with its first medal, and shows the best one', () => {
    const d = latDays();
    const e = earnedFrom(game(d), exerciseMap(d));
    const pulldown = e.stations.get('pulldown')!;
    expect(pulldown.best).toMatchObject({ exerciseId: 'Wide-Grip_Lat_Pulldown', tier: 0 });
    expect(pulldown.medals).toHaveLength(1);
    expect(e.owned.has('station-pulldown')).toBe(true);
    expect(e.owned.has('station-cable')).toBe(false); // the face pull stays under Bronze
    expect(e.owned.has('station-rack')).toBe(false);
  });

  it('spends stars without touching the level, and the balance stops at 0', () => {
    const d = latDays();
    const g = game(d);
    expect(balance(g, { ...emptyRoom(), purchases: [{ id: 'p', item: 'plant-cactus', price: 2 }] })).toBe(g.totalStars - 2);
    expect(balance(g, { ...emptyRoom(), purchases: [{ id: 'p', item: 'plant-tree', price: g.totalStars + 50 }] })).toBe(0);
  });

  it('lets furniture stand on rugs and keeps everything else apart', () => {
    const rug: Placed = { uid: 'r', item: 'rug-round', color: 0, rot: 0, x: 2, z: 2 };
    const bench: Placed = { uid: 'b', item: 'bench', color: 0, rot: 0, x: 2, z: 2 };
    expect(fits(bench, [rug], 8)).toBe(true);
    expect(fits({ ...rug, uid: 'r2', x: 3 }, [rug], 8)).toBe(false);
    expect(fits({ ...bench, uid: 'b2', x: 3 }, [bench], 8)).toBe(false);
    expect(fits({ ...bench, x: 7 }, [], 8)).toBe(false); // off the edge
    expect(fits({ ...bench, rot: 1, x: 7 }, [], 8)).toBe(true); // turned, it's one tile wide
    const win: Placed = { uid: 'w', item: 'window', color: 0, rot: 0, x: 0, z: 0, wall: 0 };
    const clock: Placed = { uid: 'c', item: 'clock', color: 0, rot: 0, x: 1, z: 0, wall: 0 };
    expect(fits(clock, [win], 8)).toBe(false);
    expect(fits({ ...clock, wall: 3 }, [win], 8)).toBe(true);
    expect(fits(clock, [bench], 8)).toBe(true); // wall things ignore the floor
  });

  it('brings earned things in once, and something put away stays away', () => {
    const d = latDays();
    const e = earnedFrom(game(d), exerciseMap(d));
    let r = syncRoom(emptyRoom(), e);
    const items = r.placed.map((p) => p.item);
    expect(items).toEqual(expect.arrayContaining(['bro', 'station-pulldown', 'banner', 'torch', 'rug-round', 'window']));
    expect(items).not.toContain('station-rack');
    const bro = r.placed.find((p) => p.item === 'bro')!;
    expect(Math.abs(bro.x - (e.size - 1) / 2)).toBeLessThanOrEqual(0.5);
    for (const p of r.placed) expect(fits(p, r.placed, e.size)).toBe(true);
    r = syncRoom({ ...r, placed: r.placed.filter((p) => p.item !== 'station-pulldown') }, e);
    expect(r.placed.some((p) => p.item === 'station-pulldown')).toBe(false);
    expect(stored(r, e).map((c) => c.item)).toContain('station-pulldown');
  });

  it('moves what a smaller room no longer fits, and drops what you no longer have', () => {
    const e = earnedFrom(game(emptyData()), exMap);
    expect(e.size).toBe(10);
    const r = syncRoom({
      ...emptyRoom(),
      purchases: [{ id: 'p1', item: 'bench', price: 35 }],
      placed: [{ uid: 'p1', item: 'bench', color: 2, rot: 0, x: 11, z: 11 }, { uid: 'station-rack', item: 'station-rack', color: 0, rot: 0, x: 0, z: 0 }],
      seen: ['p1'],
    }, e);
    const bench = r.placed.find((p) => p.uid === 'p1')!;
    expect(fits(bench, r.placed, 10)).toBe(true);
    expect(bench.color).toBe(2);
    expect(r.placed.some((p) => p.item === 'station-rack')).toBe(false);
  });

  it('grows the room with rank, and says how to earn what is locked', () => {
    expect(roomSize(1)).toBe(10);
    expect(roomSize(15)).toBe(11);
    expect(roomSize(500)).toBe(13);
    expect(nextRoom(15)).toMatchObject({ size: 12, rank: 'Seasoned Lifter' });
    expect(nextRoom(45)).toBeUndefined();
    expect(howToEarn(def('crown'))).toBe('Reach level 70');
    expect(howToEarn(def('station-cable'))).toBe('Earn a Bronze medal on a cable exercise');
  });

  it('saves the room on the profile, where an older build keeps it, and merges it on its own clock', () => {
    const room = { ...emptyRoom(), updatedAt: 50, purchases: [{ id: 'p1', item: 'plant-fern', price: 20 }], wallpaper: 'wall-brick' };
    const d = emptyData();
    d.profile = { ...d.profile, updatedAt: 10, room };
    // An older build reads the file through normalizeData and writes the profile back with a spread.
    const old = normalizeData(JSON.parse(JSON.stringify(d)));
    old.profile = { ...old.profile, weeklyGoal: 4, updatedAt: 20 };
    expect(old.profile.room).toEqual(room);
    // A newer room on one phone and a newer profile on the other: both survive, whichever side merges.
    const phone = emptyData();
    phone.profile = { ...d.profile, room: { ...room, updatedAt: 60, wallpaper: 'wall-wood' } };
    for (const m of [mergeData(old, phone), mergeData(phone, old)]) {
      expect(m.profile.weeklyGoal).toBe(4);
      expect(m.profile.room?.wallpaper).toBe('wall-wood');
    }
    // A profile with no room yet takes the other's.
    expect(mergeData(emptyData(), d).profile.room).toEqual(room);
    // A room saved before a field existed opens with it filled in.
    const r = normalizeRoom({ placed: [], wallpaper: 'wall-brick' } as Partial<RoomData>);
    expect(r).toMatchObject({ wallpaper: 'wall-brick', flooring: 'floor-rubber', purchases: [], seen: [], wear: {}, updatedAt: 0 });
    expect(sameRoom(r, { ...r, updatedAt: 99 })).toBe(true);
    expect(sameRoom(r, { ...r, flooring: 'floor-wood' })).toBe(false);
  });

  it('lights the torch from day one, as a spark until the streak reaches 4 weeks', () => {
    const e = earnedFrom(game(emptyData()), exMap);
    expect(e.owned.has('torch')).toBe(true);
    expect(e.flame.name).toBe('Spark');
  });

  it('writes the next workout on the whiteboard, with your last time and its machine', () => {
    const d = latDays();
    expect(nextRoutine(d)).toBeNull();
    expect(boardOf(null)).toBeNull();
    const routine = (id: string, name: string, order: number, ids: string[]): Routine => ({
      id, name, order, updatedAt: 1, exerciseIds: ids, items: ids.map((exerciseId) => ({ exerciseId, sets: 3, reps: '8-12' })),
    });
    d.routines = [routine('b', 'Legs', 2, ['Leg_Press']), routine('a', 'Pull', 1, ['Wide-Grip_Lat_Pulldown', 'Face_Pull'])];
    // Nothing done from a routine yet: the first in the rotation. After Pull, it's Legs, then Pull again.
    expect(nextRoutine({ ...d, sessions: [] })?.id).toBe('a');
    expect(nextRoutine(d)?.id).toBe('b');
    const g = game(d);
    const p = planOf(d.routines[1], activeRoutines(d), g, exMap);
    expect(p.day).toBe(1);
    expect(p.steps.map((s) => s.station)).toEqual(['pulldown', station('Face_Pull')]);
    expect(p.steps[0]).toMatchObject({ last: { date: '2026-01-04', text: '55×10' } });
    expect(planOf(d.routines[0], activeRoutines(d), g, exMap).steps[0].last).toBeUndefined();
    expect(boardOf(p)).toEqual({ title: 'Pull', more: 0, lines: p.steps.map((s) => [s.name, s.target]) });
    add(d, '2026-01-06', [ex('Leg_Press', 100, 10)]);
    expect(nextRoutine(d)?.id).toBe('a');
    // The board holds eight lines. With more than that, the last one says how many are left.
    const long = (n: number) => boardOf({ ...p, steps: Array.from({ length: n }, () => p.steps[0]) })!;
    expect([long(BOARD_LINES).lines.length, long(BOARD_LINES).more]).toEqual([8, 0]);
    expect([long(10).lines.length, long(10).more]).toEqual([7, 3]);
  });

  it('marks this month’s gym days on the calendar, in a week from Monday', () => {
    const d = latDays();
    add(d, '2026-01-04', [ex('Leg_Press', 100, 10)]); // a second one that day is still one day
    add(d, '2026-02-02', [ex('Leg_Press', 100, 10)]);
    add(d, '2026-01-20', [ex('Leg_Press', 100, 10)]).deleted = true;
    // 1 January 2026 is a Thursday.
    expect(monthOf(d, '2026-01-15')).toEqual({ title: 'January', lead: 3, days: 31, done: [1, 2, 3, 4], today: 15 });
    expect(monthOf(d, '2026-02-01')).toMatchObject({ lead: 6, days: 28, done: [], today: 1 }); // a Sunday, and nothing after today
  });

  it('hangs the bell with your first record, and knows the latest', () => {
    const none = game(emptyData());
    expect(earnedFrom(none, exMap).owned.has('pr-bell')).toBe(false);
    expect(latestRecord(none, exMap)).toBeUndefined();
    expect(howToEarn(def('pr-bell'))).toBe('Set your first personal record');
    const d = latDays();
    add(d, '2026-01-10', [ex('Face_Pull', 15, 10)]); // no record
    const g = game(d);
    expect(earnedFrom(g, exMap).owned.has('pr-bell')).toBe(true);
    expect(latestRecord(g, exMap)).toMatchObject({ date: '2026-01-04', pr: { exerciseId: 'Wide-Grip_Lat_Pulldown' }, others: 0 });
  });

  it('puts your best on a machine’s card, in the exercise’s own terms', () => {
    const d = emptyData();
    for (let i = 0; i < 4; i++) {
      add(d, `2026-02-0${i + 1}`, [
        ex('Barbell_Squat', 45 + i * 5, 5), ex('Barbell_Shrug', 100, 10), // the rack's bar shows the squat, so its card does too
        ex('Incline_Dumbbell_Press', 7.5 + i, 10),
        ex('Assisted_Pull-Up_Machine', 40 - i * 5, 8),
        ex('Plank', 0, 30 + i * 10),
      ]);
    }
    const g = game(d), map = exerciseMap(d), at = earnedFrom(g, map).stations;
    const says = (id: Parameters<typeof at.get>[0]) => { const b = bestAt(at.get(id)!, g, map)!; return `${b.value} ${b.unit}`; };
    expect(says('rack')).toBe('60 kg');
    expect(bestAt(at.get('rack')!, g, map)!.exerciseId).toBe('Barbell_Squat');
    expect(says('dbbench')).toBe('10.5 kg each');
    expect(says('pullup')).toBe('25 kg assist');
    expect(says('mat')).toBe('60 s');
    // Every medal has its own metal to show it in.
    expect(MEDAL_COLORS).toHaveLength(MEDALS.length);
    // With added weight on a bodyweight exercise it's what you added, and without any it's the reps.
    const p = emptyData();
    for (let i = 0; i < 4; i++) add(p, `2026-02-0${i + 1}`, [ex('Pullups', 0, 5 + i)]);
    const card = () => { const g2 = game(p); const b = bestAt(earnedFrom(g2, map).stations.get('pullup')!, g2, map)!; return `${b.value} ${b.unit}`; };
    expect(card()).toBe('8 reps');
    add(p, '2026-02-10', [ex('Pullups', 10, 5)]);
    expect(card()).toBe('+10 kg');
  });

  it('says what changed since your last visit, and only the good news', () => {
    const before = earnedFrom(game(emptyData()), exMap);
    const d = latDays();
    const now = earnedFrom(game(d), exMap);
    const was = glimpse(before);
    expect(gymNews(was, before)).toEqual([]);
    const news = gymNews(was, now);
    expect(news.map((x) => x.item)).toEqual(expect.arrayContaining(['station-pulldown', 'pr-bell', 'trophy-shelf']));
    // Everything it offers to show you is something you have.
    for (const x of news) if (x.item) expect(now.owned.has(x.item), x.item).toBe(true);
    expect(gymNews(glimpse(now), now)).toEqual([]);
    // More weight on a machine you already had.
    add(d, '2026-01-06', [ex('Wide-Grip_Lat_Pulldown', 57.5, 10)]);
    const later = earnedFrom(game(d), exMap);
    expect(gymNews(glimpse(now), later).filter((x) => x.icon === '💪').map((x) => x.text)).toEqual([expect.stringMatching(/more weight on the .*: 57\.5 kg\.$/)]);
    // Deleted workouts or changed rules take things away without a word.
    expect(gymNews(glimpse(now), before)).toEqual([]);
    // It's kept as JSON between visits.
    expect(JSON.parse(JSON.stringify(glimpse(now)))).toEqual(glimpse(now));
  });

  it('hangs lights over the pictures, in a layer of their own', () => {
    const poster: Placed = { uid: 'p', item: 'poster-snail', color: 0, rot: 0, x: 4, z: 0, wall: 0 };
    const strip: Placed = { uid: 's', item: 'led-strip', color: 0, rot: 0, x: 4, z: 0, wall: 0 };
    expect(fits(strip, [poster], 10)).toBe(true);
    expect(fits(poster, [strip], 10)).toBe(true);
    expect(fits({ ...strip, uid: 't', item: 'spots', x: 5 }, [strip], 10)).toBe(false);
    expect(fits({ ...strip, uid: 't', item: 'spots', x: 6 }, [strip], 10)).toBe(true);
    // Every light has a switch.
    for (const i of ITEMS.filter((x) => x.section === 'Lights')) expect(SWITCHABLE.has(i.id), i.id).toBe(true);
  });

  it('puts a pet down near Bro, and gives every pet something to say', () => {
    const bro: Placed = { uid: 'bro', item: 'bro', color: 0, rot: 0, x: 5, z: 5 };
    for (const pet of ITEMS.filter((i) => i.section === 'Pets')) {
      const spot = findSpot('p', pet.id, [bro], 10)!;
      expect(Math.hypot(spot.x - bro.x, spot.z - bro.z), pet.id).toBeLessThanOrEqual(1.5);
      expect(PET_LINES[pet.id].length, pet.id).toBeGreaterThanOrEqual(3);
    }
    // What the shop calls new is there to buy, once.
    expect(new Set(NEW_IN_SHOP).size).toBe(NEW_IN_SHOP.length);
    for (const id of NEW_IN_SHOP) expect(def(id).price, id).toBeGreaterThan(0);
  });

  it('gives presents that buy things and count for nothing else', () => {
    const d = latDays();
    const g = game(d);
    const gift = GIFTS.find((x) => x.id === 'holidays-2026')!;
    const room = emptyRoom();
    expect(gift.stars).toBe(50);
    expect(balance(g, room)).toBe(g.totalStars);
    const opened = { ...room, gifts: [{ id: gift.id, stars: gift.stars }] };
    expect(balance(g, opened)).toBe(g.totalStars + 50);
    expect(balance(g, { ...opened, purchases: [{ id: 'p', item: 'pet-cat', price: 50 }] })).toBe(g.totalStars);
    // The level, the stars and what training has earned never see it.
    d.profile = { ...d.profile, room: opened };
    const after = game(d);
    expect([after.totalStars, after.level.level, after.unlocked.length]).toEqual([g.totalStars, g.level.level, g.unlocked.length]);
    expect(earnedFrom(after, exMap)).toEqual(earnedFrom(g, exMap));
    // It survives the room being brought up to date.
    expect(syncRoom(opened, earnedFrom(g, exMap)).gifts).toEqual(opened.gifts);
  });

  it('offers a present once, in the holidays, and keeps it for whoever was already training', () => {
    const at = (iso: string) => new Date(`${iso}T12:00:00`).getTime();
    const s = (createdAt: number, extra: Partial<Session> = {}) => sess('2026-12-20', [], { createdAt, ...extra });
    const offered = (sessions: Session[], date: string, r = emptyRoom()) => giftFor(r, sessions, date)?.id;
    expect(offered([], '2026-12-30')).toBeUndefined();
    expect(offered([], '2026-12-31')).toBe('holidays-2026'); // even on somebody's first day
    expect(offered([], '2027-01-06')).toBe('holidays-2026');
    // Afterwards it still waits for anyone who was here, and isn't for whoever joins later.
    expect(offered([s(at('2026-12-20'))], '2027-03-01')).toBe('holidays-2026');
    expect(offered([s(at('2027-02-10'))], '2027-03-01')).toBeUndefined();
    expect(offered([s(at('2026-05-01'), { estimated: true }), s(at('2027-02-10'))], '2027-03-01')).toBeUndefined();
    expect(offered([], '2027-01-01', { ...emptyRoom(), gifts: [{ id: 'holidays-2026', stars: 50 }] })).toBeUndefined();
  });

  it('keeps a present opened on any phone, once, whichever room is newer', () => {
    const phone = (updatedAt: number, wallpaper: string, gifts?: RoomData['gifts']) => {
      const d = emptyData();
      d.profile = { ...d.profile, updatedAt: 5, room: { ...emptyRoom(), updatedAt, wallpaper, ...(gifts ? { gifts } : {}) } };
      return d;
    };
    const present = [{ id: 'holidays-2026', stars: 50 }];
    for (const [a, b] of [[phone(10, 'wall-brick', present), phone(20, 'wall-wood')], [phone(20, 'wall-wood', present), phone(10, 'wall-brick')], [phone(10, 'wall-brick', present), phone(20, 'wall-wood', present)]]) {
      for (const m of [mergeData(a, b), mergeData(b, a)]) {
        expect(m.profile.room?.wallpaper).toBe('wall-wood'); // the newer room, as always
        expect(m.profile.room?.gifts).toEqual(present);
      }
    }
    expect(mergeData(phone(10, 'wall-brick'), phone(20, 'wall-wood')).profile.room).not.toHaveProperty('gifts');
    // Opened before the room was ever saved.
    const fresh = emptyData();
    fresh.profile = { ...fresh.profile, room: { ...emptyRoom(), gifts: present } };
    expect(mergeData(emptyData(), fresh).profile.room?.gifts).toEqual(present);
  });

  it('sells almost everything, and keeps earning for progress', () => {
    const earned = ITEMS.filter((i) => i.earn && i.id !== 'bro' && !i.season).map((i) => i.id);
    expect(earned.filter((id) => !id.startsWith('station-') && !id.startsWith('poster-')).sort()).toEqual(['banner', 'band', 'board', 'calendar', 'champ-belt', 'crown', 'laurel', 'pr-bell', 'torch', 'trophy-shelf'].sort());
    // Seasons give a little and sell the best: some free, most bought.
    expect(ITEMS.filter((i) => i.season === 'xmas' && i.earn).map((i) => i.id).sort()).toEqual(['santa', 'xmas-tree']);
    expect(ITEMS.filter((i) => i.season === 'xmas' && !i.earn).length).toBeGreaterThanOrEqual(3);
    // Posters: most come with gym visits, and the best few are sold.
    expect(earned.filter((id) => id.startsWith('poster-'))).toHaveLength(POSTERS.filter((p) => p.visits !== undefined).length);
    const sold = ITEMS.filter((i) => i.id.startsWith('poster-') && !i.earn);
    expect(sold.length).toBeGreaterThanOrEqual(3);
    expect(sold.every((i) => i.section === 'Posters' && i.price > 0)).toBe(true);
    for (const i of ITEMS) {
      if (i.earn) expect(i.price, i.id).toBe(0);
      else if (i.id !== 'wall-gym' && i.id !== 'floor-rubber') expect(i.price, i.id).toBeGreaterThan(0); // starters can be bought again
    }
    expect(def('belt').earn).toBeUndefined();
    expect(emptyRoom()).toMatchObject({ wallpaper: 'wall-gym', flooring: 'floor-rubber' });
    expect(def('wall-gym').starter && def('floor-rubber').starter).toBe(true);
  });

  it('fills the trophy cabinet a shelf per Awards group, a ladder of tiers standing once', () => {
    const d = emptyData();
    for (let i = 1; i <= 6; i++) add(d, `2026-03-0${i}`, [ex('Leg_Press', 60 + i * 5, 10)]);
    const g = game(d);
    const cab = trophyCabinet(g);
    expect(cab.map((s) => s.name)).toEqual(TROPHY_GROUPS.map((t) => t.name));
    const inGroups = ACHIEVEMENTS.filter((a) => TROPHY_GROUPS.some((t) => t.categories.includes(a.category)));
    expect(cab.reduce((n, s) => n + s.total, 0)).toBe(inGroups.length);
    // First Rep and Getting Started are one ladder: one sneaker, two tiers, named by the best one.
    const showingUp = cab[0];
    expect(g.unlockedIds.has('visits-1') && g.unlockedIds.has('visits-5')).toBe(true);
    expect(showingUp.shown.filter((t) => t.shape === 'sneaker' && t.tiers === 2)).toHaveLength(1);
    expect(showingUp.shown.find((t) => t.shape === 'sneaker')!.id).toBe('visits-5');
    expect(showingUp.done).toBeGreaterThanOrEqual(2);
    // The spots left show what's still to come: one of each figure, never a ladder you're already on.
    expect(showingUp.next).not.toContain('sneaker');
    expect(new Set(showingUp.next).size).toBe(showingUp.next.length);
    expect(showingUp.next.length).toBeGreaterThan(0);
    for (const sh of cab) expect(sh.shown.length + sh.next.length).toBeLessThanOrEqual(CABINET_SLOTS);
    // Every category on a shelf has its own figure.
    for (const t of TROPHY_GROUPS) expect(new Set(t.categories.map((c) => TROPHY_SHAPES[c])).size).toBe(t.categories.length);
  });

  it('unlocks a poster every so many visits, and hangs only the newest by itself', () => {
    const d = emptyData();
    for (let i = 1; i <= 6; i++) add(d, `2026-03-0${i}`, [ex('Leg_Press', 60, 10)]);
    const e = earnedFrom(game(d), exerciseMap(d));
    expect(e.visits).toBe(6);
    expect(e.owned.has('poster-hang') && e.owned.has('poster-show')).toBe(true);
    expect(e.owned.has('poster-today')).toBe(false);
    expect(nextPoster(6)).toMatchObject({ id: 'today', visits: 10 });
    expect(howToEarn(def('poster-today'))).toBe('Go to the gym 10 times');
    const r = syncRoom(emptyRoom(), e);
    expect(r.placed.some((p) => p.item === 'poster-show')).toBe(true);
    expect(r.placed.some((p) => p.item === 'poster-hang')).toBe(false);
    expect(stored(r, e).map((c) => c.item)).toContain('poster-hang');
    // The milestones only go up, so each poster is a step further, and they carry on past 500.
    expect(VISIT_POSTERS.every((p, i) => i === 0 || p.visits > VISIT_POSTERS[i - 1].visits)).toBe(true);
    expect(nextPoster(500)?.visits).toBeGreaterThan(500);
    expect(POSTERS.every((p) => (p.visits === undefined) !== (p.price === undefined))).toBe(true);
    // A bought poster isn't earned, so it never hangs itself up.
    expect(nextPoster(1e6)).toBeUndefined();
    expect(e.owned.has('poster-mirror')).toBe(false);
  });
});
