/**
 * Hands-free (dictation.ts): a double tap of the dictation key. The
 * microphone stays open with no key held; each sentence lands at the pause
 * after it, and the next is listened for. It ends on a tap, when another
 * window takes the keyboard, after twenty seconds of quiet, or at its time
 * limit, and never silently: a short sound, and a line that stays.
 */

import { maybe } from "@dashios/schema";
import { DICTATION_LIMITS, type DictationPhase, type DictationState, type DictationTrouble } from "../../shared/pill/index.ts";
import type { Timers } from "../../shared/time/index.ts";
import type { DictationDeps, Front, HearingEvent } from "../types.ts";
import { HeardText } from "./heard.ts";
import type { Landing, Meant } from "./land.ts";
import { troubleOf } from "./lines.ts";

/** A pause this long ends a sentence. */
export const SENTENCE_QUIET_MS = 1200;

export interface HandsFreeHost {
  show(state: DictationState): void;
  notice(trouble: DictationTrouble, handsFree: boolean): void;
  /** What stops the microphone from opening, or null. */
  ready(at: Front | null): Promise<DictationTrouble | null>;
  phase(): DictationPhase;
  /** The words land (lib/land.ts). */
  land(heard: string, meant: Meant): Promise<Landing>;
}

export class HandsFree {
  running = false;
  private turn = 0;
  private at: Front | null = null;
  private endsAt = 0;
  private sentences = 0;
  private text = "";
  /** When this sentence was first heard being said: a click or a key in the window after it means the person moved on. */
  private since: number | null = null;
  private changing = false;
  private finishAfterPause: "ended" | "limit" | null = null;
  private quiet: unknown = null;
  private limit: unknown = null;

  constructor(
    private readonly deps: DictationDeps & { timers: Timers },
    private readonly host: HandsFreeHost,
  ) {}

  private now(): number {
    return this.deps.now?.() ?? Date.now();
  }

  private stopTimers(): void {
    for (const timer of [this.quiet, this.limit]) if (timer !== null) this.deps.timers.clear(timer);
    this.quiet = null;
    this.limit = null;
  }

  private rearmQuiet(): void {
    if (this.quiet !== null) this.deps.timers.clear(this.quiet);
    this.quiet = this.deps.timers.set(() => void this.end("ended"), DICTATION_LIMITS.handsFreeQuiet);
  }

  async start(front: Promise<Front | null>): Promise<void> {
    const turn = ++this.turn;
    this.running = true;
    this.changing = false;
    this.finishAfterPause = null;
    this.sentences = 0;
    this.host.show({ phase: "opening" });
    this.at = await front;
    const trouble = await this.host.ready(this.at);
    if (turn !== this.turn) return;
    if (trouble) {
      this.running = false;
      return this.host.notice(trouble, false);
    }
    this.endsAt = this.now() + DICTATION_LIMITS.handsFree;
    this.limit = this.deps.timers.set(() => void this.end("limit"), DICTATION_LIMITS.handsFree);
    await this.listen(turn);
  }

  /** Listen for the next sentence: the service ends it at the pause. */
  private async listen(turn: number): Promise<void> {
    if (await this.open(turn)) this.listening();
  }

  /** The microphone, open for the next sentence; false when it would not open (said) or this run is over. */
  private async open(turn: number): Promise<boolean> {
    const language = this.deps.language;
    try {
      const params = { until: "silence", quiet_ms: SENTENCE_QUIET_MS, ...(language ? { language } : {}), ...this.deps.listenWith?.() };
      await this.deps.service.call("listen", params);
    } catch (error) {
      if (turn !== this.turn) return false;
      this.running = false;
      this.stopTimers();
      if (this.sentences > 0) this.deps.chime();
      this.host.notice(troubleOf(error), true);
      return false;
    }
    if (turn !== this.turn) void this.deps.service.call("listen.cancel").catch(() => {});
    return turn === this.turn;
  }

  private listening(): void {
    this.text = "";
    this.since = null;
    this.host.show({ phase: "listening", text: "", handsFree: true, endsAt: this.endsAt, hint: null });
    this.rearmQuiet();
  }

