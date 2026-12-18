// The measure tokens (theme/measures.ts, TK-1) and the colour sets moved into the theme (CO-5):
// the scales are design.html's, text size scales type through one reader, and every set holds its
// contrast in both modes.
import { describe, expect, test } from "bun:test";
import {
  CAPSULE,
  CAPTURE_AREA,
  contrastRatio,
  controlPalette,
  DARK_CONTROLS,
  darkColors,
  FILE_COLOURS,
  FILE_ICONS,
  INK_TILE,
  isRistrettoName,
  LIGHT_CONTROLS,
  lightColors,
  MOTION,
  ON_AGENT,
  ON_COLOUR,
  ON_DANGER,
  OPACITY,
  onOf,
  PERSONA_COLORS,
  RADIUS,
  RISTRETTO,
  RISTRETTO_TERMINAL,
  SHADOW,
  SHADOW_REACH,
  SPACE,
  scaleType,
  TERMINAL,
  TONE_ORDER,
  TYPE,
  toneFor,
  toneOf,
  typeAt,
} from "../src/index.ts";

describe("the scales are design.html's", () => {
  test("TY-1: the app row, the panel row and the named sizes, no others", () => {
    const { panel, widget, ...app } = TYPE;
    expect(Object.values(app).map((role) => role.size)).toEqual([11, 12, 13, 15, 17, 20, 28]);
    expect(Object.values(panel).map((role) => role.size)).toEqual([10.5, 11.5, 12.5, 13.5, 18]);
    expect(Object.values(widget).map((role) => role.size)).toEqual([9.5, 10.5, 12.5]);
    for (const role of [...Object.values(app), ...Object.values(panel)]) expect(role.line).toBeGreaterThan(role.size);
  });
  test("TK-1: spacing, radii, shadows, opacity and motion", () => {
    expect(Object.values(SPACE)).toEqual([1, 2, 4, 6, 8, 10, 12, 14, 16, 20, 24]);
    expect([RADIUS.thumb, RADIUS.check, RADIUS.row, RADIUS.control, RADIUS.card, RADIUS.sheet]).toEqual([2, 4, 5, 7, 10, 12]);
    // A menu is 12, as the Mochi frames draw it (D1005).
    expect([RADIUS.menu, RADIUS.panelCard, RADIUS.panel, RADIUS.capsuleCard, RADIUS.dock, RADIUS.icon]).toEqual([12, 24, 28, 17.5, 20, 10.5]);
    // RA-2: a listing panel's rows nest inside it, 4 in from its 14 (the Mochi launcher's 9 inside 4).
    expect([RADIUS.panelList, RADIUS.panelRow]).toEqual([14, 9]);
    expect(RADIUS.panelRow + SPACE.xs).toBeLessThanOrEqual(RADIUS.panelList);
    expect(Object.values(SHADOW).sort()).toEqual(["lg", "sm", "xl"]);
    // xl's reach past its box, from Metal's preset: its far layer is 20 down, spread −5, σ 25; two σ past that shape.
    const { above, side, below }: { above: number; side: number; below: number } = SHADOW_REACH.xl;
    expect({ above, side, below }).toEqual({ above: 2 * 25 - 20 - 5, side: 2 * 25 - 5, below: 20 - 5 + 2 * 25 });
    expect(Object.values(OPACITY)).toEqual([0.4, 0.5, 0.6, 0.75, 0.85]);
    expect(MOTION.step).toBe(80);
    expect(MOTION.long).toBe(300);
  });
});

describe("text size scales every role through one reader", () => {
  test("1 is TYPE itself, and halves stay halves", () => {
    expect(typeAt(1)).toBe(TYPE);
    expect(scaleType(10.5, 1)).toBe(10.5);
    expect(scaleType(13, 1.15)).toBe(15);
    expect(typeAt(1.5).body).toEqual({ size: 19.5, line: 25.5 });
    expect(typeAt(1.3).panel.name.size).toBe(17.5);
    expect(typeAt(1.3)).toBe(typeAt(1.3));
  });
});

describe("one on per mode (CO-2)", () => {
  test("the panel look's on is the accent's selection under onAccent, in Light and Dark", () => {
    expect(onOf(lightColors)).toEqual({ on: LIGHT_CONTROLS.on, onInk: LIGHT_CONTROLS.onInk });
    expect(onOf(darkColors)).toEqual({ on: DARK_CONTROLS.on, onInk: DARK_CONTROLS.onInk });
    expect(contrastRatio(DARK_CONTROLS.onInk, DARK_CONTROLS.on)).toBeGreaterThanOrEqual(4.5);
    // Control Center's off tile in Dark: the on fill still reads as a fill (3:1).
    expect(contrastRatio(DARK_CONTROLS.on, DARK_CONTROLS.off)).toBeGreaterThanOrEqual(3);
  });
  test("a picked accent reaches the panel look as it reaches every kit", () => {
    const pink = controlPalette(false, "pink");
    expect(pink.on).not.toBe(LIGHT_CONTROLS.on);
    expect(contrastRatio(pink.onInk, pink.on)).toBeGreaterThanOrEqual(4.5);
    expect(controlPalette(true, null)).toBe(DARK_CONTROLS);
  });
  test("a slider fills with white by day and milk by night, under the day's text (D841): paper, not a colour", () => {
    expect(contrastRatio(LIGHT_CONTROLS.fillInk, LIGHT_CONTROLS.fill)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(DARK_CONTROLS.fillInk, DARK_CONTROLS.fill)).toBeGreaterThanOrEqual(4.5);
  });
});

