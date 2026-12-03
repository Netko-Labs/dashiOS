/**
 * Dashi's bowl, drawn once (M6, decisions.md D1191; the brand's mock-signs, mock-welcome and the delight
 * mock-empty): the Setup icon's symbolic (`setup.dashicon`'s `symbolic.svg`) on the 16 grid by the Mochi glyph
 * rule, as two glyphs, the bowl and its steam, so each can take its own colour. Steam is "something is
 * simmering": Keep Awake on (the steam lit), an app holding the computer awake (the steam faint), off (an empty
 * bowl); an empty bowl is also "nothing here" (`EmptyState`'s `bowl`, drawn bigger and from a little above, its
 * hollow showing: `EmptyBowl`). `BOWL_STEAM` is the two in one colour, for a white glyph on a knob.
 */

import { type Pulse, Svg, View } from "@mirinjs/metal";
import { OPACITY, type RistrettoName, toneOf, useDark } from "./theme/index.ts";

const svg = (body: string): string => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16">${body}</svg>`;

const BOWL_PATH = "M1.75 8.75H14.25A6.25 5.5 0 0 1 1.75 8.75Z";
const STEAM_PATH = "M5.25 6.5C4.25 5.6 6.25 4.6 5.25 3.25M8 6.5C7 5.4 9 4.2 8 2.25M10.75 6.5C9.75 5.6 11.75 4.6 10.75 3.25";
const steam = `<path d="${STEAM_PATH}" stroke="#000" stroke-width="1.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
const bowl = `<path d="${BOWL_PATH}" fill="#000"/>`;

/** The bowl alone: empty (Keep Awake off; nothing here). */
export const BOWL = svg(bowl);
/** The steam alone, over `BOWL` in its own colour. */
export const STEAM = svg(steam);
/** The bowl and its steam in one colour (a knob's white, a Settings row's tile). */
export const BOWL_STEAM = svg(bowl + steam);

/** How much steam: lit (on), faint (something else keeps it warm), none (an empty bowl). */
export type Steam = "lit" | "faint" | "none";

/** The colour the bowl's steam takes: rosewater, the broth's blush (the Setup icon's), as a glyph on its ground. */
export const STEAM_COLOUR: RistrettoName = "rosewater";

/**
 * The empty bowl a place that has nothing shows (`EmptyState`'s `bowl`; the delight mock-empty): seen a little from
 * above, so its hollow shows; the rim an ellipse, the body a shallow half under it, the whole centred on the grid.
 * Too fine for the bar's 15, where the flat `BOWL` stays.
 */
export const EMPTY_BOWL = svg('<path d="M1.5 6.25A6.5 1.75 0 0 1 14.5 6.25A6.5 5.25 0 0 1 1.5 6.25Z" fill="#000"/>');
/** Its hollow: the rim's ellipse, a hair inside it, over `EMPTY_BOWL` in its own colour. */
export const HOLLOW = svg('<path d="M2.1 6.25A5.9 1.3 0 0 1 13.9 6.25A5.9 1.3 0 0 1 2.1 6.25Z" fill="#000"/>');

/** The empty bowl's colours: the body in rosewater's tone for the mode, the hollow lighter by day and deeper by night. */
export function emptyBowlColours(dark: boolean): { body: string; hollow: string } {
  return dark
    ? { body: toneOf(STEAM_COLOUR, true).mark, hollow: toneOf(STEAM_COLOUR, false).ink }
    : { body: toneOf(STEAM_COLOUR, false).mark, hollow: toneOf(STEAM_COLOUR, true).mark };
}

/** The empty bowl at `size`, its hollow showing: nothing here yet. */
export function EmptyBowl({ size, testID }: { size: number; testID?: string }) {
  const { body, hollow } = emptyBowlColours(useDark());
  return (
    <View testID={testID} style={{ width: size, height: size }}>
      <Svg markup={EMPTY_BOWL} size={size} color={body} />
      <View style={{ position: "absolute", left: 0, top: 0 }}>
        <Svg markup={HOLLOW} size={size} color={hollow} />
      </View>
    </View>
  );
}

/**
 * The bowl at `size`, its steam over it: the bowl in `ink` (the words' colour where it stands), the steam in
 * rosewater's glyph tone (by day deepened until it holds 3:1 on white, by night its Dark tone), or `steamInk`.
 */
export function Bowl({
  size,
  ink,
  steam: amount = "lit",
  steamInk,
  breath,
  testID,
}: {
  size: number;
  ink: string;
  steam?: Steam;
  steamInk?: string;
  /** The steam breathes on the one heartbeat (`BREATH`, M3), where the host can: what is kept warm is alive. */
  breath?: Pulse;
  testID?: string;
}) {
  const dark = useDark();
  const steamColour = steamInk ?? toneOf(STEAM_COLOUR, dark).glyph;
  return (
    <View testID={testID} style={{ width: size, height: size }}>
      <Svg markup={BOWL} size={size} color={ink} />
      {amount !== "none" && (
        <View testID={testID ? `${testID}:steam` : undefined} {...(breath ? { pulse: breath } : {})} style={{ position: "absolute", left: 0, top: 0 }}>
          <Svg markup={STEAM} size={size} color={steamColour} {...(amount === "faint" ? { opacity: OPACITY.half } : {})} />
        </View>
      )}
    </View>
  );
}
