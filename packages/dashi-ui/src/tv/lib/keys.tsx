/** Letters, digits and marks on a TV: a remote has four directions and a button, so the password is chosen a key at a time. */

import { Text, View } from "@mirinjs/metal";
import type { ReactNode } from "react";
import { type LoginColors, RADIUS, useType, WEIGHT } from "../../theme/index.ts";
import { type KeysState, keyRows, WIDE_KEYS, WIDE_ROW, type WideKey, wideAt } from "./keys-grid.ts";
import { Ring } from "./ring.tsx";
import { useTv } from "./unit.tsx";

const WIDE_WORDS: Readonly<Record<Exclude<WideKey, "submit">, string>> = { shift: "Shift", page: "#+=", space: "Space", erase: "Erase" };

export interface KeysProps {
  state: KeysState;
  /** What the last key says ("Sign In"). */
  submit: string;
  colors: LoginColors;
  /** A pointer on a key. */
  onPress: (row: number, column: number) => void;
}

export function Keys({ state, submit, colors, onPress }: KeysProps): ReactNode {
  const { width, height, gap } = useTv().tv.key;
  const type = useType();
  return (
    <View testID="tv-keys" style={{ flexDirection: "column", gap }}>
      {keyRows(state).map((row, y) => (
        // The rows never move: a row's place is who it is.
        <View key={y} style={{ flexDirection: "row", gap }}>
          {row.map((label, x) => (
            <Key
              key={label}
              testID={`tv-key-${label}`}
              label={label}
              size={type.field.size}
              width={width}
              lit={state.row === y && state.column === x}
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
            testID={`tv-key-${key}`}
            label={key === "submit" ? submit : key === "page" && state.page === "marks" ? "ABC" : WIDE_WORDS[key]}
            name={key === "page" ? (state.page === "marks" ? "Letters" : "Symbols") : undefined}
            size={type.body.size}
            width={width * 2 + gap}
            lit={state.row === WIDE_ROW && wideAt(state.column) === index}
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
  /** Sign In: in the words' colour, as the field's go button. */
  strong?: boolean;
  colors: LoginColors;
  onPress: () => void;
  testID: string;
}

function Key({ label, name, size, width, lit, on, strong = false, colors, onPress, testID }: KeyProps): ReactNode {
  const { height } = useTv().tv.key;
  return (
    <View
      testID={testID}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={name ?? label}
      accessibilityState={{ selected: lit, ...(on === undefined ? {} : { checked: on }) }}
      style={{
        width,
        height,
        borderRadius: RADIUS.control,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: strong ? colors.ink : on ? colors.buttonHeld : colors.button,
      }}
    >
      <Text style={{ fontSize: size, fontWeight: strong || on ? WEIGHT.semibold : WEIGHT.regular, color: strong ? colors.onInk : colors.ink }}>{label}</Text>
      {lit ? <Ring radius={RADIUS.control} colors={colors} /> : null}
    </View>
  );
}
