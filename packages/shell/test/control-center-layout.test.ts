/**
 * Control Center's grid as data (control-center/layout.ts): the default
 * layout packs as the approved design draws it, a removed tile leaves no
 * gap, a missing control comes back where it was, sizes cycle, drags and
 * ⌥-arrows move tiles, the arrows find the tile that way, and the saved
 * layout is read as untrusted.
 */

import { expect, test } from "bun:test";
import { DEFAULT_LAYOUT } from "../src/control-center/catalog.ts";
import {
  addItem,
  frameOf,
  GRID,
  gridHeight,
  type Layout,
  moveItem,
  moveToward,
  neighbor,
  nextSize,
  pack,
  parseLayout,
  removeItem,
  serializeLayout,
  shown,
  tileAt,
} from "../src/control-center/layout.ts";

/**
 * 0.9's default grid, the sliders standing side by side: the geometry tests below (gaps, sizes, drags, the
 * arrows) keep it, since it has tiles of every height.
 */
const STANDING: Layout = [
  { id: "wifi", size: "wide" },
  { id: "ethernet", size: "wide" },
  { id: "brightness", size: "tall" },
  { id: "volume", size: "tall" },
  { id: "bluetooth", size: "wide" },
  { id: "focus", size: "round" },
  { id: "dark", size: "round" },
  { id: "power", size: "wide" },
  { id: "keyboard", size: "wide" },
  { id: "battery", size: "flat" },
  { id: "nowplaying", size: "flat" },
];

// No player plays in these: the Now Playing tile keeps its place unshown (CC-7).
const at = (layout: Layout, isThere: (id: string) => boolean = (id) => id !== "ethernet" && id !== "nowplaying") =>
  pack(shown(layout, isThere)).map(({ id, col, row, cols, rows }) => `${id} ${col},${row} ${cols}x${rows}`);

test("the default layout on a laptop packs as the Mochi grid draws it: every row whole, Keep Awake beside Power", () => {
  expect(at(DEFAULT_LAYOUT)).toEqual([
    "wifi 0,0 2x1",
    "focus 2,0 1x1",
    "dark 3,0 1x1",
    "power 0,1 2x1",
    "keepawake 2,1 2x1",
    "bluetooth 0,2 2x1",
    "keyboard 2,2 2x1",
    "brightness 0,3 4x1",
    "volume 0,4 4x1",
    "battery 0,5 4x1",
  ]);
  // Four regular rows and two labelled sliders, with five gaps and the outer padding.
  const placed = pack(shown(DEFAULT_LAYOUT, (id) => id !== "ethernet" && id !== "nowplaying"));
  expect(gridHeight(placed) + 2 * GRID.padding).toBe(468);
  const volume = placed[8];
  if (!volume) throw Error("Missing Sound tile");
  expect(frameOf(volume, placed)).toEqual({ left: 0, top: 296, width: 320, height: 78 });
  expect(tileAt(placed, 10, 372)).toBe("volume");
  expect(tileAt(placed, 10, 377)).toBeNull();
  expect(tileAt(placed, 10, 382)).toBe("battery");
  expect(frameOf({ col: 2, row: 0, cols: 1, rows: 3 })).toEqual({ left: 164, top: 0, width: 74, height: 202 });
});

test("no row ends in a hole (M5): a tile left alone on its row, or last before one that didn't fit, widens over the cells", () => {
  // The VM: Ethernet, no Bluetooth, so the keyboard's light is alone on its row and spans it.
  const vm = (id: string) => !["wifi", "bluetooth", "nowplaying"].includes(id);
  expect(at(DEFAULT_LAYOUT, vm)).toEqual([
    "ethernet 0,0 2x1",
    "focus 2,0 1x1",
    "dark 3,0 1x1",
    "power 0,1 2x1",
    "keepawake 2,1 2x1",
    "keyboard 0,2 4x1",
    "brightness 0,3 4x1",
    "volume 0,4 4x1",
    "battery 0,5 4x1",
  ]);
  // A round tile followed by a wide one that doesn't fit beside it: the round one takes the rest of its row.
  const roundThenWide: Layout = [
    { id: "power", size: "wide" },
    { id: "focus", size: "round" },
    { id: "keyboard", size: "wide" },
  ];
  expect(at(roundThenWide, () => true)).toEqual(["power 0,0 2x1", "focus 2,0 2x1", "keyboard 0,1 4x1"]);
  // A tall slider keeps its width; the cells under a lone round tile beside it go to the round one.
  const tallBeside: Layout = [
    { id: "volume", size: "tall" },
    { id: "focus", size: "round" },
  ];
  expect(at(tallBeside, () => true)).toEqual(["volume 0,0 1x3", "focus 1,0 3x1"]);
});

