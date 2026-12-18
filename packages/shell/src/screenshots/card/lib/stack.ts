/**
 * The capture card's stack and its time (card.tsx): the newest capture in
 * front with its actions, up to two peeking out behind, and one countdown
 * for the stack that tucks it away, stopped while the pointer is on it.
 * Pure: the controller (card/index.tsx) keeps the state and the clock.
 */

/** One capture on the card: its file, its size in pixels, and the folder it is in now. */
export interface Shot {
  id: number;
  path: string;
  width: number;
  height: number;
  /** It went to the clipboard as it was taken. */
  copied: boolean;
}

/** How long the card stays before it tucks away, in ms (the pointer on it stops the time). */
export const TUCK_MS = 6000;
/** Cards peeking out behind the front one. */
export const PEEKS = 2;

/** The newest first; a capture already there comes forward. */
export function pushShot(shots: readonly Shot[], shot: Shot): Shot[] {
  return [shot, ...shots.filter((each) => each.id !== shot.id)];
}

export function withoutShot(shots: readonly Shot[], id: number): Shot[] {
  return shots.filter((each) => each.id !== id);
}

/** `id` brought to the front (a peek clicked). */
export function bringForward(shots: readonly Shot[], id: number): Shot[] {
  const shot = shots.find((each) => each.id === id);
  return shot ? pushShot(shots, shot) : [...shots];
}

/** The capture `id`, now at `path` (moved to another folder). */
export function movedShot(shots: readonly Shot[], id: number, path: string): Shot[] {
  return shots.map((each) => (each.id === id ? { ...each, path } : each));
}

/** The cards behind the front one that show. */
export const peeksOf = (shots: readonly Shot[]): Shot[] => shots.slice(1, 1 + PEEKS);

/** The stack's time: what was left when it last ran, and since when it runs (null: stopped). */
export interface Countdown {
  leftMs: number;
  since: number | null;
}

export const startCountdown = (now: number, ms: number = TUCK_MS): Countdown => ({ leftMs: ms, since: now });

export function timeLeft(countdown: Countdown, now: number): number {
  return countdown.since === null ? countdown.leftMs : Math.max(0, countdown.leftMs - (now - countdown.since));
}

/** Stopped where it is (the pointer came onto the card). */
export const stopCountdown = (countdown: Countdown, now: number): Countdown =>
  countdown.since === null ? countdown : { leftMs: timeLeft(countdown, now), since: null };

/** Running again from where it stopped (the pointer left). */
export const resumeCountdown = (countdown: Countdown, now: number): Countdown => (countdown.since === null ? { ...countdown, since: now } : countdown);

/** The bar's length: the share of the time left. */
export const shareLeft = (countdown: Countdown, now: number, total: number = TUCK_MS): number => Math.min(1, Math.max(0, timeLeft(countdown, now) / total));

/** A swipe this far to the right dismisses the card, in points. */
export const SWIPE_AWAY = 60;

/** Whether a drag of `dx` across the card (a short one: not up or down) dismisses it. */
export const isSwipeAway = (dx: number, dy: number): boolean => dx >= SWIPE_AWAY && Math.abs(dy) < dx / 2;
