/**
 * What an app says on its taskbar key (design.html DK-3, AN-5; the Mochi set's `bar.js` `appHTML`): a count on the
 * glyph's top right corner, a pill of the accent under white (by night its deep tone), ringed in the bar's twin so it
 * stands off the glyph. Its progress is the kit's bar, a mark tall, in the marks' place (taskbar-key.tsx `KeyFoot`).
 */

import { pill, TYPE, useColors, useSolidTwin, WEIGHT } from "@dashios/ui";
import { Text, View } from "@mirinjs/metal";
import { TASKBAR } from "../../theme.ts";
import { countWords } from "./icon.tsx";

/** A count on the glyph whose box's top right corner is at (`right`, `top`) in the key. */
export function TaskbarCount({ count, right, top, testID }: { count: number; right: number; top: number; testID: string }) {
  const colors = useColors();
  const ring = useSolidTwin("thin");
  const { height, padding, right: inset, up, ring: ringWidth } = TASKBAR.badge;
  const outer = height + 2 * ringWidth;
  return (
    <View
      testID={testID}
      accessibilityRole="text"
      accessibilityLabel={`${countWords(count)} new`}
      style={{
        position: "absolute",
        left: right - inset - ringWidth,
        top: top - up - ringWidth,
        minWidth: outer,
        height: outer,
        paddingLeft: padding,
        paddingRight: padding,
        borderRadius: pill(outer),
        borderWidth: ringWidth,
        borderColor: ring,
        backgroundColor: colors.primary,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Text style={{ fontSize: TYPE.panel.micro.size, lineHeight: height, fontWeight: WEIGHT.bold, color: colors.onPrimary }}>{countWords(count)}</Text>
    </View>
  );
}
