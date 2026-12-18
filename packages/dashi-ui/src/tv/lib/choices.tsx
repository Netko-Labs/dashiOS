/** A row of buttons on a page, the ring on one: what can be done with what the page shows, or a question's answers. */

import { View } from "@mirinjs/metal";
import type { ReactNode } from "react";
import type { LoginColors } from "../../theme/index.ts";
import type { TvChoice } from "../types.ts";
import { TvButton } from "./button.tsx";
import { useTv } from "./unit.tsx";

export interface TvChoicesProps {
  buttons: readonly TvChoice[];
  at: number;
  colors: LoginColors;
  onPress: (index: number) => void;
}

export function TvChoices({ buttons, at, colors, onPress }: TvChoicesProps): ReactNode {
  const { tv } = useTv();
  return (
    <View testID="tv-choices" style={{ flexDirection: "row", gap: tv.tile.gap }}>
      {buttons.map((button, index) => (
        <TvButton key={button.id} testID={`tv-choice-${button.id}`} words={button.words} lit={index === at} colors={colors} onPress={() => onPress(index)} />
      ))}
    </View>
  );
}
