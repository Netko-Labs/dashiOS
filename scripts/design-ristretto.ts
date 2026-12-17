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
  tones: "packages/dashi-ui/src/theme/tones.ts",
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

/** Ristretto's colours (its icon ramps and neutrals too) and Frost's materials (the levels, the veil, the icon tile's milk and smoke: TILE_GLASS), as #RRGGBB, from the theme. */
export function allowedColours(theme: unknown): Set<string> {
  const sets = [
    "RISTRETTO",
    "RISTRETTO_MODES",
    "RISTRETTO_NEUTRALS",
    "RISTRETTO_GLASS",
    "RISTRETTO_TERMINAL",
    "RISTRETTO_RAMPS",
    "ICON_NEUTRALS",
    "TILE_GLASS",
  ].map((name) => get(theme, name));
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

/**
 * The pairs the theme draws words or a glyph on by night: the palette's fills and washes, the controls', GTK's, the
 * capsule's and the persona's, each of the ten accents, and every Ristretto colour's fill, wash and tile (tones.ts).
 * A token renamed or removed drops out (z2 keeps this list current: decisions.md D831).
 */
export function darkPairs(theme: unknown): DarkPair[] {
  const out: DarkPair[] = [];
  const add = (file: string, what: string, fill: unknown, words: unknown): void => {
    if (typeof fill === "string" && typeof words === "string") out.push({ file, what, fill, words });
  };
  const dark = get(theme, "darkColors");
  const palette = (fills: readonly string[], words: unknown): void => {
    for (const fill of fills) add(THEME_FILES.palette, `darkColors.${fill}`, get(dark, fill), words);
  };
  palette(["selection", "selectionHover", "selectionPressed"], get(dark, "onAccent"));
  palette(["primary", "primaryHover", "primaryPressed"], get(dark, "onPrimary"));
  palette(["selectionWash", "textSelection"], get(dark, "onSelection"));
  palette(["danger", "dangerHover", "dangerPressed"], get(theme, "ON_DANGER"));
  palette(["errorWash", "warningWash", "agentWash", "captureWash", "findWash", "findCurrent"], get(dark, "onWash"));
  palette(["microphoneWash"], get(dark, "onMicrophoneWash"));
  palette(["agent"], get(theme, "ON_AGENT"));
  palette(["verified"], get(theme, "ON_COLOUR"));
  add(THEME_FILES.controls, "DARK_CONTROLS.on", get(theme, "DARK_CONTROLS.on"), get(theme, "DARK_CONTROLS.onInk"));
  add(THEME_FILES.controls, "DARK_CONTROLS.fill", get(theme, "DARK_CONTROLS.fill"), get(theme, "DARK_CONTROLS.fillInk"));
  for (const status of ["accent", "destructive", "warning", "success", "error"])
    add(THEME_FILES.gtk, `GTK_DARK.${status}`, get(theme, `GTK_DARK.${status}_bg_color`), get(theme, `GTK_DARK.${status}_fg_color`));
  add(THEME_FILES.sets, "CAPSULE.dashiFill", get(theme, "CAPSULE.dashiFill"), get(theme, "CAPSULE.white"));
  const persona = get(theme, "PERSONA_COLORS");
  if (Array.isArray(persona))
    for (const colour of persona) add(THEME_FILES.sets, `PERSONA_COLORS ${String(get(colour, "id"))}`, get(colour, "fill"), get(theme, "ON_COLOUR"));
  accentPairs(theme, out);
  tonePairs(theme, out);
  ristrettoPairs(theme, out);
  return out;
}

/** Each of the ten accents drawn by night: its fill and its chosen row under the words on them. */
function accentPairs(theme: unknown, out: DarkPair[]): void {
  const choices = get(theme, "ACCENT_CHOICES");
  const draw = get(theme, "accentTokens");
  if (!Array.isArray(choices) || typeof draw !== "function") return;
  const white = get(theme, "darkColors.onAccent");
  for (const name of choices) {
    const drawn: unknown = draw(name, true);
    for (const key of ["selection", "selectionHover", "selectionPressed", "selectionWash"]) {
      const fill = get(drawn, key);
      if (typeof fill === "string" && typeof white === "string")
        out.push({ file: THEME_FILES.accent, what: `accent ${String(name)} ${key}`, fill, words: white });
    }
  }
}

/** Every Ristretto colour by job by night (tones.ts): its fill and tile under white, its wash under its words. */
function tonePairs(theme: unknown, out: DarkPair[]): void {
  const names = get(theme, "RISTRETTO_NAMES");
  const toneOf = get(theme, "toneOf");
  const white = get(theme, "ON_COLOUR");
  if (!Array.isArray(names) || typeof toneOf !== "function" || typeof white !== "string") return;
  for (const name of names) {
    const tone: unknown = toneOf(name, true);
    const pairs: [string, unknown][] = [
      ["fill", white],
      ["tile", white],
      ["wash", get(tone, "onWash")],
    ];
    for (const [job, words] of pairs) {
      const fill = get(tone, job);
      if (typeof fill === "string" && typeof words === "string") out.push({ file: THEME_FILES.tones, what: `toneOf(${String(name)}).${job}`, fill, words });
    }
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
