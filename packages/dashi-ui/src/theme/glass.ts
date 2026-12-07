/**
 * Frosted glass. The direction is Frost (decisions.md D720 to D729; design.html "Glass", DE-4, GL-1 to
 * GL-4): four neutral materials, each a blur of what is behind, a saturation lift, a tint per mode that
 * the contrast floor raises (never lowers) until the surface's weakest words keep 4.5:1, a static grain,
 * and a dark hairline (no rim since D1380). Every number here is the shell's (D713): the compositor only draws
 * them (y3), mirin's `material` names the level (y2), and the kit's surfaces wear it (y4: `Frosted`, and
 * on-glass.ts for what is painted on it). Mochi kept the levels and changed what the frames contradict
 * (D839): words on glass are Ristretto's text and sub (GL-1), the selection is a wash by day and the
 * deep tone by night (CO-9), the stepped inks are gone (GL-5). Values only, all in `GLASS` (at the end).
 */

import { GLASS_SURFACES } from "./glass-surfaces.ts";
import { RISTRETTO_GLASS, RISTRETTO_NEUTRALS } from "./ristretto.ts";

/** The lock's milk (by day) and black (by night): paper's tint and true black (LK-4, LK-9). */
const MILK = RISTRETTO_GLASS.paper.light;
const BLACK = RISTRETTO_NEUTRALS.dark.window;

/** Frost's four materials, thinnest first. */
export type GlassLevel = "thin" | "regular" | "thick" | "paper";

/** A material in one mode: its tint, the least α the floor starts from, and its solid twin. */
export interface GlassTone {
  /** The tint laid over the blur, `#RRGGBB`; its α is the floor's. */
  tint: string;
  /** The tint's α never falls below this; the floor raises it where the words need it. */
  least: number;
  /** What the material turns into where glass is off (GL-3): opaque, `#RRGGBB`. */
  solid: string;
}

export interface GlassMaterial {
  /** The blur's σ, in points (about CSS's `blur()`). */
  blur: number;
  /** The colour behind lifted by this (1 is none). */
  saturation: number;
  light: GlassTone;
  dark: GlassTone;
}

/**
 * The materials (DE-4). Thin: the menu bar, the Dock, the taskbar, the Spaces row, the lock's power
 * buttons. Regular: menus, Control Center, the launcher and its conversation, banners, sheets, the OSD,
 * the switcher, panels, the capsule's card, the lock's field and Today. Thick: the focused window's
 * sidebar (its solid twin without focus). Paper: widgets and the area's notification cards (CO-11).
 */
const LEVELS: Readonly<Record<GlassLevel, GlassMaterial>> = {
  thin: {
    blur: 18,
    saturation: 1.8,
    light: { tint: "#F6F6F8", least: 0.44, solid: "#ECECEF" },
    dark: { tint: "#161618", least: 0.42, solid: "#161618" },
  },
  regular: {
    blur: 30,
    saturation: 1.6,
    light: { tint: "#F8F8FA", least: 0.62, solid: "#F7F7F9" },
    dark: { tint: "#1C1C1F", least: 0.58, solid: "#1C1C1F" },
  },
  thick: {
    blur: 44,
    saturation: 1.4,
    light: { tint: "#EEEEF2", least: 0.72, solid: "#E8E8EC" },
    dark: { tint: "#111113", least: 0.68, solid: "#0B0B0D" },
  },
  paper: {
    blur: 30,
    saturation: 1.4,
    light: { tint: RISTRETTO_GLASS.paper.light, least: 0.64, solid: RISTRETTO_GLASS.paper.light },
    dark: { tint: RISTRETTO_GLASS.paper.dark, least: 0.6, solid: RISTRETTO_GLASS.paper.dark },
  },
};

/**
 * The veil (D722; Mochi's sheet since z5, LK-4, D981): the lock's and the login screen's sheet, the whole
 * wallpaper frosted when the person reaches to sign in, under milk by day and true black by night, floored
 * for every word on it. Its floor reads the hardest ground within `floorReach` points of each pixel, so the
 * wallpaper's light and shade still show through (D822). Under Reduce Transparency it is its solid twin,
 * milk or black (LK-12). At rest the lock wears no veil: the wallpaper is sharp (LK-1).
 */
const VEIL = {
  blur: 30,
  saturation: 2,
  floorReach: 137,
  light: { tint: MILK, least: 0.62, solid: RISTRETTO_GLASS.milk },
  dark: { tint: BLACK, least: 0.5, solid: BLACK },
} as const;

/**
 * The lock's own materials (LK-6, LK-9, D982). While the lock is up nothing else shows, so the shell sends
 * these in place of thin, regular and paper (glass-style.ts) and the regular ones again before it unlocks.
 * Paper is the plates (the weather's and the cards'): the wallpaper frosted σ 20, saturation 1.6, under
 * milk or black from 0.35 or 0.15, floored for their words. Regular is the live card: the sheet's glass.
 * Thin is a face's bead: milk 0.62 or black 0.34. Their solid twins are LK-12's.
 */
