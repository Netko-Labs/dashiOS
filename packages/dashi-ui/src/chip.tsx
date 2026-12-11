/**
 * The one status chip (UI-12): a state in a few words, never a control. 18
 * tall, a pill, 11 SemiBold; in a toolbar it is VS-5's 24, 12 SemiBold. A
 * tone says the job: neutral (the quiet fill under sub words), or a colour's
 * fill under white words in both modes (CO-14: Ristretto's inks hold 4.5:1
 * only on paper, so a colour never carries its own words on a wash): an
 * agent's mauve ("Connected"), a failure red, a caution peach, done green.
 */

import { Image, Svg, Text, View } from "@mirinjs/metal";
import { ON_COLOUR, pill, SPACE, TYPE, toneOf, useColors, useDark, WEIGHT } from "./theme/index.ts";
import type { Palette } from "./theme/palette.ts";

export type ChipTone = "neutral" | "agent" | "danger" | "warning" | "success";

/** Its measures: the two heights, the inset, a glyph and its gap. */
export const CHIP = { height: 18, toolbarHeight: 24, inset: SPACE.s + SPACE.px, toolbarInset: SPACE.gap, glyph: 11, toolbarGlyph: 13, gap: SPACE.xs } as const;

/** The colour each coloured tone wears (CO-1's roles). */
const TONE_COLOUR = { agent: "mauve", danger: "red", warning: "peach", success: "green" } as const;

/** A tone's ground and words; `washed`: the tone's wash under the wash's words (CO-14), quieter than its fill. */
export function chipColors(tone: ChipTone, colors: Palette, dark: boolean, washed = false): { wash: string; ink: string } {
  if (tone === "neutral") return { wash: colors.button, ink: colors.textMuted };
  if (washed) return { wash: toneOf(TONE_COLOUR[tone], dark).wash, ink: colors.onWash };
  return { wash: toneOf(TONE_COLOUR[tone], dark).fill, ink: ON_COLOUR };
}

export function Chip({
  label,
  tone = "neutral",
  size = "status",
  glyph,
  picture,
  washed,
  testID,
}: {
  label: string;
  tone?: ChipTone;
  /** Good news beside a name (Packages' "For this computer"): the tone's wash, not its fill (D1545). */
  washed?: boolean;
  /** "toolbar": VS-5's 24-tall chip in a window's controls row. */
  size?: "status" | "toolbar";
  glyph?: string;
  /** An app's icon before the words (a path or URL): what a field is about, as the launcher's scope. */
  picture?: string;
  testID?: string;
}) {
  const colors = useColors();
  const { wash, ink } = chipColors(tone, colors, useDark(), washed === true);
  const toolbar = size === "toolbar";
  const height = toolbar ? CHIP.toolbarHeight : CHIP.height;
  return (
    <View
      testID={testID}
      accessibilityLabel={label}
      style={{
        height,
        flexShrink: 0,
        alignSelf: "flex-start",
        flexDirection: "row",
        alignItems: "center",
        gap: CHIP.gap,
        paddingHorizontal: toolbar ? CHIP.toolbarInset : CHIP.inset,
        borderRadius: pill(height),
        backgroundColor: wash,
      }}
    >
      {picture !== undefined && (
        <Image
          source={picture}
          style={{
            width: toolbar ? CHIP.toolbarGlyph + SPACE.xs : CHIP.glyph + SPACE.xxs,
            height: toolbar ? CHIP.toolbarGlyph + SPACE.xs : CHIP.glyph + SPACE.xxs,
          }}
        />
      )}
      {glyph !== undefined && <Svg markup={glyph} size={toolbar ? CHIP.toolbarGlyph : CHIP.glyph} color={ink} />}
      <Text numberOfLines={1} style={{ fontSize: toolbar ? TYPE.secondary.size : TYPE.caption.size, fontWeight: WEIGHT.semibold, color: ink }}>
        {label}
      </Text>
    </View>
  );
}