test("a machine without Wi-Fi shows Ethernet in its place; one without a battery or a keyboard light just closes up", () => {
  const desktop = (id: string) => !["wifi", "power", "keyboard", "battery", "nowplaying"].includes(id);
  expect(at(DEFAULT_LAYOUT, desktop)).toEqual([
    "ethernet 0,0 2x1",
    "focus 2,0 1x1",
    "dark 3,0 1x1",
    "keepawake 0,1 2x1",
    "bluetooth 2,1 2x1",
    "brightness 0,2 4x1",
    "volume 0,3 4x1",
  ]);
});

test("a removed tile leaves no gap: the next ones move up into it", () => {
  const layout = removeItem(STANDING, "bluetooth");
  expect(at(layout).slice(3, 6)).toEqual(["focus 0,1 1x1", "dark 1,1 1x1", "power 0,2 2x1"]);
});

test("a control that goes missing keeps its place in the order and comes back there", () => {
  const without = at(STANDING, (id) => id !== "ethernet" && id !== "bluetooth");
  expect(without).not.toContain("bluetooth 0,1 2x1");
  expect(at(STANDING)).toContain("bluetooth 0,1 2x1");
});

test("adding goes to the end in the control's first size; adding twice does nothing", () => {
  const layout = addItem(STANDING, "lock", "round");
  expect(layout.at(-1)).toEqual({ id: "lock", size: "round" });
  expect(addItem(layout, "lock", "wide")).toBe(layout);
  // The battery fills row 4; a round tile goes on the next row, alone there, so it spans it (M5).
  expect(at(layout).at(-1)).toBe("lock 0,5 4x1");
});

test("a click switches round and wide, tall and flat; a control with one size keeps it", () => {
  const wide = nextSize(STANDING, "focus", ["round", "wide"]);
  expect(wide.find((item) => item.id === "focus")?.size).toBe("wide");
  expect(nextSize(wide, "focus", ["round", "wide"]).find((item) => item.id === "focus")?.size).toBe("round");
  expect(nextSize(STANDING, "volume", ["tall", "flat"]).find((item) => item.id === "volume")?.size).toBe("flat");
  expect(nextSize(STANDING, "battery", ["flat"])).toEqual(STANDING);
  // A flat volume lies across the grid, under what fits beside the standing brightness.
  expect(at(nextSize(STANDING, "volume", ["tall", "flat"]))).toContain("volume 0,3 4x1");
});

test("dragging over a tile takes its place, either way; hidden tiles stay where they were", () => {
  const ids = (layout: Layout) => layout.map((item) => item.id);
  expect(ids(moveItem(STANDING, "focus", "dark")).slice(5, 7)).toEqual(["dark", "focus"]);
  expect(ids(moveItem(STANDING, "dark", "wifi")).slice(0, 3)).toEqual(["dark", "wifi", "ethernet"]);
  expect(moveItem(STANDING, "dark", "nothing")).toBe(STANDING);
});

test("the arrows go to the nearest tile that way, overlapping first; ⌥ and an arrow trade places", () => {
  const placed = pack(shown(STANDING, (id) => id !== "ethernet" && id !== "nowplaying"));
  expect(neighbor(placed, "wifi", "right")).toBe("brightness");
  expect(neighbor(placed, "brightness", "right")).toBe("volume");
  expect(neighbor(placed, "wifi", "down")).toBe("bluetooth");
  expect(neighbor(placed, "dark", "right")).toBe("brightness");
  expect(neighbor(placed, "keyboard", "down")).toBe("battery");
  expect(neighbor(placed, "battery", "down")).toBeNull();
  expect(neighbor(placed, "wifi", "left")).toBeNull();
  expect(neighbor(placed, "missing", "down")).toBe("wifi");
  const traded = moveToward(STANDING, placed, "focus", "right");
  expect(at(traded).slice(4, 6)).toEqual(["dark 0,2 1x1", "focus 1,2 1x1"]);
});

test("a point in the grid names the tile under it, or none between tiles", () => {
  const placed = pack(shown(STANDING, (id) => id !== "ethernet" && id !== "nowplaying"));
  expect(tileAt(placed, 10, 10)).toBe("wifi");
  expect(tileAt(placed, 170, 150)).toBe("brightness");
  expect(tileAt(placed, 158, 10)).toBeNull();
});

test("the saved layout round-trips; bad entries, repeats and unknown sizes are left out", () => {
  expect(parseLayout(JSON.parse(serializeLayout(DEFAULT_LAYOUT)))).toEqual(DEFAULT_LAYOUT);
  expect(
    parseLayout({
      items: [
        { id: "wifi", size: "wide" },
        { id: "wifi", size: "round" },
        { id: "x", size: "huge" },
        { id: "../etc", size: "round" },
        null,
        { id: "dark", size: "round" },
      ],
    }),
  ).toEqual([
    { id: "wifi", size: "wide" },
    { id: "dark", size: "round" },
  ]);
  expect(parseLayout("nope")).toBeNull();
  expect(parseLayout({ items: [{ id: "applet:dev.netko.asus-control/lid", size: "wide" }] })).toEqual([
    { id: "applet:dev.netko.asus-control/lid", size: "wide" },
  ]);
});
