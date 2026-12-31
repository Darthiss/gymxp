import { useMemo, useState, type CSSProperties } from 'react';
import { useGame } from '../lib/game';
import { FLAMES, MEDALS, RANKS, RULES, SEASON_TIERS, starsForLevel } from '../lib/engine';
import { ACHIEVEMENTS, RARITY_STARS, rarityOf, type AchievementDef, type Rarity } from '../lib/trophies';
import { FEATURES } from '../lib/features';
import { LevelCard, SeasonCard, SeasonMedal } from '../components/Progression';
import { careerClock, LEGENDS, timesMoved, type Legend } from '../lib/legends';
import { careerStory, closestToWin, trophyShelves, type TrophyItem } from '../lib/career';
import { fmtProgress } from '../lib/today';
import { fmtDate, fmtKg, fmtNum, plural } from '../lib/util';
import { navigate, type Route } from '../lib/router';
import { Icon } from '../components/Icon';
import { TrophyFigure } from '../components/TrophyFigure';
import { Cell, Empty, InfoLine, LargeTitle, Ring, Segmented, SectionHead, Sheet, ProgressBar } from '../components/ui';

type Tab = 'overview' | 'achievements' | 'legends';

export function Awards({ route }: { route: Route }) {
  const g = useGame();
  const q = route.query.get('tab');
  const tab: Tab = q === 'achievements' || (q === 'legends' && FEATURES.legends) ? q : 'overview';
  const [help, setHelp] = useState(false);

  return (
    <div className="stack-lg fade-in">
      <LargeTitle
        eyebrow={`Level ${g.level.level} · ${plural(g.visits, 'visit')}`}
        title="Career"
        actions={<button className="icon-btn" aria-label="How progression works" onClick={() => setHelp(true)}><Icon name="info" size={19} /></button>}
      />
      <LevelCard g={g} />
      <Segmented<Tab>
        value={tab}
        options={[['overview', 'Overview'], ['achievements', `Trophies ${g.unlocked.length}`], ...(FEATURES.legends ? [['legends', 'Legends'] as [Tab, string]] : [])]}
        onChange={(t) => navigate(t === 'overview' ? 'awards' : `awards?tab=${t}`, true)}
      />
      {tab === 'overview' && <Overview />}
      {tab === 'achievements' && <Achievements />}
      {tab === 'legends' && <Legends />}
      {help && <HowItWorks onClose={() => setHelp(false)} />}
    </div>
  );
}

