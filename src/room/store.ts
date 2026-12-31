// Bro's gym is saved with the rest of your data, as `profile.room` (see `RoomData` in room.ts), so it syncs
// and is encrypted like everything else, and it's where you left it when you come back.
//
// The room you see is the saved one brought up to date with your training (`syncRoom()`), so newly earned
// things find a spot even before anything is saved. Each change you make saves the room as you see it.
import { useMemo, useSyncExternalStore } from 'react';
import { getStore, openStore, useData } from '../lib/store';
import { broWear, normalizeRoom, sameRoom, syncRoom, type BroWear, type Earned, type Gift, type RoomData } from './room';

/** The room as saved. Enough for the star balance, which only reads what you bought. */
export function useSavedRoom(): RoomData {
  const saved = useData().profile.room;
  return useMemo(() => normalizeRoom(saved), [saved]);
}

/** The room as you see it: the saved one, with whatever your training has brought since. */
export function useRoom(earned: Earned): RoomData {
  const saved = useSavedRoom();
  return useMemo(() => syncRoom(saved, earned), [saved, earned]);
}

/** Saves a change to the room as you see it. Nothing is written when nothing changed. Make each change one
 *  call: the room you see places anything new by itself, so a purchase saved before its placement would
 *  be placed twice. */
export function setRoom(earned: Earned, f: (r: RoomData) => RoomData, message = 'Decorate the gym') {
  const store = getStore();
  const saved = normalizeRoom(store.getState().data.profile.room);
  const next = f(syncRoom(saved, earned));
  if (sameRoom(next, saved)) return;
  store.update((d) => {
    d.profile = { ...d.profile, room: { ...next, updatedAt: Date.now() } };
  }, message);
}

/** Saves where training has placed new things, so they stay where they landed. */
export const keepRoom = (earned: Earned) => setRoom(earned, (r) => r, 'New things in the gym');

/** Opens a present. The room's clock stays as it was, because presents merge on their own: opening one on a
 *  phone that's behind never puts its old room over a newer one. */
export function openGift({ id, stars }: Gift) {
  getStore().update((d) => {
    const room = normalizeRoom(d.profile.room);
    if (room.gifts?.some((x) => x.id === id)) return;
    d.profile = { ...d.profile, room: { ...room, gifts: [...(room.gifts ?? []), { id, stars }] } };
  }, 'Open a present');
}

const quiet = () => () => {};

/** What Bro wears around the app, from his gym's wardrobe (`broWear()`). Safe before the data is open, on the
 *  boot and lock screens, where he wears only his lime band. */
export function useBroWear(): BroWear {
  const store = openStore();
  const saved = useSyncExternalStore(store ? store.subscribe : quiet, () => store?.getState().data.profile.room);
  return useMemo(() => broWear(saved), [saved]);
}
