/** Rebuild the Settings previews from Yuzu's 4K Blender renders. See art/yuzu/README.md. */
import { BUNDLED, bundledPath, type Look, stillPath, tilePath } from "../src/wallpaper/catalog.ts";
import { STILL, splitTile, TILE, writeWebp } from "./src/encode.ts";
import { shrink } from "./src/image.ts";

const width = 3840;
const height = 2160;
const inset = (1 - (height * STILL.width) / (width * STILL.height)) / 2;
const frame = { x0: inset, y0: 0, x1: 1 - inset, y1: 1 };

function print(id: string, look: Look): Uint8Array {
  const rgb = Bun.spawnSync(["magick", bundledPath(id, look), "-depth", "8", "rgb:-"]);
  if (!rgb.success || rgb.stdout.length !== width * height * 3) throw new Error(`Could not read ${id} in ${look}: ${rgb.stderr}`);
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