function Overview() {
  const g = useGame();
  const L = g.level;
  const [allRanks, setAllRanks] = useState(false);
  const past = g.seasons.filter((x) => x.key !== g.season.key).reverse();
  const idx = RANKS.indexOf(L.rank);
  const shown = allRanks ? RANKS : RANKS.slice(Math.max(0, idx - 1), idx + 3);
  const h = g.hero;
  const focus = [...h.pillars].filter((p) => p.id !== 'training').sort((a, b) => b.weight * (1 - b.score) - a.weight * (1 - a.score))[0];

  return (
    <div className="stack-lg">
      <div className="stack">
        <SectionHead title="Season" />
        <div className="card"><SeasonCard g={g} /></div>
        {past.length > 0 && (
          <div className="chips">
            {past.map((x) => {
              const t = x.tier >= 0 ? SEASON_TIERS[x.tier] : null;
              return <span key={x.key} className="chip" style={{ cursor: 'default' }}>{t && <SeasonMedal tier={x.tier} won size={20} />} {x.label} · <span style={{ color: t?.color ?? 'var(--text-2)' }}>{t?.name ?? 'No medal'}</span></span>;
            })}
          </div>
        )}
      </div>

      {FEATURES.hero && <div className="stack">
        <SectionHead title="Hero Physique" link="#/hero" linkLabel="Details" />
        <a href="#/hero" className="card card-link row" style={{ gap: 16 }}>
          <Ring pct={h.pct} size={76} stroke={7}>
            <span className="display" style={{ fontSize: '1.2rem' }}>{Math.round(h.pct * 100)}%</span>
          </Ring>
          <div className="grow stack" style={{ gap: 4 }}>
            <div className="bold" style={{ fontSize: '1.05rem' }}>{h.stage.icon} {h.stage.name}</div>
            {h.next && <div className="tiny dim">Next: {h.next.icon} {h.next.name} at {Math.round(h.next.min * 100)}% · +{RARITY_STARS[rarityOf(h.next.value)]}★</div>}
            {focus && <div className="tiny accent">Focus: {focus.icon} {focus.name}</div>}
          </div>
          <Icon name="chevR" size={18} className="chev" style={{ color: 'var(--muted)' }} />
        </a>
      </div>}

      <div className="stack">
        <SectionHead title="Rank ladder" onLink={() => setAllRanks((v) => !v)} linkLabel={allRanks ? 'Show less' : `All ${RANKS.length}`} />
        <div className="group ladder">
          {shown.map((r) => {
            const i = RANKS.indexOf(r);
            const current = r === L.rank;
            const reached = i <= idx;
            return (
              <div key={r.title} className={`rung${current ? ' current' : ''}`} aria-current={current ? 'step' : undefined} style={{ opacity: reached ? 1 : 0.5 }}>
                <span className="dot" style={{ background: r.color }}>{reached && !current && <Icon name="check" size={11} stroke={3.5} />}</span>
                <span className="grow">
                  <span className="bold" style={{ color: current ? r.color : undefined }}>{r.title}</span>
                  {current && <span className="you-tag">You</span>}
                </span>
                <span className="tiny dim num" style={{ textAlign: 'right' }}>
                  Level {r.minLevel}
                  <br />
                  <span className="muted">{fmtNum(starsForLevel(r.minLevel))}★</span>
                </span>
              </div>
            );
          })}
        </div>
      </div>

      <Story />

      <div className="stack">
        <SectionHead title="Lifetime" />
        <div className="passport">
          <Stat label="Total stars" value={`${fmtNum(g.totalStars)}★`} />
          <Stat label="Gym visits" value={fmtNum(g.visits)} />
          <Stat label="Perfect Weeks" value={fmtNum(g.perfectWeeks)} />
          <Stat label="Weight moved" value={fmtKg(g.totalVolume)} />
          <Stat label="Sets" value={fmtNum(g.totalSets)} />
          <Stat label="Time trained" value={`${fmtNum(g.totalMinutes / 60, 1)} h`} />
          <Stat label="Personal records" value={fmtNum(g.prCount)} />
          <Stat label="Exercises tried" value={fmtNum(g.exercisesTried)} />
          <Stat label="Active kcal" value={fmtNum(g.totalKcal)} />
          <Stat label="Best streak" value={`${g.streak.best} wk`} />
        </div>
      </div>
    </div>
  );
}

/** Your milestones in order: first workout, every rank, and every trophy worth remembering. */
function Story() {
  const g = useGame();
  const [all, setAll] = useState(false);
  const events = careerStory(g);
  if (!events.length) return null;
  return (
    <div className="stack">
      <SectionHead title="Your story" onLink={events.length > 5 ? () => setAll((v) => !v) : undefined} linkLabel={all ? 'Show less' : `All ${events.length}`} />
      <div className="group">
        {(all ? events : events.slice(0, 5)).map((e) => (
          <Cell
            key={e.id}
            href={e.sessionId ? `#/session/${e.sessionId}` : undefined}
            inset={60}
            icon={<span className={`story-icon${e.rarity ? ` rar-${e.rarity}` : ''}`} style={e.color ? { color: e.color } : undefined}>{e.icon}</span>}
            title={e.title}
            sub={`${fmtDate(e.date, { day: 'numeric', month: 'short', year: 'numeric' })} · ${e.kind}`}
          />
        ))}
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="label">{label}</div>
      <div className="value">{value}</div>
    </div>
  );
}

const RARITIES: [Rarity, string][] = [
  ['common', 'Under 3 months'], ['rare', 'Up to 1½ years'], ['epic', 'Up to 5 years'], ['legendary', 'Up to 10 years'], ['mythic', 'Longer than that'],
];
const cap = (x: string) => x[0].toUpperCase() + x.slice(1);
const longDate = (d: string) => fmtDate(d, { day: 'numeric', month: 'short', year: 'numeric' });

/** Progress toward a trophy, as a bar that fills to exactly what the numbers under it say. */
function TrophyProgress({ a, have }: { a: AchievementDef; have: number }) {
  if (!a.target || have <= 0) return null;
  return (
    <div className="stack" style={{ gap: 5, marginTop: 7 }}>
      <ProgressBar thin gold pct={have / a.target} />
      <div className="tiny dim num">{fmtProgress(a.category, have)} of {fmtProgress(a.category, a.target)}</div>
    </div>
  );
}

