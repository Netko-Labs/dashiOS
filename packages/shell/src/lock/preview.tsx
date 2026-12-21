/**
 * The lock's clock as Settings › Lock screen pictures it (decisions.md D1163: the preview tells the truth): the same
 * glass the lock draws, with the wallpaper's own colour read by the lock's own reader for the laptop's screen, and
 * the plate where the lock shows one, at the picture's scale. The session connects the lock's reader once
 * (`connectClockPreview`); unconnected (a test, a picture of a pane), the clock is mauve's glass and reads nothing.
 */

import { useDark } from "@dashios/ui";
import type { ReactNode } from "react";
import { clockGlass } from "./lib/clock-colour.ts";
import { type ClockColours, useScreenGlass } from "./lib/colours.ts";
import { clockBox, GlassClock } from "./lib/glass-clock.tsx";
import { restClock } from "./lib/layout.ts";

let shared: ClockColours | null = null;

/** The lock's clock colours, for the preview to read from; the lock controller connects them. */
export function connectClockPreview(colours: ClockColours | null): void {
  shared = colours;
}

/**
 * The clock at rest on a screen `screen` big (the laptop's: the frames are drawn on it), drawn `scale` times its
 * size in a picture `screen.width × scale` wide: its glass, its plate, its time.
 */
export function LockClockPreview({ screen, scale, time }: { screen: { width: number; height: number }; scale: number; time: string }): ReactNode {
  const mode = useDark() ? "dark" : "light";
  const glass = useScreenGlass(shared, screen.width, screen.height, mode);
  const place = restClock(screen.height);
  return (
    <GlassClock
      time={time}
      place={{ top: place.top * scale, height: place.height * scale }}
      width={screen.width * scale}
      glass={glass?.glass ?? clockGlass(null, mode, clockBox(place, screen.width, screen.height))}
      frost={glass?.frost ?? null}
      mode={mode}
      display
      opacity={1}
      scale={scale}
    />
  );
}