const LOCKED: Readonly<Record<"thin" | "regular" | "paper", GlassMaterial>> = {
  thin: {
    blur: 20,
    saturation: 1.6,
    light: { tint: MILK, least: 0.62, solid: RISTRETTO_GLASS.milk },
    dark: { tint: BLACK, least: 0.34, solid: LEVELS.thin.dark.solid },
  },
  regular: {
    blur: 30,
    saturation: 2,
    light: { tint: MILK, least: 0.62, solid: RISTRETTO_GLASS.milk },
    dark: { tint: BLACK, least: 0.5, solid: LEVELS.thin.dark.solid },
  },
  paper: {
    blur: 20,
    saturation: 1.6,
    light: { tint: MILK, least: 0.35, solid: RISTRETTO_GLASS.milk },
    dark: { tint: BLACK, least: 0.15, solid: LEVELS.thin.dark.solid },
  },
};

/** The grain on every material: static, never animated, from one tile, so a smooth blur never bands. */
const GRAIN = {
  /** Its strength, grey ± this. */
  amount: 0.035,
  /** The tile's side, in points. */
  tile: 160,
} as const;

/**
 * The rim: none (D1380). It was a white line 1 pt inside every pane's edge, light from above (0.85 to 0.15 by day,
 * 0.28 to 0.06 by night); the owner: "why do we have a weird white line on frosted glass elements, it looks bad, let's
 * drop it". glass-style still carries a rim (the compositor's mechanism), so the shell sends it 0 wide and clear.
 */
const RIM = { width: 0 } as const;

/**
 * The hairline (Frost's "keel"): a black line just outside the edge, at this α, so the edge holds on any backdrop. It
 * is a pane's only edge now (D1381): never light, so it keeps a dark pane apart from a light backdrop and a grey
 * window without drawing the line the rim was.
 */
const HAIRLINE = { width: 0.5, light: 0.1, dark: 0.5 } as const;

/**
 * The floor: the tint's α is the least α, or the lowest that keeps every ground under the surface, against
 * every ink it names (GL-5), at `ratio` (words) or `glyphs` (marks) + `margin`, the grain at both
 * extremes, and on its fills too when words sit on them (D729). It rises at once and falls only after
 * `fallAfterMs` of stillness, easing over MOTION.base; the backdrop's tone goes to the client at most
 * every `toneEveryMs`. In battery saver it runs once per wallpaper.
 */
const FLOOR = { ratio: 4.5, glyphs: 3, margin: 0.15, fallAfterMs: 300, toneEveryMs: 120 } as const;

/** A fill inside glass (a tile, a field, a bubble, a card's choice): white at this α, laid on the glass. */
const FILL = { light: 0.55, dark: 0.1 } as const;

/**
 * The glass control edge (CO-6, D766): a button's, a field's or an off switch's edge on glass, Ristretto's text
 * at `light` in Light and white at `dark` in Dark, 3:1 on the floored ground. Ristretto's text is lighter than the
 * old ink, so Light's edge rose from 0.56 to 0.62 to keep 3:1 on every level's twin (D864).
 */
const EDGE = { light: 0.62, dark: 0.44 } as const;

/**
 * A selection on glass (CO-9): as on a window's ground, the chosen row's wash by day under the text and the
 * accent's deep tone by night under white, no bar. In a window without focus it is neutral: the text at
 * `unfocusedWash` (white by night), its words unchanged.
 */
const SELECTION = { unfocusedWash: 0.1 } as const;

/** The gap of the focus ring where it crosses something lit in the accent (KB-2, D763): onAccent, in points. */
const FOCUS_GAP = 1.5;

/** How deep glass goes (GL-2): a surface sees at most this many glass layers under it; one more is its solid twin. */
const DEPTH = { layers: 2 } as const;

/**
 * Where glass gives way (GL-3): all glass together keeps under `budgetMs` of a frame; after `misses`
 * missed budgets in a row the oldest layer is kept as it is, then turns to its solid twin.
 */
const BUDGET = { budgetMs: 1.5, misses: 2 } as const;

/** Glass frosting in (MO-4): its words fade in `wordsAfterMs` after the panel starts to open. */
const FROST = { wordsAfterMs: 40 } as const;

/**
 * A card on air (CO-12, D724 as corrected by D768, D844): its paper glass stays as off air; it glows faintly
 * in its own colour (a shadow 0 0 `blur` `spread`, its Light tone at `light`, its Dark tone at `dark`), and
 * the "Now" tag carries a dot of that colour. No stain, no lift, no ring, no flood.
 */
const ON_AIR = { blur: 30, spread: 3, light: 0.6, dark: 0.55 } as const;

/**
 * Frost, every number in one token (design.html "Glass" binds each): `levels` (`GLASS.levels.thin.blur`),
 * the `veil`, the lock's `locked` materials, the parts every level has, and the surfaces the glass rounds drew (`glass-surfaces.ts`).
 */
export const GLASS = {
  levels: LEVELS,
  veil: VEIL,
  locked: LOCKED,
  grain: GRAIN,
  rim: RIM,
  hairline: HAIRLINE,
  floor: FLOOR,
  depth: DEPTH,
  budget: BUDGET,
  frost: FROST,
  onAir: ON_AIR,
  fill: FILL,
  edge: EDGE,
  selection: SELECTION,
  focusGap: FOCUS_GAP,
  ...GLASS_SURFACES,
} as const;
