/** The bottom capsule, Dock card and Edge light share one click-through surface. */

import type { Bounds, NativeHostOptions, NativeHostTransport } from "@mirinjs/metal";
import { personAnswered } from "../agents/index.ts";
import { dockSign } from "../dock/index.ts";
import { CAPSULE_LAYER, cell, type PillHub } from "../shared/pill/index.ts";
import { realTimers, type Timers } from "../shared/time/index.ts";
import type { CardAnswer } from "./lib/card.tsx";
import { CardKeys, KEYS_LAYER } from "./lib/card-keys.tsx";
import { isEdge } from "./lib/edge-light.tsx";
import { FaceScope } from "./lib/face-scope.tsx";
import { FakeTasks, FakeVoice, followScenes } from "./lib/fake.ts";
import { type LocateOutput, type LocateWindow, locate } from "./lib/locate.ts";
import { CAPSULE, CARD, SEAT } from "./lib/measures.ts";
import { shownOf } from "./lib/model.ts";
import { bandTop, cardBottom, placeOf } from "./lib/place.ts";
import { SCENES } from "./lib/scenes.ts";
import type { TaskSource, VoiceSource } from "./lib/sources.ts";
import { CapsuleSurface, LINGER_MS } from "./lib/surface.ts";
import { CapsuleView, type CapsuleViewProps, type ViewState } from "./lib/view.tsx";
import { VoiceMode } from "./lib/voice-mode.ts";
import { bottomStack } from "./stack.ts";
import type { CardQuestion, OpenCard, Place, QuestionAnswer } from "./types.ts";

/** The compositor, as much as the capsule asks of it. */
export interface CapsuleCompositor {
  inputRegion(params: { namespace: string; rects: Array<{ x: number; y: number; width: number; height: number }> | null }): Promise<unknown>;
  inputOrigin(params: { namespace: string }): Promise<{ person: number | null; agent: number | null }>;
  outputs(): Promise<readonly LocateOutput[]>;
  windows(): Promise<readonly LocateWindow[]>;
  session(): Promise<{ pointer: { x: number; y: number } | null }>;
}

export interface CapsuleNeeds {
  hub: PillHub;
  compositor: CapsuleCompositor | null;
  voice: VoiceSource | null;
  settings?: CapsuleViewProps["settings"];
  watchFront?(changed: () => void): () => void;
  /** The launcher's Ask tasks; null until they start. */
  tasks(): TaskSource | null;
  reduceMotion(): boolean;
  openLauncher(): void;
  /** System Settings on a pane: where a notice points. */
  openSettings(pane: "voice" | "agents"): void;
  /** Start a Metal host with no window. */
  spawn(options: NativeHostOptions): NativeHostTransport;
  /** A file of scene names to play (lib/fake.ts): the fake stands in for the voice loop and the tasks. */
  fake?: string | undefined;
  timers?: Timers;
  now?(): number;
}

export interface Capsule {
  /** Whether the person's own press on the card just answered it, or their spoken yes to `task`'s card. */
  personAnswered(task: string): Promise<boolean>;
  /** An agent's question in the card; "elsewhere" when the person would type it (the sheet has the field). */
  question(question: CardQuestion, signal?: AbortSignal): Promise<QuestionAnswer | "elsewhere">;
  /** Whether a card is on screen: a tap of the Dashi key is then its, not the launcher's. */
  cardUp(): boolean;
  /** Whether a question can go to the card now: the person can answer it by voice. */
  takesQuestions(): boolean;
  close(): void;
}

const HOME: Place = {
  seat: "home",
  bottom: bandTop(null) + SEAT.aboveDock,
  at: { centre: true },
  maxWidth: CAPSULE.maxWidth,
  tail: CAPSULE.tail,
};

/** The capsule that runs now, for the pieces that start before it (agent-sheets, the Ask tasks' press check). */
export const runningCapsule = cell<Capsule | null>(null);

class Running implements Capsule {
  private readonly state = cell<ViewState>({ shown: { kind: "none" }, place: HOME, cardBottom: SEAT.edge });
  private readonly timers: Timers;
  private readonly now: () => number;
  private readonly mode: VoiceMode;
  private readonly surface: CapsuleSurface;
  private readonly keys: CapsuleSurface;
  private readonly keyCard = cell<OpenCard | null>(null);
  private readonly offs: Array<() => void>;
  private card: OpenCard | null = null;
  private where: { output: string | undefined; place: Place; screens: number } = { output: undefined, place: HOME, screens: 1 };
  private located = "";
  private query = 0;
  private region = "";
  private working = false;
  private readonly voice: VoiceSource | null;
  private height: number | null = null;
  private output: string | undefined = undefined;