const Rarities = ({ a }: { a: AchievementDef }) => (a.rarity === 'common' ? null : <span className={`rarity rar-${a.rarity}`}>{cap(a.rarity)}</span>);

/** Something to win: the next trophy's name, how to get it, and how far along you are. */
function ToWinRow({ item, onOpen }: { item: TrophyItem; onOpen: () => void }) {
  const a = item.next!;
  return (
    <button className="cell to-win" onClick={onOpen}>
      <span className="medal"><TrophyFigure a={a} won={false} /></span>
      <span className="grow">
        <span className="row between" style={{ gap: 8 }}>
          <span className="cell-title">{a.title}</span>
          <span className="star-chip gold">+{a.stars}★</span>
        </span>
        <span className="cell-sub" style={{ display: 'block' }}>{a.desc}</span>
        <TrophyProgress a={a} have={item.have} />
      </span>
    </button>
  );
}

/** Something won: a ladder stands once, as its best tier, like in the cabinet in Bro's gym. */
function WonTile({ item, onOpen }: { item: TrophyItem; onOpen: () => void }) {
  const best = item.won[item.won.length - 1];
  return (
    <button className={`won-tile rar-${best.rarity}`} onClick={onOpen}>
      <span className="medal"><TrophyFigure a={best} won /></span>
      <b>{best.title}</b>
      {item.tiers.length > 1
        ? <small className="num">{item.name}<br />{item.won.length} of {item.tiers.length}</small>
        : <small className="num">{fmtDate(best.date, { day: 'numeric', month: 'short' })}</small>}
    </button>
  );
}

/** Everything about one trophy, or the whole ladder with where you are on it. */
function TrophySheet({ item, onClose }: { item: TrophyItem; onClose: () => void }) {
  const won = new Map(item.won.map((u) => [u.id, u]));
  if (item.tiers.length === 1) {
    const a = item.tiers[0], u = won.get(a.id);
    return (
      <Sheet title={a.title} onClose={onClose}>
        <div className={`trophy-detail rar-${a.rarity}`}>
          <span className={`medal${u ? ' won' : ''}`}><TrophyFigure a={a} won={!!u} /></span>
          <p>{a.desc}</p>
          <div className="row" style={{ gap: 8 }}><Rarities a={a} /><span className="star-chip gold">+{a.stars}★</span></div>
          {u ? <div className="small gold bold">Won on {longDate(u.date)}</div> : <div style={{ width: '100%' }}><TrophyProgress a={a} have={item.have} /></div>}
          {u?.sessionId && <a className="btn block" href={`#/session/${u.sessionId}`}>See the workout</a>}
        </div>
      </Sheet>
    );
  }
  return (
    <Sheet title={item.name} onClose={onClose}>
      <div className="stack">
        <p className="small dim">{item.next ? `You've won ${item.won.length} of ${item.tiers.length}. ${item.next.title} is next.` : `You've won all ${item.tiers.length}.`}</p>
        <div className="group ladder">
          {item.tiers.map((a) => {
            const u = won.get(a.id), next = a === item.next;
            return (
              <div key={a.id} className={`rung rar-${a.rarity}${next ? ' current' : ''}${u ? '' : ' locked'}`} aria-current={next ? 'step' : undefined}>
                <span className="dot">{u && <Icon name="check" size={11} stroke={3.5} />}</span>
                <span className="grow">
                  <span className="bold">{a.title}</span> <Rarities a={a} />
                  <span className="tiny dim" style={{ display: 'block', marginTop: 1 }}>{a.desc}</span>
                  {next && <TrophyProgress a={a} have={item.have} />}
                </span>
                {u ? <span className="tiny dim num">{longDate(u.date)}</span> : <span className="star-chip gold">+{a.stars}★</span>}
              </div>
            );
          })}
        </div>
      </div>
    </Sheet>
  );
}

const PREVIEW = 3;

