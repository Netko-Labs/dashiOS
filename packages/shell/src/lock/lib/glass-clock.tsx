/**
 * The clock at rest (LK-2; decisions.md D984, D987): Inter Display, one line, centred, its figures as tall as
 * the screen says, in glass that takes the wallpaper's colour, lighter at the top than at the foot. Inter Display
 * Light: unstretched, it keeps the frames' strokes for the height (D984). Metal fills a text with one colour, so
 * the glass is the same time drawn in `rows` bands, each clipped to its piece and filled with that piece's
 * colour (clock-colour.ts); under it a white rim one point higher catches
 * the light along the top edges, and by day a hairline of the text holds the edge. Under Reduce Transparency
 * it is solid (LK-12). The figures' width is measured, for the weather beside them. Over a photo too busy for the
 * glass's floor, a feathered plate gathers behind the figures (plate.tsx, D1163); never under the solid clock. The
 * lock draws it first (`ClockUnderlay`), under the date and the weather as well as the figures, so a frost that
 * reaches them never covers their words (D1254); Settings' picture draws it inside the clock.
 */

import { figureSize, LOCK_CLOCK, LOCK_SCREEN, WEIGHT } from "@dashios/ui";
import { Text, View } from "@mirinjs/metal";
import type { ReactNode } from "react";
import type { ClockGlass } from "./clock-colour.ts";
import { type ClockPlace, clockLineTop } from "./layout.ts";
import { ClockPlate } from "./plate.tsx";

/** Until the figures are measured, they are about this share of the box's 2.5 ems (Inter's "00:00"). */
const FIGURES_GUESS = 0.75;

const { rows, columns } = LOCK_SCREEN.clockColour;

/** How wide the clock's figures are, in ems of its size: "00:00" in Inter Display Light. The colour is gathered and floored over this box only, so a wallpaper's colour beside the figures never darkens them. */
export const CLOCK_EMS = 2.5;

/** The clock's box on a screen `width` wide, as shares of the screen: what clock-colour.ts gathers for. */
export function clockBox(place: ClockPlace, width: number, height: number): { left: number; top: number; width: number; height: number } {
  const across = figureSize(place.height) * CLOCK_EMS;
  return { left: (width - across) / 2 / width, top: place.top / height, width: across / width, height: place.height / height };
}

export interface GlassClockProps {
  time: string;
  place: ClockPlace;
  /** The screen's width. */
  width: number;
  glass: ClockGlass;
  mode: "light" | "dark";
  display: boolean;
  opacity: number;
  /** Reduce Transparency: one solid face instead of glass. */
  solid?: string | null;
  /** The frost's SVG behind the clock, when its plate is the photo's frost (D1254); none: a wash, or no plate. */
  frost?: string | null;
  /** The figures' width, measured. */
  onWidth?: (width: number) => void;
  /** The figures' width as measured (0: not yet), for the plate behind them. */
  figures?: number;
  /** Drawn smaller than the screen it was read for (Settings' picture of the lock): the plate's measures shrink with it. */
  scale?: number;
  /** The plate inside the clock (Settings' picture); false where it is drawn underneath everything (`ClockUnderlay`). */
  plate?: boolean;
}

/** The time at `size`, centred on a line as wide as the screen, `top` down, in `color`. */
function Line({
  time,
  size,
  color,
  display,
  width,
  top,
  left = 0,
  onWidth,
}: {
  time: string;
  size: number;
  color: string;
  display: boolean;
  width: number;
  top: number;
  left?: number;
  onWidth?: (width: number) => void;
}) {
  const face = { fontSize: size, lineHeight: size, color, fontWeight: WEIGHT.display.light, ...(display ? { fontFamily: "display" as const } : {}) };
  return (
    <View style={{ position: "absolute", left, top, width, alignItems: "center" }}>
      <View {...(onWidth ? { onLayout: (bounds: { width: number }) => onWidth(bounds.width) } : {})}>
        <Text style={face}>{time}</Text>
      </View>
    </View>
  );
}

