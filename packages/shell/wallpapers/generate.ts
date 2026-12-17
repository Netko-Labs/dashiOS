/**
 * Rebuild every Yuzu file from frame zero with `bun packages/shell/wallpapers/generate.ts`.
 * The Rust drawing is also what the desktop plays. Both palettes are composed independently.
 * Use the full picture on the desktop. Only Settings' previews crop to 16:10.
 */
import { BUNDLED, bundledPath, type Look, stillPath, tilePath } from "../src/wallpaper/catalog.ts";
import { STILL, splitTile, TILE, writeWebp } from "./src/encode.ts";
import { shrink } from "./src/image.ts";

const width = 1920;
const height = 1080;
const inset = (1 - (height * STILL.width) / (width * STILL.height)) / 2;
const frame = { x0: inset, y0: 0, x1: 1 - inset, y1: 1 };

function print(id: string, look: Look): Uint8Array {
  const result = Bun.spawnSync(["cargo", "run", "--quiet", "--locked", "--release", "-p", "dashi-yuzu", "--example", "press", "--", id, look]);
  if (!result.success || result.stdout.length !== width * height * 4) throw new Error(`Could not render ${id} in ${look}: ${result.stderr}`);
  const rgb = Bun.spawnSync(["magick", "-size", `${width}x${height}`, "-depth", "8", "rgba:-", "rgb:-"], { stdin: result.stdout });
  if (!rgb.success || rgb.stdout.length !== width * height * 3) throw new Error(`Could not read ${id} in ${look}: ${rgb.stderr}`);
  writeWebp(rgb.stdout, width, height, bundledPath(id, look));
  const still = shrink(rgb.stdout, width, height, STILL.width, STILL.height, frame);
  writeWebp(still, STILL.width, STILL.height, stillPath(id, look));
  return rgb.stdout;
}

for (const { id } of BUNDLED) {
  const light = print(id, "light");
  const dark = print(id, "dark");
  const tile = splitTile(light, dark, width, height, {
    split: 0.5,
    light: { ...frame, x1: 0.5 },
    dark: { ...frame, x0: 0.5 },
  });
  writeWebp(tile, TILE.width, TILE.height, tilePath(id));
}
