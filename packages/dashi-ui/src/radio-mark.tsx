/**
 * The mark a row that is one of several choices wears (Control Center's Keep Awake page, caffeine/control-center.png;
 * D1002): a 16 ring of the control's edge at rest, the accent's fill under a white dot when chosen (CO-2, CO-14). The
 * row itself is the press; the mark only says which is chosen.
 */

import { View } from "@mirinjs/metal";
import { useControlColors } from "./panel/colors.ts";
import { ON_COLOUR, pill, useColors } from "./theme/index.ts";

/** The mark's measures: 16 across, its ring 1.5, the chosen dot 6. */
export const RADIO_MARK = { size: 16, edge: 1.5, dot: 6 } as const;

export function RadioMark({ chosen, testID }: { chosen: boolean; testID?: string }) {
  const colors = useColors();
  const controls = useControlColors();
  return (
    <View
      testID={testID}
      style={{
        width: RADIO_MARK.size,
        height: RADIO_MARK.size,
        flexShrink: 0,
        borderRadius: pill(RADIO_MARK.size),
        alignItems: "center",
        justifyContent: "center",
        ...(chosen ? { backgroundColor: colors.primary } : { borderWidth: RADIO_MARK.edge, borderColor: controls.edge ?? colors.controlEdge }),
      }}
    >
      {chosen && <View style={{ width: RADIO_MARK.dot, height: RADIO_MARK.dot, borderRadius: pill(RADIO_MARK.dot), backgroundColor: ON_COLOUR }} />}
    </View>
  );
}
