/** The talk key, conversation, and Edge light controls. See docs/voice.md. */

import { maybe } from "@dashios/schema";
import { realTimers } from "../shared/time/index.ts";
import { heldKeys, STOP, TALK_TAP, TAP_MS, talks } from "./keys.ts";
import { Asking } from "./lib/asking.ts";
import { tail } from "./lib/captions.ts";
import { ChipStore } from "./lib/chip-store.ts";
import { fillerOnly } from "./lib/fillers.ts";
import { Mic } from "./lib/mic.ts";
import { type RunEnd, Saying } from "./lib/saying.ts";
import { Captions, LevelStore } from "./lib/speech.ts";
import { HeardReply, type VoiceEvent } from "./lib/wire.ts";
import type { Chip, ChipGo, VoiceDeps } from "./types.ts";

const message = (error: unknown): string => (error instanceof Error ? error.message : String(error));
type Holding = { since: number; stopped: boolean; opened: Promise<boolean> | null; tap: boolean; sure: boolean };

export class Voice {
  announcement = () => this.saying.announcement;
  recent = () => this.deps.asker.talk?.recent?.() ?? [];
  readonly level = new LevelStore();
  private readonly chips: ChipStore;
  private readonly captions: Captions;
  private turn = 0;
  private holding: Holding | null = null;
  private readonly mic: Mic;
  private readonly asking: Asking;
  private readonly saying: Saying;
  private question: ((text: string) => void) | null = null;
  private held = "";
  private readonly offs: Array<() => void> = [];

  constructor(private readonly deps: VoiceDeps) {
    const timers = deps.timers ?? realTimers;
    this.chips = new ChipStore(timers, deps.asker.talk, () => this.sync());
    this.captions = new Captions(timers, this.show);
    this.mic = new Mic({
      service: deps.service,
      timers,
      deps,
      turn: () => this.turn,
      chip: () => this.chip,
      listening: (wait) => this.listening(wait),
      notice: (text, go, ms) => this.notice(text, go, ms),
      rest: () => this.rest(true),
      mayOpen: () => !this.holding && !this.saying.speaking && !this.deps.trouble() && this.deps.prefs().on,
    });
    const { show } = this;
    this.saying = new Saying({
      service: deps.service,
      captions: this.captions,
      prefs: deps.prefs,
      show,
      notice: (text, go, ms) => this.notice(text, go, ms),
      sync: () => this.sync(),
      ended: (end) => this.said(end),
      lull: () => (this.question ? this.mic.again() : this.asking.lull()),
      log: deps.log,
    });
    this.asking = new Asking({ asker: deps.asker, saying: this.saying, captions: this.captions, show, rest: () => this.rest(true), log: deps.log });
    this.offs.push(deps.service.on((event) => this.event(event)));
    this.sync();
  }

  subscribe = (listener: () => void): (() => void) => this.chips.subscribe(listener);
  getSnapshot = (): Chip | null => this.chips.getSnapshot();

  private get chip(): Chip | null {
    return this.chips.getSnapshot();
  }
  private readonly show = (chip: Chip | null): void => this.chips.show(chip);
  private readonly rest = (quiet = false): void => this.chips.rest(quiet);
  private readonly notice = (text: string, go?: ChipGo, ms?: number): void => this.chips.notice(text, go, ms);
  private readonly now = (): number => this.deps.now?.() ?? Date.now();

  /** The keys held follow the settings and what there is to stop (the pane's switch, the key's choice). */
  sync(): void {
    const { on, key } = this.deps.prefs();
    const keys = heldKeys(on ? key : null);
    const text = JSON.stringify(keys);
    if (text === this.held) return;
    this.held = text;
    this.deps.hold(keys);
  }

  key(name: string, down: boolean): void {
    if (name === STOP && down) this.stop(true);
    if (talks(name)) void (down ? this.keyDown(name === TALK_TAP) : this.keyUp());
  }

  /** The Dashi key (❖Space) became a hold: a listen, as a talk key held; `release` ends it with its words. */
  hold(): void {
    this.keyDown(false, true);
  }
  release(): void {
    void this.keyUp();
  }

