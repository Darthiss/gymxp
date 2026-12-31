// Your career as a story: the moments worth remembering, newest first.
import { levelForStars, levelInfo, rankFor, type GameState } from './engine';
import { ACHIEVEMENTS, TROPHY_GROUPS, type AchievementDef, type Rarity, type UnlockedAchievement } from './trophies';

export interface StoryEvent {
  id: string;
  date: string;
  icon: string;
  title: string;
  kind: string; // "New rank", "Epic trophy"…
  sessionId?: string;
  rarity?: Rarity;
  color?: string;
}

const RARITY_NAME: Record<Rarity, string> = { common: 'Trophy', rare: 'Rare trophy', epic: 'Epic trophy', legendary: 'Legendary trophy', mythic: 'Mythic trophy' };

export interface BigMoment { id: string; kind: string; icon: string; title: string; desc?: string; stars?: number; rarity?: Rarity; color?: string }

/** What a save unlocked that deserves the full screen: Epic trophies and above, then a new rank. */
export function bigMoments(before: GameState, after: GameState): BigMoment[] {
  const fresh = after.unlocked.filter((a) => !before.unlockedIds.has(a.id));
  const trophies = (rarity: Rarity, kind: string): BigMoment[] =>
    fresh.filter((a) => a.rarity === rarity).map((a) => ({ id: a.id, kind, icon: a.icon, title: a.title, desc: a.desc, stars: a.stars, rarity }));
  const L0 = levelInfo(before.totalStars), L1 = levelInfo(after.totalStars);
  const rankUp = L1.rank !== L0.rank && L1.level > L0.level; // saving can also lower your stars: that's no moment
  return [
    ...trophies('epic', 'Epic trophy'),
    ...trophies('legendary', 'Legendary trophy'),
    ...trophies('mythic', 'Mythic trophy'),
    ...(rankUp ? [{ id: 'rank', kind: 'New rank', icon: '🎖️', title: L1.rank.title, desc: `You reached level ${L1.rank.minLevel}`, color: L1.rank.color }] : []),
  ];
}

export function careerStory(g: GameState): StoryEvent[] {
  const events: StoryEvent[] = [];
  let rank = rankFor(1);
  let first = true;
  for (const r of g.sessions.values()) {
    if (first) {
      events.push({ id: 'first', date: r.date, icon: '🌱', title: 'Your first workout', kind: 'Where it started', sessionId: r.id });
      first = false;
    }
    const now = rankFor(levelForStars(r.starsAfter));
    if (now !== rank) {
      rank = now;
      events.push({ id: `rank-${now.title}`, date: r.date, icon: '🎖️', title: now.title, kind: `New rank · level ${now.minLevel}`, sessionId: r.id, color: now.color });
    }
  }
  for (const a of g.unlocked) {
    if (a.rarity === 'common') continue;
    events.push({ id: a.id, date: a.date, icon: a.icon, title: a.title, kind: RARITY_NAME[a.rarity], sessionId: a.sessionId, rarity: a.rarity });
  }
  // Newest first; on the same day, the bigger moments and later ones come first.
  return events.map((e, i) => ({ e, i })).sort((a, b) => b.e.date.localeCompare(a.e.date) || b.i - a.i).map((x) => x.e);
}

/** One thing to win on the Trophies tab: a single trophy, or a whole ladder of tiers. */
export interface TrophyItem {
  key: string;
  name: string; // the ladder's name, or the trophy's title
  tiers: AchievementDef[]; // one for a single trophy
  won: UnlockedAchievement[]; // lowest tier first
  next?: AchievementDef; // the tier to win next; none once it's all won
  have: number; // toward `next`, in its own unit
  pct: number; // have ÷ next's target, so a bar always matches the numbers beside it
}
export interface TrophyShelf { name: string; done: number; total: number; toWin: TrophyItem[]; won: TrophyItem[] }

const byClosest = (a: TrophyItem, b: TrophyItem) => b.pct - a.pct;

/** The Trophies tab, group by group: what's left to win, closest first, and what you've won, newest first. */
export function trophyShelves(g: GameState): TrophyShelf[] {
  const unlocked = new Map(g.unlocked.map((u) => [u.id, u]));
  return TROPHY_GROUPS.map(({ name, categories }) => {
    const defs = ACHIEVEMENTS.filter((a) => categories.includes(a.category));
    const items = [...new Set(defs.map((a) => a.family ?? a.id))].map((key): TrophyItem => {
      const tiers = defs.filter((a) => (a.family ?? a.id) === key);
      const won = tiers.flatMap((a) => unlocked.get(a.id) ?? []);
      const next = tiers.find((a) => !unlocked.has(a.id));
      const have = next ? g.progress[next.id] ?? 0 : 0;
      return { key, name: tiers[0].family ?? tiers[0].title, tiers, won, next, have, pct: next?.target ? Math.min(1, have / next.target) : 0 };
    });
    const latest = (i: TrophyItem) => i.won.reduce((d, u) => (u.date > d ? u.date : d), '');
    return {
      name, done: defs.filter((a) => unlocked.has(a.id)).length, total: defs.length,
      toWin: items.filter((i) => i.next).sort(byClosest),
      won: items.filter((i) => i.won.length).sort((a, b) => latest(b).localeCompare(latest(a))),
    };
  });
}

/** The few you're closest to winning, from any group. Only ones already in motion. */
export const closestToWin = (shelves: TrophyShelf[], n = 3): TrophyItem[] =>
  shelves.flatMap((s) => s.toWin).filter((i) => i.pct > 0).sort(byClosest).slice(0, n);
