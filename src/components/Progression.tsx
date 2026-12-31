// Level card, streak card, season track, weekly challenge and goal rows.
import type { CSSProperties, ReactNode } from 'react';
import { RULES, SEASON_TIERS, type GameState, type QuestStatus } from '../lib/engine';
import { seasonTrack, streakNote, weekDays, weekMessage, type Goal } from '../lib/today';
import { addDays, fmtDate, fmtNum, plural, weekKey } from '../lib/util';
import type { Session } from '../lib/types';
import { Icon } from './Icon';
import { ProgressBar, Ring } from './ui';

/** Your identity: level, rank name, and the stars filling the current level. */
export function LevelCard({ g }: { g: GameState }) {
  const L = g.level;
  return (
    <div className="card glow player" style={{ '--glow': L.rank.color, flexDirection: 'row', alignItems: 'center', gap: 14 } as CSSProperties}>
      <div className="lvl-tile" style={{ color: L.rank.color }}><small>LVL</small><b>{L.level}</b></div>
      <div className="grow stack" style={{ gap: 6 }}>
        <div className="rank-name" style={{ color: L.rank.color }}>{L.rank.title}</div>
        <ProgressBar gold pct={L.pct} />
        <div className="row between tiny dim num">
          <span>★ {fmtNum(L.into)} / {fmtNum(L.span)}</span>
          <span>{fmtNum(L.span - L.into)}★ to level {L.level + 1}</span>
        </div>
      </div>
    </div>
  );
}

/** The habit: streak, flame, shields, this week's days and what the week still needs. */
export function StreakCard({ g, sessions }: { g: GameState; sessions: Session[] }) {
  const { streak, thisWeekVisits, weekGoal } = g;
  const msg = weekMessage(g);
  const note = streakNote(g);
  return (
    <div className="card stack" style={{ gap: 14 }}>
      <div className="streak-head">
        <span className={`flame${streak.weeks ? '' : ' out'}`}><Icon name="flame" size={22} stroke={2.2} fill={streak.weeks > 0} /></span>
        <div className="grow">
          <div className="weeks">{streak.weeks ? `${streak.weeks} ${streak.weeks === 1 ? 'week' : 'weeks'}` : 'No streak yet'}</div>
          <div className="tiny dim">{streak.weeks ? `${streak.flame.name} · Perfect Weeks pay ×${streak.flame.mult}` : 'Train once this week to start one'}</div>
        </div>
        <div className="shields" role="img" aria-label={`${streak.shields} of ${RULES.maxShields} streak shields`} title="Streak shields cover a week with no workout. Earn one every 4 Perfect Weeks.">
          {Array.from({ length: RULES.maxShields }, (_, i) => <span key={i} className={i < streak.shields ? 'on' : ''}><Icon name="shield" size={20} fill stroke={0} /></span>)}
        </div>
      </div>
      <div className="week">
        {weekDays(sessions).map((d) => (
          <div key={d.date} className={`d${d.on ? ' on' : ''}${d.today ? ' today' : ''}${d.future ? ' future' : ''}`}>
            {d.letter}
            <i>{d.on && <Icon name="check" size={16} stroke={3.2} />}</i>
          </div>
        ))}
      </div>
      <div className="row between" style={{ alignItems: 'flex-start' }}>
        <span className={`week-msg ${msg.tone}`}>{msg.text}</span>
        <span className="small bold num" style={{ flex: 'none' }}>{thisWeekVisits} of {weekGoal}</span>
      </div>
      {note && <div className="tiny dim">{note}</div>}
    </div>
  );
}

// What's stamped on each season medal: one, two, three stripes, then a diamond and a crown, so the order
// reads without knowing the metals. In the order of SEASON_TIERS.
const MEDAL_MARKS = [
  <path d="M13 17l7 6 7-6" />,
  <path d="M13 13.5l7 6 7-6M13 20.5l7 6 7-6" />,
  <path d="M13 10.5l7 6 7-6M13 17l7 6 7-6M13 23.5l7 6 7-6" />,
  <path d="M20 10.5l8 9.5-8 9.5-8-9.5z" fill="currentColor" />,
  <path d="M11.5 26.5v-11l5 4.5 3.5-7.5 3.5 7.5 5-4.5v11z" fill="currentColor" />,
];

/** A season medal: solid in its own colour once won, a faint outline before. */
export function SeasonMedal({ tier, won, size = 36 }: { tier: number; won: boolean; size?: number }) {
  return (
    <svg className={`season-medal${won ? ' won' : ''}`} width={size} height={size} viewBox="0 0 40 40" aria-hidden="true" style={{ '--medal': SEASON_TIERS[tier].color } as CSSProperties}>
      <path className="disc" d="M20 2.5l15.2 8.75v17.5L20 37.5 4.8 28.75v-17.5z" />
      <g className="mark">{MEDAL_MARKS[tier]}</g>
    </svg>
  );
}

