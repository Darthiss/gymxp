// Pieces of Bro's gym screen that stand on their own: the plaque a tap brings up, the workout panel that walks you round the machines, the
// hoop's little game, a present to open, what's new since your last visit, the window's light and the picture to share.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Icon } from '../components/Icon';
import { Ring, Segmented, Sheet, toast } from '../components/ui';
import { logHref } from '../lib/today';
import { fmtDate, fmtKg } from '../lib/util';
import type { News, Plan, PlanStep } from '../room/plan';
import { STATIONS, type Gift, type LightChoice, type Placed } from '../room/room';
import type { RoomController, Shot } from '../room/scene';
import { hoopSound } from '../room/sound';

/** What a tapped thing has to say, at a glance: its medal in a ring that fills toward the next, and one big number.
 *  Tapping it puts it away, or does whatever `onClick` says. */
export function Plaque({ icon, color = 'var(--accent)', pct, title, value, unit, note, onClick }: {
  icon: string; color?: string; pct?: number; title: string; value: ReactNode; unit?: string; note?: string; onClick: () => void;
}) {
  return (
    <button className="room-plaque" onClick={onClick}>
      <Ring pct={pct ?? 0} size={64} stroke={5} color={color} track={pct === undefined ? 'transparent' : undefined}><span className="ico" aria-hidden>{icon}</span></Ring>
      <span className="txt">
        <b style={{ color }}>{title}</b>
        <span className="big num">{value}{unit && <small> {unit}</small>}</span>
        {note && <span className="note">{note}</span>}
      </span>
    </button>
  );
}

const day = (iso: string) => fmtDate(iso, { day: 'numeric', month: 'short' });

/** The next workout, laid out in the room: the whole list, or one machine at a time with the camera and Bro
 *  going ahead of you. */
export function WorkoutPanel({ plans, start, step, setStep, placed, has, ctrl, draft, onClose }: {
  plans: Plan[];
  start: string; // the routine that's next
  step: { plan: string; i: number | null };
  setStep: (s: { plan: string; i: number | null }) => void;
  placed: Placed[];
  has: (station: string) => boolean; // whether a machine is yours, in the room or put away
  ctrl: RoomController | null;
  draft: boolean; // a workout is already under way on this phone
  onClose: () => void;
}) {
  const plan = plans.find((p) => p.routine.id === step.plan) ?? plans[0];
  const { i } = step;
  const at = i === null ? null : plan.steps[i];
  const go = draft ? '#/log' : logHref(undefined, `routine=${plan.routine.id}`);
  const go2 = draft ? 'Back to your workout' : 'Start this workout';

  // Go and look at the machine, and Bro shows how it's done.
  useEffect(() => {
    if (!ctrl) return;
    const uid = at?.station ? placed.find((p) => p.item === `station-${at.station}`)?.uid : undefined;
    ctrl.focus(uid ?? (i === null ? null : placed.find((p) => p.item === 'board')?.uid ?? null), true);
    if (uid) ctrl.use(uid);
  }, [ctrl, plan.routine.id, i]); // not `placed`: moving on is the only reason to look elsewhere

  if (at && i !== null) {
    const last = i === plan.steps.length - 1;
    return (
      <div className="room-card room-step glass">
        <div className="row between">
          <span className="tiny dim num">{i + 1} of {plan.steps.length} · {plan.routine.name}</span>
          <button className="icon-btn" aria-label="Close" onClick={onClose}><Icon name="x" size={16} /></button>
        </div>
        <StepText s={at} where={placed.some((p) => p.item === `station-${at.station}`) ? 'here' : at.station && has(at.station) ? 'stored' : 'locked'} />
        <div className="row" style={{ gap: 8, marginTop: 12 }}>
          <button className="btn tint" aria-label={i ? 'Previous exercise' : 'Back to the list'} onClick={() => setStep({ ...step, i: i ? i - 1 : null })}><Icon name="chevL" size={18} stroke={2.4} /></button>
          {last
            ? <a className="btn primary grow" href={go}>{go2}</a>
            : <button className="btn primary grow" onClick={() => setStep({ ...step, i: i + 1 })}>Next: {plan.steps[i + 1].name}</button>}
        </div>
      </div>
    );
  }
  return (
    <div className="room-panel glass">
      <div className="row between" style={{ marginBottom: 10 }}>
        <div>
          <h2>{plan.routine.name}</h2>
          {plan.routine.id === start && <div className="tiny dim">Next up</div>}
        </div>
        <button className="btn sm tint" onClick={onClose}>Close</button>
      </div>
      {plans.length > 1 && (
        <div className="chips" style={{ marginBottom: 12 }}>
          {plans.map((p) => <button key={p.routine.id} className={`chip${p === plan ? ' on' : ''}`} onClick={() => setStep({ plan: p.routine.id, i: null })}>{p.routine.name}</button>)}
        </div>
      )}
      <div className="row" style={{ gap: 8 }}>
        <a className="btn primary grow" href={go}><Icon name="play" size={17} fill /> {draft ? 'Resume' : 'Start'}</a>
        {plan.steps.length > 0 && <button className="btn tint grow" onClick={() => setStep({ plan: plan.routine.id, i: 0 })}>Walk me through it</button>}
      </div>
      <div className="room-steps">
        {plan.steps.map((s, k) => (
          <button key={`${s.exerciseId}${k}`} onClick={() => setStep({ plan: plan.routine.id, i: k })}>
            <span className="n num">{k + 1}</span>
            <span className="grow">
              <b>{s.name}</b>
              <span className="small dim">{s.last ? `Last time ${s.last.text}` : 'First time'}</span>
            </span>
            <span className="small num" style={{ flex: 'none' }}>{s.target}</span>
          </button>
        ))}
        {!plan.steps.length && <div className="small dim" style={{ padding: '10px 0' }}>There’s nothing in this routine yet. <a href={`#/routines/${plan.routine.id}`}>Add some exercises</a></div>}
      </div>
    </div>
  );
}

