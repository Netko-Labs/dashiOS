/**
 * The plate behind the clock over a busy photo (LK-2; decisions.md D1163): where the clock's glass can't hold its
 * floor on a person's photo even moved as far as it may (clock-colour.ts `plateFor`), a soft plate of the lock's
 * milk by day and black by night gathers behind the figures, only as strong as the floor needs (`ClockGlass.plate`),
 * and the figures keep the photo's colour, floored on the photo seen through it. Its core covers the figures and
 * `plate.room` past them; its edge fades over a blur of σ `plate.feather`, so there is no line to see. Metal fills
 * no feathered shape, so it is an SVG: a pill blurred, drawn as a mask in the plate's colour (mirin's `Svg` tints
 * a mask with its `color`). Dashi's own wallpapers and calm photos get none.
 */

import { LOCK_CLOCK, LOCK_SCREEN } from "@dashi/ui";
import { Svg, View } from "@mirinjs/metal";
import type { ReactNode } from "react";

const { plate } = LOCK_SCREEN.clockColour;

/** How far the blur reaches past the pill: past it, nothing is left to see. */
const REACH = 3;
/** How far inside the pill's edge the blur is whole. */
const WHOLE = 2;

/**
 * The plate's canvas and where it sits, for figures `figures` wide and `height` tall with their top at `top`, centred
 * on a screen `width` wide; `scale` shrinks its room and its feather with a picture of the lock.
 */
export function plateBox(figures: number, height: number, top: number, width: number, scale = 1): { left: number; top: number; width: number; height: number } {
  const feather = plate.feather * scale;
  const grow = { x: plate.room.x * scale + (WHOLE + REACH) * feather, y: plate.room.y * scale + (WHOLE + REACH) * feather };
  const across = figures + 2 * grow.x;
  return { left: (width - across) / 2, top: top - grow.y, width: across, height: height + 2 * grow.y };
}

/** The plate's markup for a canvas `width` × `height`: a pill `REACH` σ in from its edge, blurred σ `feather`, in black (tinted when drawn). */
export function plateMarkup(width: number, height: number, feather: number = plate.feather): string {
  const inset = REACH * feather;
  const [w, h] = [Math.max(1, width - 2 * inset), Math.max(1, height - 2 * inset)];
  const round = (n: number): number => Math.round(n * 10) / 10;
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${round(width)}" height="${round(height)}" viewBox="0 0 ${round(width)} ${round(height)}">`,
    `<defs><filter id="plate" x="-1" y="-1" width="3" height="3"><feGaussianBlur stdDeviation="${feather}"/></filter></defs>`,
    `<rect x="${round(inset)}" y="${round(inset)}" width="${round(w)}" height="${round(h)}" rx="${round(h / 2)}" fill="black" filter="url(#plate)"/>`,
    "</svg>",
  ].join("");
}

/** The plate at strength `strength` (0: nothing), behind figures `figures` wide whose top is `top`, on a screen `width` wide, in `mode`. */
export function ClockPlate({
  strength,
  figures,
  height,
  top,
  width,
  mode,
  scale = 1,
}: {
  strength: number;
  figures: number;
  height: number;
  top: number;
  width: number;
  mode: "light" | "dark";
  scale?: number;
}): ReactNode {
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
