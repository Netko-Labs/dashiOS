/**
 * Who or what is asking on one side, the keys that answer on the other (entry.ts): the login screen and the lock after
 * a face is chosen, and every prompt. `useEntry` runs the keys.
 */

import { Text, View, type WindowKeyInfo } from "@mirinjs/metal";
import { type ReactNode, useRef, useState } from "react";
import { type LoginColors, useType } from "../../theme/index.ts";
import { type EntryState, type EntryWorld, edited, entrySettled, entryStart, entryStep, type Ways } from "./entry.ts";
import { TvField } from "./field.tsx";
import { tvKeyOf } from "./key-of.ts";
import { Keys } from "./keys.tsx";
import { choosePin } from "./pin-grid.ts";
import { PinKeys } from "./pin-keys.tsx";
import type { Edit, TvKey } from "./types.ts";
import { useTv } from "./unit.tsx";

export interface EntryPanelProps {
  /** Over the field: a face, or an icon and a question. */
  head: ReactNode;
  /** Under the hint: what is typed matches (matches.tsx). */
  below?: ReactNode;
  entry: EntryState;
  ways: Ways;
  value: string;
  /** What the password is called ("Password"). */
  placeholder: string;
  secure: boolean;
  hint: string;
  error: boolean;
  /** What the last key says. */
  submit: string;
  colors: LoginColors;
  /** A pointer on a key: the ring goes there and the key is chosen. */
  onPress: (at: EntryState) => void;
}

export function EntryPanel(props: EntryPanelProps): ReactNode {
  const { head, entry, ways, value, hint, error, submit, colors, onPress } = props;
  const { tv, space } = useTv();
  const byPin = entry.by === "pin";
  return (
    <View
      testID="tv-entry"
      style={{ flex: 1, paddingHorizontal: tv.safe.x, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.xl }}
    >
      <View style={{ flex: 1, flexDirection: "column", alignItems: "center", gap: space.page }}>
        {head}
        <TvField value={value} placeholder={byPin ? "PIN" : props.placeholder} secure={byPin || props.secure} wrong={error} colors={colors} />
        <Hint words={hint} error={error} colors={colors} />
        {props.below}
      </View>
      {entry.by === "pin" ? (
        <View style={{ width: 10 * tv.key.width + 9 * tv.key.gap, alignItems: "center" }}>
          <PinKeys
            at={entry.at}
            ready={choosePin("submit", value.length) !== null}
            password={ways.password}
            submit={submit}
            colors={colors}
            onPress={(at) => onPress({ by: "pin", at })}
          />
        </View>
      ) : (
        <Keys state={entry.keys} submit={submit} colors={colors} onPress={(row, column) => onPress({ by: "password", keys: { ...entry.keys, row, column } })} />
      )}
    </View>
  );
}

function Hint({ words, error, colors }: { words: string; error: boolean; colors: LoginColors }): ReactNode {
  const type = useType();
  const { tv } = useTv();
  return (
    <View testID="tv-hint" accessibilityLiveRegion={error ? "assertive" : "polite"} style={{ width: tv.signing.width, minHeight: type.heading.line * 2 }}>
      <Text style={{ fontSize: type.heading.size, lineHeight: type.heading.line, textAlign: "center", color: error ? colors.wrong : colors.muted }}>
        {words}
      </Text>
    </View>
  );
}

export interface EntryHost {
  value: string;
  ways: Ways;
  busy: boolean;
  onChangeText: (text: string) => void;
  onSubmit: () => void;
  /** Back, with nothing left to take back. */
  onLeave: () => void;
}

export interface EntryControl {
  entry: EntryState;
  onKey: (key: WindowKeyInfo) => void;
  onPress: (at: EntryState) => void;
}

/** A prompt's keys at work. Two keys in one frame both count, so what is live is kept beside what is drawn. */
export function useEntry(host: EntryHost): EntryControl {
  const [drawn, draw] = useState(() => entryStart(host.ways));
  const live = useRef(drawn);
  const typed = useRef(host.value);
  typed.current = host.value;
  const run = (from: EntryState, key: TvKey): void => {
    const next = entryStep(from, key, worldOf(typed.current, host));
    live.current = next.state;
    draw(next.state);
    if (next.edit) carryOut(next.edit, typed, host);
    if (next.leaves) host.onLeave();
  };
  return {
    entry: entrySettled(drawn, host.ways),
    onKey: (key) => run(live.current, tvKeyOf(key)),
    onPress: (at) => run(at, { kind: "choose", held: false }),
  };
}

/** What the keys are read against. */
export const worldOf = (typed: string, { ways, busy }: Pick<EntryHost, "ways" | "busy">): EntryWorld => ({ typed: [...typed].length, ways, busy });

export function carryOut(edit: Edit, typed: { current: string }, host: Pick<EntryHost, "onChangeText" | "onSubmit">): void {
  const text = edited(typed.current, edit);
  if (text === null) return host.onSubmit();
  typed.current = text;
  host.onChangeText(text);
}
