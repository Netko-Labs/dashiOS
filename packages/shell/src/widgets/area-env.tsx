/**
 * The env every widget reads, made once per surface (the area, the lock screen, Glance). The cards are paper
 * glass and print in Ristretto (CO-11): no colour takes a step on glass, the floor counts their inks (GL-5),
 * on the lock too (D807).
 */

import { useMemo } from "react";
import { useWidgetColours } from "../shared/inks/index.ts";
import { useClockPrefs, useMinuteClock, usesHour24 } from "../shared/time/index.ts";
import { useTally } from "../tally/index.ts";
import type { WidgetEnv } from "./env.tsx";
import type { WidgetHub } from "./hub.ts";
import { useSource } from "./lib/data.ts";
import type { Placement } from "./types.ts";

export function useWidgetEnvFor(
  hub: WidgetHub | null,
  options: { locked: boolean; placements: readonly Placement[]; open: WidgetEnv["open"]; dark?: boolean },
): WidgetEnv {
  const now = useMinuteClock().getTime();
  const prefs = useClockPrefs();
  const tally = useTally();
  const colours = useWidgetColours(options.dark === undefined ? {} : { dark: options.dark });
  const kinds = options.placements.map((each) => each.kind).join(",");
  const timers = useSource(hub?.timers, []);
  const last = timers.at(-1);
  const inlineTimer = last && !options.locked && options.placements.some((p) => p.kind === "timer" && p.size === "small") ? `timer:${last.id}` : null;
  return useMemo(
    () => ({
      hub,
      now,
      hour24: usesHour24(prefs),
      tally,
      colours,
      locked: options.locked,
      inlineTimer,
      placedKinds: kinds === "" ? [] : kinds.split(","),
      open: options.open,
    }),
    [hub, now, prefs, tally, colours, options.locked, inlineTimer, kinds, options.open],
  );
}

/** The person's widgets, from the hub's store. */
export function usePlacements(hub: WidgetHub | null): readonly Placement[] {
  return useSource(hub?.store, []);
}
