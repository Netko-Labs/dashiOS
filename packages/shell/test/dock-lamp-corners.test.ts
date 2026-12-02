/**
 * Andon's lamps stay inside the Dock's glass (design.html AN-1; decisions.md D1034): Metal cuts the lamps' row to the
 * panel's rectangle, so a lamp reaching into one of the panel's rounded corners (the first key's lamp in front, the
 * Trash's under a drag) is cut to the panel's shape in its own picture; the others are left as they are.
 */

import { expect, test } from "bun:test";
import { GLASS } from "@dashi/ui";
import { AT_REST, inCorner, keyLamps, lampPicture } from "../src/dock/lib/andon.ts";
import { slotLefts } from "../src/dock/lib/panel.tsx";
import { DOCK } from "../src/theme.ts";

const PANEL = { width: 700, height: 61, radius: GLASS.dock.radius };
/** The panel from a key's top left, the key `left` from the panel's left and 6 from its top. */
const clipAt = (left: number) => ({ x: -left, y: -DOCK.paddingTop, ...PANEL });

test("a lamp reaching into a rounded corner is cut to the panel's shape; one in the middle is not", () => {
  const front = keyLamps({ ...AT_REST, front: true }, "dock", "light", "#1E5BFF")[0];
  if (!front) throw new Error("no lamp");
  const first = lampPicture(front, DOCK.icon, "light", false, clipAt(DOCK.paddingX));
  expect(first.svg).toContain('clip-path="url(#p)"');
  expect(first.svg).toContain(`rx="${GLASS.dock.radius}"`);
  const middle = lampPicture(front, DOCK.icon, "light", false, clipAt(300));
  expect(middle.svg).not.toContain("clip-path");
  // Without the panel's place, as before.
  expect(lampPicture(front, DOCK.icon, "light", false).svg).not.toContain("clip-path");
});

test("the cut sits where the panel is, in the picture's own coordinates", () => {
  const hover = keyLamps({ ...AT_REST, hover: true }, "dock", "dark", null)[0];
  if (!hover) throw new Error("no lamp");
  const picture = lampPicture(hover, DOCK.icon, "dark", false, clipAt(DOCK.paddingX));
  expect(picture.svg).toContain(`<rect x="${+(-DOCK.paddingX - picture.x).toFixed(2)}" y="${+(-DOCK.paddingTop - picture.y).toFixed(2)}"`);
});

test("a corner is where both a side and an end are within the radius", () => {
  const clip = { x: 0, y: 0, width: 100, height: 60, radius: 20 };
  expect(inCorner({ x: -5, y: 40, width: 30, height: 30 }, clip)).toBe(true);
  expect(inCorner({ x: 40, y: 40, width: 20, height: 30 }, clip)).toBe(false);
  expect(inCorner({ x: -5, y: 25, width: 30, height: 10 }, clip)).toBe(false);
});

test("each key's left edge in the row: the padding, the slots and the dividers, gaps between", () => {
  const lefts = slotLefts([[{ size: 44 }, { size: 62.48 }], [{ size: 44 }]]);
  expect(lefts[0]).toBe(DOCK.paddingX);
  expect(lefts[1]).toBe(DOCK.paddingX + 44 + DOCK.gap);
  expect(lefts[2]).toBeCloseTo(DOCK.paddingX + 44 + DOCK.gap + 62.48 + DOCK.gap + 5 + DOCK.gap);
});
