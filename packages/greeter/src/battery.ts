/** This computer's battery, from /sys/class/power_supply: its own only, not a wireless mouse's (`scope: Device`). */

import { readdir, readFile } from "node:fs/promises";
import { Store } from "./store.ts";

const POWER_SUPPLY = "/sys/class/power_supply";
/** Often enough that plugging the charger in shows while the person looks. */
const READ_EVERY_MS = 5000;

export type BatteryState = "charging" | "full" | "plugged" | "discharging";

export interface BatteryNow {
  percent: number;
  state: BatteryState;
}

/** One folder's files, trimmed; undefined where there is none. */
export interface PowerSupply {
  type?: string | undefined;
  scope?: string | undefined;
  present?: string | undefined;
  capacity?: string | undefined;
  status?: string | undefined;
}

const FILES = ["type", "scope", "present", "capacity", "status"] as const;

/** What the card says of these supplies, or null with no battery; several count as one, by their mean. */
export function batteryOf(supplies: readonly PowerSupply[]): BatteryNow | null {
  const own = supplies.filter(
    ({ type, scope, present, capacity }) => type === "Battery" && scope !== "Device" && present !== "0" && /^\d+$/.test(capacity ?? ""),
  );
  if (own.length === 0) return null;
  const percent = Math.min(100, Math.round(own.reduce((sum, { capacity }) => sum + Number(capacity), 0) / own.length));
  const has = (status: string): boolean => own.some((each) => each.status === status);
  if (has("Charging")) return { percent, state: "charging" };
  if (has("Discharging") || has("Unknown")) return { percent, state: "discharging" };
  return { percent, state: own.every((each) => each.status === "Full") ? "full" : "plugged" };
}

export async function readSupplies(root: string = POWER_SUPPLY): Promise<PowerSupply[]> {
  const names = await readdir(root).catch(() => []);
  const read = (name: string, file: string): Promise<string | undefined> =>
    readFile(`${root}/${name}/${file}`, "utf8").then(
      (text) => text.trim(),
      () => undefined,
    );
  return Promise.all(names.map(async (name) => Object.fromEntries(await Promise.all(FILES.map(async (file) => [file, await read(name, file)])))));
}

export class BatteryWatch extends Store<BatteryNow | null> {
  constructor(private readonly root: string = POWER_SUPPLY) {
    super(null);
  }

  /** Reads now and every few seconds; the returned function stops. */
  start(): () => void {
    void this.refresh();
    const timer = setInterval(() => void this.refresh(), READ_EVERY_MS);
    return () => clearInterval(timer);
  }

  async refresh(): Promise<void> {
    const next = batteryOf(await readSupplies(this.root));
    const now = this.get();
    if (next?.percent !== now?.percent || next?.state !== now?.state) this.set(next);
  }
}