  constructor(private readonly needs: CapsuleNeeds) {
    const { hub } = needs;
    this.timers = needs.timers ?? realTimers;
    this.now = needs.now ?? Date.now;
    const fakeVoice = needs.fake ? new FakeVoice() : null;
    this.voice = fakeVoice ?? needs.voice;
    const fakeTasks = needs.fake ? new FakeTasks(this.timers, (task) => this.personAnswered(task)) : null;
    this.mode = new VoiceMode({
      hub,
      voice: this.voice,
      tasks: () => fakeTasks ?? needs.tasks(),
      onCard: (next) => {
        this.card = next;
        this.sync();
      },
      timers: this.timers,
      now: this.now,
    });
    // Until something is drawn and says where it is, the surface takes no clicks at all.
    this.clickable([]);
    this.surface = new CapsuleSurface({ spawn: needs.spawn, element: this.view(), lingerMs: LINGER_MS, hidden: () => this.clickable([]) });
    needs.compositor?.inputRegion({ namespace: KEYS_LAYER, rects: [] }).catch(() => {});
    const keys = <CardKeys card={this.keyCard} now={this.now} onAnswer={(answer) => this.answer(answer)} />;
    this.keys = new CapsuleSurface({
      spawn: needs.spawn,
      element: keys,
      namespace: KEYS_LAYER,
      opened: () => this.keyCard.set(this.card?.keyboard ? this.card : null),
    });
    const sync = (): void => this.sync();
    const moved = (): void => {
      this.located = "";
      this.sync();
    };
    this.offs = [hub.dictation.subscribe(sync), hub.voiceMode.subscribe(sync), dockSign.place.subscribe(moved)];
    if (needs.watchFront) this.offs.push(needs.watchFront(() => this.located && moved()));
    if (needs.fake && fakeVoice && fakeTasks) {
      const stage = {
        hub,
        voice: fakeVoice,
        tasks: fakeTasks,
        timers: this.timers,
        now: this.now,
        question: (question: CardQuestion) => void this.mode.questions.ask(question),
      };
      const play = (name: string): void => (SCENES[name] ?? (() => console.error(`dashi-shell: the capsule's fake has no scene “${name}”`)))(stage);
      this.offs.push(followScenes(needs.fake, play, this.timers));
    }
    this.sync();
  }

  private view() {
    const { hub } = this.needs;
    return (
      <FaceScope state={this.state} persona={hub.persona} level={hub.level} still={this.needs.reduceMotion}>
        <CapsuleView
          voice={this.voice}
          settings={this.needs.settings}
          state={this.state}
          level={hub.level}
          persona={hub.persona}
          still={this.needs.reduceMotion}
          talkKey={() => this.mode.talkKey()}
          now={this.now}
          onDictation={(command) => {
            if (!hub.dictationCommands.send(command) && command.do === "start") this.needs.openSettings("voice");
          }}
          onVoice={(command) => void hub.voiceCommands.send(command)}
          onCard={(answer) => this.answer(answer)}
          onGo={(where) => (where === "launcher" ? this.needs.openLauncher() : this.needs.openSettings(where))}
          onBounds={(bounds) => this.drew(bounds)}
        />
      </FaceScope>
    );
  }

  private drew(bounds: Bounds): void {
    if (this.state.getSnapshot().shown.kind === "none") return;
    this.clickable([bounds]);
    this.height = bounds.height;
    this.stack();
  }

  private stack(): void {
    const { shown, place, cardBottom: bottom } = this.state.getSnapshot();
    if (shown.kind === "none") return bottomStack.set(null);
    const top = shown.kind === "card" ? bottom + (this.height ?? CARD.maxHeight) : place.bottom + CAPSULE.height;
    const now = bottomStack.getSnapshot();
    if (now?.top !== top || now.output !== this.output) bottomStack.set({ top, output: this.output });
  }

  private clickable(rects: Bounds[]): void {
    const wire = rects.map(({ x, y, width, height }) => ({ x, y, width, height }));
    const key = JSON.stringify(wire);
    if (key === this.region) return;
    this.region = key;
    this.needs.compositor
      ?.inputRegion({ namespace: CAPSULE_LAYER, rects: wire })
      .catch((error) => console.error("dashi-shell: the capsule's surface takes clicks across the screen:", error));
  }

