/**
 * The voice band on the TV's screen (flow.ts; @dashi/ui/tv's TvVoice): a surface over everything while the band is up,
 * that takes no key, so the app or the home under it keeps the remote. An agent at work after the band went is a chip
 * on a strip at the top that takes nothing (D1753). Only a question takes the keys (an agent's, or the offer of Dashi's
 * voice), on a surface of its own the TV opens as it does a prompt (`ask`), its ring moved with Left and Right.
 */

import { useTextSize } from "@dashi/ui";
import { TV_TEXT_SIZE, type TvKey, TvVoice, type TvVoiceAsk, type TvVoicePhase, tvVoiceChipHeight } from "@dashi/ui/tv";
import type { NativeHostOptions } from "@mirinjs/metal";
import { type ReactNode, useState, useSyncExternalStore } from "react";
import { type OpenOverlay, type OverlayHandle, openOverlay } from "../../../overlay.tsx";
import type { Entry } from "../../../shared/app-entries/index.ts";
import { AppIcon } from "../../../shared/apps/index.ts";
import { covering, type TvScreen } from "../covering.ts";
import type { VoiceFlow } from "./flow.ts";
import type { BandPhase, BandState } from "./types.ts";

export interface BandNeeds {
  flow: Pick<VoiceFlow, "subscribe" | "getSnapshot" | "answerOffer">;
  screen: () => TvScreen;
  /** An app by its id, for the picture of what was done. */
  installed: (id: string) => Entry | undefined;
  /** What is under it is dimmed, unless it is a film (D1732). */
  dim: () => boolean;
  /** Told when the band comes and goes: the home's buttons make room. */
  shown: (up: boolean) => void;
  /** Opens a surface that takes the keys, over whatever shows (Television's `ask`). */
  ask: OpenOverlay;
  /** The person pressed a button of an agent's question: 0 is Not now (agent/asks.ts). */
  answerAsk: (index: number) => void;
  /** The namespace of the surface a question is on: a yes is checked against presses there. */
  askNamespace: string;
  open?: OpenOverlay;
}

const NAMESPACE = "dashi.voice";

type Kind = "band" | "chip" | "keys";

/** Over everything (or, for the chip, a strip at the top), taking no key. */
function bandSurface(screen: TvScreen, chip: boolean): NativeHostOptions {
  return {
    title: "Dashi",
    width: screen.frame.width,
    height: chip ? tvVoiceChipHeight(screen.frame) : screen.frame.height,
    surface: {
      layer: "overlay",
      anchor: chip ? ["top", "left", "right"] : ["top", "bottom", "left", "right"],
      exclusiveZone: -1,
      keyboard: "none",
      namespace: NAMESPACE,
      ...(screen.name === "" ? {} : { output: screen.name }),
    },
  };
}

function phaseOf(phase: BandPhase, installed: BandNeeds["installed"]): TvVoicePhase {
  if (phase.kind !== "done") return phase;
  const app = phase.app === undefined ? undefined : installed(phase.app);
  return {
    kind: "done",
    words: phase.words,
    outcome: phase.outcome,
    picture: app ? (size) => <AppIcon source={app.icon} style={{ width: size, height: size }} /> : undefined,
  };
}

const OFFER_BUTTONS = [
  { id: "get", words: "Get Dashi’s Voice" },
  { id: "later", words: "Not Now" },
];

const sizeWords = (bytes: number): string => `${Math.max(1, Math.round(bytes / 1_000_000))} MB`;

/** The question on the card: an agent's first, else the offer of Dashi's voice. The ring starts on the one that goes ahead. */
function questionOf(
  state: BandState,
  needs: BandNeeds,
  at: number | null,
): (Omit<TvVoiceAsk, "onPress"> & { press: (index: number) => void; back: number }) | null {
  if (state.ask) return { ...state.ask, at: at ?? state.ask.buttons.length - 1, press: needs.answerAsk, back: 0 };
  const offer = state.offer;
  if (!offer) return null;
  const about = `Dashi’s voice is ${sizeWords(offer.bytes)}, fetched once and kept on this TV.`;
  return { question: "Let Dashi answer out loud?", about, buttons: OFFER_BUTTONS, at: at ?? 0, press: (index) => needs.flow.answerOffer(index === 0), back: 1 };
}

function VoiceScreen({ needs, size, kind }: { needs: BandNeeds; size: { width: number; height: number }; kind: Kind }): ReactNode {
  const state = useSyncExternalStore(needs.flow.subscribe, needs.flow.getSnapshot);
  const [moved, setMoved] = useState<{ ask: object; at: number } | null>(null);
  const textSize = Math.min(TV_TEXT_SIZE.most, Math.max(TV_TEXT_SIZE.least, useTextSize()));
  const shown = state.ask ?? state.offer;
  const question = kind === "keys" ? questionOf(state, needs, moved && moved.ask === shown ? moved.at : null) : null;
  const onKey = (key: TvKey): void => {
    if (!question || !shown) return;
    const last = question.buttons.length - 1;
    if (key.kind === "move" && (key.direction === "left" || key.direction === "right"))
      setMoved({ ask: shown, at: Math.max(0, Math.min(last, question.at + (key.direction === "left" ? -1 : 1))) });
    else if (key.kind === "choose") question.press(question.at);
    else if (key.kind === "back") question.press(question.back);
  };
  return (
    <TvVoice
      size={size}
      textSize={textSize}
      phase={kind !== "chip" && state.phase ? phaseOf(state.phase, needs.installed) : null}
      card={kind !== "chip" ? (state.card ?? undefined) : undefined}
      ask={question ? { question: question.question, about: question.about, buttons: question.buttons, at: question.at, onPress: question.press } : undefined}
      chip={state.chip ?? undefined}
      dim={kind !== "chip" && needs.dim()}
      onKey={kind === "keys" ? onKey : undefined}
    />
  );
}

/** Follows the flow: the band's surface while it is up, the offer's while it asks; none while it is down. */
export class VoiceBand {
  private shown: { kind: Kind; handle: OverlayHandle } | null = null;
  private readonly stop: () => void;

  constructor(private readonly needs: BandNeeds) {
    this.stop = needs.flow.subscribe(() => this.follow());
  }

  close(): void {
    this.stop();
    this.put(null);
  }

  private follow(): void {
    const { phase, offer, ask, chip } = this.needs.flow.getSnapshot();
    this.put(offer || ask ? "keys" : phase ? "band" : chip ? "chip" : null);
  }

  private put(kind: Kind | null): void {
    if (kind === (this.shown?.kind ?? null)) return;
    const before = this.shown;
    this.shown = null;
    if (kind) {
      const screen = this.needs.screen();
      const size = { width: screen.frame.width, height: screen.frame.height };
      const element = <VoiceScreen needs={this.needs} size={size} kind={kind} />;
      const options = kind === "keys" ? covering(screen, "Dashi’s voice", this.needs.askNamespace) : bandSurface(screen, kind === "chip");
      const open = kind === "keys" ? this.needs.ask : (this.needs.open ?? openOverlay);
      const handle: OverlayHandle = open(options, element, () => {
        if (this.shown?.handle === handle) this.shown = null;
      });
      this.shown = { kind, handle };
    }
    // The new one is up before the old one goes: nothing is seen between them.
    before?.handle.close();
    // The home's buttons make room for the band, not for the chip.
    const up = (k: Kind | null | undefined): boolean => k === "band" || k === "keys";
    if (up(kind) !== up(before?.kind)) this.needs.shown(up(kind));
  }
}
