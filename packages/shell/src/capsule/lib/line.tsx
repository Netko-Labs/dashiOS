/**
 * The capsule's shape, and dictation's one line in ink: five dots moving
 * with the voice, the words as heard, "Typed" with what changed, the words
 * that wait with Copy, one line of trouble. Core writes dictation's words;
 * this only draws them. Dashi's line is voice-line.tsx.
 */

import { CHECK, CLOSE, pill, SHADOW, SPACE } from "@dashi/ui";
import { Svg, View } from "@mirinjs/metal";
import type { ReactNode } from "react";
import type { Cell, DictationCommand, DictationState } from "../../shared/pill/index.ts";
import { CAPSULE, type CapsuleColours } from "./measures.ts";
import { charsIn, head, tail } from "./model.ts";
import { Button, Dots, Line, Separator } from "./parts.tsx";

type Level = Pick<Cell<number>, "subscribe" | "getSnapshot">;

export interface Common {
  colours: CapsuleColours;
  /** The most of the words shown, in points. */
  tailPoints: number;
  level: Level;
  /** Reduce Motion. */
  still: boolean;
}

/** The first sentence of a line, bold, and the rest soft: "Typed" | "2 fillers out". */
function Told({ line, colours, chars }: { line: string; colours: CapsuleColours; chars: number }) {
  const cut = line.search(/[.:] /);
  const first = cut > 0 ? line.slice(0, cut) : line.replace(/\.$/, "");
  const rest = cut > 0 ? line.slice(cut + 2).replace(/\.$/, "") : "";
  return (
    <>
      <Line bold color={colours.text}>
        {head(first, chars)}
      </Line>
      {rest !== "" && <Separator color={colours.text} />}
      {rest !== "" && <Line color={colours.soft}>{head(rest, Math.max(8, chars - first.length))}</Line>}
    </>
  );
}

/** A small round press with a glyph: close. */
function Close({ colours, onPress }: { colours: CapsuleColours; onPress(): void }) {
  return (
    <View
      testID="capsule-close"
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel="Close"
      style={{ flexShrink: 0, width: 18, height: 18, alignItems: "center", justifyContent: "center" }}
    >
      <Svg markup={CLOSE} size={11} color={colours.soft} />
    </View>
  );
}

/** The profile's name, small and soft; a press takes the next one for this window. */
function Profile({ name, colours, send }: { name: string; colours: CapsuleColours; send(command: DictationCommand): void }) {
  return (
    <View
      testID="capsule-profile"
      onPress={() => send({ do: "profile" })}
      accessibilityRole="button"
      accessibilityLabel={`Profile: ${name}. Press for the next.`}
      style={{ flexShrink: 0, height: CAPSULE.height, justifyContent: "center" }}
    >
      <Line color={colours.soft} size={CAPSULE.fontSize - 2}>
        {name}
      </Line>
    </View>
  );
}

/** The waiting dot's size. */
const WAIT_DOT = 7;

/** A pink dot (something was not done: CO-15), or the check. */
const Waits = ({ colours }: { colours: CapsuleColours }) => (
  <View style={{ flexShrink: 0, width: WAIT_DOT, height: WAIT_DOT, borderRadius: pill(WAIT_DOT), backgroundColor: colours.waits }} />
);

type After = Extract<DictationState, { phase: "landed" | "told" | "offer" }>;

/** After the words: what landed with Undo and Raw, what an instruction or an Undo did, an offer to learn a fix. */
function AfterLine({ state, send, colours, chars }: { state: After; send(command: DictationCommand): void; colours: CapsuleColours; chars: number }) {
  switch (state.phase) {
    case "landed":
      return (
        <>
          <Svg markup={CHECK} size={13} color={colours.ok} />
          <Told line={state.line} colours={colours} chars={Math.max(12, chars - (state.undo ? 8 : 0) - (state.raw ? 7 : 0) - (state.profile?.length ?? 0))} />
          {state.profile && <Profile name={state.profile} colours={colours} send={send} />}
          {state.undo && <Button label="Undo" colours={colours} onPress={() => send({ do: "undo" })} />}
          {state.raw && <Button label="Raw" colours={colours} onPress={() => send({ do: "raw" })} />}
        </>
      );
    case "told":
      return (
        <>
          {state.tone === "ok" ? <Svg markup={CHECK} size={13} color={colours.ok} /> : <Waits colours={colours} />}
          <Told line={state.line} colours={colours} chars={Math.max(12, chars - (state.undo ? 8 : 0))} />
          {state.undo && <Button label="Undo" colours={colours} onPress={() => send({ do: "undo" })} />}
        </>
      );
    case "offer":
      return (
        <>
          <Line color={colours.text}>{head(state.line, Math.max(16, chars - 14))}</Line>
          <Button label="Always" primary colours={colours} onPress={() => send({ do: "learn" })} />
          <Close colours={colours} onPress={() => send({ do: "dismiss" })} />
        </>
      );
  }
}

