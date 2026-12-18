/**
 * The voice band on the TV's screen (flow.ts; @dashi/ui/tv's TvVoice): a surface over everything while the band is up,
 * that takes no key, so the app or the home under it keeps the remote. Only the offer of Dashi's voice takes the keys,
 * on a surface of its own the TV opens as it does a prompt (`ask`), its ring moved with Left and Right.
 */

import { useTextSize } from "@dashi/ui";
import { TV_TEXT_SIZE, type TvKey, TvVoice, type TvVoicePhase } from "@dashi/ui/tv";
import type { NativeHostOptions } from "@mirinjs/metal";
import { type ReactNode, useState, useSyncExternalStore } from "react";
import { type OpenOverlay, type OverlayHandle, openOverlay } from "../../../overlay.tsx";
import type { Entry } from "../../../shared/app-entries/index.ts";
import { AppIcon } from "../../../shared/apps/index.ts";
import { covering, type TvScreen } from "../covering.ts";
import type { VoiceFlow } from "./flow.ts";
import type { BandPhase, VoiceOffer } from "./types.ts";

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
  open?: OpenOverlay;
}

const NAMESPACE = "dashi.voice";

/** Over everything, taking no key. */
function bandSurface(screen: TvScreen): NativeHostOptions {
  return {
    title: "Dashi",
    width: screen.frame.width,
    height: screen.frame.height,
    surface: {
      layer: "overlay",
      anchor: ["top", "bottom", "left", "right"],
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

function VoiceScreen({ needs, size, keys }: { needs: BandNeeds; size: { width: number; height: number }; keys: boolean }): ReactNode {
  const state = useSyncExternalStore(needs.flow.subscribe, needs.flow.getSnapshot);
  const [at, setAt] = useState(0);
  const textSize = Math.min(TV_TEXT_SIZE.most, Math.max(TV_TEXT_SIZE.least, useTextSize()));
  const offer: VoiceOffer | null = keys ? state.offer : null;
  const press = (index: number): void => needs.flow.answerOffer(index === 0);
  const onKey = (key: TvKey): void => {
    if (key.kind === "move" && (key.direction === "left" || key.direction === "right")) setAt(key.direction === "left" ? 0 : 1);
    else if (key.kind === "choose") press(at);
    else if (key.kind === "back") press(1);
  };
  return (
    <TvVoice
      size={size}
      textSize={textSize}
      phase={state.phase ? phaseOf(state.phase, needs.installed) : null}
      card={state.card ?? undefined}
      ask={
        offer
          ? {
              question: "Let Dashi answer out loud?",
              about: `Dashi’s voice is ${sizeWords(offer.bytes)}, fetched once and kept on this TV.`,
              buttons: OFFER_BUTTONS,
              at,
              onPress: press,
            }
          : undefined
      }
      dim={needs.dim()}
      onKey={keys ? onKey : undefined}
    />
  );
}

/** Follows the flow: the band's surface while it is up, the offer's while it asks; none while it is down. */
export class VoiceBand {
  private shown: { kind: "band" | "offer"; handle: OverlayHandle } | null = null;
  private readonly stop: () => void;

  constructor(private readonly needs: BandNeeds) {
    this.stop = needs.flow.subscribe(() => this.follow());
  }

  close(): void {
    this.stop();
    this.put(null);
  }

  private follow(): void {
    const { phase, offer } = this.needs.flow.getSnapshot();
    this.put(offer ? "offer" : phase ? "band" : null);
  }

  private put(kind: "band" | "offer" | null): void {
    if (kind === (this.shown?.kind ?? null)) return;
    const before = this.shown;
    this.shown = null;
    if (kind) {
      const screen = this.needs.screen();
      const size = { width: screen.frame.width, height: screen.frame.height };
      const element = <VoiceScreen needs={this.needs} size={size} keys={kind === "offer"} />;
      const options = kind === "band" ? bandSurface(screen) : covering(screen, "Dashi’s voice", `${NAMESPACE}-offer`);
      const open = kind === "band" ? (this.needs.open ?? openOverlay) : this.needs.ask;
      const handle: OverlayHandle = open(options, element, () => {
        if (this.shown?.handle === handle) this.shown = null;
      });
      this.shown = { kind, handle };
    }
    // The new one is up before the old one goes: nothing is seen between them.
    before?.handle.close();
    if ((kind !== null) !== (before !== null)) this.needs.shown(kind !== null);
  }
}
