/**
 * What an agent asks the person on a TV (docs/tv/design.md, "Voice"; decisions.md D1753): the desktop's consent
 * sheets, as the voice band's card with Not now and the one that goes ahead, its ring moved with the remote. One at a
 * time, in the order asked. A yes counts only when the person's own press chose it (`input-origin` on the card's
 * surface, agents/person.ts): a press an agent made, or none, is a no. What a TV can't take yet (words typed or said
 * back, a login chosen from several, "your turn" in a window) is answered no, never made up.
 */

import type { AgentUi, Answer, Ask, Confirm, PersonAnswer, SignInChoice, SiteAsk, Who } from "../../../agents/index.ts";
import type { BandAsk } from "../voice/types.ts";

interface Waiting {
  agent: number;
  card: BandAsk;
  /** Resolves with whether the person went ahead. */
  done: (yes: boolean) => void;
}

const NOT_NOW = { id: "no", words: "Not now" };
const nameOf = (who: Who): string => who.name || "An agent";

export class TvAsks implements AgentUi {
  private readonly queue: Waiting[] = [];
  private readonly listeners = new Set<() => void>();
  private readonly emptied = new Set<() => void>();

  /** `personPressed`: whether the person's own hands just pressed on the card (input-origin on its surface). */
  constructor(private readonly personPressed: () => Promise<boolean>) {}

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  /** The question showing now, or none. */
  readonly getSnapshot = (): BandAsk | null => this.queue[0]?.card ?? null;

  /** The person pressed a button of the card showing: 0 is Not now. A yes is the person's only if their press made it. */
  answer(index: number): void {
    const first = this.queue[0];
    if (!first) return;
    if (index <= 0) return this.settle(first, false);
    void this.personPressed().then((person) => {
      if (!person) console.error("dashi-shell: an agent's question on the TV was answered by no press of the person's; taken as no");
      this.settle(first, person);
    });
  }

  ask(ask: Ask, signal?: AbortSignal): Promise<Answer> {
    const needed = ask.scopes.filter((scope) => scope.needed || scope.checked);
    const card = {
      question: ask.title ?? `${nameOf(ask.who)} wants to use this TV`,
      about: needed.map((scope) => scope.label).join(", ") || "Dashi’s tools",
      buttons: [NOT_NOW, { id: "allow", words: "Allow" }],
    };
    return this.wait(ask.agent, card, signal).then((yes) => (yes ? { allow: "once", scopes: needed.map((scope) => scope.id) } : { allow: "deny", scopes: [] }));
  }

  confirm(confirm: Confirm, signal?: AbortSignal): Promise<boolean> {
    const card = {
      question: `${nameOf(confirm.who)} wants to ${confirm.summary}`,
      about: confirm.detail,
      buttons: [NOT_NOW, { id: "go", words: confirm.action }],
    };
    return this.wait(confirm.agent, card, signal);
  }

  allowSite(ask: SiteAsk, signal?: AbortSignal): Promise<"once" | "deny"> {
    const card = {
      question: `${nameOf(ask.who)} wants to use ${ask.site}`,
      about: "Only for what you asked now.",
      buttons: [NOT_NOW, { id: "allow", words: "Allow" }],
    };
    return this.wait(ask.agent, card, signal).then((yes) => (yes ? "once" : "deny"));
  }

  /** One saved login can be allowed for this once; a choice among several is the desktop's. */
  signIn(ask: Parameters<AgentUi["signIn"]>[0], signal?: AbortSignal): Promise<SignInChoice> {
    const [login, ...others] = ask.logins;
    if (!login || others.length > 0) return Promise.resolve({ allow: "deny", login: null });
    const card = {
      question: `${nameOf(ask.who)} wants to ${ask.summary}`,
      about: `As ${login.account}, this once.`,
      buttons: [NOT_NOW, { id: "allow", words: "Allow" }],
    };
    return this.wait(ask.agent, card, signal).then((yes): SignInChoice => (yes ? { allow: "once", login: login.key } : { allow: "deny", login: null }));
  }

  /** Words back can't be given on a TV yet: no, said as such. */
  question(): Promise<PersonAnswer> {
    return Promise.resolve({ none: "declined" });
  }

  turn(): Promise<boolean> {
    return Promise.resolve(false);
  }

  dismiss(agent: number): void {
    for (const waiting of this.queue.filter((each) => each.agent === agent)) this.settle(waiting, false);
  }

  stopped(): void {}

  whenNoSheet(): Promise<void> {
    return this.queue.length === 0 ? Promise.resolve() : new Promise((resolve) => this.emptied.add(resolve));
  }

  sheetUp(): boolean {
    return this.queue.length > 0;
  }

  /** Every question goes unanswered: no. */
  close(): void {
    for (const waiting of [...this.queue]) this.settle(waiting, false);
  }

  private wait(agent: number, card: BandAsk, signal?: AbortSignal): Promise<boolean> {
    if (signal?.aborted) return Promise.resolve(false);
    return new Promise((resolve) => {
      const waiting: Waiting = { agent, card, done: resolve };
      signal?.addEventListener("abort", () => this.settle(waiting, false), { once: true });
      this.queue.push(waiting);
      this.changed();
    });
  }

  private settle(waiting: Waiting, yes: boolean): void {
    const at = this.queue.indexOf(waiting);
    if (at < 0) return;
    this.queue.splice(at, 1);
    waiting.done(yes);
    this.changed();
    if (this.queue.length > 0) return;
    for (const resolve of [...this.emptied]) resolve();
    this.emptied.clear();
  }

  private changed(): void {
    for (const listener of [...this.listeners]) listener();
  }
}
