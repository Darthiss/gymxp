// Bro's gym: a little 3D room that grows with your training. The 3D code loads only here.
import { useEffect, useMemo, useRef, useState, type ComponentProps, type CSSProperties, type ReactNode } from 'react';
import { getStore, GYM_KEY, openStore, useStore } from '../lib/store';
import { useExerciseMap, useGame } from '../lib/game';
import { fmtPr } from '../lib/exercises';
import { activeRoutines } from '../lib/routines';
import { useEarned } from '../components/RoomCard';
import { broSays, logHref } from '../lib/today';
import { back } from '../lib/router';
import { FLAMES, medalOf, MEDALS } from '../lib/engine';
import { ACHIEVEMENTS, type Rarity } from '../lib/trophies';
import { fmtDate, plural, today, uid as newId } from '../lib/util';
import { Icon } from '../components/Icon';
import { Bro } from '../components/Bro';
import { ProgressBar, Segmented, Sheet, toast } from '../components/ui';
import {
  balance, dayTime, def, findSpot, fits, giftFor, has, howToEarn, inSeason, ITEMS, MEDAL_COLORS, NEW_IN_SHOP, nextPoster, nextRoom, outNow, PET_LINES, posterOf, RARITY_COLORS, seasonOf, stationLook, stored, switched, SWITCHABLE, TIPS, turnStep,
  type DayTime, type Earned, type Gift, type ItemDef, type LightChoice, type Placed, type RoomData, type Section, type Slot, type StationId, type StationLook,
} from '../room/room';
import { bestAt, boardOf, glimpse, gymNews, latestRecord, monthOf, nextRoutine, planOf, type GymPeek, type News, type Plan } from '../room/plan';
import { BPM, clunk, ringBell, startMusic, stopMusic, tada } from '../room/sound';
import { keepRoom, openGift, setRoom, useRoom } from '../room/store';
import { GiftCard, HoopGame, LightPicker, NewsCard, PhotoSheet, Plaque, WorkoutPanel } from './RoomParts';
import type { RoomController, RoomEvent, RoomView } from '../room/scene';
import type { BroLook, BroMood, ItemCtx } from '../room/models';

const trophies = (n: number) => `${n} ${n === 1 ? 'trophy' : 'trophies'}`;
const SHOP: Section[] = ['Lights', 'Pets', 'Fun', 'Extras', 'Furniture', 'Plants', 'Walls', 'Posters', 'Zones', 'Argentina', 'Pink', 'Room', 'Wardrobe'];
const SECTION_TITLES: Partial<Record<Section, string>> = {
  Zones: 'Zones and markings', Extras: 'Gym extras', Argentina: 'An Argentine corner', Pink: 'A pink corner', Room: 'Walls and floors', Walls: 'On the walls', Posters: 'Bro posters', Wardrobe: 'Bro’s wardrobe', Christmas: 'Christmas',
};
const ROOM_LINES = ['Best gym in town. And it’s ours.', 'Nice place. The plants were a good call.', 'I’d train here every week. Oh wait, we do.'];
const WEAR_SLOTS: Slot[] = ['head', 'face', 'hands', 'waist'];

/** Short names for the chips that jump to a part of the shop. */
const SECTION_CHIPS: Partial<Record<Section, string>> = { Walls: 'Wall decor', Room: 'Walls and floors', Zones: 'Zones', Pink: 'Pink corner', Wardrobe: 'For Bro' };
/** Tapping these on a wall fills the screen with them, to read. Posters too. */
const CLOSE_WALL = new Set(['board', 'calendar', 'pr-bell', 'trophy-shelf', 'banner']);
/** On the floor, tapping these brings the camera in to watch Bro use them. Machines and pets too. */
const CLOSE_FLOOR = new Set([
  'hoop', 'torch', 'bag', 'ropes', 'ball', 'plyo', 'speaker', 'bench', 'beanbag', 'reformer', 'yoga', 'pastel-dbs', 'selfie-mirror',
  'treadmill', 'spin-bike', 'rower', 'stairs', 'sled', 'scale', 'mate', 'boba', 'shakes', 'cooler', 'fridge', 'vending',
]);
/** What has something to say when you tap it. The rest just does its thing. Machines, pets and posters talk too. */
const TELLS = new Set(['board', 'calendar', 'pr-bell', 'trophy-shelf', 'banner', 'torch', 'window', 'hoop', 'scale', 'vending', 'speaker']);
const LIGHT_KEY = 'gymxp:gymlight'; // this phone's choice of light at the window
const HINT_KEY = 'gymxp:gymhint'; // set once you've tapped something in the room
const stash = (key: string, v?: string): string | null => {
  try {
    if (v !== undefined) localStorage.setItem(key, v);
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const lightNow = (c: LightChoice): DayTime => (c === 'clock' ? dayTime(new Date().getHours()) : c);

/** The uid of something you're trying out before you buy it. */
const TRIAL = 'trial';

// Thumbnails render one batch per frame, so opening the shop never stalls the page.
const jobs: (() => void)[] = [];
let pumping = false;
function enqueue(job: () => void) {
  jobs.push(job);
  if (pumping) return;
  pumping = true;
  const pump = () => {
    const t0 = performance.now();
    while (jobs.length && performance.now() - t0 < 12) jobs.shift()!();
    if (jobs.length) requestAnimationFrame(pump);
    else pumping = false;
  };
  requestAnimationFrame(pump);
}

function Thumb({ k, make }: { k: string; make: () => string }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    enqueue(() => live && setSrc(make()));
    return () => {
      live = false;
    };
  }, [k]); // `make` is new every render; the key says when the picture changes
  return src ? <img src={src} alt="" draggable={false} /> : <div className="thumb-wait" />;
}

/** Bro wearing something, in the colour given. */
const wearing = (look: BroLook, item: string, color: number): BroLook => {
  const it = def(item);
  return { ...look, [it.slot!]: [item, it.colors[color] ?? it.colors[0]] };
};

interface Trial { item: string; color: number; placed?: Placed }

