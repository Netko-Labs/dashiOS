/**
 * Reaching to sign in, frame by frame (LK-4's table, LK-12; @dashios/ui `LOCK_SCREEN.motion`): `ms` after the
 * person reached, how far each part has got. The frost and the clock's step 0–240 (ease-out cubic), the
 * clock's glass turning to ink 66–137 (linear), the rest leaving 0–100, you rising 0–260, the field fading and
 * growing in 120–280, the line, the status and power arriving 160–300. Back to rest is the same motion
 * backwards in 240 ms. Under Reduce Motion nothing travels or grows: what was at rest fades out 0–80, the
 * frost is there at once, and the sign-in fades in 80–200. Pure, so the table is tested without a clock.
 */

import { CURVE, LOCK_SCREEN } from "@dashios/ui";

const M = LOCK_SCREEN.motion;

/** One frame: 0 is the rest's, 1 the reach's, for each part. */
export interface ReachFrame {
  /** The sheet over the wallpaper. */
  frosted: boolean;
  /** The clock's size and place between rest and reaching. */
  clock: number;
  /** The clock's glass, and its ink, each as opaque as this. */
  glass: number;
  ink: number;
  /** The date, the weather, the cards, the live card and the foot's line. */
  rest: number;
  /** You: 0 at the foot (the face 40), 1 in the middle (64); and how opaque. */
  you: number;
  youOpacity: number;
  /** The field: how opaque, and its width's share (0.96 → 1). */
  field: number;
  fieldGrow: number;
  /** The line under the field, the status, Accessibility and power. */
  arrive: number;
}

/** The frame at rest, and reached. */
export const AT_REST: ReachFrame = { frosted: false, clock: 0, glass: 1, ink: 0, rest: 1, you: 0, youOpacity: 1, field: 0, fieldGrow: M.fieldGrow, arrive: 0 };
export const REACHED: ReachFrame = { frosted: true, clock: 1, glass: 0, ink: 1, rest: 0, you: 1, youOpacity: 1, field: 1, fieldGrow: 1, arrive: 1 };

/** How far `ms` is from `from` to `to`, 0 to 1. */
const span = (ms: number, from: number, to: number): number => Math.min(1, Math.max(0, (ms - from) / (to - from)));

/** `ms` into the reach (0 to `totalMs`). */
export function reachFrame(ms: number, reduced = false): ReachFrame {
  if (reduced) return reducedFrame(ms);
  const field = CURVE.out(span(ms, M.fieldFrom, M.fieldTo));
  const ink = span(ms, M.inkFrom, M.inkTo);
  return {
    frosted: ms > 0,
    clock: CURVE.out(span(ms, 0, M.clockMs)),
    glass: 1 - ink,
    ink,
    rest: 1 - CURVE.out(span(ms, 0, M.leaveMs)),
    you: CURVE.out(span(ms, 0, M.riseMs)),
    youOpacity: 1,
    field,
    fieldGrow: M.fieldGrow + (1 - M.fieldGrow) * field,
    arrive: CURVE.out(span(ms, M.arriveFrom, M.arriveTo)),
  };
}

/** Reduce Motion: the rest fades out, then the sign-in fades in where it goes; the frost is there at once. */
function reducedFrame(ms: number): ReachFrame {
  const out = 1 - span(ms, 0, M.reduced.leaveMs);
  const into = span(ms, M.reduced.inFrom, M.reduced.inTo);
  const leaving = ms < M.reduced.leaveMs;
  return {
    frosted: ms > 0,
    clock: leaving ? 0 : 1,
    glass: leaving ? out : 0,
    ink: into,
    rest: out,
    you: leaving ? 0 : 1,
    youOpacity: leaving ? out : into,
    field: into,
    fieldGrow: 1,
    arrive: into,
  };
}

/** `ms` into going back to rest: the reach backwards, `backMs` long. */
export function backFrame(ms: number, reduced = false): ReachFrame {
  const left = Math.max(0, M.backMs - ms);
  if (left === 0) return AT_REST;
  return { ...reachFrame((left / M.backMs) * M.totalMs, reduced), frosted: true };
}

/** How long each way lasts. */
export const REACH_MS = M.totalMs;
export const BACK_MS = M.backMs;

/**
 * A wrong password, the jelly "no" (M3, D1193): the field's offset across `ms` in. Still for the flinch (the ring
 * turns red at once), then the beats, each a half sine of its points (9 right, 6 left, 3 right) in `beatsMs`, then
 * still again; none under Reduce Motion.
 */
export function shakeAt(ms: number, reduced = false): number {
  const into = ms - M.flinchMs;
  if (reduced || into <= 0 || into >= M.beatsMs) return 0;
  const each = M.beatsMs / M.beats.length;
  const beat = Math.min(M.beats.length - 1, Math.floor(into / each));
  return (M.beats[beat] ?? 0) * Math.sin(((into - beat * each) / each) * Math.PI);
}

/** The face's nod with the field's beats: `nod` of their offset, the head shaking "no". */
export const nodAt = (ms: number, reduced = false): number => shakeAt(ms, reduced) * M.nod;
