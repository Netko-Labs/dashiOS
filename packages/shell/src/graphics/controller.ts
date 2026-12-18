/**
 * The graphics card's mode, holders, power and notices. The controller
 * follows the cable, settings, connected screens and cardwire. Automatic
 * switching waits for apps on the card. Without cardwire we still show
 * those apps. On a one-GPU machine there is nothing to monitor.
 */

import { useSyncExternalStore } from "react";
import type { GraphicsChoice } from "../power/modes/settings.ts";
import type { ProcessFds } from "../shared/processes/index.ts";
import { type CardPower, type GraphicsCard, readCardPower, readCardScreens } from "./card.ts";
import type { AppPolicy, CardwireGpu, CardwireMode } from "./cardwire.ts";
import { groupHolders, type Holder, holdingProcesses, readCardWatts } from "./holders.ts";
import type { GraphicsDeps } from "./lib/deps.ts";
import type { GraphicsWhy } from "./lib/notice.ts";
import { GraphicsTeller } from "./lib/teller.ts";
import type { Loss } from "./lost-card.ts";
import { decideGraphics, type GraphicsDecision, type GraphicsMode, listNames } from "./policy.ts";

/** How often the graphics card is read again, and how soon after signalling its holders to quit. */
export const GRAPHICS_REFRESH = { every: 15_000, afterQuit: 1500 } as const;

export interface GraphicsSnapshot {
  /** There is a graphics card (two GPUs). */
  hasCard: boolean;
  /** Undefined until a successful scan of the dedicated card’s outputs. */
  cardDisplay?: boolean;
  /** cardwire runs: the mode can be shown and set. */
  switchable: boolean;
  choice: GraphicsChoice;
  mode: CardwireMode | null;
  decision: GraphicsDecision | null;
  holders: readonly Holder[];
  power: CardPower;
  lost: Loss | null;
  cards: readonly CardwireGpu[];
  allowed: readonly AppPolicy[];
}

export class GraphicsController {
  private snapshot: GraphicsSnapshot;
  private readonly listeners = new Set<() => void>();
  private plugged = true;
  /** "Keep Hybrid" from the waiting notice: held until the cable changes. */
  private keep = false;
  private saidWaiting = false;
  /** What moved the mode last, for its notice: the cable, a screen on the card, or the person. */
  private cause: GraphicsWhy = "chosen";
  /** The card's screens at the last decision; null before the first. */
  private lastScreens: readonly string[] | null = null;
  /** The apps the last decision waited for. */
  private waitedFor: readonly string[] = [];
  private readonly teller: GraphicsTeller;
  private timer: ReturnType<typeof setInterval> | undefined;
  private closed = false;
  private pending: Promise<void> | null = null;
  private again = false;
  private afterQuit: ReturnType<typeof setTimeout> | undefined;
  private stopMode: (() => void) | null = null;

