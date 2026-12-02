/**
 * Ristretto, Mochi's palette (docs/design.html "Colour", CO-1; decisions.md D830): Catppuccin's fourteen colours
 * and its grey, overlay, made louder, with every tone the frames paint. Values only: the kit draws every colour
 * from them (z2, D860: palette.ts, controls.ts, surface.ts, gtk.ts, sets.ts, and tones.ts for a colour by its
 * job). H24 binds these values to design.html's tables, and H23 holds every colour in theme/ to them
 * (scripts/check-design-colours.ts).
 * From `dashi-0.10.0-design/vision-v1/mochi/palette.json` (1 Dec 2026), byte for byte. Hex is sRGB.
 *
 * Colours derived from Catppuccin (https://catppuccin.com, github.com/catppuccin/palette v1.8.0), MIT licence,
 * Copyright (c) 2021 Catppuccin (THIRD-PARTY-NOTICES.md). The notice ships with the palette, and Dashi never calls
 * it Catppuccin.
 */

/** The fifteen, in Catppuccin's order: fourteen colours and the grey. */
export const RISTRETTO_NAMES = [
  "rosewater",
  "flamingo",
  "pink",
  "mauve",
  "red",
  "maroon",
  "peach",
  "yellow",
  "green",
  "teal",
  "sky",
  "sapphire",
  "blue",
  "lavender",
  "overlay",
] as const;
export type RistrettoName = (typeof RISTRETTO_NAMES)[number];

/** One colour's tones. */
export interface RistrettoColour {
  /** By night: a glyph on smoke over true black, and every light or line (a ring, a dot, progress, the glow). */
  dark: string;
  /** By day: a glyph on milk. */
  light: string;
  /** Words in this colour: by day 4.5:1 on paper and on white; by night its Dark tone. */
  ink: { light: string; dark: string };
  /**
   * A fill under white (by night always; CO-14): `words`, the lightest tone of its hue at full chroma where white
   * words hold 4.5:1; `glyphs`, where a white glyph holds 3:1 (a Settings tile, a Control Center knob).
   */
  deep: { words: string; glyphs: string };
}

export const RISTRETTO: Readonly<Record<RistrettoName, RistrettoColour>> = {
  rosewater: { dark: "#FFD3C3", light: "#F7A284", ink: { light: "#BC552F", dark: "#FFD3C3" }, deep: { words: "#CC4C15", glyphs: "#FA6529" } },
  flamingo: { dark: "#FF9F9F", light: "#FF617A", ink: { light: "#E50050", dark: "#FF9F9F" }, deep: { words: "#E62042", glyphs: "#FA616A" } },
  pink: { dark: "#FF98F1", light: "#F351D6", ink: { light: "#D300B7", dark: "#FF98F1" }, deep: { words: "#CE1FC1", glyphs: "#FA3CEA" } },
  mauve: { dark: "#C273FF", light: "#8B00E7", ink: { light: "#8B00E7", dark: "#C273FF" }, deep: { words: "#AD33F8", glyphs: "#C16EFF" } },
  red: { dark: "#FF3163", light: "#BC0021", ink: { light: "#BC0021", dark: "#FF3163" }, deep: { words: "#EA0052", glyphs: "#FF3163" } },
  maroon: { dark: "#E573A1", light: "#D7117E", ink: { light: "#D9007E", dark: "#E573A1" }, deep: { words: "#DE1E83", glyphs: "#FA58A1" } },
  peach: { dark: "#FF9132", light: "#D56400", ink: { light: "#BB5600", dark: "#FF9132" }, deep: { words: "#B65E00", glyphs: "#E37700" } },
  yellow: { dark: "#F9D644", light: "#F6C400", ink: { light: "#B95900", dark: "#F9D644" }, deep: { words: "#BD5B00", glyphs: "#EA7400" } },
  green: { dark: "#7EF962", light: "#3FAE04", ink: { light: "#2D8400", dark: "#7EF962" }, deep: { words: "#278900", glyphs: "#33AB00" } },
  teal: { dark: "#02DDB6", light: "#008877", ink: { light: "#008272", dark: "#02DDB6" }, deep: { words: "#00866D", glyphs: "#00A88A" } },
  sky: { dark: "#81F2FF", light: "#00B8FF", ink: { light: "#007CAC", dark: "#81F2FF" }, deep: { words: "#00838E", glyphs: "#00A4B1" } },
  sapphire: { dark: "#00BCEF", light: "#009ABE", ink: { light: "#007E9C", dark: "#00BCEF" }, deep: { words: "#0080A4", glyphs: "#00A1CD" } },
  blue: { dark: "#5E8AFF", light: "#014BEE", ink: { light: "#004AF0", dark: "#5E8AFF" }, deep: { words: "#3A69FF", glyphs: "#5E8AFF" } },
  lavender: { dark: "#B2BDFF", light: "#8079FF", ink: { light: "#6E58FF", dark: "#B2BDFF" }, deep: { words: "#6162F7", glyphs: "#808BF9" } },
  overlay: { dark: "#9EA3BB", light: "#6F7389", ink: { light: "#6F7389", dark: "#9EA3BB" }, deep: { words: "#70768C", glyphs: "#8E93AB" } },
};

