/**
 * The voice band at work on a TV (docs/tv/design.md, "Voice"; decisions.md D1732): Siri held is a listen on the remote's
 * microphone, its words shown as they come and the room's loudness round the mark; let go, what was heard is worked out
 * (act.ts) and the band says what came of it. Something done stays `RESULT_MS`; an answer is said aloud, its words lit
 * as they are said, and stays until Dashi stops speaking (speaking.ts). Every phase has its end: nothing heard, no
 * answer from the service, a failure, each ends in words on the band and then the band goes. While the band is up what
 * plays is quieter (duck.ts, D1734).
 */

import { maybe } from "@dashi/shape";
import { HeardReply } from "../../../voice/index.ts";
import { plainWish } from "./commands.ts";
import { Speaking } from "./speaking.ts";
import type { BandAsk, BandPhase, BandState, Outcome, VoiceCalls } from "./types.ts";

/** How long a result stays: an app opened, a film playing, something that couldn't be done. */
export const RESULT_MS = 3000;
/** After Siri is let go, the words this long at most; then "I didn't catch that". */
export const HEARD_WAIT_MS = 10_000;
/** Siri held longer than this is let go of. */
export const LISTEN_MAX_MS = 60_000;
/** The offer of Dashi's voice, unanswered this long, goes with the band. */
export const OFFER_MS = 30_000;
/** An agent at work this long: the band goes and the chip at the top says so, until what came of it (D1753). */
export const AGENT_BAND_MS = 8000;
export const CHIP_WORDS = "Dashi is working on it";

export interface FlowNeeds {
  voice: VoiceCalls;
  /** Works out what was heard and does it; an agent's work tells `progress` what it is doing. */
  act: (heard: string, progress: (note: string) => void) => Promise<Outcome>;
  /** Stops an agent at work: Siri was pressed again. */
  stopAgent?: () => void;
  /** What plays, quieter while the band is up, and as it was after. */
  duck: { down(): Promise<void>; up(): Promise<void> };
  /** The remote's own (D1731), or the default one (a VM's test, `DASHI_TV_MICROPHONE=default`). */
  microphone: "remote" | "default";
  /** Whether Dashi's voice (the `speak` set) is here, and what fetching it would bring. */
  speech: () => Promise<{ here: boolean; bytes: number }>;
}

const EMPTY: BandState = { phase: null, card: null, offer: null, chip: null, ask: null };