  private keyDown(tap: boolean, sure = false): void {
    if (this.holding) return;
    // A listen that opened by itself and has heard nothing yet gives way to the key's own.
    const waiting = this.mic.waiting;
    // The tap after the one that began a listen ends it, as letting go of a held key does.
    if (!waiting && this.mic.end()) return void this.words(this.turn);
    // Holding the key again stops Dashi at once; an ask that waits for the answer to its question goes on.
    const stopped = this.question && this.asking.active ? this.quiet() : this.halt();
    const turn = this.turn;
    const trouble = this.deps.trouble();
    const holding: Holding = { since: this.now(), stopped, opened: null, tap, sure };
    this.holding = holding;
    if (!trouble) return this.open(holding, turn, waiting);
    // What is missing may be stale (models copied in while the session runs): read once again before saying it.
    const again = this.deps.recheck?.().catch(() => trouble) ?? Promise.resolve(trouble);
    void again.then((t) => (t ? turn === this.turn && this.notice(t.text, t.go) : this.holding === holding && this.open(holding, turn, waiting)));
  }

  private open(holding: Holding, turn: number, waiting: boolean): void {
    holding.opened = waiting ? this.mic.reopen(turn) : this.mic.open(turn);
    void holding.opened.then((opened) => {
      if (opened && turn === this.turn) this.listening();
    });
    // The speaking model loads while the person talks, so the answer never waits for it (docs/voice.md, "Keep it warm").
    if (this.question === null) void this.deps.service.call("warm", { speak: true }).catch(() => {});
  }

  private listening(wait?: number): void {
    if (wait && this.chip?.kind === "listening") return this.show({ ...this.chip, until: this.now() + wait });
    this.level.set(0);
    this.deps.asker.prepare?.();
    this.show({ kind: "listening", text: "", question: this.question !== null });
  }

  private async keyUp(): Promise<void> {
    const held = this.holding;
    this.holding = null;
    if (!held?.opened) return;
    const turn = this.turn;
    const short = !held.sure && this.now() - held.since < TAP_MS;
    if (!(await held.opened) || turn !== this.turn) return;
    if (short) {
      // The Copilot key's tap talks, unless it was the tap that stopped Dashi.
      if (held.tap && !held.stopped) return this.mic.tap(turn);
      await this.mic.cancel();
      if (turn !== this.turn) return;
      if (held.stopped) this.rest(true);
      else this.notice(`Hold ${this.deps.prefs().key.hold} to talk.`, undefined, 2500);
      return;
    }
    await this.words(turn);
  }

  private said(end: RunEnd): void {
    if (end === "paused") return;
    const talk = this.deps.asker.talk;
    talk?.rested();
    if (end === "done" && (this.question || (talk?.open() && this.deps.prefs().listenAgain !== false))) this.mic.again();
    if (this.chip === null) this.rest();
  }

  private async words(turn: number): Promise<void> {
    this.show({ kind: "thinking", text: this.chip?.kind === "listening" ? this.chip.text : "" });
    const failed = (error: unknown): null => (turn === this.turn ? this.notice(message(error), "voice") : undefined) ?? null;
    const reply = await this.deps.service.call("listen.stop").then((heard) => maybe(HeardReply, heard) ?? { text: "" }, failed);
    if (!reply || turn !== this.turn) return;
    const text = reply.text.trim();
    if (text === "") return this.notice("I didn't hear anything.", undefined, 2500);
    this.heard(text, reply.language);
  }

  private heard(text: string, told?: string): void {
    const language = this.deps.tongue ? this.deps.tongue.tell(text, told) : told;
    this.deps.asker.talk?.busy();
    const question = this.question;
    if (question) {
      this.question = null;
      this.notice(`You said: ${tail(text, 80)}`, undefined, 2500);
      return question(text);
    }
    if (this.asking.tooLate(text, this.now())) return this.notice("That question is over. Nothing was done.", undefined, 4000);
    void this.asking.ask(text, language);
  }

  /** Say `text` in Dashi's voice, each sentence in a voice of its language; or all in `voice`, read as `language` (a sample). */
  say = (text: string, voice?: string, language?: string): void => this.saying.say(text, "", voice ? { voice, language } : undefined);

