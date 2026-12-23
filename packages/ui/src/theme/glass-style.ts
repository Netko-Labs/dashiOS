/**
 * Frost's numbers as dashi-comp takes them (IPC `glass-style`; design.html "Glass", GL-1 to GL-3; decisions.md D730 to
 * D749): `GLASS` for one mode, with what makes glass give way: Reduce Transparency, battery saver, Tint glass off, the
 * lock's own materials, Increase contrast. Pure: the shell sends it for the session (its `glass-style.ts`), the login
 * screen for itself (D1832).
 */

import { type FloorNeed, floorFor } from "./floor.ts";
import { GLASS, type GlassLevel } from "./glass.ts";
import { oklchToHex } from "./lib/oklch.ts";
import { glassEdge, glassWords, withAlpha } from "./on-glass.ts";

export type GlassMode = "frosted" | "xray" | "solid";

/** What decides how glass is drawn. */
export interface GlassInputs {
  dark: boolean;
  reduceTransparency: boolean;
  batterySaver: boolean;
  /** Battery saver turns glass to the wallpaper only (on by default). */
  lighterOnSaver: boolean;
  /** The wallpaper's colour comes through by saturation (on by default); off, saturation 1. */
  tintGlass: boolean;
  /** The lock is up: it wears its own materials (lock/, D982). */
  locked?: boolean;
  /** Increase contrast: every pane's hairline holds 3:1 (D1162). */
  increaseContrast?: boolean;
}

type Level = { blur: number; saturation: number; tint: string; solid?: string; reach?: number };

/** The `glass-style` params (docs/compositor-ipc.md). */
export interface GlassStyle {
  mode: GlassMode;
  levels: Record<GlassLevel | "veil", Level>;
  grain: number;
  rim: { width: number; top: string; middle: string; bottom: string };
  hairline: { width: number; color: string };
  floor: { ink: string; ratio: number };
  /** The shell's surfaces that named their own floor (GL-5, D1003), by layer namespace. */
  floors?: { namespace: string; ink: string; ratio: number }[];
  depth: number;
  apps: GlassLevel;
}

/** What each of the shell's surfaces names to the floor (GL-5), by its layer namespace (`dashi.popover`). */
export type NamedNeeds = ReadonlyMap<string, readonly FloorNeed[]>;

const WHITE = oklchToHex({ L: 1, C: 0, H: 0 });
const BLACK = oklchToHex({ L: 0, C: 0, H: 0 });

/** `#RRGGBB` at α `alpha` (0 to 1), as `#RRGGBBAA`: the compositor's spelling. */
const hexAt = (hex: string, alpha: number): string => withAlpha(hex, alpha).toUpperCase();

/** The rim's colour: clear, as it is 0 wide (glass has no rim, D1380; glass-style still takes one). */
const CLEAR = hexAt(WHITE, 0);
/** The level an app's own blur region borrows its blur from (no tint: the app tints itself; D732). */
const APPS_LEVEL: GlassLevel = "regular";

/** How glass is drawn: Reduce Transparency wins (solid), then battery saver (wallpaper only, unless the person said not to). */
export function glassMode({ reduceTransparency, batterySaver, lighterOnSaver }: Omit<GlassInputs, "dark" | "tintGlass">): GlassMode {
  if (reduceTransparency) return "solid";
  return batterySaver && lighterOnSaver ? "xray" : "frosted";
}

/** No saturation lift: the wallpaper's colour no longer comes through (GL-4). */
const UNTINTED = 1;

/** Increase contrast's hairline (D1162): 1 pt of the glass control edge, the text at 62 % by day and white at 44 % by night. */
export const CONTRAST_HAIRLINE = { width: 1 } as const;

/** The keel: Frost's black hairline; under Increase contrast the glass control edge, which holds 3:1 (D1162). */
export function hairlineOf(dark: boolean, increaseContrast: boolean): GlassStyle["hairline"] {
  if (increaseContrast) return { width: CONTRAST_HAIRLINE.width, color: glassEdge(dark).toUpperCase() };
  return { width: GLASS.hairline.width, color: hexAt(BLACK, GLASS.hairline[dark ? "dark" : "light"]) };
}

/** The floors the surfaces' needs ask for in `dark`: only those that ask more than the plain floor. */
function namedFloors(named: NamedNeeds, dark: boolean): NonNullable<GlassStyle["floors"]> {
  return [...named].flatMap(([namespace, needs]) => {
    const floor = floorFor(needs, dark);
    return floor ? [{ namespace, ...floor }] : [];
  });
}

/** Frost's numbers for `inputs`' mode, as the compositor takes them, with the floors the surfaces named. */
export function glassStyle(inputs: GlassInputs, named: NamedNeeds = new Map()): GlassStyle {
  const tone = inputs.dark ? "dark" : "light";
  const level = (name: GlassLevel): Level => {
    const material = inputs.locked === true && name !== "thick" ? GLASS.locked[name] : GLASS.levels[name];
    const look = material[tone];
    const saturation = inputs.tintGlass ? material.saturation : UNTINTED;
    return { blur: material.blur, saturation, tint: hexAt(look.tint, look.least), solid: look.solid };
  };
  const veil = GLASS.veil;
  // The floor's ink: the weakest words on glass, Ristretto's sub (GL-1, D838). A surface that shows a colour's words
  // names that colour to its own floor (GL-5, D799); Ristretto's inks hold 4.5:1 only on near-paper grounds.
  const ink = glassWords(inputs.dark).secondary;
  const floors = namedFloors(named, inputs.dark);
  return {
    mode: glassMode(inputs),
    levels: {
      thin: level("thin"),
      regular: level("regular"),
      thick: level("thick"),
      paper: level("paper"),
      veil: {
        blur: veil.blur,
        saturation: inputs.tintGlass ? veil.saturation : UNTINTED,
        tint: hexAt(veil[tone].tint, veil[tone].least),
        solid: veil[tone].solid,
        reach: veil.floorReach,
      },
    },
    grain: GLASS.grain.amount,
    rim: { width: GLASS.rim.width, top: CLEAR, middle: CLEAR, bottom: CLEAR },
    hairline: hairlineOf(inputs.dark, inputs.increaseContrast === true),
    floor: { ink, ratio: GLASS.floor.ratio + GLASS.floor.margin },
    ...(floors.length > 0 ? { floors } : {}),
    depth: GLASS.depth.layers,
    apps: APPS_LEVEL,
  };
}
