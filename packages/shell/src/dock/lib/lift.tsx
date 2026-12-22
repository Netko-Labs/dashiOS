/**
 * The Dock's glass lifts a little over near black, by night only (DK-7; decisions.md D1505 to D1508): over a
 * maximized dark window or a black wallpaper its dark glass sinks into what is behind it, and the espresso and black
 * tiles with it. The compositor already says the backdrop's tone (the mean colour behind the pane, read from the blur
 * it made anyway: no extra pass), so the Dock lays a white veil and a faint rim inside its own glass, as much as the
 * tone is near black, and the host eases it in and out (`transitionMs`). Still dark glass: never grey, never milky.
 */

import { GLASS, withAlpha } from "@dashios/ui";
import { useHostProtocol, useWindowGlass, useWindowScale, View } from "@mirinjs/metal";

const LIFT = GLASS.dock.lift;

/** The scale the rim is drawn for until the host says its own. */
const UNSAID_SCALE = 2;

/** A `#rrggbb` tone's relative luminance (WCAG), or null when it isn't one. */
export function toneLuminance(tone: string): number | null {
  const match = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(tone);
  if (!match) return null;
  const [r, g, b] = match.slice(1).map((byte) => {
    const c = Number.parseInt(byte, 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0);
}

/** How much the Dock lifts (0 to 1) over a backdrop of `tone`: all at `LIFT.full` or darker, none from `LIFT.clear`, smooth between. */
export function liftOf(tone: string | null, dark: boolean): number {
  if (!dark || tone === null) return 0;
  const y = toneLuminance(tone);
  if (y === null) return 0;
  const t = Math.min(1, Math.max(0, (LIFT.clear - y) / (LIFT.clear - LIFT.full)));
  return +(t * t * (3 - 2 * t)).toFixed(3);
}

/** The lift's veil and rim, laid over the panel's glass under its icons; nothing by day. */
export function DockLift({ dark, radius }: { dark: boolean; radius: number }) {
  const glass = useWindowGlass();
  const eases = useHostProtocol()?.motion === true;
  const scale = useWindowScale() ?? UNSAID_SCALE;
  const lift = liftOf(glass.drawing ? glass.tone : null, dark);
  if (!dark || !glass.drawing) return null;
  return (
    <View
      testID="dock-lift"
      style={{
        position: "absolute",
        left: 0,
        top: 0,
        right: 0,
        bottom: 0,
        borderRadius: radius,
        backgroundColor: withAlpha(LIFT.colour, LIFT.veil),
        borderWidth: LIFT.rimPx / scale,
        borderColor: withAlpha(LIFT.colour, LIFT.rim),
        opacity: lift,
        ...(eases ? { transitionMs: lift > 0 ? LIFT.inMs : LIFT.outMs } : {}),
      }}
    />
  );
}
