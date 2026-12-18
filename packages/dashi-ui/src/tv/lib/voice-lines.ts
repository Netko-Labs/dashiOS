/** What the voice band says in each phase (voice.tsx): a quiet line over the main one, or under it while listening. */

import type { TvVoicePhase } from "../voice-types.ts";

export interface BandLines {
  /** Quiet, over the main line: what was said, quoted. */
  above?: string | undefined;
  main: string;
  /** Quiet, under the main line: what to do now. */
  below?: string | undefined;
  /** The main line is Dashi speaking, lit word by word as it says them. */
  spoken: boolean;
}

/** Words said, in quotes; nothing for nothing. */
export const quoted = (words: string): string | undefined => (words.trim() === "" ? undefined : `“${words.trim()}”`);

export function bandLines(phase: TvVoicePhase): BandLines {
  switch (phase.kind) {
    case "listening":
      return { main: phase.words.trim() === "" ? "Listening…" : phase.words.trim(), below: "Let go when you’re done", spoken: false };
    case "working":
      return { above: quoted(phase.words), main: "One moment…", spoken: false };
    case "done":
      return { above: quoted(phase.words), main: phase.outcome, spoken: false };
    case "answer":
      return { above: quoted(phase.words), main: phase.answer, below: phase.note, spoken: true };
    case "agent":
      return { above: quoted(phase.words), main: phase.note, below: "Dashi will tell you when it’s done", spoken: false };
    case "missed":
      return { above: quoted(phase.words ?? ""), main: phase.why ?? "I didn’t catch that.", below: phase.hint ?? "Hold Siri and try again", spoken: false };
  }
}

/** An answer's words, each lit once said: the first `said`, the rest still to come. */
export function spokenWords(answer: string, said: number): { word: string; lit: boolean }[] {
  return answer
    .split(/\s+/)
    .filter(Boolean)
    .map((word, index) => ({ word, lit: index < said }));
}

/** How far the loudness reaches round the mark: none in silence, all of it at 1, kept in between. */
export const loudness = (level: number): number => Math.max(0, Math.min(1, Number.isFinite(level) ? level : 0));
