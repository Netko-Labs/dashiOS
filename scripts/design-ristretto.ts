// What H23 needs from @dashi/ui's theme (docs/design.html "Colour"; decisions.md D831): the colours Ristretto
// allows (RISTRETTO and its modes, neutrals, glass faces and Terminal's sixteen, white and black, and Frost's
// materials, which DE-4 keeps), and the pairs of a fill and the words or glyph drawn on it that the theme gives
// by night, so `black-on-colour` can read each one. The theme comes in as an unknown module (the check imports
// packages/dashi-ui/src/index.ts), so a token z2 renames or removes drops out of the table instead of breaking
// the check; `--list` prints how many pairs were read. Colours are compared as #RRGGBB: an alpha byte is a
// wash of the same colour.

export const THEME_FILES = {
  palette: "packages/dashi-ui/src/theme/palette.ts",
  colors: "packages/dashi-ui/src/theme/colors.ts",
  controls: "packages/dashi-ui/src/theme/controls.ts",
  gtk: "packages/dashi-ui/src/theme/gtk.ts",
  sets: "packages/dashi-ui/src/theme/sets.ts",
  accent: "packages/dashi-ui/src/theme/accent/accent.ts",
  ristretto: "packages/dashi-ui/src/theme/ristretto.ts",
} as const;

/** A fill and what is drawn on it, by night, with the file that holds them. */
export interface DarkPair {
  file: string;
  what: string;
  fill: string;
  words: string;
}

const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const FUNC = /^rgba?\(\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)\s*(?:,\s*(\d*\.?\d+)\s*)?\)$/i;

/** A colour's red, green and blue (0 to 255) and its alpha (0 to 1), or null for anything else. */
export function rgba(colour: string): [number, number, number, number] | null {
  const hex = HEX.exec(colour.trim());
  if (hex) {
    const digits = hex[1] ?? "";
    const full = digits.length === 3 ? [...digits].map((d) => d + d).join("") : digits;
    const at = (i: number): number => Number.parseInt(full.slice(i, i + 2), 16);
    return [at(0), at(2), at(4), full.length === 8 ? at(6) / 255 : 1];
  }
  const func = FUNC.exec(colour.trim());
  if (!func) return null;
  return [Number(func[1]), Number(func[2]), Number(func[3]), func[4] === undefined ? 1 : Number(func[4])];
}

/** `#RRGGBB` in capitals, its alpha dropped; null for anything that is no colour. */
export function opaque(colour: string): string | null {
  const parts = rgba(colour);
  if (!parts) return null;
  return `#${parts
    .slice(0, 3)
    .map((v) => Math.round(v).toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase()}`;
}

/** Every colour string anywhere inside `value`. */
function coloursIn(value: unknown, out: string[] = []): string[] {
  if (typeof value === "string") {
    if (rgba(value)) out.push(value);
  } else if (Array.isArray(value)) {
    for (const each of value) coloursIn(each, out);
  } else if (value !== null && typeof value === "object") {
    for (const each of Object.values(value)) coloursIn(each, out);
  }
  return out;
}

const get = (root: unknown, path: string): unknown =>
  path.split(".").reduce<unknown>((here, part) => (here !== null && typeof here === "object" ? Reflect.get(here, part) : undefined), root);

/** Ristretto's colours and Frost's materials, as #RRGGBB, from the theme. */
export function allowedColours(theme: unknown): Set<string> {
  const sets = ["RISTRETTO", "RISTRETTO_MODES", "RISTRETTO_NEUTRALS", "RISTRETTO_GLASS", "RISTRETTO_TERMINAL"].map((name) => get(theme, name));
  const levels = get(theme, "GLASS.levels");
  const materials = levels !== null && typeof levels === "object" ? Object.values(levels).flatMap((level) => [get(level, "light"), get(level, "dark")]) : [];
  const glass = [
    ...materials.flatMap((tone) => [get(tone, "tint"), get(tone, "solid")]),
    get(theme, "GLASS.veil.light.tint"),
    get(theme, "GLASS.veil.dark.tint"),
  ];
  const found = [...coloursIn(sets), ...coloursIn(glass), "#000000", "#FFFFFF"];
  return new Set(found.map(opaque).filter((each): each is string => each !== null));
}

