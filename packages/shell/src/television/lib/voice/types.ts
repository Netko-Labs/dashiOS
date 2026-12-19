/** The TV's voice's own words (flow.ts, act.ts, band.tsx): what came of what was said, and what the band shows. */

import type { TvVoiceCard, TvVoicePhase } from "@dashi/ui/tv";
import type { VoiceEvent } from "../../../voice/index.ts";

/** What came of what was said, as the band shows it. */
export type Outcome =
  /** Done at once: an app opened, a film playing. `app`: the app it was done in, by its id, for its picture. */
  | { kind: "done"; outcome: string; app?: string | undefined }
  /** Something to say: spoken where Dashi's voice is here, else shown. */
  | { kind: "answer"; answer: string; card?: TvVoiceCard | undefined }
  /** Nothing done: why, and what to try. */
  | { kind: "missed"; why?: string | undefined; hint?: string | undefined };

/** The band's phase, with the picture of a `done` named by its app rather than drawn (the band draws it). */
export type BandPhase = Exclude<TvVoicePhase, { kind: "done" }> | { kind: "done"; words: string; outcome: string; app?: string | undefined };

/** Fetching Dashi's voice, asked of the person once a session (D1732): its size in bytes still to come. */
export interface VoiceOffer {
  bytes: number;
}

/** An agent's question on the band's card (agent/asks.ts): what it wants, why, and the buttons, "Not now" first. */
export interface BandAsk {
  question: string;
  about: string;
  buttons: readonly { id: string; words: string }[];
}

export interface BandState {
  /** The band, or none: it is down. */
  phase: BandPhase | null;
  card: TvVoiceCard | null;
  offer: VoiceOffer | null;
  /** An agent still at work after the band went (D1753): the chip at the top of the screen says so. */
  chip: string | null;
  /** An agent's question waiting for the person, over the band's place. */
  ask: BandAsk | null;
}

/** What the TV's voice needs of dashi-voice: its requests and its events (voice/lib/service.ts's VoiceService). */
export interface VoiceCalls {
  call(method: string, params?: Record<string, unknown>): Promise<unknown>;
  on(listener: (event: VoiceEvent) => void): () => void;
}
