/**
 * The sheet (LK-4, decisions.md D981): the whole screen frosted when the person reaches to sign in, the
 * compositor's veil (`GLASS.veil`: the wallpaper blurred σ 30, saturation 2.0, under milk or true black,
 * floored for its words), and where no glass is drawn (the login screen's compositor, a host without glass)
 * its wash over the wallpaper (`LoginColors.ground`): the host paints a glass view's own fill whenever the
 * compositor draws none. The compositor draws glass in the session's mode, so a sheet in the other one keeps
 * the wash, as `Frosted` keeps its twin. Reduce Transparency's sheet is solid, milk by day and black by night
 * (LK-12). At rest there is no sheet: the wallpaper is sharp (LK-1).
 */

import { useWindowGlass, View } from "@mirinjs/metal";
import type { ReactNode } from "react";
import { GlassLayer } from "../frosted.tsx";
import { CLEAR, GLASS, type LoginColors, useSessionDark } from "../theme/index.ts";

export interface SignInSheetProps {
  mode: "light" | "dark";
  colors: LoginColors;
  /** Frosted (reaching) or not (at rest: nothing over the wallpaper). */
  frosted: boolean;
  /** Reduce Transparency: the sheet solid (LK-12). */
  solid?: boolean;
  testID?: string;
  children?: ReactNode;
}

export function SignInSheet({ mode, colors, frosted, solid = false, testID = "lock-sheet", children }: SignInSheetProps): ReactNode {
  const available = useWindowGlass().available;
  const sessionDark = useSessionDark();
  const veil = frosted && !solid && available && (mode === "dark") === sessionDark ? { material: "veil" as const } : {};
  // Under the veil the fill shows only where the compositor draws none.
  const fill = !frosted ? CLEAR : solid ? GLASS.veil[mode].solid : colors.ground;
  // The veil is a layer of glass: what sits on it (the face's bead) is the second (GL-2).
  return (
    <View testID={testID} {...veil} style={{ flex: 1, backgroundColor: fill, focusRingColor: colors.focusRing }}>
      {frosted ? <GlassLayer>{children}</GlassLayer> : children}
    </View>
  );
}