describe("Ristretto by job (tones.ts, CO-14, CO-16)", () => {
  test("every colour's fill and wash carry white by night, its fill white by day, its tile a white glyph", () => {
    for (const name of Object.keys(RISTRETTO) as (keyof typeof RISTRETTO)[]) {
      const day = toneOf(name, false);
      const night = toneOf(name, true);
      expect(contrastRatio(ON_COLOUR, day.fill)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(ON_COLOUR, night.fill)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(night.onWash, night.wash)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(ON_COLOUR, night.tile)).toBeGreaterThanOrEqual(3);
      expect([night.mark, night.ink, day.mark, day.ink]).toEqual([
        RISTRETTO[name].dark,
        RISTRETTO[name].ink.dark,
        RISTRETTO[name].light,
        RISTRETTO[name].ink.light,
      ]);
    }
  });
  test("colour that tells things apart takes CO-16's order, the same pick for the same key", () => {
    expect(TONE_ORDER.slice(0, 5)).toEqual(["blue", "red", "green", "peach", "mauve"]);
    expect(new Set(TONE_ORDER).size).toBe(14);
    expect(toneFor("Firefox")).toBe(toneFor("Firefox"));
    expect((TONE_ORDER as readonly string[]).includes(toneFor("Steam"))).toBe(true);
    expect([isRistrettoName("sky"), isRistrettoName("wakame")]).toEqual([true, false]);
  });
});

describe("the sets moved into the theme hold their contrast", () => {
  test("words on a fill: red that destroys, the agents' mauve, the capture's chips, a terminal tool's smoke tile", () => {
    for (const colors of [lightColors, darkColors]) {
      expect(contrastRatio(ON_DANGER, colors.danger)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(ON_AGENT, colors.agent)).toBeGreaterThanOrEqual(4.5);
    }
    expect(contrastRatio(CAPTURE_AREA.labelInk, CAPTURE_AREA.labelGround)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(ON_COLOUR, INK_TILE)).toBeGreaterThanOrEqual(4.5);
  });
  test("Terminal's sixteen are Ristretto's (D854): the ground white by day and black by night, the cursor rosewater", () => {
    for (const mode of ["light", "dark"] as const) {
      const set = TERMINAL[mode];
      expect(set.ansi).toEqual([...RISTRETTO_TERMINAL[mode].normal, ...RISTRETTO_TERMINAL[mode].bright]);
      expect(contrastRatio(set.ink, set.ground)).toBeGreaterThanOrEqual(7);
      expect(set.cursor).toBe(RISTRETTO_TERMINAL[mode].cursor);
    }
    expect([TERMINAL.light.ground, TERMINAL.dark.ground]).toEqual(["#FFFFFF", "#000000"]);
  });
  test("the persona's six carry white words (D857), and the capsule's own inks read", () => {
    expect(PERSONA_COLORS.map((colour) => colour.id)).toEqual(["mauve", "blue", "teal", "green", "maroon", "peach"]);
    for (const colour of PERSONA_COLORS) expect(contrastRatio(ON_COLOUR, colour.fill)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(CAPSULE.white, CAPSULE.dashiFill)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(CAPSULE.white, CAPSULE.ink)).toBeGreaterThanOrEqual(7);
    expect(contrastRatio(CAPSULE.ink, CAPSULE.paper)).toBeGreaterThanOrEqual(7);
    // The check is a glyph (CO-6: 3:1).
    expect(contrastRatio(CAPSULE.okOnPaper, CAPSULE.paper)).toBeGreaterThanOrEqual(3);
    expect(contrastRatio(CAPSULE.okOnInk, CAPSULE.ink)).toBeGreaterThanOrEqual(3);
  });
  test("a file's category wears a Ristretto colour (D853): its Light tone by day, its Dark tone by night", () => {
    for (const [category, name] of Object.entries(FILE_COLOURS) as [keyof typeof FILE_COLOURS, keyof typeof RISTRETTO][]) {
      expect(FILE_ICONS.light.glyphs[category]).toBe(RISTRETTO[name].light);
      expect(FILE_ICONS.dark.glyphs[category]).toBe(RISTRETTO[name].dark);
    }
  });
});
