/**
 * What Keep Awake remembers, settings.json `keepAwake` (Settings › Battery &
 * power, its group under the timers): the length it turns on for, the lid
 * option (off until turned on, then remembered), how long it may stay shut on
 * battery, and whether the bar shows it while off. The fields' shapes are the
 * settings store's check before it writes (settings-app/sections.ts).
 */

import { bool, literal, type Shape } from "@dashios/schema";
import { BAR_SHOWS, KEEP_AWAKE_LENGTHS, type KeepAwakeLength, type KeepAwakeSection, type KeepAwakeSettings, LID_LIMITS, type LidLimit } from "./types.ts";

export const KEEP_AWAKE_FIELDS = {
  length: literal(...KEEP_AWAKE_LENGTHS),
  lid: bool(),
  limit: literal(...LID_LIMITS),
  bar: literal(...BAR_SHOWS),
} satisfies { [K in keyof KeepAwakeSection]-?: Shape<NonNullable<KeepAwakeSection[K]>> };

/** The defaults (the design's): until turned off, the lid option off, 2 hours shut on battery, always in the bar. */
export const KEEP_AWAKE_DEFAULTS: KeepAwakeSettings = { length: "until-off", lid: false, limit: "2h", bar: "always" };

export const keepAwakeSettings = (section: KeepAwakeSection | undefined): KeepAwakeSettings => ({ ...KEEP_AWAKE_DEFAULTS, ...section });

/** How long a length keeps it on, in ms; null: until turned off. */
export function lengthMs(length: KeepAwakeLength): number | null {
  if (length === "hour") return 3_600_000;
  if (length === "two-hours") return 7_200_000;
  return null;
}

/** How long it may stay shut on battery, in ms; null: no limit. */
export function limitMs(limit: LidLimit): number | null {
  if (limit === "none") return null;
  return Number.parseInt(limit, 10) * 3_600_000;
}

/** "2 hours", "1 hour": the limit in the guard's words. */
export function limitWords(limit: LidLimit): string {
  if (limit === "none") return "no limit";
  const hours = Number.parseInt(limit, 10);
  return `${hours} ${hours === 1 ? "hour" : "hours"}`;
}
