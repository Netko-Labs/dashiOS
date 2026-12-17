import { View } from "@mirinjs/metal";
import type { ReactNode } from "react";
import { type LoginColors, SPACE } from "../../theme/index.ts";
import { TV } from "./measures.ts";

/** The focus ring round what it is in, 2 out. Drawn here, not by the host: the remote moves it, not Tab. */
export function Ring({ radius, colors }: { radius: number; colors: LoginColors }): ReactNode {
  const out = -(SPACE.xxs + TV.ring);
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
        borderWidth: TV.ring,
        borderColor: colors.focusRing,
      }}
    />
  );
}
