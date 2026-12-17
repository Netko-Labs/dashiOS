/**
 * A PIN's digits (docs/signin.md): a dot for each one typed, over twelve
 * keys. It is worked three ways: a pointer presses the keys, a keyboard types
 * the digits, and a TV's remote, which has only four directions, a Center and
 * a Back, moves a ring over them (`stepPin`). The ring shows from the first
 * direction pressed; until then Return answers.
 */

import { View, type WindowKeyInfo } from "@mirinjs/metal";
import { useRef, useState } from "react";
import { KEYPAD_KEY, KeypadKey } from "./keypad-key.tsx";
import { keyInputFor } from "./keys.ts";
import { pill, SPACE, TYPE, useColors } from "./theme/index.ts";

/** Digits in a PIN; dashi-signin's own rule (crates/dashi-signin/src/pins.rs). */
export const PIN_LENGTH = { shortest: 4, longest: 12 } as const;
export const isPin = (text: string): boolean => /^\d+$/.test(text) && text.length >= PIN_LENGTH.shortest && text.length <= PIN_LENGTH.longest;

/** Its measures: a key, a dot and the strip the dots are in, the ring and its room. */
export const PIN_PAD = { columns: 3, key: { width: 72, height: 44 }, dot: 10, dots: 20, ring: 2 } as const;

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "erase", "0", "done"] as const;
type PinKey = (typeof KEYS)[number];
/** Where the first direction puts the ring: the middle. */
const MIDDLE = KEYS.indexOf("5");
const ROWS = KEYS.length / PIN_PAD.columns;
const WORDS: Partial<Record<PinKey, { label: string; says: string }>> = { erase: { label: "⌫", says: "Erase" }, done: { label: "OK", says: "Done" } };

/** The pad's height: the dots and the four rows. */
export const pinPadHeight = (): number => PIN_PAD.dots + SPACE.gap + ROWS * PIN_PAD.key.height + (ROWS - 1) * SPACE.m;

export interface PinState {
  value: string;
  /** The key the ring is on; null until a direction is pressed. */
  ring: number | null;
}
export type PinStep = PinState & { act?: "done" | "cancel" };

/** What a key on the pad does, pressed. */
export function pressPin(state: PinState, index: number): PinStep {
  const key = KEYS[index];
  if (key === undefined) return state;
  if (key === "done") return { ...state, act: "done" };
  if (key === "erase") return { ...state, value: state.value.slice(0, -1) };
  return { ...state, value: (state.value + key).slice(0, PIN_LENGTH.longest) };
}

const MOVES: Readonly<Record<string, (index: number) => number>> = {
  up: (index) => (index >= PIN_PAD.columns ? index - PIN_PAD.columns : index),
  down: (index) => (index + PIN_PAD.columns < KEYS.length ? index + PIN_PAD.columns : index),
  left: (index) => (index % PIN_PAD.columns > 0 ? index - 1 : index),
  right: (index) => (index % PIN_PAD.columns < PIN_PAD.columns - 1 ? index + 1 : index),
};

/** What a key from a keyboard or a remote does. */
export function stepPin(state: PinState, key: WindowKeyInfo): PinStep {
  const move = key.ctrl || key.alt || key.meta ? undefined : MOVES[key.key];
  if (move) return { ...state, ring: state.ring === null ? MIDDLE : move(state.ring) };
  const input = keyInputFor(key);
  switch (input?.kind) {
    case "enter":
      // Held, it types one digit. With nothing typed there is nothing to answer: a remote's Center starts here.
      if (key.repeat) return state;
      if (state.ring !== null) return pressPin(state, state.ring);
      return state.value === "" ? { ...state, ring: MIDDLE } : { ...state, act: "done" };
    case "escape":
      return { ...state, act: "cancel" };
    case "backspace":
      return { ...state, value: state.value.slice(0, -1) };
    case "text": {
      const digits = input.text.replace(/\D/g, "");
      // A keyboard is here: Return answers again.
      return digits === "" ? state : { value: (state.value + digits).slice(0, PIN_LENGTH.longest), ring: null };
    }
    default:
      return state;
  }
}

function Dots({ count, testID }: { count: number; testID: string }) {
  const colors = useColors();
  return (
    <View
      testID={testID}
      accessibilityRole="text"
      accessibilityLabel={`${count} digits`}
      style={{ height: PIN_PAD.dots, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: SPACE.m }}
    >
      {Array.from({ length: Math.max(count, PIN_LENGTH.shortest) }, (_, index) => (
        <View
          key={index}
          style={{
            width: PIN_PAD.dot,
            height: PIN_PAD.dot,
            borderRadius: pill(PIN_PAD.dot),
            borderWidth: SPACE.px,
            borderColor: colors.textMuted,
            ...(index < count ? { backgroundColor: colors.text } : {}),
          }}
        />
      ))}
    </View>
  );
}

/** The ring the remote moves, round a key. The host's focus is not it: no key has that. */
function KeyRing({ testID }: { testID: string }) {
  const out = -(SPACE.xxs + PIN_PAD.ring);
  return (
    <View
      testID={testID}
      style={{
        position: "absolute",
        left: out,
        top: out,
        right: out,
        bottom: out,
        borderRadius: KEYPAD_KEY.radius - out,
        borderWidth: PIN_PAD.ring,
        borderColor: useColors().focusRing,
      }}
    />
  );
}

export interface PinPadProps {
  value: string;
  onChangeValue: (value: string) => void;
  /** OK, or Return, with what is typed (`isPin` says whether it is a PIN). */
  onSubmit: (value: string) => void;
  onCancel: () => void;
  /** Being checked: keys do nothing but cancel. */
  busy?: boolean;
  testID?: string;
}

export function PinPad({ value, onChangeValue, onSubmit, onCancel, busy = false, testID = "pin" }: PinPadProps) {
  const [ring, setRing] = useState<number | null>(null);
  // Two keys in one frame both count.
  const live = useRef<PinState>({ value, ring });
  live.current = { value, ring };
  const run = (next: PinStep): void => {
    if (next.act === "cancel") return onCancel();
    if (busy) return;
    const typed = next.value !== live.current.value;
    live.current = { value: next.value, ring: next.ring };
    setRing(next.ring);
    if (typed) onChangeValue(next.value);
    if (next.act === "done") onSubmit(next.value);
  };
  return (
    <View testID={testID} onWindowKeyDown={(key) => run(stepPin(live.current, key))} style={{ flexDirection: "column", alignItems: "center", gap: SPACE.gap }}>
      <Dots count={value.length} testID={`${testID}:dots`} />
      <View
        style={{
          display: "grid",
          gridTemplateColumns: Array.from({ length: PIN_PAD.columns }, () => PIN_PAD.key.width),
          gridTemplateRows: Array.from({ length: ROWS }, () => PIN_PAD.key.height),
          gap: SPACE.m,
        }}
      >
        {KEYS.map((key, index) => (
          <View key={key} style={{ position: "relative", width: PIN_PAD.key.width, height: PIN_PAD.key.height, display: "grid" }}>
            <KeypadKey
              testID={`${testID}:${key}`}
              label={WORDS[key]?.label ?? key}
              accessibilityLabel={WORDS[key]?.says ?? key}
              tone={WORDS[key] ? "quiet" : "digit"}
              fontSize={WORDS[key] ? TYPE.heading.size : TYPE.title.size}
              onPress={() => run(pressPin(live.current, index))}
            />
            {ring === index && <KeyRing testID={`${testID}:ring`} />}
          </View>
        ))}
      </View>
    </View>
  );
}
