/**
 * An answer said aloud on a TV (flow.ts): `speak`, then each sentence's words lit as their times come (the `sentence`
 * events, docs/voice.md), until `spoken` says it is over. An answer never waits for ever: past `speakingMs` it counts as
 * said.
 */

import { maybe } from "@dashi/shape";
import { SpeakReply, type VoiceEvent } from "../../../voice/index.ts";
import type { VoiceCalls } from "./types.ts";

type Sentence = Extract<VoiceEvent, { event: "sentence" }>;

const wordCount = (text: string): number => text.split(/\s+/).filter(Boolean).length;

export class Speaking {
  /** The utterance being said: its id once the service has said it, its words lit so far, and how it ends. */
  private now: { id: number | null; lit: number; done: (ended: boolean) => void } | null = null;
  /** Sentences that came before the reply named the utterance. */
  private early: Sentence[] = [];
  private readonly timers = new Set<ReturnType<typeof setTimeout>>();

  constructor(
    private readonly voice: VoiceCalls,
    private readonly onSaid: (said: number) => void,
  ) {}

  /** How long a shown answer stays to be read. */
  static readingMs(text: string): number {
    return Math.min(12_000, 3000 + 300 * wordCount(text));
  }

  /** The longest an answer may take to be said before it counts as said. */
  static speakingMs(text: string): number {
    return 6000 + 700 * wordCount(text);
  }

  /** Says `text`; true once it was said to its end, false when it was stopped or failed. */
  say(text: string): Promise<boolean> {
    this.stop();
    return new Promise((resolve) => {
      const utterance = {
        id: null as number | null,
        lit: 0,
        done: (ended: boolean) => {
          if (this.now !== utterance) return;
          this.now = null;
          this.clear();
          resolve(ended);
        },
      };
      this.now = utterance;
      this.after(Speaking.speakingMs(text), () => utterance.done(true));
      this.voice.call("speak", { text, language: "en" }).then(
        (reply) => {
          const id = maybe(SpeakReply, reply)?.id;
          if (id === undefined) return utterance.done(false);
          utterance.id = id;
          for (const sentence of this.early.splice(0)) if (sentence.id === id) this.sentence(sentence);
        },
        () => utterance.done(false),
      );
    });
  }

  event(event: VoiceEvent): void {
    const now = this.now;
    if (!now) return;
    if (event.event === "sentence") {
      if (now.id === null) this.early.push(event);
      else if (event.id === now.id) this.sentence(event);
    } else if (event.event === "spoken" && event.id === now.id) {
      now.done(event.reason === "done");
    }
  }

  stop(): void {
    const now = this.now;
    if (!now) return;
    void this.voice.call("speak.stop").catch(() => {});
    now.done(false);
  }

  /** Each word lit as it is said: counted on from the words of the sentences before. */
  private sentence(sentence: Sentence): void {
    const now = this.now;
    if (!now) return;
    const base = now.lit;
    const words = sentence.words.length > 0 ? sentence.words : [{ text: sentence.text, start: 0, end: sentence.ms }];
    now.lit = base + Math.max(words.length, wordCount(sentence.text));
    words.forEach((word, index) => {
      this.after(word.start, () => this.now === now && this.onSaid(base + index + 1));
    });
  }

  private after(ms: number, then: () => void): void {
    const timer = setTimeout(() => {
      this.timers.delete(timer);
      then();
    }, ms);
    this.timers.add(timer);
  }

  private clear(): void {
    for (const timer of this.timers) clearTimeout(timer);
    this.timers.clear();
    this.early = [];
  }
}