export function DictationLine({
  state,
  send,
  ...common
}: Common & { state: Exclude<DictationState, { phase: "idle" }>; send(command: DictationCommand): void }): ReactNode {
  const { colours, level, still } = common;
  const chars = charsIn(common.tailPoints);
  switch (state.phase) {
    case "key-down":
      return <Dots level={null} color={colours.text} />;
    case "opening":
      // The microphone is not open yet: never drawn as listening.
      return <Dots level={null} color={colours.text} dim />;
    case "listening": {
      const heard = tail(state.text, chars);
      return (
        <>
          <Dots level={still ? null : level} color={colours.text} />
          {heard !== "" ? (
            <Line color={colours.text}>{heard}</Line>
          ) : (
            <Line color={colours.soft}>{head(state.hint ?? (state.handsFree ? "Hands-free" : "Listening"), chars)}</Line>
          )}
          {state.profile && <Profile name={state.profile} colours={colours} send={send} />}
          {state.handsFree && <Separator color={colours.text} />}
          {state.handsFree && <Button label="Done" square colours={colours} onPress={() => send({ do: "finish" })} />}
        </>
      );
    }
    case "tidying":
      return (
        <>
          <Dots level={null} color={colours.text} dim />
          {state.said && (
            <Line bold color={colours.text}>
              Tidying
            </Line>
          )}
          {state.text !== "" && <Line color={colours.soft}>{tail(state.text, Math.max(8, chars - 10))}</Line>}
        </>
      );
    case "landed":
    case "told":
    case "offer":
      return <AfterLine state={state} send={send} colours={colours} chars={chars} />;
    case "waiting":
      return (
        <>
          <Waits colours={colours} />
          <Told line={state.line} colours={colours} chars={chars} />
          <Button label="Copy" primary colours={colours} onPress={() => send({ do: "copy" })} />
          <Close colours={colours} onPress={() => send({ do: "dismiss" })} />
        </>
      );
    case "notice":
      return (
        <>
          <Waits colours={colours} />
          <Line bold color={colours.text}>
            {head(state.line, chars)}
          </Line>
        </>
      );
  }
}

/** The capsule itself: the shape every line sits in. `tight` when it ends in a button, which sits closer to the edge than words do. */
export function Capsule({
  colours,
  children,
  maxWidth,
  dashi,
  tight,
  testID,
  onPress,
}: {
  colours: CapsuleColours;
  children: ReactNode;
  maxWidth: number;
  dashi: boolean;
  tight: boolean;
  testID: string;
  /** A press on the capsule itself (a notice that points somewhere); its buttons take their own. */
  onPress?: (() => void) | undefined;
}) {
  return (
    <View
      testID={testID}
      {...(onPress ? { onPress, accessibilityRole: "button" as const } : {})}
      style={{
        flexShrink: 0,
        flexDirection: "row",
        alignItems: "center",
        gap: CAPSULE.gap,
        height: CAPSULE.height,
        minWidth: CAPSULE.height,
        maxWidth,
        overflow: "hidden",
        // Dashi's disc leads from closer to the edge.
        paddingLeft: dashi ? SPACE.xs : CAPSULE.paddingX,
        paddingRight: tight ? SPACE.xs : CAPSULE.paddingX,
        borderRadius: CAPSULE.height / 2,
        backgroundColor: colours.fill,
        borderWidth: CAPSULE.rim,
        borderColor: colours.rim,
        shadow: SHADOW.lg,
      }}
    >
      {children}
    </View>
  );
}
