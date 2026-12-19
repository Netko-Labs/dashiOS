import { describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { paintColour } from "@dashi/ui";
import { checkDashicon } from "../src/shared/icons/checks.ts";
import { iconFile } from "../src/shared/icons/files.ts";
import { parseDashicon } from "../src/shared/icons/format.ts";
import { numeralPath } from "../src/shared/icons/lib/numerals.ts";
import { iconSvg, showsDate } from "../src/shared/icons/pictures.ts";
import { dashicon } from "../src/shared/icons/set.ts";
import { symbolicOf } from "../src/shared/icons/symbolic.ts";
import { themeSvg } from "../src/shared/icons/theme.ts";
import type { Dashicon, V2Icon } from "../src/shared/icons/types.ts";

/** Every Dashi icon is drawn in icons v2: the thirteen apps (D1470), then the system and helper icons (D1480). */
const V2 = [
  ...["files", "terminal", "editor", "notes", "calendar", "calculator", "preview", "store", "activity-monitor"],
  ...["settings", "setup", "screenshot", "components", "browser", "trash", "trash-full", "agents", "voice", "timer"],
  ...["keep-awake", "help", "installer", "generic", "claude-code", "codex", "opencode", "github", "emoji"],
  // Toasti, Dashi's browser, in its maker's mark (IC-9, D1751).
  "toasti",
];

const must = (key: string): Dashicon => {
  const icon = dashicon(key);
  if (!icon) throw new Error(`no ${key}`);
  return icon;
};

/** A small valid v2 file to break one way at a time. */
const valid = () => ({
  format: "dashicon/1",
  id: "dev.dashi.test",
  name: "Test",
  idea: "A disc.",
  system: "v2",
  colour: "mauve",
  tile: "milk",
  shapes: [{ circle: [512, 512, 200], fill: "mauve" }] as unknown[],
  sizes: { "32": { shapes: [{ circle: [16, 16, 7], fill: "mauve" }] as unknown[] }, "16": { shapes: [{ circle: [8, 8, 4], fill: "mauve" }] as unknown[] } },
  symbolic: "symbolic.svg",
});
const reason = (doc: unknown): string => {
  const parsed = parseDashicon(JSON.stringify(doc));
  return parsed.ok ? "accepted" : parsed.error;
};
/** A valid document as an icon, for the checks. */
const asIcon = (doc: unknown): V2Icon => {
  const parsed = parseDashicon(JSON.stringify(doc));
  if (!parsed.ok || parsed.value.system !== "v2") throw new Error(parsed.ok ? "not v2" : parsed.error);
  return { ...parsed.value, key: "test", symbolicSvg: '<svg><path fill="currentColor"/></svg>' };
};
const levels = (icon: V2Icon): string[] =>
  checkDashicon(icon)
    .filter((each) => each.level !== "pass")
    .map((each) => `${each.id} ${each.level}`);

describe("icons v2: the files (IC2-8)", () => {
  test("all twenty-six are v2; none waits in Nyūhaku", () => {
    for (const key of V2) expect(must(key).system).toBe("v2");
  });

  test("each app owns its colour (the canvas's table)", () => {
    const colours = Object.fromEntries(V2.map((key) => [key, (must(key) as V2Icon).colour]));
    expect(colours).toEqual({
      files: "blue",
      terminal: "rosewater",
      editor: "teal",
      notes: "lavender",
      calendar: "red",
      calculator: "peach",
      preview: "sky",
      store: "green",
      "activity-monitor": "flamingo",
      settings: "mauve",
      setup: "rosewater",
      screenshot: "sapphire",
      components: "pink",
      browser: "blue",
      trash: "overlay",
      "trash-full": "overlay",
      agents: "mauve",
      voice: "yellow",
      timer: "red",
      "keep-awake": "rosewater",
      help: "sky",
      installer: "rosewater",
      generic: "overlay",
      "claude-code": "peach",
      codex: "lavender",
      opencode: "overlay",
      github: "overlay",
      emoji: "yellow",
      toasti: "peach",
    });
    const spark = (key: string): string | undefined => (must(key) as V2Icon).spark;
    expect([spark("preview"), spark("editor"), spark("trash-full"), (must("setup") as V2Icon).brand]).toEqual(["yellow", "flamingo", "yellow", true]);
    // Toasti's collar and its tag, Toasti blue.
    expect(spark("toasti")).toBe("blue");
    for (const key of ["agents", "voice", "claude-code", "codex", "opencode"]) expect(must(key).category).toBe("agent");
  });

  test("the reader takes a valid file and refuses what the engine can't draw, naming where", () => {
    expect(reason(valid())).toBe("accepted");
    expect(parseDashicon(JSON.stringify(valid()).replace('"mauve"', '"#8B00E7"')).ok).toBe(false);
    expect(reason({ ...valid(), shapes: [{ circle: [1, 2, 3], fill: "mauve.dusk" }] })).toContain(`names "mauve.dusk"`);
    expect(reason({ ...valid(), shapes: [{ circle: [1, 2, 3], fill: "grape.day" }] })).toContain("no Ristretto colour");
    expect(reason({ ...valid(), spark: "mauve" })).toContain("is the icon's own colour");
    expect(reason({ ...valid(), shapes: [{ circle: [1, 2, 3] }] })).toContain("neither a fill nor a stroke");
    expect(reason({ ...valid(), shapes: [{ circle: [1, 2, 3], stroke: "mauve" }] })).toContain("wants its weight");
    expect(
      reason({
        ...valid(),
        shapes: [
          {
            line: [
              [0, 0],
              [1, 1],
            ],
            fill: "mauve",
          },
        ],
      }),
    ).toContain("stroked, never filled");
    expect(reason({ ...valid(), shapes: [{ circle: [1, 2, 3], fill: ["mauve.night", "mauve.day", "mauve.mid"] }] })).toContain("a gradient of two");
    expect(reason({ ...valid(), tile: "smoke" })).not.toBe("accepted");
  });

  test("the palette resolves a colour by its step, halfway between two, by mode, a neutral, at an alpha", () => {
    expect(paintColour("blue.day", "dark")?.hex).toBe("#014BEE");
    expect(paintColour("blue", "light")?.hex).toBe("#014BEE");
    expect(paintColour("blue", "dark")?.hex).toBe("#5E8AFF");
    expect(paintColour("red.night/day", "light")?.hex).toBe("#D42B47");
    expect(paintColour("espresso", "light")).toEqual({ colour: null, hex: "#2B2422", alpha: 1 });
    expect(paintColour("black@0.12", "light")?.alpha).toBe(0.12);
    expect(paintColour("blue.dusk", "light")).toBeNull();
  });
});

describe("icons v2: the checks (V2-C1 to V2-C6)", () => {
  test("a borrowed colour fails; the brand mark may carry its own", () => {
    const borrowed = { ...valid(), shapes: [{ circle: [512, 512, 200], fill: "teal" }] };
    expect(levels(asIcon(borrowed))).toEqual(["V2-C1 fail"]);
    expect(levels(asIcon({ ...borrowed, brand: true }))).toEqual([]);
  });

  test("the spark in three shapes fails", () => {
    const spark = { circle: [300, 300, 40], fill: "yellow" };
    expect(levels(asIcon({ ...valid(), spark: "yellow", shapes: [spark, spark, spark] }))).toEqual(["V2-C2 fail"]);
    expect(levels(asIcon({ ...valid(), spark: "yellow", shapes: [spark, spark] }))).toEqual([]);
  });

  test("one gradient per surface; bold at 32; a shape off the safe area warns", () => {
    const twice = { circle: [512, 512, 200], fill: ["mauve.night", "mauve.day"], stroke: ["mauve.day", "mauve.mid"], weight: 40 };
    expect(levels(asIcon({ ...valid(), shapes: [twice] }))).toEqual(["V2-C3 fail"]);
    const thin = {
      line: [
        [8, 16],
        [24, 16],
      ],
      stroke: "mauve",
      weight: 0.5,
    };
    expect(levels(asIcon({ ...valid(), sizes: { ...valid().sizes, "32": { shapes: [thin] } } }))).toEqual(["V2-C4 fail"]);
    const fine = {
      line: [
        [200, 512],
        [800, 512],
      ],
      stroke: "mauve",
      weight: 8,
    };
    expect(levels(asIcon({ ...valid(), shapes: [fine] }))).toEqual([]);
    expect(levels(asIcon({ ...valid(), shapes: [{ circle: [200, 200, 100], fill: "mauve" }] }))).toEqual(["V2-C5 warn"]);
    // A surface that bleeds to the tile's edge may leave the safe area.
    expect(levels(asIcon({ ...valid(), shapes: [{ rect: [0, 0, 1024, 300], fill: "mauve" }] }))).toEqual([]);
  });
});

describe("icons v2: the pictures (IC2-1, IC2-5, IC2-7)", () => {
  test("the object fills the squircle: milk by day, espresso by night, no shadow, glow or light", () => {
    const settings = must("settings");
    const day = iconSvg(settings, { mode: "light", host: "dock", size: 48 });
    const night = iconSvg(settings, { mode: "dark", host: "solid", size: 48 });
    expect(day).toContain('stop-color="#FBF8F6"');
    expect(day).toContain('fill="#8B00E7"');
    expect(night).toContain('stop-color="#2B2422"');
    expect(night).toContain('fill="#BC7DEF"');
    for (const svg of [day, night]) expect(svg).not.toMatch(/filter|feGaussianBlur|feDropShadow|glow/);
  });

  test("the 32 and 16 drawings are the file's own; the taskbar's is the whole tile", () => {
    const files = must("files");
    expect(iconSvg(files, { mode: "light", host: "solid", size: 16 })).toContain('viewBox="0 0 32 32"');
    expect(iconSvg(files, { mode: "light", host: "solid", size: 10 })).toContain('viewBox="0 0 16 16"');
    expect(iconSvg(files, { mode: "dark", host: "bare", size: 24 })).toContain("scale(0.686)");
    expect(themeSvg(files, 16)).toContain('viewBox="0 0 16 16"');
    expect(themeSvg(files, 256)).toContain('viewBox="0 0 1024 1024"');
  });

  test("Calendar shows today's date, drawn: a new day is a new picture and a new file", () => {
    const calendar = must("calendar");
    expect(showsDate(calendar)).toBe(true);
    expect(showsDate(must("files"))).toBe(false);
    const look = { mode: "light", host: "dock", size: 62 } as const;
    expect(iconSvg(calendar, { ...look, day: 17 })).not.toBe(iconSvg(calendar, { ...look, day: 18 }));
    expect(iconSvg(calendar, { ...look, day: 17 })).not.toContain("<text");
    const cache = mkdtempSync(join(tmpdir(), "dashi-icons-v2-"));
    try {
      expect(iconFile("calendar", { ...look, day: 9 }, cache)).toContain("-d9-");
      expect(iconFile("calendar", { ...look, day: 10 }, cache)).toContain("-d10-");
      expect(iconFile("files", look, cache)).not.toMatch(/-d\d+-/);
    } finally {
      rmSync(cache, { recursive: true, force: true });
    }
  });

  test("the numerals are centred, as tall as asked, and two digits stay inside the safe area", () => {
    const ys = (d: string): number[] => [...d.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map((m) => Number(m[2]));
    const xs = (d: string): number[] => [...d.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map((m) => Number(m[1]));
    const d = numeralPath("28", 512, 850, 320, 84);
    expect(Math.max(...ys(d))).toBeCloseTo(850 - 42, 0);
    expect(Math.min(...ys(d))).toBeCloseTo(530 + 42, 0);
    expect(Math.min(...xs(d))).toBeGreaterThan(128);
    expect(Math.max(...xs(d))).toBeLessThan(896);
    expect(numeralPath("", 512, 850, 320, 84)).toBe("");
  });

  test("a v2 icon's symbolic wears its own colour", () => {
    expect(symbolicOf("dev.dashi.files")?.colour).toBe("blue");
    expect(symbolicOf("dev.dashi.browser")?.colour).toBe("blue");
    expect(symbolicOf("dev.dashi.claude-code")?.colour).toBe("peach");
  });
});
