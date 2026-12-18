/** Dashi's voice on a TV (voice.tsx): what the band low on the screen shows, and what stands over it. */

import type { ReactNode } from "react";
import type { TvKey } from "./lib/types.ts";
import type { TvChoice } from "./types.ts";

/** Where Dashi is with what was said: one at a time, from the Siri button held to its outcome. */
export type TvVoicePhase =
  /** Siri held: the words heard so far, and how loud the room is (0 to 1). */
  | { kind: "listening"; words: string; level: number }
  /** Siri let go: what was heard, while Dashi works out what it means. */
  | { kind: "working"; words: string }
  /** Done at once (an app opened, a film playing): what was said, what came of it, and the picture of what did it. */
  | { kind: "done"; words: string; outcome: string; picture?: ((size: number) => ReactNode) | undefined }
  /**
   * Dashi answers aloud: the words heard, its answer, and how many of the answer's words it has said so far. `note`,
   * quiet under it: why it is only shown (Dashi's voice isn't on this TV yet).
   */
  | { kind: "answer"; words: string; answer: string; said: number; note?: string | undefined }
  /** An agent took it: the words heard, and what it is doing now. */
  | { kind: "agent"; words: string; note: string }
  /**
   * Nothing came of it: too quiet, or no words ("I didn't catch that"), or `why` it couldn't be done (no microphone, a
   * wish only an agent could carry out), with `hint`, what to try, and the `words` heard, if any.
   */
  | { kind: "missed"; words?: string | undefined; why?: string | undefined; hint?: string | undefined };

/** What an answer shows over the band: a title (with what it came from) and its lines, each a time and what is then. */
export interface TvVoiceCard {
  title: string;
  picture?: ((size: number) => ReactNode) | undefined;
  rows: readonly { id: string; when: string; what: string }[];
}

/** An agent asking first (D1708's consent, on a TV): what it wants to do, why, and the answers, the ring on one. */
export interface TvVoiceAsk {
  question: string;
  about: string;
  buttons: readonly TvChoice[];
  at: number;
  onPress: (index: number) => void;
}

export interface TvVoiceProps {
  /** The surface, in its own points: the band is laid out on TV points that fit it. */
  size: { width: number; height: number };
  textSize: number;
  /** The band, or none. */
  phase: TvVoicePhase | null;
  /** What an answer shows over the band. */
  card?: TvVoiceCard | undefined;
  /** An agent's question, over the band's place. */
  ask?: TvVoiceAsk | undefined;
  /** An agent at work after the band has gone: a chip at the top of the screen saying so. */
  chip?: string | undefined;
  /** What is under it is dimmed a little while the band or a question is up; not over a film (decisions.md D1732). */
  dim?: boolean | undefined;
  /** The keys, where the surface has them: an ask's ring moves with them. */
  onKey?: ((key: TvKey) => void) | undefined;
}
