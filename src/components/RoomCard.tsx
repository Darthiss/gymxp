// The card on Today that opens Bro's gym (PROTOTYPE). Kept apart from the room screen, so Today never
// loads the room's code, and the room never loads three.js until it opens.
import { useMemo } from 'react';
import { useExerciseMap, useGame } from '../lib/game';
import type { GameState } from '../lib/engine';
import { plural } from '../lib/util';
import { Icon } from './Icon';
import { Bro } from './Bro';
import { balance, earnedFrom, type Earned } from '../room/room';
import { useRoom } from '../room/store';

export function useEarned(): [GameState, Earned] {
  const g = useGame();
  const exMap = useExerciseMap();
  return [g, useMemo(() => earnedFrom(g, exMap), [g, exMap])];
}

/** The card on Today that opens the room. */
export function RoomCard() {
  const [g, earned] = useEarned();
  const room = useRoom();
  return (
    <a className="card card-link row" href="#/room" style={{ gap: 14 }}>
      <Bro size={48} arms />
      <div className="grow">
        <div className="bold">Your gym <span className="tag accent" style={{ marginLeft: 4 }}>New</span></div>
        <div className="small dim">{plural(earned.stations.size, 'machine')} earned · <span className="gold">★ {balance(g, room)}</span> to spend</div>
      </div>
      <Icon name="chevR" size={18} stroke={2.4} className="muted" />
    </a>
  );
}
