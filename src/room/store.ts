// PROTOTYPE: the room lives in memory, so it resets when the app reloads. The next step saves it with the
// rest of your data, as synced records (purchases and placements), so it follows you between devices.
import { useSyncExternalStore } from 'react';
import { emptyRoom, type RoomData } from './room';

let state: RoomData = emptyRoom();
const subs = new Set<() => void>();

export function setRoom(f: (r: RoomData) => RoomData) {
  const next = f(state);
  if (next === state) return;
  state = next;
  for (const s of subs) s();
}

const subscribe = (cb: () => void) => {
  subs.add(cb);
  return () => {
    subs.delete(cb);
  };
};

export const useRoom = (): RoomData => useSyncExternalStore(subscribe, () => state);
