/**
 * The loupe at the corner being dragged (board 1): the held screen's own
 * pixels round the pointer, magnified, a crosshair through the middle one,
 * and under it where the pointer is and that pixel's colour, on a solid chip
 * (never glass, GL-6). The pixels come from the hold (`frozen-pixels`).
 */

import { CAPTURE_AREA, RADIUS, SPACE, TYPE } from "@dashios/ui";
import { Text, View } from "@mirinjs/metal";
import { useEffect, useRef, useState } from "react";
import type { Point } from "./geometry.ts";

/** Pixels across the loupe (odd: one in the middle), and each one's size in points. */
export const LOUPE_PIXELS = 13;
export const LOUPE_CELL = 8;
export const LOUPE_SIZE = LOUPE_PIXELS * LOUPE_CELL;
/** The chip under it, and under the selection (its keys and size). */
const LABEL_HEIGHT = 22;
/** How far from the pointer the loupe sits: past the selection's own chips, which hang under its edge. */
const LOUPE_GAP = SPACE.s + LABEL_HEIGHT + SPACE.s;

export interface Pixels {
  width: number;
  height: number;
  /** Row by row from the top, each 0xRRGGBB. */
  rgb: number[];
}

export const hex = (rgb: number): string => `#${rgb.toString(16).padStart(6, "0").toUpperCase()}`;

/** The middle pixel's colour, or null with none. */
export function middleColour(pixels: Pixels | null): string | null {
  if (!pixels || pixels.width === 0 || pixels.height === 0) return null;
  const value = pixels.rgb[Math.floor(pixels.height / 2) * pixels.width + Math.floor(pixels.width / 2)];
  return value === undefined ? null : hex(value);
}

/** Where the loupe goes for a pointer at `at` on a screen `width` × `height`: below and right, else flipped to stay on it. */
export function loupePlace(at: Point, width: number, height: number): Point {
  const total = LOUPE_SIZE + SPACE.xs + LABEL_HEIGHT;
  const x = at.x + LOUPE_GAP + LOUPE_SIZE > width ? at.x - LOUPE_GAP - LOUPE_SIZE : at.x + LOUPE_GAP;
  const y = at.y + LOUPE_GAP + total > height ? at.y - LOUPE_GAP - total : at.y + LOUPE_GAP;
  return { x: Math.max(0, x), y: Math.max(0, y) };
}

/**
 * The pixels round `at` (global points), asked again as it moves: one ask at a time, the last
 * place wins, so a fast pointer never queues a backlog.
 */
export function usePixels(at: Point | null, read: ((at: Point) => Promise<Pixels | null>) | null): Pixels | null {
  const [pixels, setPixels] = useState<Pixels | null>(null);
  const asking = useRef(false);
  const next = useRef<Point | null>(null);
  useEffect(() => {
    if (!at || !read) return;
    next.current = at;
    if (asking.current) return;
    asking.current = true;
    void (async () => {
      while (next.current) {
        const point = next.current;
        next.current = null;
        const got = await read(point).catch(() => null);
        if (got) setPixels(got);
      }
      asking.current = false;
    })();
  }, [at, read]);
  return pixels;
}

export function Loupe({ at, place, pixels }: { at: Point; place: Point; pixels: Pixels | null }) {
  const colour = middleColour(pixels);
  const middle = Math.floor(LOUPE_PIXELS / 2) * LOUPE_CELL;
  return (
    <View testID="screenshot-loupe" style={{ position: "absolute", left: place.x, top: place.y, alignItems: "center", gap: SPACE.xs }}>
      <View
        style={{
          width: LOUPE_SIZE,
          height: LOUPE_SIZE,
          borderRadius: RADIUS.check,
          overflow: "hidden",
          backgroundColor: CAPTURE_AREA.labelGround,
          flexDirection: "row",
          flexWrap: "wrap",
        }}
      >
        {pixels && pixels.width === LOUPE_PIXELS
          ? pixels.rgb.map((rgb, index) => <View key={index} style={{ width: LOUPE_CELL, height: LOUPE_CELL, backgroundColor: hex(rgb) }} />)
          : null}
        <View style={{ position: "absolute", left: middle + LOUPE_CELL / 2 - 1, top: 0, width: 2, height: LOUPE_SIZE, backgroundColor: CAPTURE_AREA.edge }} />
        <View style={{ position: "absolute", left: 0, top: middle + LOUPE_CELL / 2 - 1, width: LOUPE_SIZE, height: 2, backgroundColor: CAPTURE_AREA.edge }} />
        <View
          style={{
            position: "absolute",
            left: middle - 1,
            top: middle - 1,
            width: LOUPE_CELL + 2,
            height: LOUPE_CELL + 2,
            borderWidth: 1,
            borderColor: CAPTURE_AREA.labelGround,
          }}
        />
        {/* The ring last, over the pixels (a rim drawn under them would be lost): light, its outer edge a dark hairline, seen on any screen. */}
        <View
          style={{
            position: "absolute",
            left: 0,
            top: 0,
            width: LOUPE_SIZE,
            height: LOUPE_SIZE,
            borderRadius: RADIUS.check,
            borderWidth: 2,
            borderColor: CAPTURE_AREA.labelInk,
          }}
        />
        <View
          style={{
            position: "absolute",
            left: 0,
            top: 0,
            width: LOUPE_SIZE,
            height: LOUPE_SIZE,
            borderRadius: RADIUS.check,
            borderWidth: 1,
            borderColor: CAPTURE_AREA.labelGround,
          }}
        />
      </View>
      <View
        style={{
          height: LABEL_HEIGHT,
          justifyContent: "center",
          paddingHorizontal: SPACE.s,
          borderRadius: RADIUS.check,
          backgroundColor: CAPTURE_AREA.labelGround,
        }}
      >
        <Text style={{ fontSize: TYPE.caption.size, color: CAPTURE_AREA.labelInk, fontVariant: ["tabular-nums"] }}>
          {colour ? `${Math.round(at.x)}, ${Math.round(at.y)} · ${colour}` : `${Math.round(at.x)}, ${Math.round(at.y)}`}
        </Text>
      </View>
    </View>
  );
}