  private event(event: VoiceEvent): void {
    switch (event.event) {
      case "level":
        return this.level.set(event.level);
      case "partial":
        if (this.chip?.kind === "listening") this.show({ ...this.chip, text: event.text });
        return;
      case "speech": // The person began: a listen that ends by itself is not given up on now.
        this.mic.spoke();
        if (this.chip?.kind === "listening" && this.chip.until) this.show({ kind: "listening", text: this.chip.text, question: this.chip.question });
        return;
      case "heard":
        // A listen that ends by itself ended: these are its words. (A held key's come in `listen.stop`'s reply.)
        if (!this.mic.end()) return;
        if (event.text.trim() === "" || (!this.question && fillerOnly(event.text, this.asking.asked)))
          return this.question || this.deps.asker.talk?.open() ? this.rest(true) : this.notice("I didn't hear anything.", undefined, 2500);
        return this.heard(event.text.trim(), event.language);
      case "sentence":
        return this.saying.sentence(event.id, event.text, event.words);
      case "spoken":
        return this.saying.spoken(event.id, event.reason);
      case "error":
        if (this.chip?.kind === "listening" || this.chip?.kind === "thinking") this.notice(event.message, "voice");
        return;
      default:
        return;
    }
  }

  private unlisten(): void {
    this.turn++;
    this.mic.end();
  }
  private quiet(): boolean {
    this.unlisten();
    return this.saying.halt();
  }
  private readonly halt = (): boolean => [this.quiet(), this.asking.abort()].some(Boolean);

  stop(all = false): void {
    const open = this.mic.running || this.chip?.kind === "listening" || this.chip?.kind === "thinking";
    const listening = this.holding?.opened ?? (open ? Promise.resolve(true) : null);
    this.holding = null;
    this.halt();
    if (listening) void listening.then((opened) => opened && this.mic.cancel());
    if (all) this.deps.asker.talk?.end("stopped");
    this.rest(true);
  }

  /** Button actions never supply a spoken answer to an agent's card. */
  control(action: "pause" | "type" | "listen" | "send", text = ""): void {
    if (this.question || (action !== "pause" && !this.talkKey())) return;
    if (action === "send" && (this.chip?.kind !== "open" || this.chip.mode !== "typing" || !text.trim())) return;
    this.stop();
    if (action === "listen") {
      this.keyDown(true);
      void this.keyUp();
    } else if (action === "send") {
      this.deps.asker.prepare?.();
      this.deps.asker.talk?.busy();
      void this.asking.ask(text.trim(), undefined, true);
    } else this.show({ kind: "open", mode: action === "type" ? "typing" : "paused" });
  }

  /** A card gave up waiting: for `ms`, words that only answer it (`answers`) are not taken as a new ask. */
  over = (ms: number, answers: (text: string) => boolean): void => this.asking.late({ until: this.now() + ms, answers });

  /** An agent's question (`ask_person`), said after what Dashi says; the next words heard answer it. `keep`: let speech finish. */
  ask(words: string, heard: (text: string) => void): (keep?: boolean) => void {
    this.question = heard;
    const spoken = this.deps.trouble() === null && this.deps.prefs().on;
    if (spoken && this.saying.busy) this.saying.addWhole(words);
    else if (spoken) this.saying.say(words, "(a question)");
    return (keep = false) => {
      if (this.question !== heard) return;
      this.question = null;
      // The microphone that opened for its answer closes: what is said next would be taken for a new ask.
      if (this.mic.selfEnding) {
        this.unlisten();
        void this.mic.cancel();
        if (this.asking.active) this.asking.lull();
        else this.rest();
      }
      if (keep || !spoken || this.asking.active) return;
      if (this.saying.busy) this.stop();
    };
  }

  /** A dictation opens the microphone: what Dashi was saying waits for it, and is said after (`resumeSpeech`). */
  pauseSpeech(): void {
    if (!this.saying.busy && !this.asking.active) return;
    this.unlisten();
    this.saying.pause();
    this.show({ kind: "notice", text: "Paused while you dictate." });
  }

  resumeSpeech(): void {
    if (!this.saying.holding || this.saying.resume(this.asking.active)) return;
    if (this.asking.active) this.asking.lull();
    else this.rest(true);
  }

  personTalking = (): boolean => this.holding !== null || this.mic.running || this.saying.holding;

  /** How the person answers by voice now ("the right ❖ key"), or null when they can't. */
  talkKey = (): string | null => (this.deps.prefs().on && this.deps.trouble() === null ? this.deps.prefs().key.hold : null);

  close(): void {
    for (const off of this.offs) off();
    this.halt();
    this.captions.clear();
    this.chips.close();
  }
}
