/**
 * One live thing at most, at rest only (LK-6; decisions.md D990), in the order the owner's decided list keeps:
 * a call ringing, an agent that needs you, a timer ended or under a minute, music playing, an agent at work, a
 * timer over a minute, an update; ties the newest. A card keeps its place `holdMs` unless a higher one comes.
 * A widget that says the same thing yields to it (`yields`). Pure, so the order is tested without sources.
 */

import { LOCK_SCREEN } from "@dashios/ui";
import type { LockWidget } from "../settings.ts";

export type LiveKind = "call" | "needs" | "timer-due" | "music" | "agent" | "timer" | "update";

/** Strongest first. */
export const LIVE_ORDER: readonly LiveKind[] = ["call", "needs", "timer-due", "music", "agent", "timer", "update"];

export interface LiveThing {
  /** Stable for its life ("timer:tea", "run:7", "music"). */
  key: string;
  kind: LiveKind;
  /** When it began (ms): ties go to the newest. */
  since: number;
}

/** The card on show and since when, so it keeps its place. */
export interface Shown {
  key: string;
  at: number;
}

const rank = (kind: LiveKind): number => LIVE_ORDER.indexOf(kind);

/** The strongest of `things`, the newest of equals. */
export function strongest(things: readonly LiveThing[]): LiveThing | null {
  return [...things].sort((a, b) => rank(a.kind) - rank(b.kind) || b.since - a.since)[0] ?? null;
}

/** Which thing shows now: the strongest, unless the one on show is still there, under `holdMs`, and no weaker. */
export function pickLive(things: readonly LiveThing[], shown: Shown | null, now: number): LiveThing | null {
  const best = strongest(things);
  if (!best || !shown || shown.key === best.key) return best;
  const kept = things.find((each) => each.key === shown.key);
  if (!kept || now - shown.at >= LOCK_SCREEN.live.holdMs) return best;
  return rank(best.kind) < rank(kept.kind) ? best : kept;
}

/** The widget a live thing repeats: it steps out while the card shows (an agent's to its card, a timer's to its). */
export function yields(kind: LiveKind | null): LockWidget | null {
  if (kind === "needs" || kind === "agent") return "agents";
  if (kind === "timer" || kind === "timer-due") return "timer";
  return null;
}