  private answer(answer: CardAnswer): void {
    const { card, mode } = this;
    const { hub } = this.needs;
    if (!card) return;
    if (answer.do === "read" || answer.do === "close" || answer.do === "unfocus") return mode.cardAction(answer.do);
    if ("reading" in card.what) return mode.cardAction("close");
    const ask = card.what.ask;
    if (ask.kind === "permission") hub.voiceCommands.send({ do: "answer-permission", id: ask.id, yes: answer.do === "yes" });
    else hub.voiceCommands.send({ do: "answer-question", id: ask.id, text: answer.do === "choose" ? answer.text : "" });
  }

  private async find(): Promise<void> {
    const { compositor } = this.needs;
    if (!compositor) return;
    const query = ++this.query;
    try {
      const [outputs, windows, session] = await Promise.all([
        compositor.outputs(),
        compositor.windows().catch(() => []),
        compositor.session().catch(() => null),
      ]);
      const found = locate(outputs, windows, session?.pointer ?? null, dockSign.place.getSnapshot());
      if (!found || query !== this.query) return;
      const { shown } = this.state.getSnapshot();
      const whole = shown.kind !== "none" && shown.kind !== "card" && shown.state.phase === "notice";
      this.working = found.input.windows.some((window) => window.focused);
      this.where = { output: outputs.length > 1 ? found.output : undefined, place: placeOf({ ...found.input, whole }), screens: outputs.length };
      this.sync();
    } catch {
      // Home, on the compositor's screen, is where it stays.
    }
  }

  private sync(): void {
    const { hub } = this.needs;
    const shown = shownOf(hub.dictation.getSnapshot(), hub.voiceMode.getSnapshot(), this.card);
    const dock = dockSign.place.getSnapshot();
    dockSign.asking.set(shown.kind === "card" && "ask" in shown.card.what);
    if (shown.kind === "none") {
      this.located = "";
      this.state.set({ ...this.state.getSnapshot(), shown });
      this.surface.hide();
      this.keyCard.set(null);
      this.keys.hide();
      this.height = null;
      return bottomStack.set(null);
    }
    // Where it sits is asked when it appears and when what it shows changes kind, not at every word.
    const key = shown.kind === "card" ? "card" : `${shown.kind}:${shown.state.phase}`;
    if (key !== this.located) {
      this.located = key;
      void this.find();
    }
    const bottom = cardBottom(dock, dock?.shown === true);
    const edge = this.voice?.control && isEdge(shown, this.voice);
    const typing = edge && shown.state.phase === "open" && shown.state.mode === "typing";
    this.state.set({ shown, working: this.working, place: this.where.place, cardBottom: bottom });
    // A card stands on the Dock, on the Dock's screen.
    const output = shown.kind === "card" && this.where.screens > 1 ? (dock?.output ?? this.where.output) : this.where.output;
    this.surface.show(output, !!typing, !!edge);
    // The keyboard comes to a surface of its own, so the card does not blink away while it does.
    const keyed = shown.kind === "card" && shown.card.keyboard ? shown.card : null;
    if (!keyed || this.keys.shown) this.keyCard.set(keyed);
    if (keyed) this.keys.show(output, true);
    else this.keys.hide();
    this.output = output;
    this.stack();
  }

  async personAnswered(task: string): Promise<boolean> {
    const { compositor } = this.needs;
    if (this.mode.saidYes(task)) return true;
    if (!compositor) return false;
    const origin = (params: { namespace: string }) => compositor.inputOrigin(params);
    // A press on the card, or Return on its key surface.
    return (await personAnswered(origin, CAPSULE_LAYER)) || (await personAnswered(origin, KEYS_LAYER));
  }

  question(question: CardQuestion, signal?: AbortSignal): Promise<QuestionAnswer | "elsewhere"> {
    return this.mode.questions.ask(question, signal);
  }

  cardUp = (): boolean => this.card !== null;
  takesQuestions = (): boolean => this.mode.talkKey() !== null;

  close(): void {
    this.query++;
    for (const off of this.offs) off();
    runningCapsule.set(null);
    this.mode.close();
    this.surface.close();
    this.keys.close();
    dockSign.asking.set(false);
    bottomStack.set(null);
  }
}

export function startCapsule(needs: CapsuleNeeds): Capsule {
  const capsule = new Running(needs);
  runningCapsule.set(capsule);
  return capsule;
}