/** The ten the person picks from (Settings › Appearance › Accent colour), the default first. */
export const ACCENT_CHOICES = [
  "mauve",
  "pink",
  "red",
  "peach",
  "yellow",
  "green",
  "teal",
  "sapphire",
  "blue",
  "lavender",
] as const satisfies readonly RistrettoName[];

/** Which colour each role wears (CO-1). The accent is the person's; the others are fixed. */
export const RISTRETTO_ROLES = {
  accent: "mauve",
  focus: "lavender",
  error: "red",
  warning: "peach",
  success: "green",
  attention: "pink",
  link: "blue",
  /** The agents' own colour: the Agents app's, fixed, whatever the person's accent (CO-3, decisions.md D836). */
  agents: "mauve",
} as const satisfies Record<string, RistrettoName>;

/** A role's fill and its ink (words in it). */
export interface RoleTone {
  fill: string;
  ink: string;
}

/** The roles as the frames paint them in one mode, with the default accent (mauve). */
export interface RistrettoMode {
  accent: RoleTone;
  /** A fill that carries words: a lit menu row, a chosen pill or segment, a count, the primary button. */
  onAccent: { fill: string; words: string };
  /** The chosen row: by day a wash of the accent under the text, by night its deep tone under white. */
  chosenRow: { fill: string; words: string };
  /** Selected text: by day a deeper wash, by night the deep tone under white. */
  selectedText: { fill: string; words: string };
  switchTrack: string;
  /** The keyboard's ring: 2 px, outside a 2 px gap of the ground (KB-2). */
  focusRing: string;
  error: RoleTone;
  warning: RoleTone;
  success: RoleTone;
  attention: RoleTone;
  link: RoleTone;
  badge: { fill: string; words: string };
  /**
   * The window's three shapes (M4, D1192): asleep in `rest` (the sub) inside one `pebble` with an `edge`, the one
   * reached lit in its job's colour (close error, minimize warning, zoom success) under a `glyph` (× on close, ↗ on
   * zoom); zoom's by night is success's deep tone, so white reads on it.
   */
  windowShapes: { close: string; minimize: string; zoom: string; rest: string; pebble: string; edge: string; glyph: string };
}