/** Words for what the service said went wrong, and what to try. */
function failed(error: unknown): Outcome {
  const message = error instanceof Error ? error.message : String(error);
  if (/listen|model/i.test(message) && /fetch|here|installed|isn.t on/i.test(message))
    return { kind: "missed", why: "Dashi can't listen yet: its listening models aren't on this TV.", hint: message };
  if (/remote's microphone/i.test(message)) return { kind: "missed", why: message, hint: "Hold Siri on the remote while you speak" };
  if (/isn't running/i.test(message)) return { kind: "missed", why: "Dashi's voice isn't running.", hint: "Restart the TV to start it again" };
  return { kind: "missed", why: message };
}

export class VoiceFlow {
  private state: BandState = EMPTY;
  private readonly listeners = new Set<() => void>();
  /** Counts listens: what comes for an older one is dropped. */
  private turn = 0;
  /** The current listen's words have been taken. */
  private taken = false;
  private ducked = false;
  /** Dashi's voice was offered this session. */
  private offered = false;
  /** The words of the listen at work, kept while an agent works with the band gone. */
  private asked = "";
  private timer: ReturnType<typeof setTimeout> | null = null;
  private readonly speaking: Speaking;
  private readonly stopEvents: () => void;

  constructor(private readonly needs: FlowNeeds) {
    this.speaking = new Speaking(needs.voice, (said) => this.saidUpTo(said));
    this.stopEvents = needs.voice.on((event) => {
      const listening = this.state.phase?.kind === "listening";
      if (event.event === "level" && listening) this.put({ phase: { kind: "listening", words: this.words(), level: event.level } });
      else if (event.event === "partial" && listening) this.put({ phase: { kind: "listening", words: event.text, level: this.level() } });
      else if (event.event === "heard") this.heard(event.text, this.turn);
      else if (event.event === "error" && this.hearing()) this.show(failed(new Error(event.message)), this.turn);
      else this.speaking.event(event);
    });
  }

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  readonly getSnapshot = (): BandState => this.state;

  /** Siri went down: listen, whatever the band was doing. */
  press(): void {
    if (this.state.phase?.kind === "listening") return;
    if (this.state.phase?.kind === "agent" || this.state.chip !== null) this.needs.stopAgent?.();
    const turn = ++this.turn;
    this.taken = false;
    this.later(null);
    this.speaking.stop();
    this.put({ phase: { kind: "listening", words: "", level: 0 }, card: null, offer: null, chip: null });
    this.duck(true);
    const params = { microphone: this.needs.microphone, partials: true, language: "en" };
    this.needs.voice.call("listen", params).catch((error) => this.show(failed(error), turn));
    this.later(LISTEN_MAX_MS, () => this.release());
  }

  /** Siri came up: the words, then what they mean. */
  release(): void {
    if (this.state.phase?.kind !== "listening") return;
    const turn = this.turn;
    this.put({ phase: { kind: "working", words: this.words() } });
    this.later(HEARD_WAIT_MS, () => this.show({ kind: "missed" }, turn));
    // The remote's own end may have ended the listen already: its words come as `heard`, and this is refused.
    this.needs.voice
      .call("listen.stop")
      .then((reply) => {
        const heard = maybe(HeardReply, reply);
        if (heard) this.heard(heard.text, turn);
      })
      .catch(() => {});
  }

  /** The person answered the offer of Dashi's voice: fetch it, or not now. */
  answerOffer(fetch: boolean): void {
    const turn = this.turn;
    if (!this.state.offer) return;
    this.put({ offer: null });
    if (!fetch) return this.end();
    this.needs.voice.call("fetch", { sets: ["speak"] }).then(
      () => this.show({ kind: "done", outcome: "Getting Dashi’s voice. It speaks once it’s here." }, turn),
      (error) => this.show(failed(error), turn),
    );
  }

  /** An agent's question, or none now (agent/asks.ts). */
  asking(ask: BandAsk | null): void {
    if (ask !== this.state.ask) this.put({ ask });
  }

  close(): void {
    this.stopEvents();
    this.end();
  }

  private hearing(): boolean {
    const kind = this.state.phase?.kind;
    return kind === "listening" || kind === "working";
  }

  private words(): string {
    const phase = this.state.phase;
    return phase && "words" in phase ? (phase.words ?? "") : this.asked;
  }

  private level(): number {
    return this.state.phase?.kind === "listening" ? this.state.phase.level : 0;
  }

  private heard(text: string, turn: number): void {
    if (turn !== this.turn || this.taken || !this.hearing()) return;
    this.taken = true;
    this.later(null);
    if (plainWish(text) === "") return this.show({ kind: "missed" }, turn);
    this.asked = text;
    this.put({ phase: { kind: "working", words: text } });
    this.needs
      .act(text, (note) => this.working(note, turn))
      .then(
        (outcome) => this.show(outcome, turn),
        (error) => this.show(failed(error), turn),
      );
  }

  /** An agent at work: its note on the band, and the band gone after `AGENT_BAND_MS`, the chip in its place. */
  private working(note: string, turn: number): void {
    if (turn !== this.turn || this.state.chip !== null) return;
    const first = this.state.phase?.kind !== "agent";
    this.put({ phase: { kind: "agent", words: this.words(), note } });
    if (!first) return;
    this.later(AGENT_BAND_MS, () => {
      this.put({ phase: null, card: null, chip: CHIP_WORDS });
      this.duck(false);
    });
  }

  private show(outcome: Outcome, turn: number): void {
    if (turn !== this.turn) return;
    this.taken = true;
    if (this.state.chip !== null) {
      this.put({ chip: null });
      this.duck(true);
    }
    const words = this.words();
    if (outcome.kind === "answer") return void this.answer(outcome, words, turn);
    const phase: BandPhase =
      outcome.kind === "done"
        ? { kind: "done", words, outcome: outcome.outcome, app: outcome.app }
        : { kind: "missed", words, why: outcome.why, hint: outcome.hint };
    this.put({ phase });
    this.later(RESULT_MS, () => this.end());
  }

  /** Said aloud where Dashi's voice is here; else shown, with the offer of the voice once a session. */
  private async answer(outcome: Extract<Outcome, { kind: "answer" }>, words: string, turn: number): Promise<void> {
    const speech = await this.needs.speech().catch(() => ({ here: false, bytes: 0 }));
    if (turn !== this.turn) return;
    const card = outcome.card ?? null;
    if (speech.here) {
      this.put({ phase: { kind: "answer", words, answer: outcome.answer, said: 0 }, card });
      this.later(null);
      const ended = await this.speaking.say(outcome.answer);
      if (turn === this.turn) this.later(ended ? RESULT_MS / 2 : RESULT_MS, () => this.end());
      return;
    }
    const all = outcome.answer.split(/\s+/).filter(Boolean).length;
    const offer = this.offered || speech.bytes <= 0 ? null : { bytes: speech.bytes };
    this.offered ||= offer !== null;
    const note = "Dashi’s voice isn’t on this TV yet";
    this.put({ phase: { kind: "answer", words, answer: outcome.answer, said: all, note }, card, offer });
    this.later(offer ? OFFER_MS : Speaking.readingMs(outcome.answer), () => this.end());
  }

  private saidUpTo(said: number): void {
    const phase = this.state.phase;
    if (phase?.kind === "answer" && said > phase.said) this.put({ phase: { ...phase, said } });
  }

  private end(): void {
    this.later(null);
    this.speaking.stop();
    // An agent's question outlives the band: it goes when it is answered.
    this.put({ ...EMPTY, ask: this.state.ask });
    this.duck(false);
  }

  private duck(down: boolean): void {
    if (down === this.ducked) return;
    this.ducked = down;
    void (down ? this.needs.duck.down() : this.needs.duck.up()).catch((error) => console.error("dashi-shell: the TV's sound under the voice:", error));
  }

  private later(ms: number | null, then?: () => void): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = ms === null || !then ? null : setTimeout(then, ms);
  }

  private put(change: Partial<BandState>): void {
    this.state = { ...this.state, ...change };
    for (const listener of [...this.listeners]) listener();
  }
}
