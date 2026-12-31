import { useEffect, useMemo, useState } from 'react';
import { getStore, useData } from '../lib/store';
import { useExerciseMap, useGame } from '../lib/game';
import { sortSessions } from '../lib/engine';
import { ChallengeRow, LevelRow, StreakCard, UpNextRow } from '../components/Progression';
import { WorkoutRow } from '../components/WorkoutRow';
import { broSays, greeting, logHref, logMode, upNext } from '../lib/today';
import { holidayOn } from '../lib/holidays';
import { activeRoutines, dayNumber, lastDone, routineItems, totalSets, upNextRoutine } from '../lib/routines';
import { fmtDate, plural, today } from '../lib/util';
import { Icon } from '../components/Icon';
import { DayNo, SectionHead, SyncBadge } from '../components/ui';
import { Bro } from '../components/Bro';
import { LiftGoalRow } from '../components/LiftGoal';
import { RoomCard } from '../components/RoomCard';
import { currentPhase, liveWeights, phaseSummary, WAIST_CHECK_CM } from '../lib/body';

interface DraftPeek { date: string; startTime: string; exercises: unknown[] }

export function Home() {
  const data = useData();
  const g = useGame();
  const exMap = useExerciseMap();
  const recent = useMemo(() => sortSessions(data.sessions).reverse().slice(0, 3), [data.sessions]);
  // Routine shortcuts open the gym guide; the one you're due for comes first.
  const routines = useMemo(() => {
    const all = activeRoutines(data);
    const next = upNextRoutine(all, lastDone(data, all));
    return (next ? [next, ...all.filter((r) => r !== next)] : all).map((r) => ({ r, next: r === next, day: dayNumber(all, r) }));
  }, [data]);
  const trainedToday = data.sessions.some((s) => !s.deleted && s.date === today());
  const feriado = holidayOn(today());
  const closest = useMemo(() => upNext(g).slice(0, 1), [g]);
  const checkIn = useMemo(() => {
    const phase = currentPhase(data.profile);
    return phase ? phaseSummary(liveWeights(data.weights), phase, data.profile).waistCheck : null;
  }, [data.profile, data.weights]);

  // An unfinished workout on this device turns the main button into "Resume".
  const [draft, setDraft] = useState<DraftPeek | null>(null);
  useEffect(() => {
    let live = true;
    getStore().loadDraft<DraftPeek>().then((d) => live && setDraft(d && d.exercises.length ? d : null));
    return () => {
      live = false;
    };
  }, []);

  const name = data.profile.name.split(' ')[0];
  const mode = logMode(); // how you last logged: live at the gym, or afterwards
  const after = mode === 'after' && !draft;
  const plan = !draft && !trainedToday ? routines.find((x) => x.next)?.r : undefined; // the workout the main button starts
  const say = broSays(g, { trainedToday, draft: !!draft });

  return (
    <div className="stack-lg fade-in">
      <div className="hello">
        <Bro mood={say.mood} size={64} arms alive />
        <div className="grow">
          <div className="eyebrow">{fmtDate(today(), { weekday: 'long', day: 'numeric', month: 'short' })}</div>
          <h1>{name ? `Hey, ${name}` : greeting()}</h1>
        </div>
        <div className="actions">
          <SyncBadge label={false} />
          <a className="icon-btn glass" href="#/settings" aria-label="Settings"><Icon name="gear" size={19} /></a>
        </div>
      </div>
      <div className="bro-say">{say.text}</div>

      <StreakCard g={g} sessions={data.sessions} />

      <div className="stack" style={{ gap: 10 }}>
        {feriado && !trainedToday && (
          <div className="banner">🧉 <span><b>{feriado}</b>: train today for a bonus star</span></div>
        )}
        {checkIn && (
          <a className="banner" href="#/progress?tab=body" style={{ color: '#ffd3a1', background: 'var(--fire-soft)', textDecoration: 'none' }}>
            📏 <span><b>Gain check-in:</b> {checkIn === 'up' ? `your waist is up ${WAIST_CHECK_CM}+ cm since the gain began` : 'your waist has reached half your height'}. See Body.</span>
          </a>
        )}
        <a href={draft ? '#/log' : logHref(mode, plan && `routine=${plan.id}`)} className="cta">
          <span className="cta-ico"><Icon name={draft ? 'play' : after ? 'pencil' : 'dumbbell'} size={24} stroke={2.4} fill={!!draft} /></span>
          <span className="grow">
            <div className="t">{draft ? 'Resume workout' : plan ? `${after ? 'Log' : 'Start'} ${plan.name}` : after ? (trainedToday ? 'Log another workout' : 'Log today’s workout') : trainedToday ? 'Start another workout' : 'Start workout'}</div>
            <div className="s">
              {draft
                ? `${plural(draft.exercises.length, 'exercise')}${draft.startTime ? ` · started ${draft.startTime}` : ''}`
                : plan ? `${plural(routineItems(plan).length, 'exercise')} · ${plural(totalSets(plan), 'set')}`
                : after ? 'Fill it in after the gym, no phone needed there'
                : trainedToday ? 'For a second session today, like cardio later on' : 'Beat your last time for all 3 stars'}
            </div>
          </span>
          <Icon name="chevR" size={20} stroke={2.6} />
        </a>
        {!draft && (
          <div className="chips">
            {plan && <a className="chip accent" href={`#/routines/${plan.id}`}><Icon name="list" size={14} /> See the plan</a>}
            <a className="chip" href={logHref(after ? 'live' : 'after', plan && `routine=${plan.id}`)}>
              <Icon name={after ? 'clock' : 'history'} size={14} /> {after ? 'Start live instead' : 'Log it afterwards'}
            </a>
            {routines.filter(({ r }) => r !== plan).map(({ r, day }) => (
              <a key={r.id} className="chip" href={logHref(mode, `routine=${r.id}`)}>
                {day ? <DayNo n={day} /> : <Icon name="dumbbell" size={14} />} {r.name}
              </a>
            ))}
            {plan && <a className="chip" href={logHref(mode)}><Icon name="plus" size={14} /> Something else</a>}
          </div>
        )}
      </div>

      <div className="stack">
        <SectionHead title="Goals" link="#/awards" linkLabel="Career" />
        <div className="group">
          {closest.map((x) => <UpNextRow key={x.id} x={x} />)}
          {g.challenge && <ChallengeRow c={g.challenge} />}
          {data.profile.liftGoal && <LiftGoalRow goal={data.profile.liftGoal} />}
          <LevelRow g={g} />
        </div>
      </div>

      <div className="stack">
        <SectionHead title="Recent" link={recent.length ? '#/progress' : undefined} linkLabel="History" />
        {recent.length === 0 ? (
          <div className="card stack" style={{ alignItems: 'flex-start' }}>
            <div className="bold">No workouts yet</div>
            <div className="small dim">Your first workout earns all 3 stars. Already training?</div>
            <a className="btn sm tint" href="#/import"><Icon name="download" size={16} /> Import past workouts</a>
          </div>
        ) : (
          <div className="group">
            {recent.map((s) => <WorkoutRow key={s.id} s={s} r={g.sessions.get(s.id)} exMap={exMap} />)}
          </div>
        )}
      </div>

      <RoomCard />
    </div>
  );
}
