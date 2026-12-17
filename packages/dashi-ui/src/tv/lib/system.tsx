/** The screen's own buttons, under the people and the home. */

import { View } from "@mirinjs/metal";
import type { ReactNode } from "react";
import { ACCESS, CONTRAST, RESTART, SHUT_DOWN, TEXT_SIZE } from "../../glyphs.ts";
import { type AccessChoices, TEXT_SIZE_WORDS } from "../../sign-in/access.tsx";
import { type LoginColors, TEXT_SIZES } from "../../theme/index.ts";
import { TvButton } from "./button.tsx";
import type { SystemItem } from "./control.ts";
import { useTv } from "./unit.tsx";

const LOOKS: Readonly<Record<SystemItem, { glyph: string; words: string }>> = {
  textSize: { glyph: TEXT_SIZE, words: "Text" },
  increaseContrast: { glyph: CONTRAST, words: "Contrast" },
  reduceTransparency: { glyph: ACCESS, words: "Solid" },
  reduceMotion: { glyph: ACCESS, words: "Less motion" },
  restart: { glyph: RESTART, words: "Restart" },
  shutdown: { glyph: SHUT_DOWN, words: "Shut Down" },
};

function wordsOf(item: SystemItem, choices: AccessChoices, armed: boolean): string {
  if (armed) return "Press again";
  if (item !== "textSize") return LOOKS[item].words;
  return `Text: ${TEXT_SIZE_WORDS[(TEXT_SIZES as readonly number[]).indexOf(choices.textSize)] ?? TEXT_SIZE_WORDS[0]}`;
}

export interface SystemRowProps {
  items: readonly SystemItem[];
  choices: AccessChoices;
  armed: SystemItem | null;
  at: number | null;
  colors: LoginColors;
  onPress: (index: number) => void;
}

export function SystemRow({ items, choices, armed, at, colors, onPress }: SystemRowProps): ReactNode {
  const { tv } = useTv();
  return (
    <View testID="tv-system" style={{ flexDirection: "row", gap: tv.system.gap }}>
      {items.map((item, index) => (
        <TvButton
          key={item}
          testID={`tv-system-${item}`}
          glyph={LOOKS[item].glyph}
          words={wordsOf(item, choices, armed === item)}
          on={item === "textSize" || item === "restart" || item === "shutdown" ? undefined : choices[item]}
          lit={at === index}
          colors={colors}
          onPress={() => onPress(index)}
        />
      ))}
    </View>
  );
}
