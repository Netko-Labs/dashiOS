/** The screen's own buttons, under the people and the home: what a remote could not reach when they were beads in the corner. */

import { Svg, Text, View } from "@mirinjs/metal";
import type { ReactNode } from "react";
import { ACCESS, CONTRAST, RESTART, SHUT_DOWN, TEXT_SIZE } from "../../glyphs.ts";
import { type AccessChoices, TEXT_SIZE_WORDS } from "../../sign-in/access.tsx";
import { type LoginColors, pill, SPACE, scaled, TEXT_SIZES, useType, WEIGHT } from "../../theme/index.ts";
import type { SystemItem } from "./control.ts";
import { TV } from "./measures.ts";
import { Ring } from "./ring.tsx";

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
  return (
    <View testID="tv-system" style={{ flexDirection: "row", gap: TV.system.gap }}>
      {items.map((item, index) => (
        <SystemButton
          key={item}
          item={item}
          words={wordsOf(item, choices, armed === item)}
          on={item === "textSize" || item === "restart" || item === "shutdown" ? undefined : choices[item]}
          lit={at === index}
          size={choices.textSize}
          colors={colors}
          onPress={() => onPress(index)}
        />
      ))}
    </View>
  );
}

interface SystemButtonProps {
  item: SystemItem;
  words: string;
  /** A switch's state; undefined for what is not one. */
  on: boolean | undefined;
  lit: boolean;
  size: number;
  colors: LoginColors;
  onPress: () => void;
}

function SystemButton({ item, words, on, lit, size, colors, onPress }: SystemButtonProps): ReactNode {
  const type = useType();
  const height = scaled(TV.system.height, size);
  const ink = on ? colors.onInk : colors.ink;
  return (
    <View
      testID={`tv-system-${item}`}
      onPress={onPress}
      accessibilityRole={on === undefined ? "button" : "switch"}
      accessibilityLabel={words}
      accessibilityState={{ selected: lit, ...(on === undefined ? {} : { checked: on }) }}
      style={{
        // As wide as a tile: the columns line up, and "Press again" doesn't move the others.
        width: TV.tile.width,
        height,
        borderRadius: pill(height),
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: SPACE.m,
        backgroundColor: on ? colors.ink : colors.button,
      }}
    >
      <Svg markup={LOOKS[item].glyph} size={TV.system.glyph} color={ink} />
      <Text style={{ fontSize: type.body.size, fontWeight: WEIGHT.semibold, color: ink }}>{words}</Text>
      {lit ? <Ring radius={pill(height)} colors={colors} /> : null}
    </View>
  );
}
