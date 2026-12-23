/** Rebuild the Settings previews from Yuzu's 4K Blender renders. See art/yuzu/README.md. */
import { BUNDLED, bundledPath, stillPath } from "../src/wallpaper/catalog.ts";
import { STILL, writeWebp } from "./src/encode.ts";
import { shrink } from "./src/image.ts";

const width = 3840;
const height = 2160;
const inset = (1 - (height * STILL.width) / (width * STILL.height)) / 2;
const frame = { x0: inset, y0: 0, x1: 1 - inset, y1: 1 };

// Settings uses this same crop for the hero and the smaller tiles.
for (const { id } of BUNDLED) {
  const rgb = Bun.spawnSync(["magick", bundledPath(id), "-depth", "8", "rgb:-"]);
  if (!rgb.success || rgb.stdout.length !== width * height * 3) throw new Error(`Could not read ${id}: ${rgb.stderr}`);
  const still = shrink(rgb.stdout, width, height, STILL.width, STILL.height, frame);
  writeWebp(still, STILL.width, STILL.height, stillPath(id));
}
