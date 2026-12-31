/** The launcher's surface keeps its panel's xl shadow whole at the sides (design.html DE-1, `SHADOW_REACH`). */

import { expect, test } from "bun:test";
import { SHADOW_REACH } from "@dashios/ui";
import { surfaceOptions } from "../src/boot/lib/launcher-view.tsx";
import { LAUNCHER } from "../src/launcher/index.ts";
import { launcherOrigin } from "../src/launcher/pictures.ts";

test("the surface is the panel with the shadow's reach at each side, and pictures are placed from its edge", () => {
  const width = surfaceOptions(undefined).width ?? 0;
  expect(width).toBe(LAUNCHER.width + 2 * SHADOW_REACH.xl.side);
  const usable = { x: 0, y: 30, width: 1920 };
  expect(launcherOrigin(usable, width, 120).x + SHADOW_REACH.xl.side).toBe(launcherOrigin(usable, LAUNCHER.width, 120).x);
});
