/**
 * The generic package (D1586): where an extension, an app or a package has no icon, or until its icon is here, the
 * v2 box (icons/store.dashicon) outlined on the icons' neutral tile, milk by day and espresso by night. Never its first
 * letter. Packages' rows, the applet consent sheet and Settings › Extensions draw this one (decisions.md D1601).
 */

import { ICON_NEUTRALS, useDark } from "@dashios/ui";
import { Svg, View } from "@mirinjs/metal";
import type { ReactNode } from "react";
import { SQUIRCLE_SVG } from "./squircle.ts";

/** The box, on a 16-unit grid: its lid, its edge and its tape, as an outline the Svg tints. */
export const PACKAGE_BOX =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><path d="M8 3.1l5.4 2.5v5.6L8 13.7l-5.4-2.5V5.6zM2.6 5.6L8 8.1l5.4-2.5M8 8.1v5.6M5.3 4.4l5.4 2.5v1.9" stroke="#000" stroke-width="1.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>';

/** The box glyph on the generic package tile, as a share of the tile. */
const BOX_SHARE = 0.6;

/**
 * A tile that stands where an icon goes, on the icons' squircle (IC-1, RA-1: an app icon has no radius): the
 * generic package while an icon downloads or when there is none, a terminal tool's glyph. `fill` is its colour; what it holds sits in its middle.
 */
export function SquircleTile({ size, fill, children }: { size: number; fill: string; children: ReactNode }) {
  return (
    <View style={{ width: size, height: size, flexShrink: 0, alignItems: "center", justifyContent: "center", position: "relative" }}>
      <View style={{ position: "absolute", left: 0, top: 0 }}>
        <Svg markup={SQUIRCLE_SVG} size={size} color={fill} />
      </View>
      {children}
    </View>
  );
}

/**
 * The generic package (D1586): the v2 box, outlined, on the icons' neutral tile (milk by day, espresso by night),
 * for an item with no icon, or until its icon is here. Never its first letter.
 */
export function PackageTile({ size }: { size: number }) {
  const dark = useDark();
  return (
    <SquircleTile size={size} fill={dark ? ICON_NEUTRALS.espresso : ICON_NEUTRALS.milk}>
      <Svg markup={PACKAGE_BOX} size={Math.round(size * BOX_SHARE)} color={dark ? ICON_NEUTRALS.foam : ICON_NEUTRALS.steam} />
    </SquircleTile>
  );
}
