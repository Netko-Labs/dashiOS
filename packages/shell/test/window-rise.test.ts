/**
 * A new window rises out of its app's Dock tile (M2, D1195): the arranger sends the tile with `place` when the
 * window opens on the Desktop that shows, and none when it opens elsewhere; the Dock answers with its app's tile
 * where the Dock was last seen.
 */

import { expect, test } from "bun:test";
import type { ArrangeContext } from "../src/arrange/lib/arrange-frames.ts";
import { placeWindow } from "../src/arrange/lib/placing.ts";
import type { Placing } from "../src/compositor/index.ts";
import { AnimationTargets } from "../src/dock/animation-targets.ts";
import type { Output } from "../src/layout.ts";
import { rect } from "./support/window-arrange.ts";

const SCREEN: Output = { name: "Virtual-1", identity: "virtual", frame: rect(0, 0, 1646, 937), usable: rect(0, 28, 1646, 838), scale: 1.75 };
const TILE = rect(700, 880, 48, 48);
const opening: Placing = { id: 50, appId: "dev.dashi.notes", title: "Notes", width: 800, height: 600 };

function context(fields: Partial<ArrangeContext>): { context: ArrangeContext; placed: unknown[] } {
  const placed: unknown[] = [];
  const compositor = {
    session: async () => ({ pointer: { x: 400, y: 400 } }),
    windows: async () => [],
    place: async (params: unknown) => {
      placed.push(params);
      return {};
    },
  };
  return {
    placed,
    context: { compositor, outputs: [SCREEN], frame: async () => {}, desktops: null, elsewhere: null, ...fields } as unknown as ArrangeContext,
  };
}

test("on the Desktop that shows it rises out of its app's tile; with no tile, it just shows", async () => {
  const rising = context({ riseFrom: (window) => (window.appId === "dev.dashi.notes" ? TILE : null) });
  await placeWindow(rising.context, opening, null, () => 0);
  expect(rising.placed[0]).toMatchObject({ window: 50, rise: TILE });
  const plain = context({ riseFrom: () => null });
  await placeWindow(plain.context, opening, null, () => 0);
  expect(plain.placed[0]).not.toHaveProperty("rise");
});

test("a window that opens on another Desktop doesn't rise: nobody sees it", async () => {
  const away = context({ riseFrom: () => TILE, elsewhere: async () => 2 });
  await placeWindow(away.context, opening, null, () => 0);
  expect(away.placed[0]).toMatchObject({ window: 50, space: 2 });
  expect(away.placed[0]).not.toHaveProperty("rise");
});

test("the Dock answers with the app's tile where it was last seen, and nothing before it was seen", async () => {
  const tiles = { get: (key: string) => (key === "dev.dashi.notes" ? { x: 700, y: 30, width: 48, height: 48 } : undefined), subscribe: () => () => {} };
  const targets = new AnimationTargets({
    compositor: { windows: async () => [], animationTarget: async () => ({}), on: () => () => {} } as never,
    catalog: [],
    tiles: tiles as never,
    placement: async () => ({ screen: SCREEN.frame, style: "dock" }),
    later: (fn) => {
      fn();
      return () => {};
    },
  });
  expect(targets.tileFor({ id: 50, appId: "dev.dashi.notes" })).toBeNull();
  await targets.pass();
  const tile = targets.tileFor({ id: 50, appId: "dev.dashi.notes" });
  expect(tile).toMatchObject({ x: 700, width: 48, height: 48 });
  expect(targets.tileFor({ id: 51, appId: "org.example.nothing" })).toBeNull();
});
