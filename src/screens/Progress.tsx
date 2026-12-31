import { useMemo, useState } from 'react';
import { useData } from '../lib/store';
import { fmtSetList } from '../lib/exercises';
import { useExerciseMap, useGame } from '../lib/game';
import { asLastHeld, heldOne, medalOf, MEDALS, sortSessions } from '../lib/engine';
import { addDays, fmtDate, fmtNum, plural, today, weekKey } from '../lib/util';
import { navigate, type Route } from '../lib/router';
import { ColumnChart, LineChart } from '../components/charts';
import { WorkoutRow } from '../components/WorkoutRow';
import { LiftGoalCard, LiftGoalPrompt } from '../components/LiftGoal';
import { Muscles } from './Muscles';
import { Body } from './Body';
import { currentKg } from '../lib/body';
import { Icon } from '../components/Icon';
import { Cell, CellIcon, Empty, ExerciseThumb, InfoLine, LargeTitle, PageHead, Ring, Segmented, ProgressBar } from '../components/ui';

type Tab = 'workouts' | 'body' | 'lifts' | 'muscles';

export function Progress({ route }: { route: Route }) {
  const data = useData();
  const q = route.query.get('tab');
  const tab: Tab = q === 'lifts' || q === 'body' || q === 'muscles' ? q : 'workouts';
  const count = data.sessions.filter((s) => !s.deleted).length;
  return (
    <div className="stack-lg fade-in">
      <LargeTitle eyebrow={plural(count, 'workout')} title="Progress" />
      <Segmented<Tab> value={tab} options={[['workouts', 'Activity'], ['lifts', 'Strength'], ['muscles', 'Muscles'], ['body', 'Body']]} onChange={(t) => navigate(`progress?tab=${t}`, true)} />
      {tab === 'workouts' && <Workouts />}
      {tab === 'lifts' && <Lifts />}
      {tab === 'muscles' && <Muscles route={route} />}
      {tab === 'body' && <Body />}
    </div>
  );
}

const PAGE = 12; // workouts shown before "Show more"

function Workouts() {
  const [shown, setShown] = useState(PAGE);
  const data = useData();
  const g = useGame();
  const exMap = useExerciseMap();
  const goal = g.weekGoal;
  const sessions = useMemo(() => sortSessions(data.sessions).reverse(), [data.sessions]);

  const weeks = useMemo(() => {
    const counts = new Map<string, Set<string>>();
    for (const s of sessions) {
      const k = weekKey(s.date);
      if (!counts.has(k)) counts.set(k, new Set());
      counts.get(k)!.add(s.date);
    }
    const out = [];
    let wk = weekKey(today());
    for (let i = 0; i < 12; i++) {
      out.unshift({ key: wk, label: fmtDate(wk, { day: 'numeric', month: 'short' }), value: counts.get(wk)?.size ?? 0, tip: `Week of ${fmtDate(wk, { day: 'numeric', month: 'short' })}` });
      wk = addDays(wk, -7);
    }
    return out;
  }, [sessions]);

  const byMonth = useMemo(() => {
    const m = new Map<string, { list: typeof sessions; days: Set<string> }>(); // the days count the whole month, shown or not
    sessions.forEach((s, i) => {
      const k = s.date.slice(0, 7);
      if (!m.has(k)) m.set(k, { list: [], days: new Set() });
      m.get(k)!.days.add(s.date);
      if (i < shown) m.get(k)!.list.push(s);
    });
    return [...m.entries()].filter(([, x]) => x.list.length);
  }, [sessions, shown]);

  if (!sessions.length)
    return (
      <Empty title="No workouts yet">
        Your history, weekly chart and star count will show up here.
        <div style={{ marginTop: 14 }}><a className="btn sm tint" href="#/import"><Icon name="download" size={16} /> Import past workouts</a></div>
      </Empty>
    );

  const thisMonth = new Set(sessions.filter((s) => s.date.slice(0, 7) === today().slice(0, 7)).map((s) => s.date)).size;
  const avg = weeks.reduce((a, w) => a + w.value, 0) / weeks.length;
  const timed = sessions.filter((s) => s.watch?.durationMin);
  const avgMin = timed.length ? timed.reduce((a, s) => a + (s.watch!.durationMin ?? 0), 0) / timed.length : 0;

  return (
    <div className="stack-lg">
      <div className="passport" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
        <div><div className="label">This month</div><div className="value">{thisMonth}<small>days</small></div></div>
        <div><div className="label">Avg / week</div><div className="value" style={{ color: avg >= goal ? 'var(--accent)' : undefined }}>{fmtNum(avg, 1)}</div></div>
        <div><div className="label">Avg session</div><div className="value">{avgMin ? Math.round(avgMin) : '—'}<small>min</small></div></div>
      </div>

      <div className="card stack">
        <div className="row between">
          <div>
            <h3>Gym days per week</h3>
            <div className="tiny dim">Last 12 weeks · goal {goal}</div>
          </div>
        </div>
        <ColumnChart bars={weeks} refLine={{ y: goal, label: 'goal' }} label="Gym visits per week, last 12 weeks" format={(v) => `${v} visit${v === 1 ? '' : 's'}`} />
      </div>

      {g.timeline.length > 1 && (
        <div className="card stack">
          <div>
            <h3>Total stars</h3>
            <div className="tiny dim">{fmtNum(g.totalStars)}★ · level {g.level.level}</div>
          </div>
          <LineChart points={g.timeline.map((t) => ({ date: t.date, y: t.stars }))} label="Total stars over time" format={(v) => `${fmtNum(v)}★`} />
        </div>
      )}

      {byMonth.map(([month, { list, days }]) => (
        <div key={month} className="stack" style={{ gap: 10 }}>
          <div className="section-title">{fmtDate(`${month}-01`, { month: 'long', year: 'numeric' })} · {plural(days.size, 'visit')}</div>
          <div className="group">
            {list.map((s) => <WorkoutRow key={s.id} s={s} r={g.sessions.get(s.id)} exMap={exMap} />)}
          </div>
        </div>
      ))}

      {shown < sessions.length && <button className="btn block" onClick={() => setShown((n) => n + PAGE * 2)}>Show more</button>}

      <div className="group">
        <Cell href="#/import" icon={<CellIcon name="download" color="#0a84ff" />} title="Import past workouts" sub="Add training you did before Bro" />
      </div>
    </div>
  );
}