function StepText({ s, where }: { s: PlanStep; where: 'here' | 'stored' | 'locked' }) {
  const machine = STATIONS.find((x) => x.id === s.station);
  return (
    <div className="stack" style={{ gap: 5 }}>
      <div className="row between" style={{ alignItems: 'baseline' }}>
        <b className="room-step-name">{s.name}</b>
        <span className="gold bold num" style={{ flex: 'none' }}>{s.target}</span>
      </div>
      <div className="small">{s.last ? `On ${day(s.last.date)} you did ${s.last.text}.` : 'You haven’t logged this one yet, so today sets the mark.'}</div>
      {s.up && <div className="small accent bold">You hit every rep, so try {fmtKg(s.up.to)}.</div>}
      {s.note && <div className="small dim">{s.note}</div>}
      {machine && where === 'locked' && <div className="small dim">The {machine.name.toLowerCase()} joins your gym with your first Bronze medal on {machine.what}.</div>}
      {machine && where === 'stored' && <div className="small dim">Your {machine.name.toLowerCase()} is in storage. You can put it back out from the shop.</div>}
    </div>
  );
}

/** A present from the owner: open it, and its stars go to the shop. `opened` once you have. */
export function GiftCard({ gift, opened, onOpen, onShop, onClose }: { gift: Gift; opened: boolean; onOpen: () => void; onShop: () => void; onClose: () => void }) {
  return (
    <div>
      <div className="row between">
        <div className="bold">{opened ? gift.title : 'Bro has a present for you'}</div>
        <button className="icon-btn" aria-label="Close" onClick={onClose}><Icon name="x" size={16} /></button>
      </div>
      {opened ? (
        <>
          <div className="room-gift"><Icon name="star" size={26} fill /> {gift.stars}</div>
          <div className="small">{gift.text}</div>
          <div className="small dim" style={{ margin: '4px 0 12px' }}>These stars are only for the shop, so your level stays as it was.</div>
          <button className="btn primary block" onClick={onShop}>Go to the shop</button>
        </>
      ) : (
        <>
          <div className="room-gift" aria-hidden>🎁</div>
          <button className="btn primary block" onClick={onOpen}>Open it</button>
        </>
      )}
    </div>
  );
}

/** What your training changed in the room since you last looked in. A tap goes and shows it. */
export function NewsCard({ news, onGo, onClose }: { news: News[]; onGo: (item: string) => void; onClose: () => void }) {
  const [all, setAll] = useState(false);
  const shown = all ? news : news.slice(0, 4);
  return (
    <div>
      <div className="row between">
        <div className="bold">Since your last visit</div>
        <button className="icon-btn" aria-label="Close" onClick={onClose}><Icon name="x" size={16} /></button>
      </div>
      <div className="room-news">
        {shown.map((n) => (
          <button key={n.text} disabled={!n.item} onClick={() => n.item && onGo(n.item)}>
            <span className="ico">{n.icon}</span>
            <span className="grow small">{n.text}</span>
            {n.item && <Icon name="chevR" size={15} stroke={2.4} className="muted" />}
          </button>
        ))}
        {news.length > shown.length && <button onClick={() => setAll(true)}><span className="ico" /><span className="grow small dim">And {news.length - shown.length} more</span></button>}
      </div>
    </div>
  );
}

const BEST_KEY = 'gymxp:hoopbest'; // this phone's best run at the hoop: only for fun, so it isn't synced
const readBest = () => {
  try {
    return Number(localStorage.getItem(BEST_KEY)) || 0;
  } catch {
    return 0;
  }
};
const SWEEP = 1300; // ms for the marker to cross and come back
const ZONE = 0.11; // half the green zone's width, as a share of the bar

