#!/usr/bin/env bun
// H23, Mochi's colour rules (docs/design.html CO-1, CO-4, CO-14, KB-2; decisions.md D831): every colour is
// Ristretto's, words and glyphs on a colour are white by night, and the focus ring's colour is the ring's alone.
//   retired-colour   a line names a colour the owner retired on 1 Dec: Kombu, the ingredients (ume, broth,
//                    moss) and their washes, the Tints, the Inks and the tally, the amber, the agents' old
//                    purple (#6E56CF, #8B76E8). Every file the design checks read (scripts/design-scan.ts),
//                    outside comments, but theme/ristretto.ts.
//   off-palette      a colour written in @dashi/ui's theme/ that is none of Ristretto's (RISTRETTO, its modes,
//                    neutrals, glass faces and Terminal's sixteen; white, black; any of them with an alpha
//                    byte) nor one of Frost's materials (DE-4).
//   black-on-colour  by night, words or a glyph darker than the colour they sit on, for each fill the theme
//                    gives words (scripts/design-ristretto.ts, `darkPairs`: the palette's, the controls', the
//                    amber, GTK's, every accent preset's, Ristretto's own).
//   focus-off-job    the focus ring's colour (focusRing, focus) as a fill, words or a glyph. An edge in it is a
//                    ring (Metal's focusRingColor, a field's focusBorderColor, the capsule's card's rim, the
//                    bar's ring): that is its job.
//   foreign-palette  another platform's system colours outside the GTK bridge.
// Each hit counts against its file, on its workstream's list, scripts/lists/h23/<W>.txt, which only shrinks:
// z2 (the kit and every module on Ristretto) empties them; then any hit fails.
// Run: bun scripts/check-design-colours.ts [--shrink] [--list]

import { join } from "node:path";
import { byWorkstream, listedCounts } from "./design-lists.ts";
import { allowedColours, darkPairs, isBlackOnColour, opaque, THEME_FILES } from "./design-ristretto.ts";
import { isScanned, THEME } from "./design-scan.ts";
import { type Counts, ROOT, read, repoFiles, report } from "./ratchet.ts";

export type ColorJob = "retired-colour" | "off-palette" | "black-on-colour" | "focus-off-job" | "foreign-palette";

export interface ColorHit {
  file: string;
  line: number;
  job: ColorJob;
  code: string;
}

/** The retired colours' names: Kombu, the ingredients, the Tints, the Inks and the tally, the amber. */
const RETIRED = new RegExp(
  `\\b(${[
    ...["isKombu", "KOMBU_SEED", "ume", "umeFill", "umeFillHover", "umeFillPressed", "umeWash", "broth", "brothWash", "moss"],
    ...["TINTS", "TINT_ORDER", "TINT_VALUES", "tintFor", "TintName", "FILE_TINTS", "ON_TINT", "onTint"],
    ...["INKS", "INK_NAMES", "INK_PAPER", "INK_RULE", "INK_TEXT", "inkHex", "inkTokens", "InkName", "InkTokens", "ON_INK", "TALLY", "tallyHex"],
    "AMBER",
  ].join("|")})\\b`,
);
/** The agents' old purple and its Dark step. */
const OLD_PURPLE = /#(6e56cf|8b76e8)\b/i;
const FOCUS = /\b(backgroundColor|hoverBackgroundColor|selectionColor|caretColor|color|fill|tint)\s*[:=]\s*\{?\s*[\w.]*\b(focusRing|focus)\b(?!Ring)/;
const FOREIGN = /#(30d158|34c759|007aff|ff3b30|ff9500|0a84ff|3584e4)\b/i;
const GTK_BRIDGE = ["packages/shell/src/shared/appearance/gtk-colors.ts", "packages/shell/src/appearance/lib/gtk-css.ts", THEME];
const HEX = /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3})\b/gi;

const isComment = (line: string): boolean => /^\s*(\/\/|\*|\/\*)/.test(line);

/**
 * H23's hits in one file, line by line. `allowed` is Ristretto's colours (allowedColours): with it, a colour
 * written in theme/ that is not one of them is off-palette; without it (a unit test), that part is skipped.
 */
export function colorJobs(file: string, text: string, allowed: ReadonlySet<string> = new Set()): ColorHit[] {
  const hits: ColorHit[] = [];
  const lines = text.split("\n");
  const hit = (line: number, job: ColorJob, code: string): void => {
    hits.push({ file, line, job, code: code.trim().slice(0, 110) });
  };
  const theme = file.startsWith(THEME);
  const source = file === THEME_FILES.ristretto;
  const bridge = GTK_BRIDGE.some((place) => file.startsWith(place));
  lines.forEach((line, index) => {
    if (isComment(line)) return;
    const at = index + 1;
    if (!source && (RETIRED.test(line) || OLD_PURPLE.test(line))) hit(at, "retired-colour", line);
    if (FOCUS.test(line)) hit(at, "focus-off-job", line);
    if (!bridge && FOREIGN.test(line)) hit(at, "foreign-palette", line);
    if (theme && !source && allowed.size > 0)
      for (const colour of line.match(HEX) ?? []) if (!allowed.has(opaque(colour) ?? "")) hit(at, "off-palette", `${colour} in ${line}`);
  });
  return hits;
}

export function colorHits(files: readonly string[], allowed: ReadonlySet<string>, text: (file: string) => string = read): ColorHit[] {
  return files.filter(isScanned).flatMap((file) => colorJobs(file, text(file), allowed));
}

/** The theme's pairs by night where words are darker than the colour under them, one hit each. */
export function blackOnColour(theme: unknown): ColorHit[] {
  return darkPairs(theme)
    .filter(isBlackOnColour)
    .map((pair) => ({ file: pair.file, line: 0, job: "black-on-colour" as const, code: `${pair.what}: ${pair.words} on ${pair.fill}` }));
}

if (import.meta.main) {
  const theme: unknown = await import(join(ROOT, "packages/dashi-ui/src/index.ts"));
  const hits = [...colorHits(repoFiles(), allowedColours(theme)), ...blackOnColour(theme)];
  if (process.argv.includes("--list")) {
    for (const each of hits) console.log(`${each.file}:${each.line}\t${each.job}\t${each.code}`);
    console.log(`(${darkPairs(theme).length} pairs read by night)`);
  }
  const found: Counts = new Map();
  for (const each of hits) found.set(each.file, (found.get(each.file) ?? 0) + 1);
  const header = [
    "# H23 (scripts/check-design-colours.ts): colours off Mochi's rules, per file (retired, off Ristretto, black on",
    "# colour by night, the focus colour off its ring, another platform's). Shrink-only; z2 empties every list:",
    "# fix the code (design.html CO-1, CO-14, KB-2), then `bun scripts/check-design-colours.ts --shrink`.",
  ];
  const outcomes = byWorkstream("h23", found, "colours off Mochi's rules", header);
  console.log(`check-design-colours: ${hits.length} off Mochi's colour rules; files listed per workstream: ${listedCounts(outcomes)}`);
  report("check-design-colours", outcomes);
}
