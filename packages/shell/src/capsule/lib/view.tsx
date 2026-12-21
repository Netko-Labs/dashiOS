/**
 * What the capsule's surface draws: nothing, Edge light, the capsule in its seat, or the
 * card on the Dock. The surface is the screen's width; what is drawn reports
 * its bounds, which is all of it that takes the pointer.
 */

import { useDark } from "@dashios/ui";
import { type Bounds, View } from "@mirinjs/metal";
import { type ReactNode, useSyncExternalStore } from "react";
import { type Cell, type DictationCommand, goesToVoice, type Persona, type VoiceModeCommand } from "../../shared/pill/index.ts";
import type { VoiceOptions } from "../../voice/index.ts";
import type { Place, Shown } from "../types.ts";
import { Card, type CardAnswer } from "./card.tsx";
import { EdgeLight, isEdge } from "./edge-light.tsx";
import { Capsule, DictationLine } from "./line.tsx";
import { dashiColours, inkColours } from "./measures.ts";
import type { VoiceSource } from "./sources.ts";
import { VoiceLine } from "./voice-line.tsx";

/** What shows, and where. */
export interface ViewState {
  shown: Shown;
  working?: boolean;
  place: Place;
  /** A card's bottom edge, from the screen's. */
  cardBottom: number;
}

type Read<T> = Pick<Cell<T>, "subscribe" | "getSnapshot">;

export interface CapsuleViewProps {
  state: Read<ViewState>;
  voice?: VoiceSource | null;
  settings?: VoiceOptions["settings"] | undefined;
  level: Read<number>;
  persona: Read<Persona>;
  /** Reduce Motion. */
  still(): boolean;
  talkKey(): string | null;
  now(): number;
  onDictation(command: DictationCommand): void;
  onVoice(command: VoiceModeCommand): void;
  onCard(answer: CardAnswer): void;
  /** A press on a notice that points somewhere: Settings › Voice, Settings › Agents, the launcher. */
  onGo(where: "voice" | "agents" | "launcher"): void;
  /** Where what is drawn is, in the surface. */
  onBounds(bounds: Bounds): void;
}

/** Whether the line ends in a button, which sits closer to the capsule's edge than words do. */
function endsInButton(shown: Shown): boolean {
  if (shown.kind === "dictation") {
    const { state } = shown;
    if (state.phase === "landed") return state.undo === true || state.raw === true;
    if (state.phase === "told") return state.undo === true;
    if (state.phase === "offer") return true;
    return state.phase === "paused" || (state.phase === "listening" && state.handsFree);
  }
  return shown.kind === "voice" && (shown.state.phase === "heard" || shown.state.phase === "step" || shown.state.phase === "answer");
}

/** The row along the bottom that holds the capsule in its seat. */
function Seat({ place, children }: { place: Place; children: ReactNode }) {
  const side =
    "centre" in place.at ? { left: 0, right: 0, justifyContent: "center" as const } : "left" in place.at ? { left: place.at.left } : { right: place.at.right };
  return (
    <View testID={`capsule-seat:${place.seat}`} style={{ position: "absolute", bottom: place.bottom, flexDirection: "row", ...side }}>
      {children}
    </View>
  );
}

export function CapsuleView(props: CapsuleViewProps) {
  const { shown, place, cardBottom, working } = useSyncExternalStore(props.state.subscribe, props.state.getSnapshot);
  const persona = useSyncExternalStore(props.persona.subscribe, props.persona.getSnapshot);
  const dark = useDark();
  const still = props.still();
  if (shown.kind === "none") return <View testID="capsule-none" style={{ flex: 1 }} />;
  const dashi = dashiColours(persona.colour);
  if (shown.kind === "card") {
    return (
      <View style={{ flex: 1, position: "relative" }}>
        <View style={{ position: "absolute", left: 0, right: 0, bottom: cardBottom, flexDirection: "row", justifyContent: "center" }}>
          <View onLayout={props.onBounds} style={{ flexShrink: 0 }}>
            <Card
              card={shown.card}
              colours={dashi}
              personaColour={dashi.fill}
              name={persona.name}
              talkKey={props.talkKey()}
              listening={shown.listening}
              voice={shown.voice}
              level={props.level}
              still={still}
              now={props.now}
              onAnswer={props.onCard}
            />
          </View>
        </View>
      </View>
    );
  }
  if (props.voice?.control && isEdge(shown, props.voice)) {
    return <EdgeLight {...props} voice={props.voice} state={shown.state} name={persona.name} working={!!working} />;
  }
  const common = { tailPoints: place.tail, level: props.level, still };
  const go = shown.kind === "voice" && shown.state.phase === "notice" ? shown.state.go : undefined;
  // A dictation line that names Settings › Voice (no models, Voice off) goes there on a press.
  const toVoice = shown.kind === "dictation" && shown.state.phase === "notice" && goesToVoice(shown.state.trouble);
  return (
    <View style={{ flex: 1, position: "relative" }}>
      <Seat place={place}>
        <View onLayout={props.onBounds} style={{ flexShrink: 0 }}>
          {shown.kind === "dictation" ? (
            <Capsule
              colours={inkColours(dark)}
              maxWidth={place.maxWidth}
              dashi={false}
              tight={endsInButton(shown)}
              testID={`capsule:dictation:${shown.state.phase}`}
              onPress={toVoice ? () => props.onGo("voice") : undefined}
            >
              <DictationLine state={shown.state} send={props.onDictation} colours={inkColours(dark)} {...common} />
            </Capsule>
          ) : (
            <Capsule
              colours={dashi}
              maxWidth={place.maxWidth}
              dashi={persona.mark !== "dots"}
              tight={endsInButton(shown)}
              testID={`capsule:voice:${shown.state.phase}`}
              onPress={go ? () => props.onGo(go) : undefined}
            >
              <VoiceLine state={shown.state} mark={persona.mark} send={props.onVoice} colours={dashi} {...common} />
            </Capsule>
          )}
        </View>
      </Seat>
    </View>
  );
}
