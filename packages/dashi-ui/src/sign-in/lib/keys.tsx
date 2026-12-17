/**
 * The keys on the login screen of a TV (docs/tv/design.md, "Signing in"; decisions.md D1700): a remote has four
 * directions, a button and Back, so the password is chosen a key at a time. They type into the same field as a real
 * keyboard, which still works: what it types goes in and the ring waits on Sign In, so Return signs in. Back takes
 * the last character away. The keys keep the window's keyboard themselves (nothing else has the focus), so Space
 * from a real keyboard is a space and never presses a key.
 */

import { Text, View, type WindowKeyInfo } from "@mirinjs/metal";
import { type ReactNode, useRef, useState } from "react";
import { keyInputFor } from "../../keys.ts";
import { type LoginColors, RADIUS, SPACE, TYPE, useType, WEIGHT } from "../../theme/index.ts";
import type { Person } from "../people.tsx";
import {
  chooseKey,
  KEYS_START,
  type KeysDirection,
  type KeysEdit,
  type KeysState,
  keyRows,
  moveKeys,
  onSubmit,
  WIDE_KEYS,
  WIDE_ROW,
  type WideKey,
  wideAt,
} from "./keys-grid.ts";

/** A key's size, the gaps between them, and the keys' distance from the screen's foot (a share of its height: a TV may crop 5 %). */
export const SIGN_IN_KEYS = { width: 38, height: 28, gap: SPACE.s, foot: 0.05, ring: SPACE.xxs } as const;

const DIRECTIONS: Readonly<Record<string, KeysDirection>> = { up: "up", down: "down", left: "left", right: "right" };

export interface SignInKeysHost {
  value: string;
  onChangeText: (text: string) => void;
  onSubmit: () => void;
  people: readonly Person[];
  chosen: string | null;
  onChoose?: ((key: string) => void) | undefined;
}

export interface SignInKeysControl {
  state: KeysState;
  onKey: (key: WindowKeyInfo) => void;
  /** A pointer on a key: the ring goes there and the key is chosen. */
  onPress: (row: number, column: number) => void;
}

/** The ring and what it does to the field. Two keys in one frame both count, so what is live is kept beside what is drawn. */
export function useSignInKeys(host: SignInKeysHost): SignInKeysControl {
  const [state, setState] = useState(KEYS_START);
  const live = useRef(state);
  const typed = useRef(host.value);
  typed.current = host.value;
  const put = (next: KeysState): void => {
    live.current = next;
    setState(next);
  };
  const type = (text: string): void => {
    typed.current = text;
    host.onChangeText(text);
  };
  const erase = (): void => type([...typed.current].slice(0, -1).join(""));
  const edit = (what: KeysEdit | null): void => {
    if (what === null) return;
    if (what.kind === "type") type(typed.current + what.text);
    else if (what.kind === "erase") erase();
    else if (what.kind === "submit") host.onSubmit();
    else {
      const person = host.people[what.index];
      if (person) host.onChoose?.(person.key);
    }
  };
  const choose = (from: KeysState): void => {
    const { state: next, edit: what } = chooseKey(from);
    put(next);
    edit(what);
  };
  const onKey = (key: WindowKeyInfo): void => {
    const direction = key.ctrl || key.alt || key.meta ? undefined : DIRECTIONS[key.key];
    if (direction) {
      const people = host.onChoose ? host.people.length : 0;
      const chosen = host.people.findIndex((person) => person.key === host.chosen);
      return put(moveKeys(live.current, direction, people, chosen));
    }
    const input = keyInputFor(key);
    if (input?.kind === "enter") return choose(live.current);
    if (input?.kind === "escape" && live.current.person !== null) return put({ ...live.current, person: null });
    if (input?.kind === "escape" || input?.kind === "backspace") return erase();
    if (input?.kind === "text") {
      put(onSubmit(live.current));
      type(typed.current + input.text);
    }
  };
  return { state, onKey, onPress: (row, column) => choose({ ...live.current, person: null, row, column }) };
}

const WIDE_WORDS: Readonly<Record<WideKey, string>> = { shift: "Shift", page: "#+=", space: "Space", erase: "Erase", submit: "Sign In" };

export function SignInKeys({ control, colors }: { control: SignInKeysControl; colors: LoginColors }): ReactNode {
  const { state, onKey, onPress } = control;
  const { width, height, gap } = SIGN_IN_KEYS;
  const type = useType();
  const onKeys = state.person === null;
  return (
    <View testID="login-keys" onWindowKeyDown={onKey} style={{ flexDirection: "column", gap }}>
      {keyRows(state).map((row, y) => (
        // The rows never move: a row's place is who it is.
        <View key={y} style={{ flexDirection: "row", gap }}>
          {row.map((label, x) => (
            <Key
              key={label}
              testID={`login-key-${label}`}
              label={label}
              size={TYPE.field.size}
              width={width}
              lit={onKeys && state.row === y && state.column === x}
              colors={colors}
              onPress={() => onPress(y, x)}
            />
          ))}
        </View>
      ))}
      <View style={{ flexDirection: "row", gap, height }}>
        {WIDE_KEYS.map((key, index) => (
          <Key
            key={key}
            testID={`login-key-${key}`}
            label={key === "page" && state.page === "marks" ? "ABC" : WIDE_WORDS[key]}
            name={key === "page" ? (state.page === "marks" ? "Letters" : "Symbols") : WIDE_WORDS[key]}
            size={type.body.size}
            width={width * 2 + gap}
            lit={onKeys && state.row === WIDE_ROW && wideAt(state.column) === index}
            on={key === "shift" ? state.shift : undefined}
            strong={key === "submit"}
            colors={colors}
            onPress={() => onPress(WIDE_ROW, index * 2)}
          />
        ))}
      </View>
    </View>
  );
}

interface KeyProps {
  label: string;
  /** What a screen reader says, when the label is marks. */
  name?: string;
  size: number;
  width: number;
  /** The ring is on it. */
  lit: boolean;
  /** Shift: held for the next letter. */
  on?: boolean | undefined;
  /** Sign In: in the words' colour, as the field's go button. */
  strong?: boolean;
  colors: LoginColors;
  onPress: () => void;
  testID: string;
}

function Key({ label, name, size, width, lit, on, strong = false, colors, onPress, testID }: KeyProps): ReactNode {
  return (
    <View
      testID={testID}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={name ?? label}
      accessibilityState={{ selected: lit, ...(on === undefined ? {} : { checked: on }) }}
      style={{
        width,
        height: SIGN_IN_KEYS.height,
        borderRadius: RADIUS.control,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: strong ? colors.ink : on ? colors.buttonHeld : colors.button,
      }}
    >
      <Text style={{ fontSize: size, fontWeight: strong || on ? WEIGHT.semibold : WEIGHT.regular, color: strong ? colors.onInk : colors.ink }}>{label}</Text>
      {lit ? <KeysRing radius={RADIUS.control} colors={colors} /> : null}
    </View>
  );
}

/** The focus ring round what it is in, drawn by hand: the keys move it themselves (KB-2: 2 pt, 2 out). */
export function KeysRing({ radius, colors }: { radius: number; colors: LoginColors }): ReactNode {
  const out = -(SPACE.xxs + SIGN_IN_KEYS.ring);
  return (
    <View
      testID="login-keys-ring"
      style={{
        position: "absolute",
        left: out,
        top: out,
        right: out,
        bottom: out,
        borderRadius: radius - out,
        borderWidth: SIGN_IN_KEYS.ring,
        borderColor: colors.focusRing,
      }}
    />
  );
}
