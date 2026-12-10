/**
 * Ristretto for icons (design.html "Icons v2", IC2-2; decisions.md D1471): every colour's five-step icon ramp, and the
 * warm neutrals an icon's tile and its grey parts are drawn in. From the owner's canvas "Ristretto, refined"
 * (`dashi-0.11.0-review/05-icons-v2/design/Palette.dc.html`, 10 Dec 2026), byte for byte; the night step is each
 * colour's Dark tone (RISTRETTO). An icon names a colour and a step (`blue.day`), never a hex; `paintColour`
 * resolves it. Espresso is for icon tiles only: Dark's UI stays true black (D1472).
 */

import { RISTRETTO_NAMES, type RistrettoName } from "./ristretto.ts";

/** A colour's five steps, lightest to darkest. */
export const RAMP_STEPS = ["tint", "night", "day", "mid", "shadow"] as const;
export type RampStep = (typeof RAMP_STEPS)[number];

/** One colour's ramp: its tint (a wash), its night and day tones, a mid shade and its shadow. */
export type Ramp = Readonly<Record<RampStep, string>>;

const ramp = (tint: string, night: string, day: string, mid: string, shadow: string): Ramp => ({ tint, night, day, mid, shadow });

export const RISTRETTO_RAMPS: Readonly<Record<RistrettoName, Ramp>> = {
  rosewater: ramp("#FFEBE4", "#FFD3C3", "#F7A284", "#DA7C5A", "#672F1A"),
  flamingo: ramp("#FFD4D4", "#FF9F9F", "#FF617A", "#F23065", "#7E002C"),
  pink: ramp("#FAD5F5", "#F5A1E9", "#F351D6", "#E328C6", "#740065"),
  mauve: ramp("#E1C4F8", "#BC7DEF", "#8B00E7", "#6800AD", "#4C007F"),
  red: ramp("#F6B2BD", "#EB556D", "#BC0021", "#8D0019", "#670012"),
  maroon: ramp("#F3C0D5", "#E573A1", "#D7117E", "#D8087E", "#770045"),
  peach: ramp("#FFCEA3", "#FF9132", "#D56400", "#C85D00", "#672F00"),
  yellow: ramp("#FCEDAB", "#F9D644", "#F6C400", "#D88E00", "#663100"),
  green: ramp("#D3F8CB", "#9EF08C", "#3FAE04", "#369902", "#194900"),
  teal: ramp("#8DF0DE", "#02DDB6", "#008877", "#008574", "#00483F"),
  sky: ramp("#C6F9FF", "#81F2FF", "#00B8FF", "#009AD6", "#00445F"),
  sapphire: ramp("#8CE1F8", "#00BCEF", "#009ABE", "#008CAD", "#004556"),
  blue: ramp("#B7CAFF", "#5E8AFF", "#014BEE", "#004AEF", "#002984"),
  lavender: ramp("#DCE1FF", "#B2BDFF", "#8079FF", "#7768FF", "#3C308C"),
  overlay: ramp("#D3D6E0", "#9EA3BB", "#6F7389", "#535667", "#3D3F4B"),
};

/**
 * The warm neutrals of an icon: the canvas's eight (milk and its shade, the light tile; espresso and espresso deep,
 * the dark tile; crema, grounds, steam, black coffee) and the six more its icons draw with (foam, latte, oat, sand,
 * mocha; white and black for a wash).
 */
export const ICON_NEUTRALS = {
  milk: "#FBF8F6",
  milkShade: "#EFE9E6",
  espresso: "#2B2422",
  espressoDeep: "#1A1514",
  crema: "#3B322F",
  grounds: "#3E3533",
  steam: "#8E827E",
  blackCoffee: "#0E0A09",
  foam: "#F3EEEC",
  latte: "#E6E0DD",
  oat: "#D6D0CD",
  sand: "#B5ADA9",
  mocha: "#5A4E4A",
  white: "#FFFFFF",
  black: "#000000",
} as const;
export type IconNeutral = keyof typeof ICON_NEUTRALS;

const isNeutral = (name: string): name is IconNeutral => Object.hasOwn(ICON_NEUTRALS, name);
const isColour = (name: string): name is RistrettoName => (RISTRETTO_NAMES as readonly string[]).includes(name);
const isStep = (name: string): name is RampStep => (RAMP_STEPS as readonly string[]).includes(name);

/** A colour named by an icon, read: the Ristretto colour (null for a neutral), its sRGB hex and its alpha. */
export interface PaintColour {
  colour: RistrettoName | null;
  hex: string;
  alpha: number;
}

const mix = (a: string, b: string): string => {
  const at = (hex: string, i: number): number => Number.parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
  return `#${[0, 1, 2]
    .map((i) =>
      Math.round((at(a, i) + at(b, i)) / 2)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")
    .toUpperCase()}`;
};

/**
 * One colour as an icon names it, in `mode`, or null when it is none of these: a neutral (`milk`), a colour and a step
 * (`blue.day`), halfway between two steps (`blue.night/day`), or a colour alone (`blue`: its day step by day, its night
 * step by night); any of them at an alpha (`black@0.12`).
 */
export function paintColour(token: string, mode: "light" | "dark"): PaintColour | null {
  const [name = "", alphaText] = token.split("@");
  const alpha = alphaText === undefined ? 1 : Number(alphaText);
  if (!(alpha > 0 && alpha <= 1)) return null;
  if (isNeutral(name)) return { colour: null, hex: ICON_NEUTRALS[name], alpha };
  const [colour = "", steps] = name.split(".");
  if (!isColour(colour)) return null;
  const own = RISTRETTO_RAMPS[colour];
  if (steps === undefined) return { colour, hex: own[mode === "light" ? "day" : "night"], alpha };
  const [first = "", second] = steps.split("/");
  if (!isStep(first) || (second !== undefined && !isStep(second))) return null;
  return { colour, hex: second === undefined ? own[first] : mix(own[first], own[second]), alpha };
}
