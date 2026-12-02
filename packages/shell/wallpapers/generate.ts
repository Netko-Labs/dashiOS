/**
 * Draws Dashi's wallpapers, Mochi and Riso (design.html, Wallpapers; decisions.md D847, D960), each in its Light and
 * its Dark look, from their scenes in `src/scenes/`: deterministic, so the same code always draws the same pictures.
 *
 *   bun packages/shell/wallpapers/generate.ts [mochi] [riso] [--size=3840x2400] [--spp=4] [--workers=N] [--out=DIR]
 *
 * For each look it writes `<id>-<look>.webp` (3840 × 2400, the laptop's 16:10, lossless: the dither and true black
 * are kept exactly), `<id>-<look>.still.webp` (Settings' hero, the Displays pane), and for each wallpaper
 * `<id>.tile.webp` (Settings' tile, its Light look left and its Dark look right), and `wallpapers.json`: what ships
 * beside the pictures, the lock's clock colour for each look (clock.ts). Needs ImageMagick 7 (`magick`) with WebP. A
 * look takes under a minute on eight workers, the four about four minutes; `--workers` sets how many (default: up to
 * eight, leaving four cores free).
 */

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { isRecord } from "@dashi/shape";
import type { RistrettoName } from "@dashi/ui";
import { type ClockColours, gatherClockColours } from "../src/wallpaper/clock.ts";
import { ink, shade } from "./src/colour.ts";
import { STILL, splitTile, type TileCut, writeWebp } from "./src/encode.ts";
import { quantize, shrink } from "./src/image.ts";
import { defaultWorkers, Pool } from "./src/run.ts";
import type { Inks, Look } from "./src/scene.ts";
import { finish as finishMochi, MOCHI_INKS } from "./src/scenes/mochi.ts";
import { finish as finishRiso } from "./src/scenes/riso.ts";
import { RISO_INKS } from "./src/scenes/riso-layers.ts";

interface Wallpaper {
  id: string;
  scene: string;
  inks: readonly RistrettoName[];
  finish(img: Float32Array, width: number, height: number, dark: boolean): void;
  /** Its tile: Mochi's is cut to its sweets (its left is the calm table), so both halves show them; Riso shows its whole print. */
  cut: TileCut;
}

const WALLPAPERS: readonly Wallpaper[] = [
  {
    id: "mochi",
    scene: join(import.meta.dir, "src", "scenes", "mochi.ts"),
    inks: MOCHI_INKS,
    finish: finishMochi,
    cut: { split: 0.375, light: { x0: 0.6, y0: 0.096, x1: 0.9, y1: 0.896 }, dark: { x0: 0.5, y0: 0.096, x1: 1, y1: 0.896 } },
  },
  {
    id: "riso",
    scene: join(import.meta.dir, "src", "scenes", "riso.ts"),
    inks: RISO_INKS,
    finish: finishRiso,
    cut: { split: 0.5, light: { x0: 0, y0: 0, x1: 0.5, y1: 1 }, dark: { x0: 0.5, y0: 0, x1: 1, y1: 1 } },
  },
];

const LOOKS: readonly Look[] = ["light", "dark"];

interface Options {
  wanted: string[];
  width: number;
  height: number;
  spp: number;
  workers: number;
  out: string;
}

function options(argv: readonly string[]): Options {
  const flag = (name: string): string | undefined => argv.find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3);
  const [width, height] = (flag("size") ?? "3840x2400").split("x").map(Number);
  if (!width || !height) throw new Error("--size is WIDTHxHEIGHT");
  const wanted = argv.filter((arg) => !arg.startsWith("--"));
  const unknown = wanted.filter((id) => !WALLPAPERS.some((wallpaper) => wallpaper.id === id));
  if (unknown.length > 0) throw new Error(`no wallpaper called ${unknown.join(", ")}`);
  return { wanted, width, height, spp: Number(flag("spp") ?? 4), workers: Number(flag("workers") ?? defaultWorkers()), out: flag("out") ?? import.meta.dir };
}

/** Each of the scene's colours, in linear light: its Dark tone, and Mochi's pastel of it (the filling by day). */
const inksOf = (names: readonly RistrettoName[]): Record<string, Inks> =>
  Object.fromEntries(names.map((name) => [name, { dark: ink(name), pastel: shade(name, 0.69, 1.16) }]));

const kib = (path: string): string => `${(Bun.file(path).size / 1024).toFixed(0)} KiB`;

/** One wallpaper: both looks, their stills and the clock's colours, and the tile; returns the clock's colours by look. */
async function draw(pool: Pool, wallpaper: Wallpaper, o: Options): Promise<Record<Look, ClockColours>> {
  const inks = inksOf(wallpaper.inks);
  const pictures: Partial<Record<Look, Uint8Array>> = {};
  const clock: Partial<Record<Look, ClockColours>> = {};
  for (const look of LOOKS) {
    const started = performance.now();
    const img = await pool.pass(wallpaper.scene, o.width, o.height, { look, inks }, o.spp);
    wallpaper.finish(img, o.width, o.height, look === "dark");
    const rgb = quantize(img, o.width, o.height);
    const path = join(o.out, `${wallpaper.id}-${look}.webp`);
    writeWebp(rgb, o.width, o.height, path);
    const still = join(o.out, `${wallpaper.id}-${look}.still.webp`);
    writeWebp(shrink(rgb, o.width, o.height, STILL.width, STILL.height), STILL.width, STILL.height, still);
    pictures[look] = rgb;
    clock[look] = gatherClockColours(rgb, o.width, o.height, look === "dark");
    console.log(`${path} ${o.width}x${o.height} ${kib(path)}, still ${kib(still)} (${((performance.now() - started) / 1000).toFixed(0)} s)`);
  }
  const { light, dark } = pictures;
  if (!light || !dark || !clock.light || !clock.dark) throw new Error(`${wallpaper.id}: a look is missing`);
  const tile = join(o.out, `${wallpaper.id}.tile.webp`);
  writeWebp(splitTile(light, dark, o.width, o.height, wallpaper.cut), 300, 188, tile);
  console.log(`${tile} ${kib(tile)}`);
  return { light: clock.light, dark: clock.dark };
}

/** `wallpapers.json` as it was (the wallpapers not redone keep their entries), or nothing. */
function previous(path: string): Record<string, unknown> {
  if (!existsSync(path)) return {};
  const value: unknown = JSON.parse(readFileSync(path, "utf8"));
  return isRecord(value) ? value : {};
}

if (import.meta.main) {
  const o = options(process.argv.slice(2));
  const pool = new Pool(o.workers);
  const manifest = join(o.out, "wallpapers.json");
  const entries = previous(manifest);
  try {
    for (const wallpaper of WALLPAPERS) {
      if (o.wanted.length > 0 && !o.wanted.includes(wallpaper.id)) continue;
      const clock = await draw(pool, wallpaper, o);
      entries[wallpaper.id] = { light: { clock: clock.light }, dark: { clock: clock.dark } };
    }
  } finally {
    pool.stop();
  }
  writeFileSync(manifest, `${JSON.stringify(entries, null, 2)}\n`);
  console.log(`${manifest}`);
}
