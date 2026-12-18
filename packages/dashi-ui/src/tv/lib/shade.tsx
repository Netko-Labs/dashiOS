import { View } from "@mirinjs/metal";
import type { ReactNode } from "react";
import { OPACITY, TRUE_BLACK } from "../../theme/index.ts";

/**
 * What words over a picture stand on: black, with a little of the picture through it. A film or an app is any picture,
 * a white one too, so the wallpaper's veil (`ground`) is too thin here: the film's words, and Dashi's voice over anything.
 */
export function Shade({ radius = 0 }: { radius?: number }): ReactNode {
  return (
    <View
      style={{ position: "absolute", left: 0, top: 0, right: 0, bottom: 0, borderRadius: radius, backgroundColor: TRUE_BLACK.ground, opacity: OPACITY.strong }}
    />
  );
}