/** Tap when the marker is in the green: a small thing to do between sets. It pays no stars. */
export function HoopGame({ uid, ctrl }: { uid: string; ctrl: RoomController }) {
  const [run, setRun] = useState(0);
  const [best, setBest] = useState(readBest);
  const [say, setSay] = useState('Shoot when the marker is in the green.');
  const [flying, setFlying] = useState(false);
  const mark = useRef<HTMLSpanElement>(null);
  const pos = useRef(0);
  useEffect(() => {
    let raf = 0;
    const t0 = performance.now();
    const f = (now: number) => {
      const k = ((now - t0) % SWEEP) / SWEEP;
      pos.current = k < 0.5 ? k * 2 : 2 - k * 2;
      if (mark.current) mark.current.style.left = `${pos.current * 100}%`;
      raf = requestAnimationFrame(f);
    };
    if (!flying) raf = requestAnimationFrame(f);
    return () => cancelAnimationFrame(raf);
  }, [flying]);
  const shoot = () => {
    if (flying) return;
    const off = pos.current - 0.5;
    const how: Shot = Math.abs(off) <= ZONE ? 'in' : off < 0 ? 'short' : 'long';
    setFlying(true);
    ctrl.shoot(uid, how, () => {
      hoopSound(how);
      if (how === 'in') {
        const n = run + 1;
        setRun(n);
        setSay(n === 1 ? 'Nothing but net.' : `${n} in a row.`);
        if (n > best) {
          setBest(n);
          try {
            localStorage.setItem(BEST_KEY, String(n));
          } catch { /* fine without it */ }
        }
      } else {
        setRun(0);
        setSay(how === 'short' ? 'Just short. A little later next time.' : 'Off the board. A little sooner next time.');
      }
      setTimeout(() => setFlying(false), 900);
    });
  };
  return (
    <div className="stack" style={{ gap: 10 }}>
      <div className="row between small"><span>{say}</span><span className="dim num" style={{ flex: 'none' }}>{best > 0 ? `Best ${best}` : ''}</span></div>
      <div className="hoop-bar" aria-hidden><i style={{ left: `${(0.5 - ZONE) * 100}%`, width: `${ZONE * 200}%` }} /><span ref={mark} /></div>
      <button className="btn primary block" disabled={flying} onClick={shoot}>Shoot</button>
    </div>
  );
}

const LIGHTS: [LightChoice, string][] = [['clock', 'Clock'], ['day', 'Day'], ['dusk', 'Evening'], ['night', 'Night']];
/** The light outside: the clock's, or whichever you like. */
export function LightPicker({ value, onChange }: { value: LightChoice; onChange: (l: LightChoice) => void }) {
  return (
    <div className="stack" style={{ gap: 9 }}>
      <div className="dim">{value === 'clock' ? 'It follows the time of day.' : 'It stays like this until you set it back to the clock.'}</div>
      <Segmented<LightChoice> value={value} options={LIGHTS} onChange={onChange} />
    </div>
  );
}

/** A picture of the room, to keep or send to someone. */
export function PhotoSheet({ canvas, caption, onClose }: { canvas: HTMLCanvasElement; caption: string; onClose: () => void }) {
  const [pic, setPic] = useState<{ url: string; file: File } | null>(null);
  useEffect(() => {
    let url = '';
    const x = canvas.getContext('2d')!;
    const { width: w, height: h } = canvas;
    const g = x.createLinearGradient(0, h * 0.86, 0, h);
    g.addColorStop(0, 'rgba(5,5,6,0)');
    g.addColorStop(1, 'rgba(5,5,6,0.85)');
    x.fillStyle = g;
    x.fillRect(0, h * 0.8, w, h * 0.2);
    x.textAlign = 'center';
    x.fillStyle = '#ffffff';
    x.font = `800 ${Math.round(w * 0.045)}px "SF Pro Rounded", ui-rounded, system-ui, sans-serif`;
    x.fillText('My gym', w / 2, h * 0.945);
    x.fillStyle = 'rgba(235,235,245,0.72)';
    x.font = `600 ${Math.round(w * 0.027)}px system-ui, sans-serif`;
    x.fillText(caption, w / 2, h * 0.975);
    canvas.toBlob((b) => {
      if (!b) return;
      const file = new File([b], 'my-gym.jpg', { type: 'image/jpeg' });
      setPic({ url: (url = URL.createObjectURL(b)), file });
    }, 'image/jpeg', 0.9);
    return () => URL.revokeObjectURL(url);
  }, [canvas]); // the caption is drawn once, onto the picture
  const canShare = !!pic && !!navigator.canShare?.({ files: [pic.file] });
  const share = async () => {
    try {
      await navigator.share({ files: [pic!.file] });
    } catch (e) {
      if ((e as Error).name !== 'AbortError') toast('Sharing didn’t work here. You can save the picture instead.');
    }
  };
  return (
    <Sheet onClose={onClose} title="Your gym">
      <div className="stack" style={{ gap: 12 }}>
        {pic ? <img src={pic.url} alt="Your gym" className="room-photo" /> : <div className="room-photo" />}
        {canShare && <button className="btn primary block" onClick={share}><Icon name="upload" size={18} /> Share it</button>}
        {pic && <a className={`btn block ${canShare ? 'tint' : 'primary'}`} href={pic.url} download={pic.file.name}><Icon name="download" size={18} /> Save the picture</a>}
      </div>
    </Sheet>
  );
}
