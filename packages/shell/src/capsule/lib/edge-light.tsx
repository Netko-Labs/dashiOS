/** A transparent full-output layer. Only the controls report pointer bounds. */
import { SPACE } from "@dashios/ui";
import { View } from "@mirinjs/metal";
import { useState, useSyncExternalStore } from "react";
import type { Shown } from "../types.ts";
import { type Active, EdgeCaption } from "./edge-caption.tsx";
import { EdgeControls } from "./edge-controls.tsx";
import { EdgeGlow, Veil } from "./edge-glow.tsx";
import { moodOf } from "./face-scope.tsx";
import type { VoiceSource } from "./sources.ts";
import type { CapsuleViewProps } from "./view.tsx";

export function isEdge(shown: Shown, voice: VoiceSource): shown is { kind: "voice"; state: Active } {
  return (
    shown.kind === "voice" &&
    !(shown.state.phase === "answer" && voice.announcement?.()) &&
    ["listening", "heard", "step", "answer", "open"].includes(shown.state.phase)
  );
}

export type EdgeProps = Omit<CapsuleViewProps, "state" | "voice"> & {
  state: Active;
  voice: VoiceSource;
  name: string;
  working: boolean;
};

const EDGE = { inset: 40, controls: 210, caption: 452, compact: 750, shade: 340, low: 235, history: 445 };

const empty = () => undefined;
const never = () => empty;

export function EdgeLight(props: EdgeProps) {
  const { state, working, level, voice } = props;
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [history, see] = useState(false);
  const prefs = useSyncExternalStore(props.settings?.subscribe ?? never, props.settings?.getSnapshot ?? empty)?.data.voice;
  const large = prefs?.largeCaptions === true;
  const typing = state.phase === "open" && state.mode === "typing";
  const mood = moodOf(state);
  const last = voice.recent?.().at(-1)?.text ?? "";
  const compact = working && !history && !typing && size.width >= EDGE.compact;
  const inset = size.width < EDGE.caption ? SPACE.page : EDGE.inset;
  const room = Math.max(1, size.width - 2 * inset);
  const width = Math.min(large ? EDGE.caption * 1.2 : EDGE.caption, room - (compact ? EDGE.controls + SPACE.xl : 0));
  const shade = history ? EDGE.history : compact ? EDGE.low : EDGE.shade;
  const active = mood !== "rest";
  // The host can report its one-point placeholder before the compositor sizes the layer.
  const ready = size.width >= EDGE.controls && size.height > 0;
  return (
    <View testID={`edge:${state.phase}`} style={{ flex: 1, position: "relative" }}>
      <View
        testID="edge-frame"
        style={{ flex: 1 }}
        onLayout={({ width, height }) => setSize((old) => (old.width === width && old.height === height ? old : { width, height }))}
      />
      {ready && (
        <>
          <Veil width={size.width} height={Math.min(size.height, shade)} />
          {active && (
            <EdgeGlow
              {...size}
              still={props.still()}
              intensity={(prefs?.glow ?? 95) / 100}
              mood={mood}
              meter={mood === "listen" && !props.still() ? level : null}
              word={state.phase === "answer" && !props.still() ? Math.max(0, state.at) : 0}
            />
          )}
        </>
      )}
      {ready && (
        <View
          style={{
            position: "absolute",
            left: inset,
            right: inset,
            bottom: inset,
            alignItems: "center",
            gap: SPACE.sheet,
            ...(compact ? { flexDirection: "row", justifyContent: "space-between" } : {}),
          }}
        >
          <EdgeCaption {...props} large={large} compact={compact} width={width} hide={typing || history} last={last} />
          <EdgeControls {...props} width={width} history={history} toggle={() => see(!history)} />
        </View>
      )}
    </View>
  );
}
