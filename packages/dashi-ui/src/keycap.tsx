/**
 * A key in its cap (UI-19): the keys that do something, written the Dashi
 * way ("⌥2", "⇧❖N", "↩"), drawn with the shortcut's glyphs (never a font's
 * ❖) on a small key, as the launcher's "esc" is: a hairline round them,
 * radius 5, 6 in. It says a key; it is never a button, and a press on it
 * does nothing. Three tones:
 *
 * - `quiet`: at a list row's end or in a panel's head, the sub's words on no
 *   fill, the separator's hairline (the agents' panel, the launcher's rows);
 * - `lit`: on the chosen row's fill, its words and a hairline of them (CO-9);
 * - `raised`: laid over something else (❖ held: hung under a window's
 *   controls, over the content there, and above the Dock's tiles: D1222), so
 *   it reads over any picture: regular glass's solid twin under it, the
 *   text's words, the hairline and the `sm` shadow (DE-1).
 */

import { View } from "@mirinjs/metal";
import { useSolidTwin } from "./frosted.tsx";
import { Shortcut } from "./shortcut.tsx";
import { OPACITY, RADIUS, SHADOW, SPACE, TYPE, useColors, withAlpha } from "./theme/index.ts";

/** Its measures: the key's height, its sides' room, its corner, the keys' size. */
export const KEYCAP = { height: 18, inset: SPACE.s, radius: RADIUS.row, size: TYPE.caption.size, edge: 1 } as const;

export type KeycapTone = "quiet" | "lit" | "raised";

export interface KeycapProps {
  /** The keys, as Dashi writes them: "⌥2", "⇧❖N", "↩". */
  keys: string;
  tone?: KeycapTone;
  /** The keys' size (the caption's by default); the cap grows with it. */
  size?: number;
  testID?: string;
}

/** The ink, fill and hairline of a tone, in the mode in use. */
function useKeycapLook(tone: KeycapTone): { ink: string; fill: string | undefined; edge: string } {
  const colors = useColors();
  const twin = useSolidTwin("regular");
  switch (tone) {
    case "lit":
      return { ink: colors.onSelection, fill: undefined, edge: withAlpha(colors.onSelection, OPACITY.half) };
    case "raised":
      return { ink: colors.text, fill: twin, edge: colors.separator };
    case "quiet":
      return { ink: colors.textMuted, fill: undefined, edge: colors.separator };
  }
}

export function Keycap({ keys, tone = "quiet", size = KEYCAP.size, testID }: KeycapProps) {
  const look = useKeycapLook(tone);
  const height = Math.round(KEYCAP.height * (size / KEYCAP.size));
  return (
    <View
      {...(testID ? { testID } : {})}
      accessibilityLabel={keys}
      style={{
        flexShrink: 0,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        height,
        minWidth: height,
        paddingLeft: KEYCAP.inset,
        paddingRight: KEYCAP.inset,
        borderRadius: KEYCAP.radius,
        borderWidth: KEYCAP.edge,
        borderColor: look.edge,
        ...(look.fill ? { backgroundColor: look.fill } : {}),
        ...(tone === "raised" ? { shadow: SHADOW.sm } : {}),
      }}
    >
      <Shortcut keys={keys} color={look.ink} size={size} />
    </View>
  );
}
