/**
 * One of Dashi's icons, drawn (design.html IC-1, IC-6): its picture for the mode in use, laid so the tile fills the box
 * it is given (its shadow reaches past the box). One still picture per mode, running or not (IC-5, D1410). Each picture
 * is a file the host rasterizes once (files.ts); a box that changes size (the Dock's magnification) names the largest
 * it is drawn at, `pictureSize`, so one file serves every size and the GPU scales it (D1414). Calendar's shows today's
 * date, so it is drawn again at midnight (IC2-7).
 */

import { useDark } from "@dashi/ui";
import { Image, View } from "@mirinjs/metal";
import { useEffect, useState } from "react";
import { iconFile } from "./files.ts";
import { drawingOf, frameOf, showsDate } from "./pictures.ts";
import { dashicon } from "./set.ts";
import type { IconLook } from "./types.ts";

/** A little past midnight, so a timer that fires early still sees the new day. */
const PAST_MIDNIGHT_MS = 1000;

/** Today's day of the month, a new render at each midnight while `live` (Calendar's icon, IC2-7); else undefined. */
function useDay(live: boolean): number | undefined {
  const [day, setDay] = useState(() => new Date().getDate());
  useEffect(() => {
    if (!live) return;
    let timer: ReturnType<typeof setTimeout>;
    const schedule = (): void => {
      const now = new Date();
      const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime();
      timer = setTimeout(
        () => {
          setDay(new Date().getDate());
          schedule();
        },
        midnight - now.getTime() + PAST_MIDNIGHT_MS,
      );
    };
    schedule();
    return () => clearTimeout(timer);
  }, [live]);
  return live ? day : undefined;
}

export interface DashiIconProps {
  /** The icon's key: `files` for `files.dashicon`. */
  name: string;
  /** The tile's side (a bare glyph's box), in points. */
  size: number;
  /** The largest side it is drawn at, when it changes size: its picture is drawn for that and scaled. `size` when left out. */
  pictureSize?: number;
  /** Over its own ground (the default), on the Dock's glass, or the glyph alone (the taskbar). */
  host?: IconLook["host"];
  opacity?: number;
}

export function DashiIcon({ name, size, pictureSize = size, host = "solid", opacity = 1 }: DashiIconProps) {
  const mode = useDark() ? "dark" : "light";
  const known = dashicon(name);
  const day = useDay(known !== null && showsDate(known));
  const { side, offset } = frameOf(drawingOf({ host, size: pictureSize }).drawing, size);
  return (
    <View style={{ width: size, height: size, opacity }}>
      <View style={{ position: "absolute", left: offset, top: offset, width: side, height: side }}>
        <Image source={iconFile(name, { mode, host, size: pictureSize, ...(day === undefined ? {} : { day }) })} style={{ width: side, height: side }} />
      </View>
    </View>
  );
}