export default function Room() {
  const { data, status, dirty } = useStore();
  const [g, earned] = useEarned();
  const room = useRoom(earned);
  const out = outNow(room.placed, earned); // what's out now: seasonal decor waits for its season
  const left = balance(g, room);
  const edit = (f: (r: RoomData) => RoomData, message?: string) => setRoom(earned, f, message);
  const host = useRef<HTMLDivElement>(null);
  const [ctrl, setCtrl] = useState<RoomController | null>(null);
  const [failed, setFailed] = useState(false);
  // The light follows the clock when the room opens, unless you've picked one at the window. In development,
  // ?time=night (or dusk, day) picks one.
  const [light, setLight] = useState<LightChoice>(() => {
    const asked = (import.meta.env.DEV && new URLSearchParams(location.search).get('time')) || stash(LIGHT_KEY);
    return asked === 'day' || asked === 'dusk' || asked === 'night' ? asked : 'clock';
  });
  const time = useMemo(() => lightNow(light), [light]);
  const [editing, setEditing] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [panel, setPanel] = useState<null | 'shop' | 'bro' | 'plan'>(null);
  const [card, setCard] = useState<string | null>(null);
  const [hyped, setHyped] = useState(false);
  const [line, setLine] = useState('');
  // Trying before buying: decor, walls and floors show in the room, clothes on Bro. Nothing is bought
  // until you say so, and leaving drops the trial.
  const [trial, setTrial] = useState<Trial | null>(null);
  const [tryOn, setTryOn] = useState<{ item: string; color: number } | null>(null);
  const [startSlot, setStartSlot] = useState<Slot | 'band'>('head');
  const [drag, setDrag] = useState<Placed | null>(null); // where something is being dragged, saved when it's dropped
  const [closeup, setCloseup] = useState(false); // the trophy cabinet's shelves, one by one
  const [music, setMusic] = useState(false);
  const [photo, setPhoto] = useState<HTMLCanvasElement | null>(null);
  const [news, setNews] = useState<News[]>([]);
  const [hint, setHint] = useState(() => !stash(HINT_KEY));
  // A present, if one's waiting. It comes before the news, and closing it unopened leaves it for next time.
  const waiting = useMemo(() => giftFor(room, data.sessions), [room, data]);
  const [present, setPresent] = useState<{ gift: Gift; opened: boolean } | null>(null);
  useEffect(() => {
    if (!ctrl) return;
    // Opened on another phone meanwhile: nothing left to open here.
    setPresent((p) => (waiting ? p ?? { gift: waiting, opened: false } : p?.opened ? p : null));
  }, [ctrl, waiting?.id]);
  const exMap = useExerciseMap();

  // Every routine laid out on the machines, the next one first. The whiteboard shows that one.
  const plans = useMemo<Plan[]>(() => {
    const all = activeRoutines(data);
    const next = nextRoutine(data);
    return (next ? [next, ...all.filter((r) => r !== next)] : all).map((r) => planOf(r, all, g, exMap));
  }, [data, g, exMap]);
  const board = useMemo(() => boardOf(plans[0] ?? null), [plans]);
  const month = useMemo(() => monthOf(data), [data]);
  const [step, setStep] = useState<{ plan: string; i: number | null }>({ plan: '', i: null });
  const [draft, setDraft] = useState(false); // a workout already under way on this phone

  // Save where training put new things, but only with the data fresh from the cloud: a phone that's behind
  // would otherwise save its old room over a newer one.
  useEffect(() => {
    if (status === 'synced' && !dirty) keepRoom(earned);
  }, [earned, status, dirty]);

  const trainedToday = data.sessions.some((s) => !s.deleted && s.date === today());
  const say = broSays(g, { trainedToday, draft: false });
  const mood: BroMood = hyped || say.mood === 'hype' ? 'hype' : say.mood === 'sleep' ? 'sleep' : 'happy';

  const colorOf = (id: string) => def(id).colors[room.colors[id] ?? 0] ?? '#c3f73a';
  const look: BroLook = { band: colorOf('band'), mood };
  for (const s of WEAR_SLOTS) {
    const id = room.wear[s];
    if (id && inSeason(id, earned.season)) look[s] = [id, colorOf(id)];
  }
  // In the wardrobe Bro looks his best, and wears whatever you're looking at.
  const shown: BroLook = panel !== 'bro' ? look : tryOn ? wearing({ ...look, mood: 'happy' }, tryOn.item, tryOn.color) : { ...look, mood: 'happy' };

  const ctx: ItemCtx = useMemo(() => ({
    cabinet: earned.cabinet,
    rankColor: earned.rankColor,
    rankTitle: earned.rankTitle,
    level: earned.level,
    flameTier: FLAMES.indexOf(earned.flame),
    bestStreak: earned.bestStreak,
    stations: Object.fromEntries([...earned.stations].map(([k, s]) => [k, stationLook(s)])) as Partial<Record<StationId, StationLook>>,
    time,
    board,
    month,
  }), [earned, time, board, month]);

  // The scene talks back through events; a ref keeps the handler current without rebuilding the scene.
  const onEvent = useRef<(e: RoomEvent) => void>(() => {});
  onEvent.current = (e) => {
    if (e.type === 'move') {
      if (e.placed.uid === TRIAL) setTrial((t) => t && { ...t, placed: e.placed });
      else setDrag(e.placed);
    } else if (e.type === 'drop') {
      const at = e.placed;
      if (at.uid !== TRIAL) edit((r) => ({ ...r, placed: r.placed.map((p) => (p.uid === at.uid ? at : p)) }), 'Move things in the gym');
      setDrag(null);
    } else if (e.type === 'select') {
      if (!trial) setSelected(e.uid);
    } else if (panel === 'plan') {
      // Walking through the workout, a tap on one of its machines goes to that exercise.
      const plan = plans.find((p) => p.routine.id === step.plan) ?? plans[0];
      const i = plan?.steps.findIndex((s) => `station-${s.station}` === out.find((p) => p.uid === e.uid)?.item) ?? -1;
      if (i >= 0) setStep({ plan: plan.routine.id, i });
    } else if (e.uid === 'bro') {
      setPresent(null);
      seenHint();
      ctrl?.hop();
      cheer();
      setLine(Math.random() < 0.5 ? say.text : ROOM_LINES[Math.floor(Math.random() * ROOM_LINES.length)]);
      setCard('bro');
    } else {
      const p = out.find((x) => x.uid === e.uid);
      if (!p) {
        // The floor: closes what's open, or else sends Bro there.
        if (present) setPresent(null);
        else if (card || lookedAt.current) closeCard();
        else if (e.floor) ctrl?.wander(...e.floor);
        return;
      }
      setPresent(null);
      seenHint();
      touched(p);
      const station = p.item.startsWith('station-'), pet = p.item.startsWith('pet-'), poster = !!posterOf(p.item);
      // A second tap on something you're reading steps back from it. The bell just rings again.
      if (def(p.item).mount === 'wall' ? CLOSE_WALL.has(p.item) || poster : station || pet || CLOSE_FLOOR.has(p.item)) {
        if (def(p.item).mount !== 'wall') ctrl?.look(p.uid);
        else if (lookedAt.current && card === p.uid && p.item !== 'pr-bell') return closeCard();
        else ctrl?.focus(p.uid);
        lookedAt.current = true;
      } else if (CLOSE_WALL.has(out.find((x) => x.uid === card)?.item ?? '')) lookBack(); // done reading
      const quiet = p.item === 'speaker' && music; // you've just switched it off
      setCard((station || pet || poster || TELLS.has(p.item)) && !quiet ? p.uid : null);
    }
  };
  const closeCard = () => {
    setCard(null);
    lookBack();
  };

  const seenHint = () => {
    if (!hint) return;
    stash(HINT_KEY, '1');
    setHint(false);
  };
  /** Bro's happy about something. */
  const cheer = () => {
    setHyped(true);
    setTimeout(() => setHyped(false), 1600);
  };
  const play = (on: boolean) => {
    const going = on && startMusic();
    if (!on) stopMusic();
    setMusic(going);
    ctrl?.dance(going ? BPM : 0);
  };
  /** What a tap does by itself, before its card says anything: lights switch, the bell rings, the speaker plays. */
  const touched = (p: Placed) => {
    if (SWITCHABLE.has(p.item)) edit((r) => ({ ...r, placed: r.placed.map((x) => (x.uid === p.uid ? switched(x) : x)) }), 'Switch a light in the gym');
    else if (p.item === 'speaker') play(!music);
    else if (p.item === 'pr-bell') {
      ringBell();
      cheer();
    } else if (p.item === 'vending') {
      clunk();
      setLine(TIPS[Math.floor(Math.random() * TIPS.length)]);
    } else if (PET_LINES[p.item]) setLine(PET_LINES[p.item][Math.floor(Math.random() * PET_LINES[p.item].length)]);
  };
  const openPlan = () => {
    setCard(null);
    setStep({ plan: plans[0]?.routine.id ?? '', i: null });
    setPanel('plan');
  };
  /** Takes you to something in the room, or out of storage's way if it isn't out. */
  const goSee = (item: string) => {
    const p = out.find((x) => x.item === item);
    if (!p) return setPanel('shop');
    ctrl?.use(p.uid);
    ctrl?.focus(p.uid);
    lookedAt.current = true;
    setCard(p.uid);
  };
  /** Back to the whole room, if it was us who moved the camera. A view you set yourself stays. */
  const lookedAt = useRef(false);
  const lookBack = () => {
    if (lookedAt.current) ctrl?.focus(null);
    lookedAt.current = false;
  };

  // What this phone remembers of the room: how it looked when you left, to say what's new, and a picture of it for
  // the card on Today. It's read once, before this visit writes over it.
  const now = useRef(earned);
  now.current = earned;
  useEffect(() => {
    if (!ctrl) return;
    let live = true, read = false;
    const store = getStore();
    const keep = () => {
      if (!read || openStore() !== store) return; // locked or signed out meanwhile: leave nothing behind
      let photo: string | undefined;
      try {
        photo = ctrl.snapshot(720, 420, false).toDataURL('image/jpeg', 0.72);
      } catch { /* the card does without */ }
      void store.saveDraft({ was: glimpse(now.current), photo } satisfies GymPeek, GYM_KEY);
    };
    void store.loadDraft<GymPeek>(GYM_KEY).then((peek) => {
      if (!live) return;
      read = true;
      const fresh = peek?.was ? gymNews(peek.was, now.current) : [];
      if (fresh.length) {
        setNews(fresh);
        setCard((c) => c ?? 'news');
      }
    });
    void store.loadDraft<{ exercises?: unknown[] }>().then((d) => live && setDraft(!!d?.exercises?.length));
    const settle = setTimeout(keep, 2500);
    const onHide = () => {
      if (document.visibilityState === 'hidden') {
        keep();
        play(false);
      }
    };
    document.addEventListener('visibilitychange', onHide);
    return () => {
      live = false;
      clearTimeout(settle);
      document.removeEventListener('visibilitychange', onHide);
      keep();
      stopMusic();
    };
  }, [ctrl]);

  // After the one above, so on the way out the picture is taken first and the renderer put away last.
  useEffect(() => {
    let alive = true;
    let c: RoomController | null = null;
    import('../room/scene').then(
      (m) => {
        if (!alive || !host.current) return;
        try {
          c = m.createRoom(host.current, (e) => onEvent.current(e));
          setCtrl(c);
        } catch {
          setFailed(true);
        }
      },
      () => alive && setFailed(true),
    );
    return () => {
      alive = false;
      c?.dispose();
    };
  }, []);

  // In development, gym('station-rack') in the console taps a thing, for checking a card without hunting for it.
  useEffect(() => {
    if (!import.meta.env.DEV || !ctrl) return;
    Object.assign(window, { gym: (item: string) => {
      const p = things.current.find((x) => x.item === item);
      if (!p) return;
      if (item !== 'bro') ctrl.use(p.uid);
      onEvent.current({ type: 'tap', uid: p.uid });
    } });
  }, [ctrl]);
  const things = useRef(out);
  things.current = out;

  const tdef = trial ? def(trial.item) : null;
  const placed = drag ? out.map((p) => (p.uid === drag.uid ? drag : p)) : out;
  const view: RoomView = {
    size: earned.size,
    wallpaper: tdef?.mount === 'wallpaper' ? tdef.id : room.wallpaper,
    flooring: tdef?.mount === 'flooring' ? tdef.id : room.flooring,
    placed: trial?.placed ? [...placed, trial.placed] : placed,
    colorOf: (p) => def(p.item).colors[p.color] ?? '#c3f73a',
    ctx,
    bro: shown,
    editing: editing || !!trial?.placed,
    selected: trial?.placed ? TRIAL : selected,
    busy: !!card || !!present || !!photo || closeup || panel !== null || !!trial,
  };
  useEffect(() => {
    ctrl?.update(view);
  });

  useEffect(() => {
    if (panel !== 'plan') ctrl?.focus(panel === 'bro' ? 'bro' : null);
  }, [panel, ctrl]);

  const sel = selected ? placed.find((p) => p.uid === selected) : undefined;
  const selDef = sel ? def(sel.item) : undefined;

  const decorate = (on: boolean) => {
    lookBack();
    setEditing(on);
    setSelected(null);
    setCard(null);
  };

  /** A quarter turn (an eighth for one-tile things), nudging it over a tile if that's what it takes to fit. */
  const turnIn = (p: Placed, all: Placed[], apply: (next: Placed) => void) => {
    const rot = (p.rot + turnStep(def(p.item))) % 4;
    for (const [dx, dz] of [[0, 0], [-1, 0], [0, -1], [-1, -1], [1, 0], [0, 1]]) {
      const next = { ...p, rot, x: p.x + dx, z: p.z + dz };
      if (fits(next, all, earned.size)) return apply(next);
    }
    toast('No room to turn it here. Move it somewhere roomier first.');
  };
  const turn = () => sel && turnIn(sel, out, (next) => edit((r) => ({ ...r, placed: r.placed.map((p) => (p.uid === sel.uid ? next : p)) })));

  const recolor = () => {
    if (!sel || !selDef) return;
    edit((r) => ({ ...r, placed: r.placed.map((p) => (p.uid === sel.uid ? { ...p, color: (p.color + 1) % selDef.colors.length } : p)) }));
  };

  const putAway = () => {
    if (!sel) return;
    edit((r) => ({ ...r, placed: r.placed.filter((p) => p.uid !== sel.uid) }));
    setSelected(null);
    toast(`${selDef?.name} is in storage`);
  };

  /** Puts a copy in the room (just bought, or out of storage) and picks it up, ready to move. `also` is
   *  saved in the same go, such as the purchase itself. With no room for it, it waits in storage. */
  const bringOut = (uidOf: string, item: string, color = 0, also: (r: RoomData) => RoomData = (r) => r): boolean => {
    const spot = findSpot(uidOf, item, out, earned.size);
    edit((r0) => {
      const r = also(r0);
      const seen = r.seen.includes(uidOf) ? r.seen : [...r.seen, uidOf];
      return { ...r, seen, placed: spot ? [...r.placed, { ...spot, color }] : r.placed };
    });
    // Bought out of its season, it waits, packed away, until the season comes round.
    const season = seasonOf(item);
    if (spot && !inSeason(item, earned.season) && season) {
      toast(`${def(item).name} comes out for ${season.name}, from ${season.when}.`);
      setPanel(null);
      return false;
    }
    if (!spot) {
      toast('The room is full. Put something away to make space.');
      return false;
    }
    setPanel(null);
    setEditing(true);
    setSelected(uidOf);
    setCard(null);
    return true;
  };

  const buy = (it: ItemDef, color: number) => {
    if (left < it.price) return;
    const id = newId();
    const purchase = { id, item: it.id, price: it.price };
    const message = `Buy ${it.name.replace(/[“”]/g, '')} for the gym`;
    if (it.mount === 'wallpaper' || it.mount === 'flooring' || it.mount === 'wear') {
      edit((r) => ({
        ...r,
        purchases: [...r.purchases, purchase],
        ...(it.mount === 'wallpaper' ? { wallpaper: it.id } : it.mount === 'flooring' ? { flooring: it.id } : { wear: { ...r.wear, [it.slot!]: it.id }, colors: { ...r.colors, [it.id]: color } }),
      }), message);
      toast(`${it.name}: yours for ★ ${it.price}`);
      return;
    }
    if (bringOut(id, it.id, color, (r) => ({ ...r, purchases: [...r.purchases, purchase] }))) toast(`${it.name} is in. Drag it where you like.`);
  };

  /** Try something from the shop: decor appears in the room, ready to drag; walls and floors go up;
   *  clothes go on Bro in his wardrobe. */
  const tryOut = (it: ItemDef, color: number) => {
    setCard(null);
    setSelected(null);
    setEditing(false);
    if (it.mount === 'wear') {
      // Something he already owns he just puts on; anything else he tries on.
      if (has(room, earned, it.id)) edit((r) => ({ ...r, wear: { ...r.wear, [it.slot!]: it.id } }));
      setTryOn(has(room, earned, it.id) ? null : { item: it.id, color });
      setStartSlot(it.slot!);
      setPanel('bro');
      return;
    }
    setPanel(null);
    if (it.mount === 'wallpaper' || it.mount === 'flooring') {
      setTrial({ item: it.id, color });
      return;
    }
    const spot = findSpot(TRIAL, it.id, out, earned.size);
    if (!spot) {
      toast('The room is full. Put something away to try this.');
      return;
    }
    setTrial({ item: it.id, color, placed: { ...spot, color } });
  };

  const buyTrial = () => {
    if (!trial || !tdef) return;
    if (left < tdef.price) return toast(`${plural(tdef.price - left, 'more star')} to go`);
    const id = newId();
    const purchase = { id, item: tdef.id, price: tdef.price };
    edit((r) => {
      const next = { ...r, purchases: [...r.purchases, purchase] };
      if (tdef.mount === 'wallpaper') return { ...next, wallpaper: tdef.id };
      if (tdef.mount === 'flooring') return { ...next, flooring: tdef.id };
      return { ...next, seen: [...r.seen, id], placed: trial.placed ? [...r.placed, { ...trial.placed, uid: id }] : r.placed };
    }, `Buy ${tdef.name.replace(/[“”]/g, '')} for the gym`);
    setTrial(null);
    toast(`${tdef.name}: yours for ★ ${tdef.price}`);
  };

  return (
    <div className="room-page">
      <div ref={host} className="room-canvas" aria-label="Your gym, in 3D" role="img" />
      {!ctrl && !failed && (
        <div className="room-wait"><Bro size={84} alive /><p className="muted small">Building your gym…</p></div>
      )}
      {failed && (
        <div className="room-wait"><Bro size={84} mood="sleep" /><p className="dim small">This device couldn’t open the 3D room.</p></div>
      )}

      <div className="room-top">
        <button className="icon-btn glass" aria-label="Back" onClick={() => back('')}><Icon name="chevL" size={20} stroke={2.4} /></button>
        <div className="grow">
          <div className="room-title">Your gym</div>
          <div className="room-sub">{earned.rankTitle} · {earned.size}×{earned.size} room</div>
        </div>
        {ctrl && <button className="icon-btn glass" aria-label="Take a picture" onClick={() => setPhoto(ctrl.snapshot(1080, 1350, true))}><Icon name="camera" size={20} /></button>}
        <button className="room-stars glass" onClick={() => setPanel('shop')} aria-label={`${left} stars to spend`}>
          <Icon name="star" size={16} fill /> {left}
        </button>
      </div>

      {trial && tdef && panel === null && (
        <div className="room-tag glass">Trying it out{trial.placed && tdef.mount !== 'wall' ? ': drag it anywhere' : trial.placed ? ': drag it along the walls' : ''}</div>
      )}

      {hint && ctrl && !card && !present && !editing && !trial && panel === null && <div className="room-tag glass">{earned.stations.size ? 'Tap anything. Bro joins in.' : 'Your first medal brings in your first machine.'}</div>}

      {present && !editing && !trial && panel === null && (
        <div className="room-card glass" key={`gift${present.opened}`}>
          <GiftCard
            {...present} onClose={() => setPresent(null)} onShop={() => { setPresent(null); setPanel('shop'); }}
            onOpen={() => { setPresent({ ...present, opened: true }); openGift(present.gift); tada(); cheer(); }}
          />
        </div>
      )}

      {card && !present && !editing && !trial && panel === null && (card === 'news'
        ? <div className="room-card glass"><NewsCard news={news} onGo={goSee} onClose={closeCard} /></div>
        : <InfoCard key={card + line} uid={card} earned={earned} line={line} plan={plans[0]} ctrl={ctrl} light={light} draft={draft} onCabinet={() => setCloseup(true)}
            onPlan={openPlan} onLight={(l) => { stash(LIGHT_KEY, l); setLight(l); }} onClose={closeCard} />)}

      {photo && <PhotoSheet canvas={photo} caption={`${earned.rankTitle} · level ${earned.level} · ${plural(earned.stations.size, 'machine')}`} onClose={() => setPhoto(null)} />}

      {closeup && ctrl && <CabinetCloseup ctrl={ctrl} earned={earned} onClose={() => setCloseup(false)} />}

      {panel === 'bro' ? (
        <Wardrobe
          room={room} earned={earned} left={left} look={{ ...look, mood: 'happy' }} ctrl={ctrl} tryOn={tryOn} setTryOn={setTryOn}
          startSlot={startSlot} onBuy={buy} onClose={() => { setTryOn(null); setPanel(null); }}
        />
      ) : panel === 'plan' && plans.length > 0 ? (
        <WorkoutPanel
          plans={plans} start={plans[0].routine.id} step={step} setStep={setStep} placed={out} has={(id) => earned.stations.has(id as StationId)}
          ctrl={ctrl} draft={draft} onClose={() => setPanel(null)}
        />
      ) : trial && tdef ? (
        <div className="room-bar glass">
          <div className="grow room-sel">
            {tdef.name}
            <div className={`room-price${tdef.price > left ? ' short' : ''}`}>★ {tdef.price}</div>
          </div>
          {trial.placed && tdef.mount !== 'wall' && (
            <BarBtn icon={<Icon name="repeat" size={20} />} label="Turn" onClick={() => turnIn(trial.placed!, view.placed, (next) => setTrial({ ...trial, placed: next }))} />
          )}
          {tdef.colors.length > 1 && (
            <BarBtn
              icon={<span className="dot" style={{ background: tdef.colors[trial.color] }} />} label="Colour"
              onClick={() => {
                const c = (trial.color + 1) % tdef.colors.length;
                setTrial({ ...trial, color: c, placed: trial.placed && { ...trial.placed, color: c } });
              }}
            />
          )}
          <BarBtn icon={<Icon name="x" size={20} />} label="Cancel" onClick={() => setTrial(null)} />
          <BarBtn icon={<Icon name="star" size={20} fill />} label={tdef.price > left ? `${tdef.price - left} more` : 'Buy'} on={tdef.price <= left} off={tdef.price > left} onClick={buyTrial} />
        </div>
      ) : editing ? (
        <div className="room-bar glass">
          {sel && selDef ? (
            <>
              <div className="grow room-sel">{selDef.name}</div>
              {selDef.mount !== 'wall' && sel.item !== 'bro' && <BarBtn icon={<Icon name="repeat" size={20} />} label="Turn" onClick={turn} />}
              {selDef.colors.length > 1 && <BarBtn icon={<span className="dot" style={{ background: selDef.colors[sel.color] }} />} label="Colour" onClick={recolor} />}
              {sel.item !== 'bro' && <BarBtn icon={<Icon name="download" size={20} />} label="Put away" onClick={putAway} />}
              <BarBtn icon={<Icon name="check" size={20} stroke={2.6} />} label="Done" on onClick={() => setSelected(null)} />
            </>
          ) : (
            <>
              <div className="grow room-hint">Drag anything to move it. Drag the floor to turn the room.</div>
              <BarBtn icon={<Icon name="check" size={20} stroke={2.6} />} label="Done" on onClick={() => decorate(false)} />
            </>
          )}
        </div>
      ) : (
        <div className="room-bar glass">
          <BarBtn icon={<Icon name="dumbbell" size={21} />} label="Workout" on onClick={() => (plans.length ? openPlan() : setCard(out.find((p) => p.item === 'board')?.uid ?? 'board'))} />
          <BarBtn icon={<Icon name="sparkles" size={21} />} label="Shop" onClick={() => setPanel('shop')} />
          <BarBtn icon={<Icon name="pencil" size={21} />} label="Decorate" onClick={() => decorate(true)} />
          <BarBtn icon={<Icon name="bro" size={21} />} label="Bro" onClick={() => { setCard(null); setStartSlot('head'); setPanel('bro'); }} />
        </div>
      )}

      {panel === 'shop' && (
        <Shop
          room={room} earned={earned} left={left} look={{ ...look, mood: 'happy' }} ctx={ctrl ? { ctrl, ctx } : null}
          onBuy={buy} onTry={tryOut} onPlace={(c) => bringOut(c.uid, c.item)} onClose={() => setPanel(null)}
        />
      )}
    </div>
  );
}