/** OKLab of an sRGB colour: [L, a, b], L from 0 to 1. */
function oklab([r, g, b]: readonly [number, number, number]): [number, number, number] {
  const lin = (v: number): number => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const [R, G, B] = [lin(r), lin(g), lin(b)];
  const l = Math.cbrt(0.4122214708 * R + 0.5363015264 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

/** A fill counts as a colour from this chroma (a grey or an ink does not). */
const COLOURFUL = 0.06;

/**
 * Black on colour (CO-14): the fill is a colour, and the words laid on it (their alpha over the fill) are
 * darker than the fill. White on the deep tone passes; ink on a grey is no colour.
 */
export function isBlackOnColour(pair: DarkPair): boolean {
  const fill = rgba(pair.fill);
  const words = rgba(pair.words);
  if (!fill || !words) return false;
  const [fillL, fillA, fillB] = oklab([fill[0], fill[1], fill[2]]);
  if (Math.hypot(fillA, fillB) < COLOURFUL) return false;
  const over = (word: number, under: number): number => word * words[3] + under * (1 - words[3]);
  const [laidL] = oklab([over(words[0], fill[0]), over(words[1], fill[1]), over(words[2], fill[2])]);
  return laidL < fillL;
}

/** The pairs the theme draws words on by night: the palette's fills, the controls', the amber, GTK's, each accent. */
export function darkPairs(theme: unknown): DarkPair[] {
  const out: DarkPair[] = [];
  const add = (file: string, what: string, fill: unknown, words: unknown): void => {
    if (typeof fill === "string" && typeof words === "string") out.push({ file, what, fill, words });
  };
  const dark = get(theme, "darkColors");
  for (const fill of ["selection", "selectionHover", "selectionPressed"])
    add(THEME_FILES.palette, `darkColors.${fill}`, get(dark, fill), get(dark, "onAccent"));
  for (const fill of ["primary", "primaryHover", "primaryPressed"]) add(THEME_FILES.palette, `darkColors.${fill}`, get(dark, fill), get(dark, "onPrimary"));
  for (const fill of ["umeFill", "umeFillHover", "umeFillPressed"]) add(THEME_FILES.palette, `darkColors.${fill}`, get(dark, fill), get(theme, "ON_DANGER"));
  add(THEME_FILES.palette, "darkColors.agent", get(dark, "agent"), get(theme, "ON_AGENT"));
  add(THEME_FILES.controls, "DARK_CONTROLS.on", get(theme, "DARK_CONTROLS.on"), get(theme, "DARK_CONTROLS.onInk"));
  add(THEME_FILES.controls, "DARK_CONTROLS.fill", get(theme, "DARK_CONTROLS.fill"), get(theme, "DARK_CONTROLS.fillInk"));
  add(THEME_FILES.colors, "AMBER", get(theme, "AMBER.fill"), get(theme, "AMBER.ink"));
  for (const status of ["accent", "destructive", "warning", "success", "error"])
    add(THEME_FILES.gtk, `GTK_DARK.${status}`, get(theme, `GTK_DARK.${status}_bg_color`), get(theme, `GTK_DARK.${status}_fg_color`));
  add(THEME_FILES.sets, "CAPSULE.dashiFill", get(theme, "CAPSULE.dashiFill"), get(theme, "CAPSULE.white"));
  accentPairs(theme, out);
  ristrettoPairs(theme, out);
  return out;
}

/** Each accent preset drawn by night: its fill and the words on it. */
function accentPairs(theme: unknown, out: DarkPair[]): void {
  const presets = get(theme, "ACCENT_PRESETS");
  const draw = get(theme, "drawAccent");
  if (!Array.isArray(presets) || typeof draw !== "function") return;
  for (const preset of presets) {
    const seed = get(preset, "seed");
    if (typeof seed !== "string") continue;
    const drawn: unknown = draw(seed, true);
    const fill = get(drawn, "fill");
    const words = get(drawn, "on");
    if (typeof fill === "string" && typeof words === "string") out.push({ file: THEME_FILES.accent, what: `accent ${String(get(preset, "id"))}`, fill, words });
  }
}

/** Ristretto's own fills by night, and every colour's deep tones under white: they hold by construction. */
function ristrettoPairs(theme: unknown, out: DarkPair[]): void {
  for (const role of ["onAccent", "chosenRow", "selectedText", "badge"]) {
    const fill = get(theme, `RISTRETTO_MODES.dark.${role}.fill`);
    const words = get(theme, `RISTRETTO_MODES.dark.${role}.words`);
    if (typeof fill === "string" && typeof words === "string") out.push({ file: THEME_FILES.ristretto, what: `RISTRETTO_MODES.dark.${role}`, fill, words });
  }
  const colours = get(theme, "RISTRETTO");
  if (colours === null || typeof colours !== "object") return;
  for (const [name, colour] of Object.entries(colours))
    for (const tone of ["words", "glyphs"]) {
      const fill = get(colour, `deep.${tone}`);
      if (typeof fill === "string") out.push({ file: THEME_FILES.ristretto, what: `RISTRETTO.${name}.deep.${tone}`, fill, words: "#FFFFFF" });
    }
}
