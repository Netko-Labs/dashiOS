/**
 * Yuzu's lossless Light WebPs are the masters. Rebuild the other four files per print with
 *   bun packages/shell/wallpapers/generate.ts
 * or pass the directory of approved numbered PNGs to import a new set. Uses ImageMagick 7.
 * Keep the complete picture at its native resolution. Only Settings' previews crop to 16:10.
 */
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { BUNDLED, bundledPath, stillPath, tilePath } from "../src/wallpaper/catalog.ts";
import { STILL, splitTile, TILE, writeWebp } from "./src/encode.ts";
import { shrink } from "./src/image.ts";

const width = 1672;
const height = 941;
const bytes = width * height * 3;
const inset = (1 - (height * STILL.width) / (width * STILL.height)) / 2;
const frame = { x0: inset, y0: 0, x1: 1 - inset, y1: 1 };

function pixels(path: string): Uint8Array {
  const size = Bun.spawnSync(["magick", "identify", "-ping", "-format", "%wx%h", path]);
  if (!size.success || size.stdout.toString() !== `${width}x${height}`) throw new Error(`Expected a ${width} × ${height} print at ${path}`);
  const result = Bun.spawnSync(["magick", path, "-depth", "8", "rgb:-"]);
  if (!result.success || result.stdout.length !== bytes) throw new Error(`Could not decode ${path}: ${result.stderr}`);
  return result.stdout;
}

function original(id: string, source?: string): Uint8Array {
  const path = bundledPath(id, "light");
  if (!source) return pixels(path);
  const matches = readdirSync(source).filter((name) => name.endsWith(`-${id}.png`));
  const [file] = matches;
  if (!file || matches.length !== 1) throw new Error(`Expected one numbered PNG for ${id}`);
  const light = pixels(join(source, file));
  writeWebp(light, width, height, path);
  return light;
}

/** Preserve the ink's hue, with a gentler exposure change on the three already nocturnal prints. */
function night(light: Uint8Array, id: string): Uint8Array {
  const exposure = ["tidepool", "starfisher", "firefly-station"].includes(id) ? 0.83 : 0.62;
  return light.map((channel) => Math.round(channel * exposure));
}

for (const { id } of BUNDLED) {
  const light = original(id, process.argv[2]);
  const dark = night(light, id);
  writeWebp(dark, width, height, bundledPath(id, "dark"));
  for (const look of ["light", "dark"] as const) {
    const rgb = look === "light" ? light : dark;
    const still = shrink(rgb, width, height, STILL.width, STILL.height, frame);
    writeWebp(still, STILL.width, STILL.height, stillPath(id, look));
  }
  const tile = splitTile(light, dark, width, height, {
    split: 0.5,
    light: { ...frame, x1: 0.5 },
    dark: { ...frame, x0: 0.5 },
  });
  writeWebp(tile, TILE.width, TILE.height, tilePath(id));
}
