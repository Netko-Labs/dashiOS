/**
 * The snap ghost (M1, D1194): the shell sends every drag zone with its name and keys (the Window menu's), and once
 * the mode is known, how the ghost wears the window: the accent's wash over its picture and the accent's ink round
 * it, sent again when the mode or the accent changes.
 */

import { expect, test } from "bun:test";
import { GLASS, paletteFor } from "@dashios/ui";
import { ghostColours } from "../src/arrange/index.ts";
import { DragTiling } from "../src/arrange/lib/drags.ts";
import { TILE_WORDS } from "../src/layout.ts";

const OUTPUT = {
  name: "Virtual-1",
  frame: { x: 0, y: 0, width: 1646, height: 937 },
  usable: { x: 0, y: 28, width: 1646, height: 838 },
  scale: 1.75,
};

function sent(): { drags: DragTiling; layouts: unknown[]; compositor: { layout: (params: unknown) => Promise<object> } } {
  const layouts: unknown[] = [];
  const steps = { arranged: new Map(), forget() {}, frame: async () => {}, frameOf: async () => null, tileIn: async () => {} };
  return {
    drags: new DragTiling(steps),
    layouts,
    compositor: {
      layout: async (params: unknown) => {
        layouts.push(params);
        return {};
      },
    },
  };
}

test("the veil is the accent's fill at 10 % by day and its deep tone at 20 % by night; the rim is the accent's ink (D1224)", () => {
  expect(ghostColours(false)).toEqual({ veil: `${paletteFor(false).selection}1A`, rim: paletteFor(false).accentInk });
  expect(ghostColours(true)).toEqual({ veil: `${paletteFor(true).selection}33`, rim: paletteFor(true).accentInk });
  expect(ghostColours(false, "teal").rim).toBe(paletteFor(false, "teal").accentInk);
});

test("every zone goes with its tile's name and keys; the ghost once its colours are known, and again when they change", async () => {
  const { drags, layouts, compositor } = sent();
  await drags.send(compositor as never, [OUTPUT as never]);
  const first = layouts[0] as { zones: Array<{ label: string; keys?: string }>; preview: object };
  expect(first.preview).toEqual(GLASS.tilePreview);
  const names = first.zones.map((zone) => zone.label);
  expect(names).toContain(TILE_WORDS.left.name);
  expect(first.zones.find((zone) => zone.label === "Left Half")?.keys).toBe("⌃❖←");
  expect(first.zones.find((zone) => zone.label === "Fill")?.keys).toBe("⌃❖↩");
  await drags.setGhost(ghostColours(false));
  expect((layouts[1] as { preview: object }).preview).toEqual({ ...GLASS.tilePreview, ghost: ghostColours(false) });
  // The same colours again send nothing.
  await drags.setGhost(ghostColours(false));
  expect(layouts).toHaveLength(2);
  await drags.setGhost(ghostColours(true));
  expect((layouts[2] as { preview: { ghost: object } }).preview.ghost).toEqual(ghostColours(true));
});
