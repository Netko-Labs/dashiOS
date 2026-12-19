import { describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { iconPath, resolveIcon } from "../src/shared/apps/index.ts";
import { checkDashicon } from "../src/shared/icons/checks.ts";
import { dashiconKey, dashiconPath, iconFile } from "../src/shared/icons/files.ts";
import { parseDashicon } from "../src/shared/icons/format.ts";
import { canvasRatio, drawingOf, frameOf, iconSvg } from "../src/shared/icons/pictures.ts";
import { dashicon, iconKeys, keyOfThemeName } from "../src/shared/icons/set.ts";
import type { Dashicon } from "../src/shared/icons/types.ts";

/** The twenty-five, and Keep Awake's bowl, the icon its guards' lines wear (design.html "The twenty-five, and Keep Awake's"; D919). */
const SET = [
  ...["activity-monitor", "agents", "browser", "calculator", "calendar", "claude-code", "codex", "components", "editor", "files", "generic"],
  ...["help", "installer", "notes", "opencode", "preview", "screenshot", "settings", "setup", "store", "terminal", "timer", "trash"],
  ...["trash-full", "voice", "keep-awake", "github", "emoji"],
  // Photos and Library, apps a TV has (docs/tv/design.md; D1720, D1722).
  "photos",
  "library",
  // Toasti, Dashi's browser, in its maker's mark (IC-9, D1751).
  "toasti",
];

const must = (key: string): Dashicon => {
  const icon = dashicon(key);
  if (!icon) throw new Error(`no ${key}`);
  return icon;
};

/** A small, valid icon.json to break one way at a time. */
const valid = () => ({
  format: "dashicon/1",
  id: "dev.dashi.test",
  name: "Test",
  idea: "A disc.",
  system: "nyuhaku",
  tile: "mauve",
  layers: [{ name: "Disc", glyph: [{ circle: [512, 512, 200] }] }],
  sizes: { "32": { layers: [{ name: "Disc", glyph: [{ circle: [16, 16, 7] }] }] }, "16": { layers: [{ name: "Disc", glyph: [{ circle: [8, 8, 4] }] }] } },
  symbolic: "symbolic.svg",
});
const reason = (doc: unknown): string => {
  const parsed = parseDashicon(JSON.stringify(doc));
  return parsed.ok ? "accepted" : parsed.error;
};

describe("the .dashicon files (IC-4)", () => {
  test("the folder holds the twenty-five and Keep Awake's, each read whole", () => {
    expect(iconKeys()).toEqual([...SET].sort());
    for (const key of SET) expect(must(key).key).toBe(key);
  });

  test("every file passes its checks (NY-C1 to NY-C6, or V2-C1 to V2-C6), with no warning", () => {
    const flagged = SET.flatMap((key) =>
      checkDashicon(must(key))
        .filter((each) => each.level !== "pass")
        .map((each) => `${key} ${each.id} ${each.level}`),
    );
    expect(flagged).toEqual([]);
  });

  test("a maker's app Dashi draws is found by its app's id, over the picture the app installs (D1751)", () => {
    expect([keyOfThemeName("dev.netko.toasti"), keyOfThemeName("dev.dashi.software"), keyOfThemeName("firefox")]).toEqual(["toasti", "store", null]);
    const root = mkdtempSync(join(tmpdir(), "dashicon-own-"));
    try {
      const own = join(root, "hicolor", "scalable", "apps");
      mkdirSync(own, { recursive: true });
      writeFileSync(join(own, "dev.netko.toasti.svg"), "<svg/>");
      expect(resolveIcon("dev.netko.toasti", [root])).toBe(iconPath("toasti"));
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  test("the files name Ristretto's colours: Trash (full) is overlay with a yellow spark, Keep Awake rosewater", () => {
    const v2 = (key: string) => {
      const icon = must(key);
      if (icon.system !== "v2") throw new Error(`${key} is Nyūhaku`);
      return icon;
    };
    expect([v2("trash-full").colour, v2("trash-full").spark, v2("browser").colour]).toEqual(["overlay", "yellow", "blue"]);
    // Keep Awake wears rosewater, as its tile's knob and its menu's disc do (M6, D1191; a cup since v2, D1480).
    expect(v2("keep-awake").colour).toBe("rosewater");
    expect(must("store").id).toBe("dev.dashi.software");
  });

  test("the reader takes a valid file and refuses what the engine can't draw, naming where", () => {
    expect(reason(valid())).toBe("accepted");
    expect(reason({ ...valid(), tile: "grape" })).toContain(`tile: "grape" is not one of Ristretto's names`);
    expect(reason({ ...valid(), spark: "lemon" })).toContain("an old palette's are refused");
    expect(reason({ ...valid(), spark: "own" })).toBe("accepted");
    expect(reason({ ...valid(), depth: 2 })).toContain("Ristretto has no depth steps");
    expect(reason({ ...valid(), spark: "mauve" })).toContain("is the tile's own colour");
    expect(parseDashicon(JSON.stringify(valid()).replace('"Disc"', '"#FF0000"')).ok).toBe(false);
    expect(reason({ ...valid(), layers: [{ name: "Two", glyph: [{ circle: [1, 2, 3], rect: [0, 0, 1, 1] }] }] })).toContain(
      "has rect and circle; a shape has exactly one",
    );
    expect(reason({ ...valid(), layers: [{ name: "None", glyph: [{ corner: 4 }] }] })).toContain("has no geometry");
    expect(reason({ ...valid(), layers: [{ name: "Back", back: [{ circle: [1, 2, 3] }], marks: [{ circle: [1, 2, 1] }] }] })).toContain(
      "a back layer has no marks",
    );
    expect(reason({ ...valid(), layers: [{ name: "Back", back: [{ circle: [1, 2, 3], fill: "spark" }] }] })).toContain("is not soft or paper");
    expect(reason({ ...valid(), layers: [{ name: "Both", glyph: [{ circle: [1, 2, 3] }], back: [{ circle: [1, 2, 3] }] }] })).toContain("either a back layer");
    expect(reason({ ...valid(), sizes: { "32": valid().sizes["32"] } })).toContain("sizes.16");
    expect(reason({ ...valid(), layers: [{ name: "Bad", glyph: [{ rect: [0, 0, 1] }] }] })).toContain("wants 4 numbers");
    expect(reason({ ...valid(), layers: [{ name: "Bad", glyph: [{ path: "M0 0 <script>" }] }] })).toContain("does not match");
    expect(parseDashicon("{ not json").ok).toBe(false);
  });
});

describe("the pictures (IC-1, IC-6)", () => {
  // Every Dashi icon is v2 since D1480: the Nyūhaku engine (other apps' glass, IC-8) is read on a file of its own.
  const parsed = parseDashicon(JSON.stringify(valid()));
  if (!parsed.ok) throw new Error(parsed.error);
  const files: Dashicon = { ...parsed.value, key: "test", symbolicSvg: '<svg><path fill="currentColor"/></svg>' };

  test("a tile is the squircle with its glyph and no light: one still picture, running or not (D1410)", () => {
    for (const mode of ["light", "dark"] as const) {
      for (const host of ["solid", "dock", "bare"] as const) {
        for (const size of [10, 16, 44, 62]) {
          const svg = iconSvg(files, { mode, host, size });
          expect(svg).toStartWith("<svg");
          expect(svg).not.toMatch(/glow|-on-|-on"|-off/);
        }
      }
    }
  });

  test("by day milk, by night smoke over black; the Dock's twin lets the Dock's glass through", () => {
    const day = iconSvg(files, { mode: "light", host: "solid", size: 48 });
    const night = iconSvg(files, { mode: "dark", host: "solid", size: 48 });
    const dock = iconSvg(files, { mode: "light", host: "dock", size: 48 });
    expect(day).toContain('fill="#FCFCFE" fill-opacity="0.6"');
    expect(night).toContain('fill="#212125" fill-opacity="0.86"');
    expect(dock).not.toContain('fill="#E8E9ED"');
    expect(day).toContain('fill="#E8E9ED"');
  });

  test("small sizes are their own drawings: the 32 below 20 points, the 16 below 12; the taskbar's is the glyph alone", () => {
    expect(drawingOf({ host: "solid", size: 44 }).drawing).toBe("tile");
    expect(drawingOf({ host: "solid", size: 16 }).drawing).toBe("small32");
    expect(drawingOf({ host: "solid", size: 10 }).drawing).toBe("small16");
    expect(drawingOf({ host: "bare", size: 24 }).drawing).toBe("bare");
    expect(iconSvg(files, { mode: "light", host: "solid", size: 16 })).toContain('viewBox="0 0 32 32"');
  });

  test("a picture's canvas is laid over the tile's box: the tile fills the box, the shadow round it", () => {
    expect(canvasRatio("tile")).toBeCloseTo(1280 / 896, 6);
    const frame = frameOf("tile", 44);
    expect(frame.side).toBeCloseTo(62.857, 3);
    expect(frame.offset).toBeCloseTo(-9.429, 3);
    expect(frameOf("bare", 24).side).toBeCloseTo((24 * 1088) / 1024 / 0.6, 6);
  });
});

describe("the files the host draws", () => {
  test("Dashi's icons are named by their .dashicon; any other path is not one", () => {
    expect(dashiconKey(dashiconPath("files"))).toBe("files");
    expect(dashiconKey("/usr/share/icons/hicolor/48x48/apps/firefox.png")).toBeNull();
    expect(dashiconKey(dashiconPath("../etc"))).toBeNull();
  });

  test("each look is written once to the cache, and asked again gives the same file", () => {
    const cache = mkdtempSync(join(tmpdir(), "dashi-icons-"));
    try {
      const look = { mode: "dark", host: "dock", size: 44 } as const;
      const first = iconFile("calendar", look, cache);
      expect(first).toStartWith(join(cache, "dashi", "icons", "calendar-dark-dock-tile-"));
      expect(iconFile("calendar", look, cache)).toBe(first);
      expect(readFileSync(first, "utf8")).toContain("<svg");
      expect(iconFile("no-such-icon", look, cache)).toContain("generic-dark-dock-tile-");
      expect(readdirSync(join(cache, "dashi", "icons")).filter((name) => name.endsWith(".tmp"))).toEqual([]);
    } finally {
      rmSync(cache, { recursive: true, force: true });
    }
  });
});