function BarBtn({ icon, label, onClick, on, off }: { icon: ReactNode; label: string; onClick: () => void; on?: boolean; off?: boolean }) {
  return (
    <button className={`room-btn${on ? ' on' : ''}${off ? ' off' : ''}`} onClick={onClick}>
      {icon}
      <span>{label}</span>
    </button>
  );
}

/** The cabinet shelf by shelf: each trophy on it, drawn as it stands there, with its name, so you know
 *  what every figure is for. */
function CabinetCloseup({ ctrl, earned, onClose }: { ctrl: RoomController; earned: Earned; onClose: () => void }) {
  const byId = useMemo(() => new Map(ACHIEVEMENTS.map((a) => [a.id, a])), []);
  return (
    <Sheet onClose={onClose} title="Trophy cabinet">
      <div className="stack" style={{ gap: 16 }}>
        <div className="stack" style={{ gap: 6 }}>
          <div className="small dim">Each figure shows what a trophy is for, and its colour how rare it is.</div>
          <div className="cab-key">
            {(Object.keys(RARITY_COLORS) as Rarity[]).map((r) => (
              <span key={r}><i style={{ background: RARITY_COLORS[r] }} />{r[0].toUpperCase() + r.slice(1)}</span>
            ))}
          </div>
        </div>
        {earned.cabinet.map((s) => (
          <div key={s.name} className="stack" style={{ gap: 6 }}>
            <div className="row between small"><b>{s.name}</b><span className="dim num">{s.done} of {s.total}</span></div>
            <ProgressBar thin gold pct={s.total ? s.done / s.total : 0} />
            <div className="cab-grid">
              {s.shown.map((t) => {
                const a = byId.get(t.id);
                return (
                  <div key={t.id} className="cab-cell" style={{ '--rar': RARITY_COLORS[t.rarity] } as CSSProperties}>
                    <img src={ctrl.trophyThumb(t.shape, t.rarity)} alt="" draggable={false} />
                    <div className="nm">{a?.title ?? ''}</div>
                    <div className="tiny dim">{a?.category}{t.tiers > 1 ? ` · ${t.tiers} tiers` : ''}</div>
                  </div>
                );
              })}
              {s.next.map((shape, j) => (
                <div key={`next-${j}`} className="cab-cell next">
                  <img src={ctrl.trophyThumb(shape, null)} alt="" draggable={false} />
                  <div className="tiny dim">Still to come</div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </Sheet>
  );
}

/** What a tap on something says: a number or a line, never a page. */
function InfoCard({ uid, earned, line, plan, ctrl, light, draft, onCabinet, onPlan, onLight, onClose }: {
  uid: string; earned: Earned; line: string; plan?: Plan; ctrl: RoomController | null; light: LightChoice; draft: boolean;
  onCabinet: () => void; onPlan: () => void; onLight: (l: LightChoice) => void; onClose: () => void;
}) {
  const g = useGame();
  const exMap = useExerciseMap();
  const { data } = useStore();
  const room = useRoom(earned);
  // The Workout button opens the board's card even when the board itself is in storage.
  const item = room.placed.find((x) => x.uid === uid)?.item ?? (uid === 'board' ? 'board' : null);
  if (!item) return null;
  const plaque = (p: Omit<ComponentProps<typeof Plaque>, 'onClick'>, onClick = onClose) => <div className="room-card plaque-card glass"><Plaque {...p} onClick={onClick} /></div>;
  const small = (body: ReactNode) => <div className="room-card small-card glass">{body}</div>;
  const says = (text: string) => small(<span className="small">{text}</span>);

  const s = item.startsWith('station-') ? earned.stations.get(item.slice(8) as StationId) : undefined;
  if (s) {
    const best = bestAt(s, g, exMap);
    return plaque({ icon: MEDALS[s.best.tier].icon, color: MEDAL_COLORS[s.best.tier], pct: medalOf(s.best.points).pct, title: MEDALS[s.best.tier].name, value: best?.value ?? '', unit: best?.unit, note: `Your best ${best?.name ?? s.best.name}` });
  }
  if (item === 'trophy-shelf') {
    const [done, total] = earned.cabinet.reduce(([a, b], x) => [a + x.done, b + x.total], [0, 0]);
    return plaque({ icon: '🏆', color: 'var(--gold)', pct: total ? done / total : 0, title: 'Trophies', value: done, unit: `of ${total}`, note: 'Tap to see each one' }, onCabinet);
  }
  if (item === 'banner') {
    const nx = nextRoom(earned.level);
    return plaque({ icon: '🎽', color: earned.rankColor, pct: g.level.pct, title: earned.rankTitle, value: `Level ${earned.level}`, note: nx ? `Your gym grows at level ${nx.minLevel}` : undefined });
  }
  if (item === 'torch') {
    const n = earned.bestStreak, nx = FLAMES[FLAMES.indexOf(earned.flame) + 1];
    return plaque({ icon: '🔥', color: '#ff9f5a', pct: nx ? (n - earned.flame.min) / (nx.min - earned.flame.min) : 1, title: earned.flame.name, value: n, unit: n === 1 ? 'week' : 'weeks', note: 'Your best streak' });
  }
  if (item === 'calendar') {
    const m = monthOf(data);
    return plaque({ icon: '📅', title: m.title, value: m.done.length, unit: m.done.length === 1 ? 'gym day' : 'gym days' });
  }
  if (item === 'pr-bell') {
    const r = latestRecord(g, exMap);
    return r ? plaque({ icon: '🔔', color: 'var(--gold)', title: 'Latest record', value: fmtPr(r.pr), note: `${r.name}, ${fmtDate(r.date, { day: 'numeric', month: 'short' })}` }) : says('Your next record goes here.');
  }
  if (posterOf(item)) {
    const at = posterOf(item)!.visits;
    return says(at === undefined ? def(item).name : `Unlocked at ${plural(at, 'gym visit')}.`);
  }
  if (item === 'board') {
    return plan ? (
      <div className="room-card glass row" style={{ gap: 8, padding: 10 }}>
        <a className="btn primary grow" href={draft ? '#/log' : logHref(undefined, `routine=${plan.routine.id}`)}><Icon name="play" size={17} fill /> {draft ? 'Resume' : 'Start'}</a>
        <button className="btn tint grow" onClick={onPlan}>Details</button>
      </div>
    ) : small(<a className="btn primary" href="#/routines">Make your first routine</a>);
  }
  if (item === 'scale') return small(<a className="btn primary" href="#/progress?tab=body">Weigh in</a>);
  if (item === 'speaker') return says('Bro’s mixtape is on. Tap the speaker again to stop it.');
  const head = item === 'window' ? 'The light outside' : 'Shoot some hoops';
  if (item === 'window' || (item === 'hoop' && ctrl)) {
    return (
      <div className="room-card glass">
        <div className="row between" style={{ marginBottom: 6 }}>
          <b>{head}</b>
          <button className="icon-btn" aria-label="Close" onClick={onClose}><Icon name="x" size={16} /></button>
        </div>
        <div className="small">{item === 'window' ? <LightPicker value={light} onChange={onLight} /> : <HoopGame uid={uid} ctrl={ctrl!} />}</div>
      </div>
    );
  }
  return says(line); // Bro, a pet, or the tip that came with the snack
}

function Price({ it, left }: { it: ItemDef; left: number }) {
  return <span className={`pr${it.price > left ? ' short' : ''}`}>★ {it.price}</span>;
}

function Swatches({ colors, value, onChange }: { colors: string[]; value: number; onChange: (i: number) => void }) {
  if (colors.length < 2) return null;
  return (
    <div className="swatches">
      {colors.map((c, i) => (
        <button key={c} className={`swatch${i === value ? ' on' : ''}`} style={{ background: c }} aria-label={`Colour ${i + 1}`} onClick={() => onChange(i)} />
      ))}
    </div>
  );
}

type Tab = 'shop' | 'earned' | 'storage';

/** What an earned thing shows under its picture: what it is now, or how to get it. */
function earnedNote(it: ItemDef, earned: Earned): string {
  const poster = posterOf(it.id);
  if (poster?.visits !== undefined) return earned.owned.has(it.id) ? 'Unlocked' : `At ${plural(poster.visits, 'visit')}`;
  if (!earned.owned.has(it.id)) return howToEarn(it);
  const st = it.id.startsWith('station-') ? earned.stations.get(it.id.slice(8) as StationId) : undefined;
  if (st) return `${MEDALS[st.best.tier].icon} ${MEDALS[st.best.tier].name} frame`;
  if (it.id === 'trophy-shelf') return trophies(earned.trophies.length);
  if (it.id === 'torch') return `${earned.flame.name} · best ${earned.bestStreak} wk`;
  if (it.id === 'banner') return `Level ${earned.level}`;
  return 'Yours';
}

function Shop({ room, earned, left, look, ctx, onBuy, onTry, onPlace, onClose }: {
  room: RoomData;
  earned: Earned;
  left: number;
  look: BroLook;
  ctx: { ctrl: RoomController; ctx: ItemCtx } | null;
  onBuy: (it: ItemDef, color: number) => void;
  onTry: (it: ItemDef, color: number) => void;
  onPlace: (c: { uid: string; item: string }) => void;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<Tab>('shop');
  const [pick, setPick] = useState<ItemDef | null>(null);
  const [color, setColor] = useState(0);
  const thumb = (id: string, c = 0) => {
    if (!ctx) return <div className="thumb-wait" />;
    if (def(id).mount === 'wear') {
      const l = wearing(look, id, c);
      return <Thumb k={JSON.stringify(l)} make={() => ctx.ctrl.broThumb(l)} />;
    }
    return <Thumb k={`${id}|${c}`} make={() => ctx.ctrl.itemThumb(id, def(id).colors[c] ?? '#c3f73a', ctx.ctx)} />;
  };
  const box = stored(room, earned);
  const sections: { id: Section | 'New'; title: string; chip: string; items: ItemDef[] }[] = [
    { id: 'New', title: 'New in the shop', chip: 'New', items: NEW_IN_SHOP.map(def) },
    ...(earned.season ? ['Christmas' as Section, ...SHOP] : [...SHOP, 'Christmas' as Section]).map((id) => ({
      id, title: `${SECTION_TITLES[id] ?? id}${id === 'Christmas' && earned.season !== 'xmas' ? ' · out from 1 December' : ''}`,
      chip: SECTION_CHIPS[id] ?? SECTION_TITLES[id] ?? id, items: ITEMS.filter((i) => i.section === id && !i.earn),
    })),
  ];
  const list = useRef<HTMLDivElement>(null);
  const jump = (id: string) => {
    const at = list.current?.querySelector<HTMLElement>(`[data-sec="${id}"]`);
    if (at && list.current) list.current.scrollTo({ top: at.offsetTop - list.current.offsetTop, behavior: 'smooth' });
  };
  const earnedGrid = (keep: (it: ItemDef) => boolean) => (
    <div className="room-grid">
      {ITEMS.filter((i) => i.earn && keep(i)).map((it) => (
        <div key={it.id} className={`room-tile${earned.owned.has(it.id) ? '' : ' locked'}`}>
          {thumb(it.id)}
          <span className="nm">{it.name}</span>
          <span className="tiny dim">{earnedNote(it, earned)}</span>
        </div>
      ))}
    </div>
  );

  if (pick) {
    const owned = (pick.mount === 'wallpaper' || pick.mount === 'flooring') && has(room, earned, pick.id);
    const short = pick.price - left;
    return (
      <Sheet onClose={onClose} title={pick.name}>
        <div className="stack">
          <div className="room-big">{thumb(pick.id, color)}</div>
          <Swatches colors={pick.colors} value={color} onChange={setColor} />
          {pick.blurb && <div className="small dim">{pick.blurb}</div>}
          {owned ? (
            <button className="btn primary block" onClick={() => { setRoom(earned, (r) => ({ ...r, [pick.mount === 'wallpaper' ? 'wallpaper' : 'flooring']: pick.id })); onClose(); }}>Use it</button>
          ) : (
            <>
              <button className="btn primary block" onClick={() => onTry(pick, color)}>
                <Icon name="sparkles" size={18} /> Try it in your gym
              </button>
              <button className="btn tint block" disabled={short > 0} onClick={() => { onBuy(pick, color); onClose(); }}>
                {short > 0 ? `${plural(short, 'more star')} to go` : `Buy now for ★ ${pick.price}`}
              </button>
            </>
          )}
          <button className="btn ghost block" onClick={() => setPick(null)}>Back to the shop</button>
        </div>
      </Sheet>
    );
  }

  return (
    <Sheet onClose={onClose} full title={<span>Shop <span className="gold" style={{ fontSize: '0.95rem', marginLeft: 6 }}>★ {left} to spend</span></span>}>
      <Segmented value={tab} onChange={setTab} options={[['shop', 'Shop'], ['earned', 'Earned'], ['storage', `Storage${box.length ? ` · ${box.length}` : ''}`]]} />
      {tab === 'shop' && (
        <div className="chips" style={{ marginTop: 12 }}>
          {sections.map((s) => <button key={s.id} className={`chip${s.id === 'New' ? ' accent' : ''}`} onClick={() => jump(s.id)}>{s.chip}</button>)}
        </div>
      )}
      <div className="stack" ref={list} style={{ marginTop: 14, overflow: 'auto', flex: 1 }}>
        {tab === 'shop' && sections.map((sec) => (
          <div key={sec.id} data-sec={sec.id} className="stack" style={{ gap: 8 }}>
            <div className="section-title">{sec.title}</div>
            <div className="room-grid">
              {sec.items.map((it) => {
                const using = room.wallpaper === it.id || room.flooring === it.id || Object.values(room.wear).includes(it.id);
                const mine = (it.mount === 'wallpaper' || it.mount === 'flooring' || it.mount === 'wear') && has(room, earned, it.id);
                return (
                  <button
                    key={it.id} className={`room-tile${using ? ' on' : ''}`}
                    onClick={() => (it.mount === 'wear' ? onTry(it, room.colors[it.id] ?? 0) : (setPick(it), setColor(0)))}
                  >
                    {thumb(it.id, it.mount === 'wear' ? room.colors[it.id] ?? 0 : 0)}
                    <span className="nm">{it.name}</span>
                    {using ? <span className="pr own">{it.mount === 'wear' ? 'Wearing' : 'In use'}</span> : mine ? <span className="pr own">Owned</span> : <Price it={it} left={left} />}
                  </button>
                );
              })}
            </div>
          </div>
        ))}

        {tab === 'earned' && (
          <>
            <div className="small dim" style={{ padding: '0 4px' }}>
              Your training puts these in your gym and makes them better. They’re yours for good, and buying things never lowers your level: it counts every star you’ve ever earned.
            </div>
            <div className="card flat row" style={{ gap: 12 }}>
              <span style={{ fontSize: 26 }}>📐</span>
              <div className="grow">
                <div className="bold">A {earned.size}×{earned.size} room</div>
                <div className="small dim">{nextRoom(earned.level) ? `Grows to ${nextRoom(earned.level)!.size}×${nextRoom(earned.level)!.size} at ${nextRoom(earned.level)!.rank}, level ${nextRoom(earned.level)!.minLevel}` : 'As big as it gets'}</div>
              </div>
            </div>
            <div className="card flat row" style={{ gap: 12 }}>
              <span style={{ fontSize: 26 }}>🏋️</span>
              <div className="grow">
                <div className="bold">Machines</div>
                <div className="small dim">Each one arrives with its first medal. Its frame shows your best medal there, {MEDALS.map((m) => m.icon).join(' → ')}, and its plates your heaviest set.</div>
              </div>
            </div>
            {earnedGrid((i) => i.section === 'Machines')}
            <div className="card flat row" style={{ gap: 12 }}>
              <span style={{ fontSize: 26 }}>🖼️</span>
              <div className="grow">
                <div className="bold">Posters</div>
                <div className="small dim">A new one every so many gym visits, starring Bro. {nextPoster(earned.visits) ? `Next at ${nextPoster(earned.visits)!.visits} visits; you're at ${earned.visits}.` : 'You have them all.'}</div>
              </div>
            </div>
            {earnedGrid((i) => posterOf(i.id)?.visits !== undefined)}
            <div className="bold" style={{ padding: '4px 4px 0' }}>And more</div>
            {earnedGrid((i) => i.section !== 'Machines' && !posterOf(i.id) && i.id !== 'bro' && i.id !== 'band')}
          </>
        )}

        {tab === 'storage' && (box.length === 0 ? (
          <div className="center dim small" style={{ padding: 30 }}>Nothing in storage. Things you put away wait here.</div>
        ) : (
          <div className="room-grid">
            {box.map((c) => (
              <button key={c.uid} className="room-tile" onClick={() => onPlace(c)}>
                {thumb(c.item)}
                <span className="nm">{def(c.item).name}</span>
                <span className="tiny dim">Put it out</span>
              </button>
            ))}
          </div>
        ))}
      </div>
    </Sheet>
  );
}

const SLOTS: [Slot | 'band', string][] = [['head', 'Head'], ['face', 'Face'], ['hands', 'Hands'], ['waist', 'Waist'], ['band', 'Band']];

/** Bro's wardrobe. Whatever you tap, he puts on in the room, bought or not: what you own he keeps
 *  wearing, and anything else is a try-on until you buy it. */
function Wardrobe({ room, earned, left, look, ctrl, tryOn, setTryOn, startSlot, onBuy, onClose }: {
  room: RoomData;
  earned: Earned;
  left: number;
  look: BroLook;
  ctrl: RoomController | null;
  tryOn: { item: string; color: number } | null;
  setTryOn: (t: { item: string; color: number } | null) => void;
  startSlot: Slot | 'band';
  onBuy: (it: ItemDef, color: number) => void;
  onClose: () => void;
}) {
  const [slot, setSlot] = useState<Slot | 'band'>(startSlot);
  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Bring what he's wearing or trying into view, say when the shop sent you here for it.
    const on = strip.current?.querySelector<HTMLElement>('.room-tile.on');
    if (on && strip.current) strip.current.scrollLeft = on.offsetLeft - (strip.current.clientWidth - on.offsetWidth) / 2;
  }, [slot]);
  const worn = slot === 'band' ? 'band' : room.wear[slot];
  const options = slot === 'band' ? [] : ITEMS.filter((i) => i.slot === slot && i.id !== 'band' && inSeason(i.id, earned.season));
  const trying = tryOn ? def(tryOn.item) : null;
  const locked = !!trying?.earn && !has(room, earned, trying.id);

  const preview = (id: string | null): BroLook => {
    const s = slot as Slot;
    if (id) return wearing(look, id, tryOn?.item === id ? tryOn.color : room.colors[id] ?? 0);
    const next = { ...look };
    delete next[s];
    return next;
  };
  const thumb = (l: BroLook) => (ctrl ? <Thumb k={JSON.stringify(l)} make={() => ctrl.broThumb(l)} /> : <div className="thumb-wait" />);
  const wear = (id: string | null) => {
    setTryOn(null);
    if (slot === 'band') return;
    setRoom(earned, (r) => {
      const w = { ...r.wear };
      if (id) w[slot] = id;
      else delete w[slot];
      return { ...r, wear: w };
    });
  };
  const tap = (it: ItemDef) => {
    if (has(room, earned, it.id)) wear(worn === it.id && !tryOn ? null : it.id);
    else setTryOn(tryOn?.item === it.id ? null : { item: it.id, color: room.colors[it.id] ?? 0 });
  };

  const target = trying ?? (slot === 'band' ? def('band') : worn ? def(worn) : null);
  const value = tryOn ? tryOn.color : target ? room.colors[target.id] ?? 0 : 0;

  return (
    <div className="room-panel glass">
      <div className="row between" style={{ marginBottom: 12 }}>
        <h2>Bro’s wardrobe</h2>
        <button className="btn sm tint" onClick={onClose}>Done</button>
      </div>
      <Segmented value={slot} onChange={(s) => { setSlot(s); setTryOn(null); }} options={SLOTS} />
      {slot !== 'band' && (
        <div className="room-strip" ref={strip}>
          <button className={`room-tile${!worn && !tryOn ? ' on' : ''}`} onClick={() => wear(null)}>
            {thumb(preview(null))}
            <span className="nm">Nothing</span>
          </button>
          {options.map((it) => {
            const mine = has(room, earned, it.id);
            const lock = !!it.earn && !mine;
            const on = tryOn ? tryOn.item === it.id : worn === it.id;
            return (
              <button key={it.id} className={`room-tile${on ? ' on' : ''}${lock ? ' locked' : ''}`} onClick={() => tap(it)}>
                {thumb(preview(it.id))}
                <span className="nm">{it.name}</span>
                {lock ? <span className="tiny dim">Level {(it.earn as { level: number }).level}</span> : mine ? <span className="pr own">{worn === it.id ? 'Wearing' : 'Owned'}</span> : <Price it={it} left={left} />}
              </button>
            );
          })}
        </div>
      )}
      {target && target.colors.length > 1 && !locked && (
        <div style={{ marginTop: 12 }}>
          <Swatches
            colors={target.colors}
            value={value}
            onChange={(i) => (tryOn ? setTryOn({ ...tryOn, color: i }) : setRoom(earned, (r) => ({ ...r, colors: { ...r.colors, [target.id]: i } })))}
          />
        </div>
      )}
      {trying && (
        <div className="stack" style={{ gap: 8, marginTop: 12 }}>
          <div className="small dim center">{locked ? `Trying on the ${trying.name.toLowerCase()}. ${howToEarn(trying)} to keep it.` : `Trying on the ${trying.name.toLowerCase()}.`}</div>
          {!locked && (
            <button className="btn primary block" disabled={trying.price > left} onClick={() => { onBuy(trying, tryOn!.color); setTryOn(null); }}>
              {trying.price > left ? `${plural(trying.price - left, 'more star')} to go` : `Buy the ${trying.name.toLowerCase()} for ★ ${trying.price}`}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
