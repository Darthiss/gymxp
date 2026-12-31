// The card on Today that opens Bro's gym. Kept apart from the room screen, so Today never
// loads the room's code, and the room never loads three.js until it opens.
import { useEffect, useMemo, useState } from 'react';
import { useExerciseMap, useGame } from '../lib/game';
import type { GameState } from '../lib/engine';
import { getStore, GYM_KEY, useData } from '../lib/store';
import { plural, today } from '../lib/util';
import { Icon } from './Icon';
import { Bro } from './Bro';
import { balance, earnedFrom, giftFor, type Earned } from '../room/room';
import { gymNews, nextRoutine, type GymPeek } from '../room/plan';
import { useSavedRoom } from '../room/store';

export function useEarned(): [GameState, Earned] {
  const g = useGame();
  const exMap = useExerciseMap();
  return [g, useMemo(() => earnedFrom(g, exMap), [g, exMap])];
}

/** The card on Today that opens the room, with a picture of it as you left it. It says what's new there since,
 *  or else which workout is on the board. */
export function RoomCard() {
  const data = useData();
  const [g, earned] = useEarned();
  const room = useSavedRoom();
  const [peek, setPeek] = useState<GymPeek | null>(null);
  useEffect(() => {
    let live = true;
    void getStore().loadDraft<GymPeek>(GYM_KEY).then((p) => live && setPeek(p));
    return () => {
      live = false;
    };
  }, []);
  const news = useMemo(() => (peek?.was ? gymNews(peek.was, earned) : []), [peek, earned]);
  const next = useMemo(() => (data.sessions.some((s) => !s.deleted && s.date === today()) ? null : nextRoutine(data)), [data]);
  const gift = useMemo(() => giftFor(room, data.sessions), [room, data]);
  const line = gift ? '🎁 Bro has a present for you' : news.length === 1 ? news[0].text : news.length ? `${news.length} new things since your last visit` : next ? `${next.name} is on the board` : `${plural(earned.stations.size, 'machine')} earned`;
  return (
    <a className={`card card-link${peek?.photo ? ' gym-card' : ' row'}`} href="#/room" style={peek?.photo ? undefined : { gap: 14 }}>
      {peek?.photo && <img src={peek.photo} alt="" draggable={false} />}
      <Row photo={!!peek?.photo}>
        {!peek?.photo && <Bro size={48} arms />}
        <div className="grow">
          <div className="bold">Your gym</div>
          <div className="small dim"><span className={gift || news.length ? 'accent' : undefined}>{line}</span>{!gift && news.length === 1 ? ' ' : ' · '}<span className="gold">★ {balance(g, room)}</span> to spend</div>
        </div>
        <Icon name="chevR" size={18} stroke={2.4} className="muted" />
      </Row>
    </a>
  );
}

/** Under a picture the words need a row of their own; without one the card is the row. */
function Row({ photo, children }: { photo: boolean; children: React.ReactNode }) {
  return photo ? <div className="row">{children}</div> : <>{children}</>;
}
