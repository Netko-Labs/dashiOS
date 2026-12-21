import { CAPSULE, LOGO, RISTRETTO, SPACE, useType, WEIGHT } from "@dashios/ui";
import { Svg, Text, View } from "@mirinjs/metal";
import type { VoiceModeState } from "../../shared/pill/index.ts";
import { KEYBOARD, MIC_OFF } from "../../shared/settings/index.ts";
import { head, tail } from "./model.ts";
import { Dots, Working } from "./parts.tsx";
import { useRemaining } from "./remaining.ts";
import type { CapsuleViewProps } from "./view.tsx";

export type Active = Extract<VoiceModeState, { phase: "listening" | "answer" | "heard" | "step" | "open" }>;
type Props = Pick<CapsuleViewProps, "now" | "level" | "still"> & {
  state: Active;
  name: string;
  last: string;
  compact: boolean;
  large: boolean;
  hide: boolean;
  width: number;
};

// The six possible ring masks use the same six-second window as the service.
const ring = (seconds: number) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><g stroke="currentColor" fill="none" stroke-width="2"><circle cx="12" cy="12" r="10" opacity=".25"/><circle cx="12" cy="12" r="10" transform="rotate(-90 12 12)" stroke-dasharray="${(Math.min(6, seconds) * Math.PI * 10) / 3} 63"/></g></svg>`;

function Status({ state, name, level, now, still }: Props) {
  const listening = state.phase === "listening";
  const follow = listening && !state.text ? state.until : undefined;
  const seconds = useRemaining(follow ?? null, now);
  const color = listening ? RISTRETTO.yellow.dark : RISTRETTO.sky.dark;
  const size = useType().body.size;
  const label = listening
    ? follow
      ? `Listening again · ${seconds}s`
      : state.answering
        ? "Listening for your answer"
        : "Listening"
    : state.phase === "answer"
      ? `${name} speaking`
      : state.phase === "heard"
        ? "Thinking"
        : state.phase === "step"
          ? "Working"
          : state.mode === "typing"
            ? `Type to ${name}`
            : state.mode === "paused"
              ? "Paused"
              : "Conversation open";
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: SPACE.s }}>
      {listening ? (
        <Dots color={color} level={still() ? null : level} />
      ) : state.phase === "heard" || state.phase === "step" ? (
        <Working color={RISTRETTO.mauve.dark} still={still()} />
      ) : (
        <Svg markup={state.phase === "open" && state.mode === "typing" ? KEYBOARD : LOGO} size={size} color={color} />
      )}
      <Text style={{ fontSize: size, color: CAPSULE.white, fontWeight: WEIGHT.semibold }}>{label}</Text>
      {follow !== undefined && <Svg markup={ring(seconds)} size={size} color={color} />}
      {!listening && (
        <>
          <Svg markup={MIC_OFF} size={size} color={CAPSULE.softOnInk} />
          <Text style={{ fontSize: size, color: CAPSULE.softOnInk }}>Mic off</Text>
        </>
      )}
    </View>
  );
}

/** Window long replies around the current word. A long partial always shows its tail. */
export function cue(state: Active, last: string, room: number) {
  if (state.phase === "answer") {
    const at = state.at;
    const words = state.words.length ? state.words : state.full.split(/\s+/);
    let start = 0;
    let end = 0;
    let count = 0;
    for (const word of words) {
      if (count && count + word.length > room) {
        if (end > at) break;
        start = end;
        count = 0;
      }
      count += word.length + 1;
      end++;
    }
    return words
      .slice(start, end)
      .map((word, i) => ({ word: head(word, room), color: i + start === at ? RISTRETTO.sky.dark : i + start > at ? CAPSULE.softOnInk : CAPSULE.white }));
  }
  const line =
    state.phase === "step"
      ? (state.of > 1 ? `${state.index + 1} of ${state.of} · ` : "") + state.title
      : state.phase === "open"
        ? state.mode === "paused"
          ? "Resume when you’re ready."
          : "Ready when you are."
        : state.text || (state.phase === "listening" && state.until ? last : "");
  const text = tail(line, room);
  return text
    ? text.split(" ").map((word, index, words) => ({
        word,
        color: state.phase === "listening" && state.text && index === words.length - 1 ? RISTRETTO.yellow.dark : CAPSULE.white,
      }))
    : [];
}

export function EdgeCaption(props: Props) {
  const { state, compact, width, last } = props;
  const type = useType();
  const role = compact || state.phase === "open" || (state.phase === "listening" && state.until && !state.text) ? type.title : type.figure;
  const size = props.large ? Math.round(role.size * 1.25) : role.size;
  const room = Math.max(12, Math.floor((width * 2.7) / size));
  const words = props.hide ? [] : cue(state, last, room);
  // Give a short second line enough space for a phrase, even on a wide desktop.
  const count = words.reduce((n, part) => n + part.word.length + 1, 0);
  const measure = !compact && count * size * 0.52 > width ? Math.min(width, Math.round(count * size * 0.305)) : width;
  return (
    <View style={{ width, alignItems: compact ? "flex-start" : "center", gap: SPACE.gap }}>
      <Status {...props} />
      {words.length > 0 && (
        <View
          testID="edge-caption"
          style={{ width: measure, flexDirection: "row", flexWrap: "wrap", justifyContent: compact ? "flex-start" : "center", columnGap: size / 4 }}
        >
          {words.map(({ word, color }, index) => (
            <View key={index} style={{ flexShrink: 0, maxWidth: width }}>
              <Text numberOfLines={1} style={{ fontSize: size, color }}>
                {word}
              </Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}
