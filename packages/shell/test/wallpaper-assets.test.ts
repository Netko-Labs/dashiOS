import { expect, test } from "bun:test";
import { readdirSync } from "node:fs";
import { basename } from "node:path";
import { BUNDLED, bundledPath, DEFAULT_WALLPAPER, LOOKS, loopPath, stillPath, tilePath, WALLPAPER_DIR } from "../src/wallpaper/catalog.ts";
import { dailyPatch } from "../src/wallpaper/daily.ts";
import { patchFor } from "../src/wallpaper/tiles.ts";

test("the shell ships exactly the catalog's lossless prints, stills and tiles", async () => {
  const files = new Map<string, [number, number]>();
  for (const { id } of BUNDLED) {
    for (const look of LOOKS) {
      files.set(bundledPath(id, look), [3840, 2160]);
      files.set(stillPath(id, look), [400, 250]);
    }
    files.set(tilePath(id), [300, 188]);
  }
  expect(files.size).toBe(35);
  expect(
    readdirSync(WALLPAPER_DIR)
      .filter((file) => file.endsWith(".webp"))
      .sort(),
  ).toEqual([...files.keys()].map((path) => basename(path)).sort());
  for (const [path, size] of files) {
    // VP8L packs width and height minus one into the low two 14-bit fields after its signature.
    const bytes = Buffer.from(await Bun.file(path).arrayBuffer());
    expect(bytes.toString("ascii", 8, 16)).toBe("WEBPVP8L");
    expect(bytes.readUInt32LE(4) + 8).toBe(bytes.length);
    expect(bytes[20]).toBe(0x2f);
    const bits = bytes.readUInt32LE(21);
    expect([(bits & 0x3fff) + 1, ((bits >>> 14) & 0x3fff) + 1]).toEqual(size);
  }
});

test("a week of daily changes visits every print once and returns to the default", () => {
  expect(BUNDLED[0]?.id).toBe(DEFAULT_WALLPAPER);
  for (const [i, { id }] of BUNDLED.entries()) {
    const choice = { ...patchFor(id), mode: "fill" as const, daily: true, changedOn: "2026-12-01" };
    const next = BUNDLED[(i + 1) % BUNDLED.length];
    expect(dailyPatch(choice, "2026-12-02")).toEqual({ ...patchFor(next?.id ?? ""), changedOn: "2026-12-02" });
  }
});

test("each Yuzu composition has one WebM loop per look", async () => {
  const files = BUNDLED.flatMap(({ id }) => LOOKS.map((look) => loopPath(id, look)));
  expect(
    readdirSync(WALLPAPER_DIR)
      .filter((file) => file.endsWith(".webm"))
      .sort(),
  ).toEqual(files.map((path) => basename(path)).sort());
  for (const path of files) {
    const header = Buffer.from(await Bun.file(path).slice(0, 512).arrayBuffer());
    expect(header.readUInt32BE(0)).toBe(0x1a45dfa3);
    expect(header.includes("webm")).toBe(true);
    expect(header.includes("V_VP9")).toBe(true);
  }
});
