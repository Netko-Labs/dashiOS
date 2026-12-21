/**
 * The plate behind the clock over a busy photo (LK-2; decisions.md D1163, D1254): where the clock's glass can't hold
 * its floor on a person's photo even moved as far as it may (clock-colour.ts `plateFor`), a soft plate gathers behind
 * the figures, only as strong as the floor needs (`ClockGlass.plate`), and the figures keep the photo's colour,
 * floored on what is seen through it. Over a photo that fills the screen it is the photo's own frost (frost.ts): an
 * SVG the host draws (`frost`), the photo blurred under a light tint, laid where the photo is, at the widest the
 * figures may be, so it stays put as the minutes turn. Elsewhere it is a wash of the lock's milk by day and black by
 * night: a pill blurred, drawn as a mask in that colour (mirin's `Svg` tints a mask with its `color`). Its core covers
 * the figures and `plate.room` past them; its edge fades over a blur of σ `plate.feather`, so there is no line to see.
 * Dashi's own wallpapers and calm photos get none.
 */

import { LOCK_CLOCK, LOCK_SCREEN } from "@dashios/ui";
import { Image, Svg, View } from "@mirinjs/metal";
import type { ReactNode } from "react";
import { PLATE_REACH, plateBox } from "./frost.ts";

const { plate } = LOCK_SCREEN.clockColour;

/** The plate's markup for a canvas `width` × `height`: a pill `PLATE_REACH` σ in from its edge, blurred σ `feather`, in black (tinted when drawn). */
export function plateMarkup(width: number, height: number, feather: number = plate.feather): string {
  const inset = PLATE_REACH * feather;
  const [w, h] = [Math.max(1, width - 2 * inset), Math.max(1, height - 2 * inset)];
  const round = (n: number): number => Math.round(n * 10) / 10;
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${round(width)}" height="${round(height)}" viewBox="0 0 ${round(width)} ${round(height)}">`,
    `<defs><filter id="plate" x="-1" y="-1" width="3" height="3"><feGaussianBlur stdDeviation="${feather}"/></filter></defs>`,
    `<rect x="${round(inset)}" y="${round(inset)}" width="${round(w)}" height="${round(h)}" rx="${round(h / 2)}" fill="black" filter="url(#plate)"/>`,
    "</svg>",
  ].join("");
}

/**
 * The plate behind figures `figures` wide whose top is `top`, on a screen `width` wide, in `mode`: the frost's SVG
 * (`frost`, laid over the widest figures, `widest`), else a wash at strength `strength` (0: nothing).
 */
export function ClockPlate({
  strength,
  frost = null,
  widest = 0,
  figures,
  height,
  top,
  width,
  mode,
  scale = 1,
}: {
  strength: number;
  frost?: string | null;
  widest?: number;
  figures: number;
  height: number;
  top: number;
  width: number;
  mode: "light" | "dark";
  scale?: number;
}): ReactNode {
  if (frost !== null && widest > 0) {
    const box = plateBox(widest, height, top, width, scale);
    return (
      <View testID="lock-clock-frost" style={{ position: "absolute", left: box.left, top: box.top, width: box.width, height: box.height }}>
        <Image source={frost} style={{ width: box.width, height: box.height }} />
      </View>
    );
  }
  if (strength <= 0 || figures <= 0) return null;
  const box = plateBox(figures, height, top, width, scale);
  return (
    <View testID="lock-clock-plate" style={{ position: "absolute", left: box.left, top: box.top, width: box.width, height: box.height }}>
      <Svg
        markup={plateMarkup(box.width, box.height, plate.feather * scale)}
        width={box.width}
        height={box.height}
        color={mode === "light" ? LOCK_CLOCK.solid.milk : LOCK_CLOCK.solid.black}
        opacity={strength}
      />
    </View>
  );
}