function Lifts() {
  const data = useData();
  const g = useGame();
  const exMap = useExerciseMap();
  const list = [...g.bests.entries()].sort((a, b) => b[1].lastDate.localeCompare(a[1].lastDate));
  const goal = data.profile.liftGoal;
  const goalCard = goal ? <LiftGoalCard goal={goal} /> : <LiftGoalPrompt />;
  if (!list.length) return <div className="stack-lg">{goalCard}<Empty title="No lifts yet">Every exercise you log gets its own progress chart, records and medal.</Empty></div>;
  return (
    <div className="stack-lg">
      {goalCard}
      <div className="stack">
        <p className="tiny dim" style={{ padding: '0 4px' }}>Machine medals: +1 point per workout, +3 when you beat your last time. {MEDALS.map((m) => `${m.icon} ${m.n}`).join(' · ')}</p>
        <div className="group">
          {list.map(([id, b]) => {
            const ex = exMap.get(id);
            const m = medalOf(b.points);
            const reps = !!(ex?.bwFactor || ex?.benchmark);
            return (
              <a key={id} className="cell" href={`#/lift/${encodeURIComponent(id)}`} style={{ '--inset': '68px' } as React.CSSProperties}>
                <ExerciseThumb ex={ex} className="thumb sm" />
                <div className="grow">
                  <div className="cell-title ellipsis">{ex?.name ?? 'Unknown'}</div>
                  <div className="cell-sub">{m.current ? `${m.current.icon} ${m.current.name} · ` : ''}{plural(b.sessions, 'session')} · {fmtDate(b.lastDate, { day: 'numeric', month: 'short' })}</div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div className="display" style={{ fontSize: '1.1rem' }}>{reps ? b.maxReps : fmtNum(asLastHeld(b, b.maxKg), 1)}<span className="tiny dim" style={{ fontFamily: 'var(--font)', fontWeight: 600 }}> {reps ? (ex?.benchmark === 'ladder' ? 'rungs' : ex?.benchmark === 'cindy' ? 'rnds' : ex?.hold ? 'sec' : 'reps') : 'kg'}</span></div>
                  <div className="tiny muted">{ex?.assisted ? 'least assist' : 'best'}</div>
                </div>
              </a>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function LiftDetail({ id }: { id: string }) {
  const data = useData();
  const g = useGame();
  const exMap = useExerciseMap();
  const ex = exMap.get(id);
  const hist = g.history.get(id) ?? [];
  const best = g.bests.get(id);
  // Bodyweight moves and Hero benchmarks are about reps / rounds / rungs (seconds for holds), not kilos.
  const repMode = !!(ex?.bwFactor || ex?.benchmark);
  const repUnit = ex?.benchmark === 'ladder' ? 'rungs' : ex?.benchmark === 'cindy' ? 'rounds' : ex?.hold ? 'seconds' : 'reps';
  const [metric, setMetric] = useState<'kg' | 'e1rm' | 'volume' | 'reps'>(repMode ? 'reps' : 'kg');
  // One point per day (two workouts on the same day: best value for metrics, summed volume).
  const byDay = new Map<string, number>();
  for (const h of hist) {
    const v = metric === 'reps' ? Math.max(...h.sets.map((x) => x.reps)) : metric === 'kg' ? asLastHeld(best, h.bestKg) : metric === 'e1rm' ? Math.round(asLastHeld(best, h.bestE1rm) * 10) / 10 : Math.round(h.volume);
    const prev = byDay.get(h.date);
    byDay.set(h.date, prev === undefined ? v : metric === 'volume' ? prev + v : ex?.assisted ? Math.min(prev, v) : Math.max(prev, v));
  }
  const pts = [...byDay].map(([date, y]) => ({ date, y }));
  const first = pts[0]?.y;
  const lastPt = pts[pts.length - 1]?.y;
  const change = first !== undefined && lastPt !== undefined && pts.length > 1 && first ? (lastPt - first) / first : null;
  const unit = metric === 'reps' ? repUnit : 'kg';
  // Relative strength for barbell lifts, where the usual standards (1.5× bodyweight and so on) apply.
  const bw = currentKg(data.weights);
  const rel = best && ex?.barKg !== undefined && !ex.assisted && !ex.hold && best.maxE1rm > 0 && bw > 0 ? best.maxE1rm / bw : null;

  return (
    <div className="stack-lg">
      <PageHead title={ex?.name ?? 'Exercise'} backTo="progress?tab=lifts" right={<a className="icon-btn glass" href={`#/guide/${encodeURIComponent(id)}`} aria-label="How to"><Icon name="info" size={19} /></a>} />

      {best && (
        <div className="card stack" style={{ gap: 14 }}>
          <div className="row" style={{ gap: 14 }}>
            <ExerciseThumb ex={ex} />
            <div className="grow">
              <div className="kicker">{repMode ? 'Best set' : ex?.assisted ? 'Least assistance' : 'Heaviest set'}</div>
              <div className="row" style={{ gap: 8, alignItems: 'baseline' }}>
                <span className="display" style={{ fontSize: '2.2rem' }}>{repMode ? best.maxReps : fmtNum(asLastHeld(best, best.maxKg), 1)}</span>
                <span className="dim bold">{repMode ? repUnit : 'kg'}</span>
                {change !== null && Math.abs(change) >= 0.005 && (
                  <span className={`tag ${(ex?.assisted ? change < 0 : change > 0) ? 'accent' : ''}`}>{change > 0 ? '▲' : '▼'} {Math.abs(Math.round(change * 100))}%</span>
                )}
              </div>
              <div className="tiny dim">{fmtDate(repMode ? best.maxRepsDate : best.maxKgDate, { day: 'numeric', month: 'short', year: 'numeric' })}</div>
            </div>
          </div>
          {pts.length > 0 && (
            <>
              <div className="chips" style={{ margin: 0, padding: 0 }}>
                {repMode && <button className={`chip${metric === 'reps' ? ' on' : ''}`} onClick={() => setMetric('reps')}>Best {repUnit}</button>}
                {!repMode && <button className={`chip${metric === 'kg' ? ' on' : ''}`} onClick={() => setMetric('kg')}>{ex?.assisted ? 'Assistance' : 'Top weight'}</button>}
                {ex?.hold && !repMode && <button className={`chip${metric === 'reps' ? ' on' : ''}`} onClick={() => setMetric('reps')}>Longest</button>}
                {!ex?.assisted && !ex?.hold && !repMode && <button className={`chip${metric === 'e1rm' ? ' on' : ''}`} onClick={() => setMetric('e1rm')}>Est. 1RM</button>}
                <button className={`chip${metric === 'volume' ? ' on' : ''}`} onClick={() => setMetric('volume')}>Volume</button>
              </div>
              {hist.some((h) => heldOne(h.sets)) && (
                <p className="tiny dim" style={{ margin: 0 }}>
                  {best.one ? 'Weights are for one dumbbell in both hands. Days with one in each hand count as the two together.' : 'Weights are per hand. Days with one dumbbell in both hands count as half in each.'}
                </p>
              )}
              <LineChart points={pts} unit={unit} label={`${ex?.name} ${metric}`} format={(v) => `${fmtNum(v, 1)} ${unit}`} />
              {metric === 'e1rm' && (
                <InfoLine title="Estimated 1-rep max" more={<>
                  <p>The Epley formula turns any set into the weight you could likely lift once, so sets with different reps compare: 50 kg × 12 ≈ 70 kg × 1.</p>
                  <p>A set longer than 12 reps counts as 12, because estimates from long sets aren't reliable.</p>
                </>}>
                  What you could likely lift once, worked out from your sets.
                </InfoLine>
              )}
            </>
          )}
        </div>
      )}

      {best && (
        <div className="passport" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
          {repMode ? (
            ex?.benchmark === 'ladder'
              ? <div><div className="label">Fastest ladder</div><div className="value">{best.maxKg ? best.maxKg : '—'}<small>min</small></div></div>
              : <div><div className="label">{ex?.benchmark ? 'Best vest' : 'Most added'}</div><div className="value">{best.maxKg}<small>kg</small></div></div>
          ) : !ex?.assisted && !ex?.hold ? (
            <div><div className="label">Est. 1RM</div><div className="value">{fmtNum(asLastHeld(best, best.maxE1rm), 1)}<small>kg</small></div></div>
          ) : (
            <div><div className="label">{ex?.hold ? 'Longest' : 'Most reps'}</div><div className="value">{best.maxReps}{ex?.hold && <small>s</small>}</div></div>
          )}
          {rel !== null
            ? <div><div className="label">× Bodyweight</div><div className="value">{fmtNum(rel, 2)}<small>×</small></div></div>
            : <div><div className="label">Sessions</div><div className="value">{best.sessions}</div></div>}
          <div><div className="label">Last</div><div className="value" style={{ fontSize: '1.05rem', paddingTop: 4 }}>{fmtDate(best.lastDate, { day: 'numeric', month: 'short' })}</div></div>
        </div>
      )}
      {rel !== null && (
        <InfoLine title="× Bodyweight" style={{ marginTop: -8, padding: '0 4px' }} more={<p>Relative strength: your estimated 1RM divided by this week's average bodyweight, {fmtNum(bw, 1)} kg. It shows strength gained even while your weight changes.</p>}>
          Strength for your size, so it counts even while your weight changes.
        </InfoLine>
      )}

      {best && <MedalCard points={best.points} gain={best.gain} />}

      <div className="stack">
        <div className="section-title">History</div>
        <div className="group">
          {[...hist].reverse().map((h) => (
            <Cell key={h.sessionId} href={`#/session/${h.sessionId}`} title={fmtDate(h.date)} sub={<span className="num">{fmtSetList(ex, h.sets)}</span>} />
          ))}
          {hist.length === 0 && <Cell title="Not logged yet" sub="Your first time sets your baseline" />}
        </div>
      </div>
    </div>
  );
}

function MedalCard({ points, gain }: { points: number; gain: number | null }) {
  const m = medalOf(points);
  return (
    <div className="card row" style={{ gap: 14 }}>
      <Ring pct={m.pct} size={52} stroke={4.5} color="var(--gold)"><span style={{ fontSize: '1.4rem' }}>{m.current?.icon ?? '🔰'}</span></Ring>
      <div className="grow stack" style={{ gap: 4 }}>
        <span className="bold">{m.current ? `${m.current.name} medal` : 'No medal yet'}{gain !== null && gain >= 0.005 && <span className="tag accent" style={{ marginLeft: 8 }}>+{Math.round(gain * 100)}% since you started</span>}</span>
        <span className="tiny dim">{m.next ? `${points} of ${m.next.n} points → ${m.next.icon} ${m.next.name}` : 'Maxed out. Respect.'}</span>
        {m.next && <ProgressBar thin gold pct={m.pct} />}
      </div>
    </div>
  );
}