  constructor(private readonly deps: GraphicsDeps) {
    this.snapshot = {
      hasCard: deps.card !== null,
      switchable: false,
      choice: deps.choice(),
      mode: null,
      decision: null,
      holders: [],
      power: "unknown",
      lost: null,
      cards: [],
      allowed: [],
    };
    this.teller = new GraphicsTeller(deps.card !== null, {
      say: (notice) => deps.sayChanged?.(notice),
      withdraw: () => deps.withdrawWaiting?.(),
      rate: deps.rate,
      now: deps.now,
      later: deps.later,
    });
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getSnapshot = (): GraphicsSnapshot => this.snapshot;

  async start(): Promise<void> {
    if (this.closed || !this.deps.card) return;
    const backend = this.deps.backend;
    if (backend) {
      void backend.takeOver();
      this.stopMode = backend.onModeChanged((mode) => {
        this.publish({ mode });
        void this.decide();
      });
      const [mode, cards, allowed] = await Promise.all([backend.mode(), backend.gpus(), backend.allowed()]);
      if (this.closed) return;
      this.publish({ switchable: mode !== null, mode, cards, allowed });
    }
    this.timer = setInterval(() => void this.refresh(), GRAPHICS_REFRESH.every);
    await this.refresh();
    if (!this.closed) this.teller.started(dashiMode(this.snapshot.mode));
  }

  close(): void {
    this.closed = true;
    clearInterval(this.timer);
    clearTimeout(this.afterQuit);
    this.teller.close();
    this.stopMode?.();
  }

  setPlugged(plugged: boolean): void {
    if (plugged === this.plugged) return;
    this.plugged = plugged;
    this.cause = plugged ? "plugged" : "unplugged";
    this.keep = false;
    this.saidWaiting = false;
    void this.decide();
  }

  settingsChanged(): void {
    const choice = this.deps.choice();
    if (choice === this.snapshot.choice) return;
    this.cause = "chosen";
    this.publish({ choice });
    void this.decide();
  }

  choose(choice: GraphicsChoice): void {
    this.keep = false;
    this.cause = "chosen";
    this.deps.saveChoice(choice);
    this.publish({ choice });
    void this.decide();
  }

  /** The waiting notice's "Keep Hybrid". */
  keepHybrid(): void {
    this.keep = true;
    this.cause = "chosen";
    void this.decide();
  }

  /** The card was lost: the tile says so and Automatic stops until restart. */
  setLost(loss: Loss): void {
    this.publish({ lost: loss });
    void this.decide();
  }

  /** A new scan for every quit. Never signal a pid from the menu's last snapshot. */
  async quit(name?: string): Promise<void> {
    const card = this.deps.card;
    if (!card || this.closed) return;
    const processes = await this.holdingNow(card);
    if (!processes || this.closed) return;
    for (const holder of processes) {
      if (name === undefined || this.nameOf(holder) === name) this.deps.signal?.(holder);
    }
    clearTimeout(this.afterQuit);
    this.afterQuit = setTimeout(() => void this.refresh(), GRAPHICS_REFRESH.afterQuit);
  }

  /** Menu opens, GPU events and the timer share a scan. A change mid-scan needs one fresh look. */
  refresh(): Promise<void> {
    const card = this.deps.card;
    if (!card || this.closed) return Promise.resolve();
    if (this.pending) {
      this.again = true;
      return this.pending;
    }
    this.pending = this.scan(card);
    return this.pending;
  }

  private async scan(card: GraphicsCard): Promise<void> {
    try {
      do {
        this.again = false;
        const [processes, unseen, watts, power, screens] = await Promise.all([
          this.holdingNow(card),
          this.unseenHolders(),
          this.deps.cardWatts ? this.deps.cardWatts() : readCardWatts(card.pci),
          this.deps.power?.() ?? readCardPower(card.pci),
          this.deps.screens ? this.deps.screens() : readCardScreens(card),
        ]);
        if (this.closed || this.again) continue;
        if (!processes) {
          this.publish({ cardDisplay: true });
          continue;
        }
        this.publish({ holders: groupHolders(processes, this.nameOf, unseen, watts), power, cardDisplay: !screens || screens.length > 0 });
        if (screens && !this.again) await this.decide(screens);
      } while (this.again && !this.closed);
    } finally {
      this.pending = null;
    }
  }

  private async holdingNow(card: GraphicsCard): Promise<ProcessFds[] | null> {
    try {
      return holdingProcesses(await this.deps.processes(card.nodes), card.nodes);
    } catch {
      // A failed scan says nothing about whether the card is free.
      return null;
    }
  }

  /** A holder's name: its app's, from its windows; else the process name. */
  private readonly nameOf = (holder: ProcessFds): string => {
    for (const pid of [holder.pid, ...(holder.parents ?? [])]) {
      const name = this.deps.appOf?.(pid);
      if (name) return name;
    }
    return holder.comm;
  };

  private async unseenHolders(): Promise<string[]> {
    const backend = this.deps.backend;
    const gpu = this.snapshot.cards.find((each) => !each.isDefault && each.pci === this.deps.card?.pci) ?? this.snapshot.cards.find((each) => each.discrete);
    return backend && gpu ? backend.holders(gpu).catch(() => []) : [];
  }

  private async decide(fresh?: readonly string[]): Promise<void> {
    if (this.closed || !this.deps.card) return;
    const choice: GraphicsChoice = this.keep && this.snapshot.choice === "automatic" ? "hybrid" : this.snapshot.choice;
    const current = this.snapshot.mode;
    // Unplugging can race an open or a failed scan. Only a fresh reading can put the card to sleep automatically.
    if (!fresh && choice === "automatic" && !this.plugged && !this.snapshot.lost) return this.refresh();
    const cardScreens = fresh ?? this.lastScreens ?? this.deps.card.screens;
    if (this.lastScreens && cardScreens.join("\n") !== this.lastScreens.join("\n")) this.cause = cardScreens.length > 0 ? "screen" : "screen-gone";
    this.lastScreens = cardScreens;
    const decision = decideGraphics({
      choice,
      plugged: this.plugged,
      cardScreens,
      holders: this.snapshot.holders.map((holder) => holder.name),
      current: current === null ? null : current,
      lost: this.snapshot.lost !== null,
    });
    this.publish({ decision });
    const waitedFor = this.waitedFor;
    this.waitedFor = decision.waitingFor;
    if (decision.waitingFor.length > 0 && !this.saidWaiting && this.snapshot.switchable) {
      this.saidWaiting = true;
      this.teller.waitingSaid(decision.waitingFor);
      this.deps.sayWaiting?.(
        decision.waitingFor,
        () => void this.quit(),
        () => this.keepHybrid(),
      );
    }
    // A switch that waited for apps is said as such even when the person picked Automatic before it.
    const why: GraphicsWhy = choice !== "automatic" ? "chosen" : waitedFor.length > 0 ? "waited" : this.cause;
    if (decision.set && this.snapshot.switchable && this.deps.backend) {
      const ok = await this.deps.backend.setMode(decision.set);
      if (this.closed) return;
      if (ok) this.publish({ mode: decision.set });
      this.teller.changed(ok ? decision.set : null, ok ? why : "failed", why === "waited" ? waitedFor : []);
    } else if (waitedFor.length > 0 && decision.waitingFor.length === 0) {
      // The wait ended without a switch (plugged back in, a screen on the card, Keep Hybrid).
      this.teller.changed(dashiMode(this.snapshot.mode), why);
    }
  }

  private publish(change: Partial<GraphicsSnapshot>): void {
    if (this.closed) return;
    const next = { ...this.snapshot, ...change };
    if (JSON.stringify(next) === JSON.stringify(this.snapshot)) return;
    this.snapshot = next;
    for (const listener of [...this.listeners]) listener();
  }
}

/** cardwire's mode as one of Dashi's; its own Manual is none. */
function dashiMode(mode: CardwireMode | null): GraphicsMode | null {
  return mode === "integrated" || mode === "hybrid" || mode === "smart" ? mode : null;
}

export function useGraphics(controller: GraphicsController): GraphicsSnapshot {
  return useSyncExternalStore(controller.subscribe, controller.getSnapshot);
}

/** The card's state in a few words: "Graphics card asleep", "In use by Steam", "Not responding". */
export function cardState(snapshot: GraphicsSnapshot): string {
  if (snapshot.lost) return "Not responding";
  if (snapshot.holders.length > 0) return `In use by ${listNames(snapshot.holders.map((holder) => holder.name))}`;
  if (snapshot.power === "suspended") return "Asleep";
  if (snapshot.power === "active") return "Awake";
  return "";
}

/** The mode the tile shows: cardwire's, else what was wanted. */
export function shownMode(snapshot: GraphicsSnapshot): GraphicsMode | null {
  return dashiMode(snapshot.mode) ?? snapshot.decision?.wanted ?? null;
}
