/**
 * Typing on an app's page on a TV (docs/tv/design.md, "Apps"; decisions.md D1718): what is typed, over the keys the
 * login screen has, the last of them saying what typing is for here ("Search"). The app keeps the state (`typingStep`).
 */

import { View } from "@mirinjs/metal";
import type { ReactNode } from "react";
import { loginColors } from "../theme/index.ts";
import { TvField } from "./lib/field.tsx";
import { Keys } from "./lib/keys.tsx";
import { useTv } from "./lib/unit.tsx";
import type { TvTypingProps } from "./types.ts";

const COLORS = loginColors("dark");

export function TvTyping({ state, placeholder, submit, onPress }: TvTypingProps): ReactNode {
  const { space } = useTv();
  return (
    <View testID="tv-typing" style={{ flex: 1, flexDirection: "column", alignItems: "center", justifyContent: "center", gap: space.xl }}>
      <TvField value={state.text} placeholder={placeholder} secure={false} wrong={false} colors={COLORS} />
      <Keys state={state.keys} submit={submit} colors={COLORS} onPress={onPress} />
    </View>
  );
}
