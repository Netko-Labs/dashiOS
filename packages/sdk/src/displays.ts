/**
 * External monitors over DDC/CI, as dashi-hardware says them (docs/hardware.md,
 * "Monitors"): the one parser for `Displays()`'s JSON and `SetDisplay`'s answer,
 * for the shell and for an applet with `hardware.displays` alike. The service
 * checks every value against what the monitor offers; this only reads what it
 * says, so a newer service's extra fields are skipped, never trusted.
 *
 *   {"displays": [{"connector": "DP-2", "card": "card1", "make": "ASUS", "model": "XG27JCEG",
 *     "ddc": "ready", "controls": {"brightness": {"value": 70, "min": 0, "max": 100},
 *                                  "input": {"value": 15, "choices": [17, 18, 15, 26]}}}]}
 */

import { type Infer, int, lenientList, literal, maybe, nullable, obj, optional, record, str, union } from "@dashios/schema";

/** dashi-hardware's name, object and interface on the system bus. */
export const DISPLAYS_BUS = { name: "dev.dashi.Hardware1", path: "/dev/dashi/Hardware1", interface: "dev.dashi.Hardware1" } as const;

const NAME = str({ min: 1, max: 64, safe: true });
const LEVEL = int({ min: 0, max: 0xffff });

/** A control that takes any value from `min` to `max` (brightness, contrast, volume). */
const RangeShape = obj({ value: LEVEL, min: LEVEL, max: LEVEL });
/** A control that takes one of the monitor's own numbers (input, picture mode, colour preset). */
const ChoiceShape = obj({ value: LEVEL, choices: lenientList(LEVEL, { max: 64 }) });

export const MonitorShape = obj(
  {
    connector: str({ min: 1, max: 32, pattern: /^[A-Za-z0-9-]+$/ }),
    card: optional(NAME),
    make: nullable(NAME),
    model: nullable(NAME),
    /** `probing` while it is being asked, `ready` once it answered, `none` when it doesn't speak DDC/CI. */
    ddc: literal("probing", "ready", "none"),
    controls: record(union(RangeShape, ChoiceShape), { max: 16 }),
  },
  { strict: false },
);

const DisplaysShape = obj({ displays: lenientList(MonitorShape, { max: 16 }) }, { strict: false });

/** One external monitor as dashi-hardware sees it. */
export type Monitor = Infer<typeof MonitorShape>;
export type MonitorControl = Monitor["controls"][string];
export type RangeControl = Infer<typeof RangeShape>;
export type ChoiceControl = Infer<typeof ChoiceShape>;

/** Whether a control is a range (it has a `max`) rather than a list of choices. */
export const isRange = (control: MonitorControl): control is RangeControl => "max" in control;

function json(raw: unknown): unknown {
  if (typeof raw !== "string") return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/** `Displays()`'s JSON (or `DisplaysChanged`'s), or null when it isn't that. */
export function parseDisplays(raw: unknown): Monitor[] | null {
  return maybe(DisplaysShape, json(raw))?.displays ?? null;
}

/** `SetDisplay`'s answer: the monitor with the values on their way, or null. */
export function parseMonitor(raw: unknown): Monitor | null {
  return maybe(MonitorShape, json(raw));
}

/** A monitor's name for people: its maker and model ("ASUS XG27JCEG"), else its connector. */
export function monitorName(monitor: Pick<Monitor, "make" | "model" | "connector">): string {
  return [monitor.make, monitor.model].filter((part) => part !== null).join(" ") || monitor.connector;
}