function Achievements() {
  const g = useGame();
  const [view, setView] = useState<'next' | 'won'>('next');
  const [open, setOpen] = useState<TrophyItem | null>(null);
  const [expanded, setExpanded] = useState<string[]>([]);
  const shelves = useMemo(() => trophyShelves(g), [g]);
  const closest = closestToWin(shelves);
  const total = ACHIEVEMENTS.length;

  return (
    <div className="stack-lg">
      <div className="row trophy-sum">
        <Ring pct={g.unlocked.length / total} size={60} stroke={6} color="var(--gold)">
          <Icon name="trophy" size={23} style={{ color: 'var(--gold)' }} />
        </Ring>
        <div className="grow">
          <div className="display" style={{ fontSize: '1.4rem' }}>{g.unlocked.length} of {total} won</div>
          <InfoLine className="small dim" style={{ marginTop: 3 }} title="Stars and rarity" more={<>
            <p>Every trophy pays its stars once. The rarer it is, the more it pays. The times are rough, for someone training 3 times a week.</p>
            <div className="group">
              {RARITIES.map(([r, time]) => (
                <Cell key={r} title={<span className={`rar-${r}`} style={{ color: 'var(--rar)' }}>{cap(r)}</span>}
                  sub={`${time} · ${g.unlocked.filter((a) => a.rarity === r).length} of ${ACHIEVEMENTS.filter((a) => a.rarity === r).length} won`}
                  value={<span className="star-chip gold">+{RARITY_STARS[r]}★</span>} />
              ))}
            </div>
          </>}>Rarer trophies pay more stars.</InfoLine>
        </div>
      </div>

      <div className="chips">
        {([['next', 'Next up'], ['won', 'Won']] as const).map(([v, label]) => (
          <button key={v} className={`chip${view === v ? ' on' : ''}`} aria-pressed={view === v} onClick={() => setView(v)}>{label}</button>
        ))}
      </div>

      {view === 'next' && closest.length > 0 && (
        <div className="stack">
          <SectionHead title="Closest to you" />
          <div className="group">{closest.map((i) => <ToWinRow key={i.key} item={i} onOpen={() => setOpen(i)} />)}</div>
        </div>
      )}

      {view === 'won' && !g.unlocked.length && <Empty title="Your first trophy is one workout away">Everything you win lands here.</Empty>}

      {shelves.map((s) => {
        const items = view === 'won' ? s.won : s.toWin.filter((i) => !closest.includes(i));
        if (!items.length) return null;
        const all = view === 'won' || expanded.includes(s.name) || items.length <= PREVIEW + 1;
        return (
          <div key={s.name} className="stack">
            <div className="section-head"><h2>{s.name}</h2><span className="small dim num">{s.done} of {s.total} won</span></div>
            {view === 'won'
              ? <div className="won-grid">{items.map((i) => <WonTile key={i.key} item={i} onOpen={() => setOpen(i)} />)}</div>
              : (
                <div className="group">
                  {(all ? items : items.slice(0, PREVIEW)).map((i) => <ToWinRow key={i.key} item={i} onOpen={() => setOpen(i)} />)}
                  {!all && <button className="cell more" onClick={() => setExpanded((l) => [...l, s.name])}>Show {items.length - PREVIEW} more</button>}
                </div>
              )}
          </div>
        );
      })}

      {open && <TrophySheet item={open} onClose={() => setOpen(null)} />}
    </div>
  );
}

function LegendCard({ legend }: { legend: Legend }) {
  const g = useGame();
  const [more, setMore] = useState(false);
  const challenges = ACHIEVEMENTS.filter((a) => a.legend === legend.id);
  const unlocked = new Map(g.unlocked.map((a) => [a.id, a]));
  const done = challenges.filter((a) => unlocked.has(a.id)).length;
  const moved = timesMoved(g.totalVolume, legend);
  return (
    <div className="card stack legend">
      <div className="row" style={{ gap: 12 }}>
        <span className="legend-icon">{legend.icon}</span>
        <div className="grow stack" style={{ gap: 2 }}>
          <span className="bold">{legend.name}</span>
          <span className="tiny dim">{legend.blurb}</span>
        </div>
        <span className={`tag${done === challenges.length ? ' gold' : ''} num`} style={{ flex: 'none' }}>{done}/{challenges.length}</span>
      </div>
      <div className="stack" style={{ gap: 6 }}>
        {g.visits > 0 && <div className="legend-fact"><span>🕰️</span>{careerClock(g.visits, legend)}</div>}
        {moved > 0 && <div className="legend-fact"><span>🏋️</span>You've moved {legend.short}'s {legend.signature} {fmtNum(moved)} {moved === 1 ? 'time' : 'times'}.</div>}
      </div>
      <div className="stack challenges" style={{ gap: 0 }}>
        {challenges.map((a) => {
          const u = unlocked.get(a.id);
          return (
            <div key={a.id} className={`challenge${u ? ' done' : ''}`}>
              <span className="c-icon">{u ? <Icon name="check" size={15} stroke={3} /> : a.icon}</span>
              <div className="grow" style={{ minWidth: 0 }}>
                <div className="small bold">{a.title}</div>
                <div className="tiny dim" style={{ lineHeight: 1.35 }}>{u ? `Done ${fmtDate(u.date, { day: 'numeric', month: 'short', year: 'numeric' })}` : a.desc}</div>
              </div>
              <span className="star-chip gold">+{a.stars}★</span>
            </div>
          );
        })}
      </div>
      {legend.note && (
        <button className="btn ghost sm" style={{ alignSelf: 'flex-start', minHeight: 0, padding: 0 }} onClick={() => setMore((v) => !v)} aria-expanded={more}>{more ? 'Hide the numbers' : 'Where the numbers come from'}</button>
      )}
      {more && <p className="tiny muted" style={{ lineHeight: 1.45 }}>{legend.note}</p>}
    </div>
  );
}