export const RISTRETTO_MODES: Readonly<Record<"light" | "dark", RistrettoMode>> = {
  light: {
    accent: { fill: "#8B00E7", ink: "#8B00E7" },
    onAccent: { fill: "#8B00E7", words: "#FFFFFF" },
    chosenRow: { fill: "#8B00E733", words: "#3D3F56" },
    selectedText: { fill: "#8B00E74D", words: "#3D3F56" },
    switchTrack: "#8B00E7",
    focusRing: "#8079FF",
    error: { fill: "#BC0021", ink: "#BC0021" },
    warning: { fill: "#D56400", ink: "#BB5600" },
    success: { fill: "#3FAE04", ink: "#2D8400" },
    attention: { fill: "#F351D6", ink: "#D300B7" },
    link: { fill: "#014BEE", ink: "#004AF0" },
    badge: { fill: "#8B00E7", words: "#FFFFFF" },
    windowShapes: { close: "#BC0021", minimize: "#D56400", zoom: "#3FAE04", rest: "#62657C", pebble: "#FFFFFFD9", edge: "#3D3F561F", glyph: "#FFFFFF" },
  },
  dark: {
    accent: { fill: "#C273FF", ink: "#C273FF" },
    onAccent: { fill: "#AD33F8", words: "#FFFFFF" },
    chosenRow: { fill: "#AD33F8", words: "#FFFFFF" },
    selectedText: { fill: "#AD33F8", words: "#FFFFFF" },
    switchTrack: "#AD33F8",
    focusRing: "#B2BDFF",
    error: { fill: "#FF3163", ink: "#FF3163" },
    warning: { fill: "#FF9132", ink: "#FF9132" },
    success: { fill: "#7EF962", ink: "#7EF962" },
    attention: { fill: "#FF98F1", ink: "#FF98F1" },
    link: { fill: "#5E8AFF", ink: "#5E8AFF" },
    badge: { fill: "#AD33F8", words: "#FFFFFF" },
    windowShapes: { close: "#FF3163", minimize: "#FF9132", zoom: "#33AB00", rest: "#A9AFC6", pebble: "#1F1F23E6", edge: "#FFFFFF1A", glyph: "#FFFFFF" },
  },
};

/** The neutrals one mode paints with: grounds, words and the line between rows. */
export interface RistrettoNeutrals {
  /** A window's ground (true black by night). */
  window: string;
  /** A card on the window (by day white, by night the first lift). */
  card: string;
  /** A card on a card, a menu's row ground (by day the card's white). */
  raised: string;
  text: string;
  /** Secondary words. */
  sub: string;
  /** What needn't be read: another month's days, a disabled row. Never words that matter. */
  faint: string;
  line: string;
}

export const RISTRETTO_NEUTRALS: Readonly<Record<"light" | "dark", RistrettoNeutrals>> = {
  light: { window: "#F1F2F6", card: "#FFFFFF", raised: "#FFFFFF", text: "#3D3F56", sub: "#62657C", faint: "#9A9DAE", line: "#3D3F561F" },
  dark: { window: "#000000", card: "#0E0E13", raised: "#16161C", text: "#E4E8F7", sub: "#A9AFC6", faint: "#6E7387", line: "#FFFFFF1A" },
};

/** An icon's tile faces (milk by day, smoke by night: IC-1) and the paper widgets print on (CO-11). */
export const RISTRETTO_GLASS = {
  milk: "#F4F5F8",
  smoke: "#1F1F23",
  paper: { light: "#FBFBF9", dark: "#0B0B0C" },
} as const;

/**
 * Terminal's sixteen: `normal` 0 to 7 (black, red, green, yellow, blue, magenta, cyan, white), then `bright` 8 to 15,
 * on its ground, white by day and black by night; its cursor rosewater. By day 0 to 7 are the inks and 8 to 15
 * the Light tones walked to 3:1; by night 0 to 7 the Dark tones, the bright eight a step lighter.
 */
export const RISTRETTO_TERMINAL = {
  light: {
    ground: "#FFFFFF",
    text: "#3D3F56",
    normal: ["#3D3F56", "#BC0021", "#2D8400", "#B95900", "#004AF0", "#D300B7", "#008272", "#9A9DAE"],
    bright: ["#62657C", "#F75152", "#3DAA00", "#DE7B00", "#5088FF", "#F351D6", "#2A9C8A", "#C9C5BF"],
    cursor: "#F7A284",
  },
  dark: {
    ground: "#000000",
    text: "#E4E8F7",
    normal: ["#6E7387", "#FF3163", "#7EF962", "#F9D644", "#5E8AFF", "#FF98F1", "#02DDB6", "#A9AFC6"],
    bright: ["#9197AC", "#FF637B", "#B5FFA5", "#FFE891", "#759DFF", "#FFB7F4", "#47ECC6", "#E4E8F7"],
    cursor: "#FFD3C3",
  },
} as const;
