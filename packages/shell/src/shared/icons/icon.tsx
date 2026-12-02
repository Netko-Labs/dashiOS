/**
 * One of Dashi's icons, drawn (design.html IC-1, IC-5, IC-6): its picture for the mode in use, laid so the tile fills
 * the box it is given (its shadow and its light reach past the box), and while its app runs the running picture
 * cross-faded over it (240 ms in, 180 ms out). Each picture is a file the host rasterizes once (files.ts).
 */

import { useDark } from "@dashi/ui";
import { Image, View } from "@mirinjs/metal";
import { iconFile } from "./files.ts";
import { useLitFade } from "./lib/fade.ts";
import { drawingOf, frameOf } from "./pictures.ts";
import type { IconLook } from "./types.ts";

export interface DashiIconProps {
  /** The icon's key: `files` for `files.dashicon`. */
  name: string;
  /** The tile's side (a bare glyph's box), in points. */
  size: number;
  /** Its app runs (the Trash: it holds something): Hotaru's reflection. */
  lit?: boolean;
  /** Over its own ground (the default), on the Dock's glass, or the glyph alone (the taskbar). */
  host?: IconLook["host"];
  opacity?: number;
}

export function DashiIcon({ name, size, lit = false, host = "solid", opacity = 1 }: DashiIconProps) {
  const mode = useDark() ? "dark" : "light";
  const shown = useLitFade(lit);
  const { side, offset } = frameOf(drawingOf({ host, size }).drawing, size);
  const place = { position: "absolute", left: offset, top: offset, width: side, height: side } as const;
  const picture = (on: boolean, share: number) => (
    <View style={place}>
      <Image source={iconFile(name, { mode, lit: on, host, size })} style={{ width: side, height: side, opacity: share }} />
    </View>
  );
  // At rest one picture; between, each at its share, so neither the shadow nor the milk doubles.
  return (
    <View style={{ width: size, height: size, opacity }}>
      {shown < 1 ? picture(false, 1 - shown) : null}
      {shown > 0 ? picture(true, shown) : null}
    </View>
  );
}
