/**
 * The keys a remote signs in with, on the login screen and the lock of a TV (docs/tv/design.md, "Signing in";
 * decisions.md D1700): four directions, a button and Back choose the password a key at a time, into the same field as
 * ever. The screen is as it always is until a direction or the button is pressed: that press brings the keys up and
 * does nothing else. A real keyboard still types, keys or not, and its Return signs in.
 *
 * The screen hears the keyboard (`onWindowKeyDown`) and the field doesn't have it: a direction would move the field's
 * caret. Back takes the last character away, and from an empty field puts the keys away.
 */

import { Text, View, type WindowKeyInfo } from "@mirinjs/metal";
import { type ReactNode, useRef, useState } from "react";
import { keyInputFor } from "../keys.ts";
import { type LoginColors, RADIUS, SPACE, useType, WEIGHT } from "../theme/index.ts";
import {
  chooseKey,
  isErase,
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
} from "./lib/keys-grid.ts";
import type { Person } from "./people.tsx";

/** A key's size, the gaps between them, and the keys' distance from the screen's foot (a share of its height: a TV may crop 5 %). */
export const SIGN_IN_KEYS = { width: 38, height: 28, gap: SPACE.s, foot: 0.05 } as const;

/** What the keys take of a screen's foot, the space over them included. */
export const signInKeysRoom = (screen: number): number => SIGN_IN_KEYS.foot * screen + (WIDE_ROW + 1) * (SIGN_IN_KEYS.height + SIGN_IN_KEYS.gap) + SPACE.m;

const DIRECTIONS: Readonly<Record<string, KeysDirection>> = { up: "up", down: "down", left: "left", right: "right" };

export interface SignInKeysHost {
  value: string;
  onChangeText: (text: string) => void;
  onSubmit: () => void;
  people?: readonly Person[] | undefined;
  chosen?: string | null | undefined;
  onChoose?: ((key: string) => void) | undefined;
  /** The keys are up from the start and stay: Back with nothing typed is the host's. */
  always?: boolean;
}

export interface SignInKeysControl {
  state: KeysState;
  /** The keys are up. */
  shown: boolean;
  show: () => void;
  hide: () => void;
  /** A key of the remote's or of a keyboard; false: Back with nothing to take back, which is the host's. */
  onKey: (key: WindowKeyInfo) => boolean;
  /** A pointer on a key: the ring goes there and the key is chosen. */
  onPress: (row: number, column: number) => void;
}

/** The ring and what it does to the field. Two keys in one frame both count, so what is live is kept beside what is drawn. */
export function useSignInKeys(host: SignInKeysHost): SignInKeysControl {
  const [drawn, draw] = useState({ state: KEYS_START, shown: host.always ?? false });
  const live = useRef(drawn);
  const typed = useRef(host.value);
  typed.current = host.value;
  const people = host.onChoose ? (host.people ?? []) : [];
  const put = (next: Partial<typeof drawn>): void => {
    live.current = { ...live.current, ...next };
    draw(live.current);
  };
  const type = (text: string): void => {
    typed.current = text;
    host.onChangeText(text);
  };
  const erase = (): void => type([...typed.current].slice(0, -1).join(""));
  const edit = (what: KeysEdit | null): void => {
    if (what === null) return;
    if (what.kind === "type") return type(typed.current + what.text);
    if (what.kind === "erase") return erase();
    if (what.kind === "submit") return host.onSubmit();
    const person = people[what.index];
    if (person) host.onChoose?.(person.key);
  };
  const choose = (from: KeysState): void => {
    const { state, edit: what } = chooseKey(from);
    put({ state });
    edit(what);
  };
  const back = (): boolean => {
    const { state, shown } = live.current;
    if (shown && state.person !== null) put({ state: { ...state, person: null } });
    else if (typed.current !== "") erase();
    else if (shown && !host.always) put({ shown: false, state: KEYS_START });
    else return false;
    return true;
  };
  const onKey = (key: WindowKeyInfo): boolean => {
    const { state, shown } = live.current;
    const direction = key.ctrl || key.alt || key.meta ? undefined : DIRECTIONS[key.key];
    const input = keyInputFor(key);
    if (direction && shown) {
      const chosen = people.findIndex((person) => person.key === host.chosen);
      put({ state: moveKeys(state, direction, people.length, chosen) });
    } else if (direction) put({ shown: true });
    else if (input?.kind === "enter") {
      if (!shown && typed.current === "") put({ shown: true });
      else if (!shown) host.onSubmit();
      // Held down, only Erase goes on.
      else if (!key.repeat || isErase(state)) choose(state);
    } else if (input?.kind === "escape") return back();
    else if (input?.kind === "backspace") erase();
    else if (input?.kind === "text") {
      put({ state: onSubmit(state) });
      type(typed.current + input.text);
    }
    return true;
  };
  return {
    ...drawn,
    show: () => put({ shown: true }),
    hide: () => put({ shown: false, state: KEYS_START }),
    onKey,
    onPress: (row, column) => choose({ ...live.current.state, person: null, row, column }),
  };
}

const WIDE_WORDS: Readonly<Record<WideKey, string>> = { shift: "Shift", page: "#+=", space: "Space", erase: "Erase", submit: "Sign In" };

export interface SignInKeysProps {
  control: Pick<SignInKeysControl, "state" | "onPress">;
  colors: LoginColors;
  /** The screen's height: the keys stand at its foot, in the middle. */
  screen: number;
  /** What the last key says ("Unlock" on the lock). */
  submit?: string;
}

export function SignInKeys({ control, colors, screen, submit = WIDE_WORDS.submit }: SignInKeysProps): ReactNode {
  const { state, onPress } = control;
  const { width, height, gap, foot } = SIGN_IN_KEYS;
  const type = useType();
  const onKeys = state.person === null;
  return (
    <View testID="login-keys" style={{ position: "absolute", left: 0, right: 0, bottom: foot * screen, flexDirection: "column", alignItems: "center", gap }}>
      {keyRows(state).map((row, y) => (
        // The rows never move: a row's place is who it is.
        <View key={y} style={{ flexDirection: "row", gap }}>
          {row.map((label, x) => (
            <Key
              key={label}
              testID={`login-key-${label}`}
              label={label}
              size={type.heading.size}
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
            label={key === "submit" ? submit : key === "page" && state.page === "marks" ? "ABC" : WIDE_WORDS[key]}
            name={key === "page" ? (state.page === "marks" ? "Letters" : "Symbols") : undefined}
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
  name?: string | undefined;
  size: number;
  width: number;
  /** The ring is on it. */
  lit: boolean;
  /** Shift: held for the next letter. */
  on?: boolean | undefined;
  /** The last key: in the words' colour, as the field's go button. */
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

/** The focus ring round what it is in, drawn by hand: the keys move it themselves (KB-2: 2 points, 2 out). */
export function KeysRing({ radius, colors }: { radius: number; colors: LoginColors }): ReactNode {
  const out = -(SPACE.xxs * 2);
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
        borderWidth: SPACE.xxs,
        borderColor: colors.focusRing,
      }}
    />
  );
}
