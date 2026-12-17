import { View } from "@mirinjs/metal";
import type { ReactNode } from "react";
import type { LoginColors } from "../../theme/index.ts";
import { useTv } from "./unit.tsx";

/** The focus ring round what it is in, 2 out. Drawn here, not by the host: the remote moves it, not Tab. */
export function Ring({ radius, colors }: { radius: number; colors: LoginColors }): ReactNode {
  const { tv, space } = useTv();
  const out = -(space.xxs + tv.ring);
  return (
    <View
      testID="tv-ring"
      style={{
        position: "absolute",
        left: out,
        top: out,
        right: out,
        bottom: out,
        borderRadius: radius - out,
        // Side by side: the host draws `borderWidth` as 1 or 2, and this is 3 points of a TV.
        borderTopWidth: tv.ring,
        borderBottomWidth: tv.ring,
        borderLeftWidth: tv.ring,
        borderRightWidth: tv.ring,
        borderColor: colors.focusRing,
      }}
    />
  );
}
