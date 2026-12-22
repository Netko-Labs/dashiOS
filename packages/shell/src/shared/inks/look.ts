/**
 * What a surface paints its widgets with, in one mode (docs/design.html CO-11, CO-12; decisions.md D843): paper
 * glass, Ristretto's text, sub, faint and line, the accent for a control that goes ahead, and each Ristretto colour
 * as a widget wears it: its number (the colour's ink by day, yellow printing in the text; its Dark tone by night),
 * its marks (glyphs, bars and graphs: its Light tone by day, its Dark tone by night), its fill under white (a
 * calendar's today, NO-3), and their house-lights twins (CO-12: every colour at 15 % of its chroma while
 * something critical asks or something is due).
 */

import {
  hexToOklch,
  oklchToHex,
  paletteFor,
  RISTRETTO,
  RISTRETTO_GLASS,
  RISTRETTO_NAMES,
  RISTRETTO_NEUTRALS,
  type RistrettoName,
  toneOf,
  useAccent,
  useDark,
} from "@dashios/ui";

type Shades = Readonly<Record<RistrettoName, string>>;

export interface WidgetColours {
  mode: "light" | "dark";
  /** The paper widgets print on (CO-11). */
  paper: string;
  /** Words on paper: Ristretto's text and sub; faint for what needn't be read (a blank's line, the standby ring). */
  text: { ink: string; secondary: string; faint: string; hairline: string };
  /** A control that goes ahead in a widget: the accent under white (CO-11, Codex's "Allow"). */
  fill: string;
  onFill: string;
  /** Each colour's number, its marks, its fill under white, and the house-lights twins of the first two. */
  value: Shades;
  mark: Shades;
  disc: Shades;
  dimValue: Shades;
  dimMark: Shades;
}

/** House lights (CO-12): a colour keeps this share of its chroma, its lightness and hue unchanged. */
export const HOUSE_LIGHTS = { chroma: 0.15 } as const;

/** `hex` with the house lights down. */
export function houseLights(hex: string): string {
  const { L, C, H } = hexToOklch(hex);
  return oklchToHex({ L, C: C * HOUSE_LIGHTS.chroma, H });
}

const shades = (each: (name: RistrettoName) => string): Shades => {
  const out = {} as Record<RistrettoName, string>;
  for (const name of RISTRETTO_NAMES) out[name] = each(name);
  return out;
};

const made = new Map<string, WidgetColours>();

/** The widget colours for a mode, with the accent's fill for a control that goes ahead (cached). */
export function widgetColours(dark: boolean, fill: string, onFill: string): WidgetColours {
  const key = `${dark}|${fill}|${onFill}`;
  const known = made.get(key);
  if (known) return known;
  const mode = dark ? "dark" : "light";
  const words = RISTRETTO_NEUTRALS[mode];
  // A number in a colour: its ink by day, but a yellow never carries words in its own tone (CO-14): the text.
  const value = shades((name) => (dark ? RISTRETTO[name].dark : name === "yellow" ? words.text : RISTRETTO[name].ink.light));
  const mark = shades((name) => toneOf(name, dark).mark);
  const colours: WidgetColours = {
    mode,
    paper: RISTRETTO_GLASS.paper[mode],
    text: { ink: words.text, secondary: words.sub, faint: words.faint, hairline: words.line },
    fill,
    onFill,
    value,
    mark,
    disc: shades((name) => toneOf(name, dark).fill),
    dimValue: shades((name) => houseLights(value[name])),
    dimMark: shades((name) => houseLights(mark[name])),
  };
  made.set(key, colours);
  return colours;
}

/** The widget colours for Dark Mode as it is now, or for the mode asked, with the person's accent. */
export function useWidgetColours(options: { dark?: boolean } = {}): WidgetColours {
  const live = useDark();
  const accent = useAccent();
  const dark = options.dark ?? live;
  const palette = paletteFor(dark, accent);
  return widgetColours(dark, palette.primary, palette.onPrimary);
}

/** Where a colour is drawn: as the one number, or as a mark; dimmed while the house lights are down unless it is the card on air. */
export function colourOf(colours: WidgetColours, name: RistrettoName | null, house: { down: boolean; onAir: boolean }, as: "value" | "mark" = "value"): string {
  if (name === null) return colours.text.ink;
  const dim = house.down && !house.onAir;
  if (as === "mark") return (dim ? colours.dimMark : colours.mark)[name];
  return (dim ? colours.dimValue : colours.value)[name];
}
