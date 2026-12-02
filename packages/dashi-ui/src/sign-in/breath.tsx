/**
 * A breath of glass behind the lock's words over a person's photo (LK-1's "breath of frost"; decisions.md D995):
 * where the wallpaper under the date, the weather or your name is busy, the words sit on the lock's own plate glass
 * (`GLASS.locked.paper`: the photo frosted under milk or black, its tint floored for the words, so only as strong
 * as they need), `breath.x` and `breath.y` past them. Metal draws no feathered ellipse, so it is a soft plate. Off,
 * the words are as they are: Dashi's own wallpapers keep the place under the lock's words calm.
 */

import { View } from "@mirinjs/metal";
import type { ReactNode } from "react";
import { Frosted } from "../frosted.tsx";
import { LOCK_SCREEN } from "../theme/index.ts";

const { breath } = LOCK_SCREEN.rest;

export function Breath({ on, children, testID }: { on: boolean; children: ReactNode; testID?: string }): ReactNode {
  if (!on) return <View style={{ alignItems: "center" }}>{children}</View>;
  return (
    <Frosted
      level="paper"
      {...(testID ? { testID } : {})}
      style={{ paddingHorizontal: breath.x, paddingVertical: breath.y, borderRadius: breath.radius, alignItems: "center" }}
    >
      {children}
    </Frosted>
  );
}