/** The season: the medal you hold, where it sits among the five, and what the next one takes. */
export function SeasonCard({ g }: { g: GameState }) {
  const s = g.season;
  const { medals, current, next, left, inReach } = seasonTrack(g);
  return (
    <div className="stack" style={{ gap: 16 }}>
      <div className="row" style={{ gap: 14 }}>
        <SeasonMedal tier={Math.max(0, s.tier)} won={!!current} size={56} />
        <div className="grow">
          <div className="kicker">{s.label} · ends {fmtDate(s.end, { day: 'numeric', month: 'short' })}</div>
          <div className="season-name" style={current ? { color: current.tier.color } : undefined}>{current ? `${current.tier.name} medal` : 'No medal yet'}</div>
          <div className="tiny dim num">{plural(s.perfect, 'Perfect Week')} so far</div>
        </div>
      </div>
      <ol className={`season-track${current ? '' : ' none'}`} aria-label="Season medals">
        {medals.map(({ tier, need, state }, i) => {
          const won = state === 'won' || state === 'current';
          return (
            <li key={tier.name} className={state} aria-current={state === 'current' ? 'step' : undefined}
              aria-label={`${tier.name}, ${plural(need, 'Perfect Week')}: ${state === 'current' ? 'you are here' : won ? 'won' : 'not won yet'}`}>
              {current && <span className="you">{state === 'current' ? 'You' : ''}</span>}
              <span className="spot"><SeasonMedal tier={i} won={won} size={state === 'current' ? 44 : 32} /></span>
              <b>{tier.name}</b>
              <small className="num">{need} weeks</small>
            </li>
          );
        })}
      </ol>
      {next && inReach ? (
        <div>
          <ProgressBar gold pct={s.perfect / next.need} />
          <div className="row between small" style={{ marginTop: 8, gap: 8 }}>
            <span className="dim"><b className="season-left">{plural(left, 'more Perfect Week')}</b> for {next.tier.name}</span>
            <span className="star-chip gold">+{RULES.seasonMedalStars}★</span>
          </div>
        </div>
      ) : next ? (
        <div className="small dim">{current ? `${current.tier.name} is your medal for this season.` : 'This season is nearly over.'} A new one starts on {fmtDate(weekKey(addDays(s.end, 7)), { weekday: 'long', day: 'numeric', month: 'long' })}.</div>
      ) : <div className="small gold">Champion! A Perfect Week every week this season 👑</div>}
    </div>
  );
}

/** A goal with a progress ring around its icon. */
export function GoalRow({ icon, title, sub, pct, stars, done, color }: { icon: ReactNode; title: ReactNode; sub?: ReactNode; pct: number; stars?: number; done?: boolean; color?: string }) {
  return (
    <div className={`goal${done ? ' done' : ''}`}>
      <Ring pct={done ? 1 : pct} size={42} stroke={3.5} color={done ? 'var(--accent)' : color ?? 'var(--accent)'}>
        {done ? <Icon name="check" size={18} stroke={3} style={{ color: 'var(--accent)' }} /> : <span className="gi">{icon}</span>}
      </Ring>
      <div className="grow">
        <div className="gt">{title}</div>
        {sub && <div className="gs">{sub}</div>}
      </div>
      {stars !== undefined && <span className="star-chip gold">+{fmtNum(stars)}★</span>}
    </div>
  );
}

/** A row of the goals list on Today. */
export function GoalCell({ href, children }: { href?: string; children: ReactNode }) {
  const style = { '--inset': '70px' } as CSSProperties;
  const body = <div className="grow" style={{ minWidth: 0 }}>{children}</div>;
  return href ? <a className="cell" href={href} style={style}>{body}</a> : <div className="cell static" style={style}>{body}</div>;
}

/** Your level as one line, for Today. Career has the full card. */
export function LevelRow({ g }: { g: GameState }) {
  const L = g.level;
  return (
    <GoalCell href="#/awards">
      <GoalRow icon={<b className="num" style={{ fontFamily: 'var(--font-round)', color: L.rank.color }}>{L.level}</b>} title={L.rank.title} sub={`${fmtNum(L.span - L.into)}★ to level ${L.level + 1}`} pct={L.pct} color={L.rank.color} />
    </GoalCell>
  );
}

export function UpNextRow({ x }: { x: Goal }) {
  return <GoalCell href={x.href}><GoalRow icon={x.icon} title={x.title} sub={x.sub} pct={x.pct} stars={x.stars} color={x.color} /></GoalCell>;
}

export function ChallengeRow({ c }: { c: QuestStatus }) {
  return (
    <GoalCell>
      <GoalRow
        icon={c.icon}
        title={c.title}
        done={c.done}
        pct={c.value / c.target}
        sub={c.done ? 'This week\'s challenge, done' : c.target > 1 ? `This week's challenge · ${fmtNum(Math.min(c.value, c.target))} of ${fmtNum(c.target)}` : "This week's challenge"}
        stars={c.stars}
      />
    </GoalCell>
  );
}
