/**
 * One of Dashi's icons, drawn (design.html IC-1, IC-6): its picture for the mode in use, laid so the tile fills the box
 * it is given (its shadow reaches past the box). One still picture per mode, running or not (IC-5, D1410). Each picture
 * is a file the host rasterizes once (files.ts); a box that changes size (the Dock's magnification) names the largest
 * it is drawn at, `pictureSize`, so one file serves every size and the GPU scales it (D1414). Calendar's shows today's
 * date, so it is drawn again at midnight (IC2-7). By night the tile's edge (IC2-8) is one device pixel wide: the
 * picture is drawn for the side it rests at (`restSize`) on the window's scale, as its host says it (D1501).
 */

import { useDark } from "@dashios/ui";
import { Image, useWindowScale, View } from "@mirinjs/metal";
import { useEffect, useState } from "react";
import { iconFile } from "./files.ts";
import { drawingOf, frameOf, showsDate } from "./pictures.ts";
import { dashicon } from "./set.ts";
import type { IconLook } from "./types.ts";

/** The scale the edge is drawn for until the window's host says its own (an older host never does; D1501). */
const UNSAID_SCALE = 2;

/** The tile's side in device pixels, to the half pixel, so a picture serves every box that rounds alike. */
const deviceSideOf = (points: number, scale: number): number => Math.round(points * scale * 2) / 2;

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
  /** The side it rests at, when it changes size (the Dock's magnification): its edge is one device pixel there. `size` when left out. */
  restSize?: number;
  /** Over its own ground (the default), on the Dock's glass, or the glyph alone (the taskbar). */
  host?: IconLook["host"];
  opacity?: number;
}

export function DashiIcon({ name, size, pictureSize = size, restSize = size, host = "solid", opacity = 1 }: DashiIconProps) {
  const mode = useDark() ? "dark" : "light";
  const scale = useWindowScale() ?? UNSAID_SCALE;
  const edged = mode === "dark" ? { deviceSide: deviceSideOf(restSize, scale) } : {};
  const known = dashicon(name);
  const day = useDay(known !== null && showsDate(known));
  const { side, offset } = frameOf(drawingOf({ host, size: pictureSize }).drawing, size);
  return (
    <View style={{ width: size, height: size, opacity }}>
      <View style={{ position: "absolute", left: offset, top: offset, width: side, height: side }}>
        <Image
          source={iconFile(name, { mode, host, size: pictureSize, ...edged, ...(day === undefined ? {} : { day }) })}
          style={{ width: side, height: side }}
        />
      </View>
    </View>
  );
}