function Legends() {
  return (
    <div className="stack">
      <p className="small dim" style={{ lineHeight: 1.5, padding: '0 4px' }}>
        Take on their challenges: machines count, and each one pays bonus stars. For a strength goal of your own, see Progress → Strength.
      </p>
      {LEGENDS.map((l) => <LegendCard key={l.id} legend={l} />)}
      <p className="tiny muted" style={{ padding: '0 4px' }}>Lift numbers are commonly reported bests, and training days are rough estimates, just for fun.</p>
    </div>
  );
}

function HowItWorks({ onClose }: { onClose: () => void }) {
  const rule = (stars: string, text: React.ReactNode) => (
    <Cell value={<span className="star-chip gold">{stars}</span>} style={{ minHeight: 46 } as CSSProperties}>
      <span className="grow small">{text}</span>
    </Cell>
  );
  return (
    <Sheet onClose={onClose} title="How it works">
      <div className="stack-lg">
        <div className="stack prose">
          <div>⭐ <b>Every workout earns up to 3 stars.</b> You showed up. You did the work ({RULES.workSets}+ sets). You beat your last time (more weight or more reps on at least half your exercises).</div>
          <div>🎖️ <b>Stars fill your level.</b> Levels never go down, and your rank is the name of your level band.</div>
          <div>🔥 <b>Train at least once a week to keep your streak.</b> Hit your weekly goal for a <b>Perfect Week</b>: bonus stars, and the longer your streak, the bigger the bonus.</div>
          <div>🏅 <b>Every machine has its own medal,</b> from {MEDALS[0].name} to {MEDALS[MEDALS.length - 1].name}, earned by using it and getting stronger on it.</div>
        </div>
        <div className="stack">
          <div className="section-title">Bonus stars</div>
          <div className="group">
            {rule(`×${FLAMES[0].mult}–×${FLAMES[FLAMES.length - 1].mult}`, `A Perfect Week pays your weekly goal in stars, up to ${RULES.perfectGoalCap}, multiplied by your flame: ${FLAMES.map((f) => `${f.name} at ${f.min || 1}+ weeks`).join(', ')}`)}
            {rule('+1★', `Each new record, up to ${RULES.recordCap} per workout`)}
            {rule(`+${RARITY_STARS.common}–${RARITY_STARS.mythic}★`, 'Each trophy, by rarity')}
            {rule(`+${RULES.seasonMedalStars}★`, 'Each season medal, counted in Perfect Weeks and reset every 3 months')}
            {rule(`+${RULES.challengeStars}★`, "This week's challenge")}
            {rule(`+${RULES.surpriseStars}★`, 'Surprises: coming back after a missed week, rain, cold, heat or a feriado')}
          </div>
          <p className="tiny muted" style={{ padding: '0 4px' }}>🛡 A shield covers a week with no workout. Start with {RULES.startShields}, earn one every {RULES.perfectWeeksPerShield} Perfect Weeks, hold up to {RULES.maxShields}.</p>
          <p className="tiny muted" style={{ padding: '0 4px' }}>Everything is recalculated from your log, so editing an old workout updates your stars and records correctly.</p>
        </div>
      </div>
    </Sheet>
  );
}
