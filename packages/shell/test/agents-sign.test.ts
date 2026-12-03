/**
 * The agents' sign is the pointer and its trail (D1135; brand `mock-signs`), as the Agents icon's symbolic draws it,
 * wherever the four-point sparkle was: the menu bar's mark (Dashi's default persona mark), the launcher's agent rows,
 * the agents' panel, an agent's sheet, an unknown harness, the Store's Discover (a compass now, not an agent).
 */

import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DISCOVER } from "../apps/software/lib/glyphs.ts";
import { harnessGlyph } from "../src/agents/handoff/harness-icons.ts";
import { AGENT_GLYPH } from "../src/consent.tsx";
import { SPARKLE } from "../src/settings-app/glyphs.ts";
import { GLYPH_NAMES, markSvg } from "../src/shared/pill/look.ts";
import { SPARK } from "../src/shared/settings/knob-glyphs.ts";

/** The pointer's outline on each grid: its tip down the left edge, the tail cut at its foot. */
const POINTER_16 = "M7 1.75V10.95L9.3 9.05";
const POINTER_24 = "M10.5 3.2v12.6l3.2-2.6";
/** The sparkle's four-point stars as they were drawn, on either grid. */
const SPARKLES = ["M7 1.8l1.3 3.9", "M12 3l1.8 5.2", "M12 3l1.9 5.6", "M8 1.8l1.6 4.6"];

test("every agents' glyph is the pointer with its trail, and none is a sparkle", () => {
  for (const glyph of [SPARKLE, harnessGlyph(null), harnessGlyph("not-a-harness")]) expect(glyph).toContain(POINTER_16);
  for (const glyph of [SPARK, AGENT_GLYPH, markSvg("spark")]) expect(glyph).toContain(POINTER_24);
  // The trail: two dots fading towards where it came from.
  expect(SPARKLE.match(/<circle/g)?.length).toBe(2);
  for (const glyph of [SPARKLE, SPARK, AGENT_GLYPH, DISCOVER]) for (const star of SPARKLES) expect(glyph).not.toContain(star);
  expect(GLYPH_NAMES.spark).toBe("Pointer");
});

test("it is the Agents icon's own symbolic, so the sign and the icon say the same", () => {
  const symbolic = readFileSync(join(import.meta.dir, "../icons/agents.dashicon/symbolic.svg"), "utf8");
  expect(symbolic).toContain("M7 1.75L7 10.95L9.3 9.05");
});
