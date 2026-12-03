// A trophy's 3D figure from the cabinet in Bro's gym, as a picture: the same figure for its category,
// cast in its rarity's colour once won and a faint ghost before. three.js loads the first time a figure
// is needed (the service worker keeps it after that), and until a picture is ready, or if the phone has
// no WebGL, the trophy's emoji stands in. src/room/thumbs.ts does the drawing; only its type is imported
// here, so none of three.js lands in the main bundle.
import { useEffect, useReducer } from 'react';
import type { AchievementDef, Rarity } from '../lib/trophies';

type Thumbs = typeof import('../room/thumbs');
let lib: Promise<Thumbs> | null = null;
let failed = false;
const pics = new Map<string, string>();
const waiting = new Map<string, Set<() => void>>();

// Drawing one takes a few milliseconds, so a page of them is spread over several turns of the event
// loop rather than done in one block that would freeze scrolling.
const queue: string[] = [];
function drain(m: Thumbs) {
  const t0 = performance.now();
  while (queue.length && performance.now() - t0 < 12) {
    const key = queue.shift()!;
    const [category, rarity] = key.split('|');
    try {
      pics.set(key, m.trophyFigure(category as AchievementDef['category'], rarity === 'ghost' ? null : (rarity as Rarity)));
    } catch {
      failed = true; // no WebGL: keep the emoji
    }
    waiting.get(key)?.forEach((f) => f());
    waiting.delete(key);
  }
  if (queue.length && !failed) setTimeout(() => drain(m), 0);
  else queue.length = 0;
}

function request(key: string, done: () => void) {
  let ws = waiting.get(key);
  if (!ws) {
    waiting.set(key, (ws = new Set()));
    queue.push(key);
    if (queue.length === 1)
      (lib ??= import('../room/thumbs')).then((m) => setTimeout(() => drain(m), 0), () => { lib = null; failed = true; });
  }
  ws.add(done);
  return () => { ws.delete(done); };
}

export function TrophyFigure({ a, won }: { a: Pick<AchievementDef, 'category' | 'icon' | 'rarity'>; won: boolean }) {
  const key = `${a.category}|${won ? a.rarity : 'ghost'}`;
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  const url = pics.get(key);
  useEffect(() => (url || failed ? undefined : request(key, redraw)), [key, url]);
  return url ? <img className="trophy-fig" src={url} alt="" draggable={false} /> : <>{a.icon}</>;
}
