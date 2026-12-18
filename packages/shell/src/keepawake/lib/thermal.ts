/**
 * How hot the processor is, and its hot mark, for the heat guard: read from
 * the kernel (no helper, no privilege). The temperature is the hottest of the
 * processor's sensors: hwmon's k10temp, zenpower and coretemp, and the
 * thermal zones named for the processor (x86_pkg_temp, TCPU, acpitz, cpu…).
 * The hot mark is the lowest `passive` or `hot` trip point those zones set
 * (between 60 and 110 °C, so a fan's trip or a bogus one doesn't count), else
 * a sensor's critical mark less 5 °C, else 95 °C.
 *
 * `DASHI_THERMAL` points it at a folder laid out as /sys/class (its
 * `thermal/` and `hwmon/`): a development VM has no sensors, and a made-up
 * one lets the guard be tried there.
 */

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

export const CLASS_ROOT = process.env.DASHI_THERMAL || "/sys/class";

/** When nothing says better. */
export const DEFAULT_HOT_C = 95;
const TRIP_RANGE = { min: 60, max: 110 } as const;
const CRIT_MARGIN_C = 5;

const PROCESSOR_ZONES = /^(x86_pkg_temp|TCPU|acpitz|cpu|soc|k10temp)/i;
const PROCESSOR_HWMON = new Set(["k10temp", "zenpower", "coretemp", "cpu_thermal"]);

export interface Heat {
  /** °C now. */
  temp: number;
  /** °C past which, for two minutes with the lid shut, it sleeps to cool down. */
  hot: number;
}

export interface ThermalFiles {
  list(dir: string): string[];
  read(path: string): string | null;
}

const realFiles: ThermalFiles = {
  list: (dir) => {
    try {
      return readdirSync(dir);
    } catch {
      return [];
    }
  },
  read: (path) => {
    try {
      return readFileSync(path, "utf8").trim();
    } catch {
      return null;
    }
  },
};

/** A millidegree reading as °C; null for anything odd. */
const celsius = (text: string | null): number | null => {
  if (text === null || !/^-?\d+$/.test(text)) return null;
  const value = Number(text) / 1000;
  return value > -50 && value < 150 ? value : null;
};

/** The processor's thermal zones: their temperatures and their passive or hot trip points. */
function zones(root: string, files: ThermalFiles): { temps: number[]; trips: number[] } {
  const temps: number[] = [];
  const trips: number[] = [];
  const dir = join(root, "thermal");
  for (const zone of files.list(dir).filter((name) => name.startsWith("thermal_zone"))) {
    const at = join(dir, zone);
    if (!PROCESSOR_ZONES.test(files.read(join(at, "type")) ?? "")) continue;
    const temp = celsius(files.read(join(at, "temp")));
    if (temp !== null) temps.push(temp);
    for (const entry of files.list(at).filter((name) => /^trip_point_\d+_type$/.test(name))) {
      const kind = files.read(join(at, entry));
      if (kind !== "passive" && kind !== "hot") continue;
      const trip = celsius(files.read(join(at, entry.replace(/_type$/, "_temp"))));
      if (trip !== null && trip >= TRIP_RANGE.min && trip <= TRIP_RANGE.max) trips.push(trip);
    }
  }
  return { temps, trips };
}

/** The processor's hwmon sensors: their temperatures, and their critical marks. */
function sensors(root: string, files: ThermalFiles): { temps: number[]; crits: number[] } {
  const temps: number[] = [];
  const crits: number[] = [];
  const dir = join(root, "hwmon");
  for (const hwmon of files.list(dir)) {
    const at = join(dir, hwmon);
    if (!PROCESSOR_HWMON.has(files.read(join(at, "name")) ?? "")) continue;
    for (const entry of files.list(at).filter((name) => /^temp\d+_input$/.test(name))) {
      const temp = celsius(files.read(join(at, entry)));
      if (temp !== null) temps.push(temp);
      const crit = celsius(files.read(join(at, entry.replace(/_input$/, "_crit"))));
      if (crit !== null && crit - CRIT_MARGIN_C >= TRIP_RANGE.min) crits.push(crit - CRIT_MARGIN_C);
    }
  }
  return { temps, crits };
}

/** The processor's heat now; null on a machine with no sensor to read. */
export function readHeat(root: string = CLASS_ROOT, files: ThermalFiles = realFiles): Heat | null {
  const zone = zones(root, files);
  const hwmon = sensors(root, files);
  const temps = [...zone.temps, ...hwmon.temps];
  if (temps.length === 0) return null;
  const marks = zone.trips.length > 0 ? zone.trips : hwmon.crits;
  return { temp: Math.max(...temps), hot: marks.length > 0 ? Math.min(...marks) : DEFAULT_HOT_C };
}