  event(event: HearingEvent): void {
    if (!this.running || this.changing || this.host.phase() === "paused") return;
    if (event.event === "level" && "level" in event) this.deps.hub.level.set(event.level);
    if (event.event === "partial" && "text" in event && this.host.phase() === "listening") {
      this.text = event.text;
      this.since ??= this.now();
      this.host.show({ phase: "listening", text: event.text, handsFree: true, endsAt: this.endsAt, hint: null });
      this.rearmQuiet();
      void this.watch();
    }
    if (event.event === "heard" && "text" in event) void this.sentence(event.text);
    if (event.event === "error") void this.end("ended");
  }

  /** Another window took the keyboard: hands-free is over. */
  private async watch(): Promise<void> {
    const at = this.at;
    if (!at) return;
    const front = await this.deps.front();
    if (this.running && !this.changing && this.host.phase() === "listening" && front?.window !== at.window) void this.end("ended");
  }

  /** A sentence ended at its pause: it lands, and the next is listened for. */
  private async sentence(heard: string): Promise<void> {
    const turn = this.turn;
    const words = heard.trim();
    if (words === "") return this.listen(turn);
    this.rearmQuiet();
    const since = this.since;
    // The next sentence is listened for at once: what is said while this one lands is heard, not lost (D199).
    const next = this.open(turn);
    const landing = await this.host.land(words, { at: this.at, since });
    if (turn !== this.turn) return;
    if (!landing.typed) {
      // Nowhere to type any more: the words wait, and hands-free is over.
      this.turn++;
      this.running = false;
      this.stopTimers();
      void next.then((opened) => opened && this.deps.service.call("listen.cancel").catch(() => {}));
      this.deps.chime();
      return this.host.show(landing.state);
    }
    this.sentences++;
    if ((await next) && turn === this.turn) this.listening();
  }

  async resume(): Promise<void> {
    if (!this.running || this.changing || this.host.phase() !== "paused") return;
    const turn = ++this.turn;
    this.changing = true;
    const front = await this.deps.front();
    if (turn !== this.turn) return;
    const prefs = this.deps.prefs();
    if (!front || front.window !== this.at?.window || !prefs.on || !prefs.handsFree) return this.end("ended");
    const trouble = await this.host.ready(front);
    if (turn !== this.turn) return;
    this.changing = false;
    if (trouble) {
      this.finish();
      return this.host.notice(trouble, true);
    }
    this.host.show({ phase: "opening" });
    await this.listen(turn);
  }

  /** Pause and Finish both commit the current sentence. A lock can cancel either while the service replies. */
  async end(reason: "ended" | "limit" | "pause", byKey = false): Promise<void> {
    if (!this.running) return;
    const phase = this.host.phase();
    if (reason === "pause" && (phase !== "listening" || this.changing)) return;
    if (this.changing && phase === "listening" && reason !== "pause") {
      this.finishAfterPause = reason;
      return;
    }
    const turn = ++this.turn;
    this.changing = true;
    if (this.quiet !== null) this.deps.timers.clear(this.quiet);
    this.quiet = null;
    if (phase === "listening") {
      const reply = await this.deps.service.call("listen.stop").catch(() => null);
      if (turn !== this.turn) return;
      const text = maybe(HeardText, reply)?.text.trim() ?? "";
      if (text) {
        // The tap that ends a session is itself a key press in this window.
        const landing = await this.host.land(text, { at: this.at, since: byKey ? null : this.since });
        if (turn !== this.turn) return;
        if (!landing.typed) {
          this.finish();
          return this.host.show(landing.state);
        }
        this.sentences++;
      }
    } else if (phase !== "paused") void this.deps.service.call("listen.cancel").catch(() => {});
    this.changing = false;
    if (reason === "pause" && !this.finishAfterPause) return this.host.show({ phase: "paused", endsAt: this.endsAt });
    this.finish();
    this.host.notice(this.finishAfterPause ?? (reason === "limit" ? "limit" : "ended"), true);
  }

  private finish(): void {
    this.running = false;
    this.stopTimers();
    this.deps.chime();
  }

  /** Stopped with nothing more said or typed (the lock, Close). */
  drop(): void {
    if (!this.running) return;
    this.turn++;
    this.running = false;
    this.stopTimers();
    void this.deps.service.call("listen.cancel").catch(() => {});
  }
}
