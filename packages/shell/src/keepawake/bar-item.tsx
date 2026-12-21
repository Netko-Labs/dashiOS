/**
 * Keep Awake in the menu bar (the design's menu-bar.png): the first of
 * Dashi's own items. Its sign is Dashi's bowl (M6, D1191; the brand's
 * mock-signs): on, the bowl in the bar's ink under rosewater's steam, which
 * breathes on the one heartbeat (M3, D1193); off,
 * an empty bowl in the bar's second ink; with the lid option, the laptop
 * beside it; on for a time, the time left in the battery's words ("1 h 24
 * min", "36 min"). Its menu open, the item's pill, as every bar item's.
 * Hidden while off when Settings says "While on" (`barShown`).
 */

import { Bowl, BREATH, FigureText, SPACE, TYPE, useColors } from "@dashios/ui";
import { Svg, View } from "@mirinjs/metal";
import { useHostAbilities } from "../shared/metal/index.ts";
import { useCountdownNow } from "./countdown.ts";
import { LAPTOP } from "./glyphs.ts";
import type { KeepAwakeSnapshot } from "./types.ts";
import { barTime } from "./words.ts";

/** The bar's glyphs are 15 across, as Wi-Fi's and the speaker's. */
const GLYPH = 15;

/** Whether the bar shows the item now. */
export const barShown = (snapshot: Pick<KeepAwakeSnapshot, "on" | "settings">): boolean => snapshot.on || snapshot.settings.bar === "always";

/** The laptop beside the bowl: on, with the lid option, on a laptop that let Dashi hold its lid. */
export const lidShown = (snapshot: Pick<KeepAwakeSnapshot, "on" | "settings" | "lid">): boolean =>
  snapshot.on && snapshot.settings.lid && snapshot.lid.present && !snapshot.lid.refused;

/** The item's contents: the bowl, the laptop with the lid option, the time left. */
export function KeepAwakeGlyphs({ snapshot }: { snapshot: KeepAwakeSnapshot }) {
  const colors = useColors();
  const now = useCountdownNow(snapshot.until);
  const ink = snapshot.on ? colors.text : colors.textMuted;
  const time = barTime(snapshot, now);
  // On, its steam breathes on the one heartbeat (M3), where the hosts can.
  const { pulse } = useHostAbilities();
  return (
    <View testID="keep-awake-glyphs" style={{ flexDirection: "row", alignItems: "center", gap: SPACE.xs }}>
      <Bowl
        testID={snapshot.on ? "keep-awake-bowl-on" : "keep-awake-bowl"}
        size={GLYPH}
        ink={ink}
        steam={snapshot.on ? "lit" : "none"}
        {...(pulse && snapshot.on ? { breath: BREATH } : {})}
      />
      {lidShown(snapshot) && (
        <View testID="keep-awake-laptop">
          <Svg markup={LAPTOP} size={GLYPH} color={ink} />
        </View>
      )}
      {time !== null && (
        <View testID="keep-awake-time">
          <FigureText numberOfLines={1} style={{ fontSize: TYPE.body.size, color: ink }}>
            {time}
          </FigureText>
        </View>
      )}
    </View>
  );
}