export function GlassClock({
  time,
  place,
  width,
  glass,
  mode,
  display,
  opacity,
  solid = null,
  frost = null,
  onWidth,
  figures = 0,
  scale = 1,
  plate = true,
}: GlassClockProps): ReactNode {
  const size = figureSize(place.height);
  const lineTop = clockLineTop(place);
  const across = size * CLOCK_EMS;
  const boxLeft = (width - across) / 2;
  const cellWidth = across / columns;
  const rowHeight = place.height / rows;
  // The first and last row and column run to the line's and the screen's edges, so an overshoot is never cut.
  const rowTop = (row: number): number => (row === 0 ? lineTop : row === rows ? lineTop + size : place.top + row * rowHeight);
  const colLeft = (column: number): number => (column === 0 ? 0 : column === columns ? width : boxLeft + column * cellWidth);
  const cells: ReactNode[] = [];
  for (let row = 0; row < rows && !solid; row++)
    for (let column = 0; column < columns; column++) {
      const [x0, x1, y0, y1] = [colLeft(column), colLeft(column + 1), rowTop(row), rowTop(row + 1)];
      cells.push(
        <View key={`${row}:${column}`} style={{ position: "absolute", left: x0, top: y0, width: x1 - x0, height: y1 - y0, overflow: "hidden" }}>
          <Line time={time} size={size} color={glass.cells[row]?.[column] ?? glass.middle} display={display} width={width} top={lineTop - y0} left={-x0} />
        </View>,
      );
    }
  return (
    <View testID="lock-clock" style={{ position: "absolute", left: 0, top: 0, width, height: lineTop + size, opacity }}>
      {plate ? <PlateFor place={place} width={width} glass={glass} mode={mode} solid={solid} frost={frost} figures={figures} scale={scale} /> : null}
      {mode === "light"
        ? HAIRLINE.map(([x, y]) => (
            <Line key={`${x}:${y}`} time={time} size={size} color={LOCK_CLOCK.hairline} display={display} width={width} top={lineTop + y} left={x} />
          ))
        : null}
      <Line time={time} size={size} color={LOCK_CLOCK.rim[mode]} display={display} width={width} top={lineTop - RIM} {...(onWidth ? { onWidth } : {})} />
      {solid ? <Line time={time} size={size} color={solid} display={display} width={width} top={lineTop} /> : cells}
    </View>
  );
}

type PlateProps = Pick<GlassClockProps, "place" | "width" | "glass" | "mode" | "solid" | "frost" | "figures" | "scale">;

/** The clock's plate (plate.tsx): its wash or frost, never under the solid clock. */
function PlateFor({ place, width, glass, mode, solid = null, frost = null, figures = 0, scale = 1 }: PlateProps) {
  const across = figureSize(place.height) * CLOCK_EMS;
  return (
    <ClockPlate
      strength={solid ? 0 : glass.plate}
      frost={solid ? null : frost}
      widest={across}
      figures={figures || across * FIGURES_GUESS}
      height={place.height}
      top={place.top}
      width={width}
      mode={mode}
      scale={scale}
    />
  );
}

/** The clock's plate alone, at the clock's `opacity`: the lock draws it before the date, the clock and the weather (D1254). */
export function ClockUnderlay(props: PlateProps & { opacity: number }): ReactNode {
  return (
    <View style={{ position: "absolute", left: 0, top: 0, width: props.width, height: props.place.top + props.place.height, opacity: props.opacity }}>
      <PlateFor {...props} />
    </View>
  );
}

/** The rim: the white copy this far above the glass. */
const RIM = 1;
/** The hairline: copies this far round the glass, by day. */
const HAIRLINE: readonly [number, number][] = [
  [-0.6, 0],
  [0.6, 0],
  [0, -0.6],
  [0, 0.6],
];
