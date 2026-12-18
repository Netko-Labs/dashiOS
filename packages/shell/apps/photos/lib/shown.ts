/**
 * The file a picture is drawn from on the whole screen. Metal draws PNG, JPEG, GIF, WebP, BMP and SVG as they are, but
 * not turned as a camera says to hold them (EXIF), and a camera's largest would cost a screen's worth of memory several
 * times over; HEIC, AVIF, TIFF and JPEG XL it does not read at all. Those are drawn from a screen's copy (copies.ts).
 * Null: it can't be shown (a camera's raw file, a broken one, a format ImageMagick is not there to read).
 */

import { FORMATS, sniff } from "../../../src/shared/files/kinds.ts";
import { jpegOrientation, readSize } from "../../../src/shared/pictures/index.ts";
import { type CopyNeeds, copyFile, type Stamped } from "./copies.ts";

/** The most pixels drawn from the file itself (a phone's 12 megapixels and a little over); a larger one is made smaller first. */
export const MOST_AS_IT_IS = 16_000_000;

export type Shown = (picture: Stamped) => Promise<string | null>;

/** `shownFile` for these needs, a picture asked for twice at once made once. */
export function shownWith(needs: CopyNeeds): Shown {
  const making = new Map<string, Promise<string | null>>();
  return (picture) => {
    const key = `${picture.path}\0${picture.mtime}\0${picture.size}`;
    const running = making.get(key);
    if (running) return running;
    const started = shownFile(picture, needs)
      .catch(() => null)
      .finally(() => making.delete(key));
    making.set(key, started);
    return started;
  };
}

async function shownFile(picture: Stamped, needs: CopyNeeds): Promise<string | null> {
  const head = await needs.head(picture.path);
  const format = sniff(head);
  if (format === null || FORMATS[format].kind !== "image") return null;
  const size = readSize(format, head);
  const upright = format !== "jpeg" || jpegOrientation(head) === 1;
  // An SVG has no pixels to count: it is drawn at the screen's.
  const small = format === "svg" || (size !== null && size.width * size.height <= MOST_AS_IT_IS);
  if (FORMATS[format].native && upright && small) return picture.path;
  // Without ImageMagick what Metal reads is drawn as it lies, and the rest not at all.
  if (!needs.make) return FORMATS[format].native ? picture.path : null;
  const out = copyFile(needs.root, "screen", picture);
  if (needs.exists(out)) return out;
  return (await needs.make("screen", format, picture.path, out)) ? out : null;
}
