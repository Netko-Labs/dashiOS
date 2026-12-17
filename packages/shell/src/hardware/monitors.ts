/**
 * External monitors over DDC/CI, through dashi-hardware (docs/hardware.md,
 * "Monitors"): `Displays()`, `SetDisplay(connector, a{sv})` and the
 * `DisplaysChanged` signal. The service checks every value against what the
 * monitor offers; this side only parses what it says and asks.
 *
 * A development run reads the monitors but never writes them
 * (`shadowMonitors`): what it sets is kept in memory.
 */

import { type Infer, int, lenientList, literal, maybe, nullable, obj, optional, record, str, union } from "@dashi/shape";
import { type BusLike, variant } from "../shared/dbus/index.ts";
import { HARDWARE, type HardwareBus } from "./client.ts";

const NAME = str({ min: 1, max: 64, safe: true });
const LEVEL = int({ min: 0, max: 0xffff });

const Range = obj({ value: LEVEL, min: LEVEL, max: LEVEL });
const Choice = obj({ value: LEVEL, choices: lenientList(LEVEL, { max: 64 }) });

const MonitorShape = obj(
  {
    connector: str({ min: 1, max: 32, pattern: /^[A-Za-z0-9-]+$/ }),
    card: optional(NAME),
    make: nullable(NAME),
    model: nullable(NAME),
    ddc: literal("probing", "ready", "none"),
    controls: record(union(Range, Choice), { max: 16 }),
  },
  { strict: false },
);

const DisplaysShape = obj({ displays: lenientList(MonitorShape, { max: 16 }) }, { strict: false });

/** One external monitor as the service sees it. */
export type Monitor = Infer<typeof MonitorShape>;

/** `Displays()`'s JSON, or null when it isn't that. */
export function parseDisplays(raw: unknown): Monitor[] | null {
  if (typeof raw !== "string") return null;
  try {
    return maybe(DisplaysShape, JSON.parse(raw))?.displays ?? null;
  } catch {
    return null;
  }
}

/** A monitor's name for people: its maker and model ("ASUS XG27JCEG"), else its connector. */
export function monitorName(monitor: Pick<Monitor, "make" | "model" | "connector">): string {
  return [monitor.make, monitor.model].filter((part) => part !== null).join(" ") || monitor.connector;
}

export interface MonitorsApi {
  /** Null without the helper. */
  displays(): Promise<Monitor[] | null>;
  /** The monitor with the values on their way, or null when refused. */
  setDisplay(connector: string, values: Readonly<Record<string, number>>): Promise<Monitor | null>;
  /** The monitors changed: one came, went, answered, or a write was read back. */
  onChanged(listener: (monitors: Monitor[]) => void): () => void;
}

/** The monitors through dashi-hardware on its bus. */
export function monitorsClient(link: HardwareBus): MonitorsApi {
  const call = async (member: string, signature?: string, body?: unknown[]): Promise<unknown[] | null> => {
    try {
      const bus: BusLike = await link.bus();
      return await bus.call({ ...HARDWARE, member, ...(signature ? { signature, body: body ?? [] } : {}) });
    } catch {
      return null;
    }
  };
  const listeners = new Set<(monitors: Monitor[]) => void>();
  let watching = false;
  return {
    displays: async () => parseDisplays((await call("Displays"))?.[0]),
    setDisplay: async (connector, values) => {
      const map = new Map(Object.entries(values).map(([name, value]) => [name, variant("i", Math.round(value))]));
      const reply = await call("SetDisplay", "sa{sv}", [connector, map]);
      return maybe(MonitorShape, parseJson(reply?.[0]));
    },
    onChanged: (listener) => {
      listeners.add(listener);
      if (!watching) {
        watching = true;
        link.onConnect(async (bus) => {
          await bus.subscribe(
            { type: "signal", sender: HARDWARE.destination, interface: HARDWARE.interface, member: "DisplaysChanged", path: HARDWARE.path },
            (message) => {
              const monitors = parseDisplays(message.body[0]);
              if (monitors) for (const each of [...listeners]) each(monitors);
            },
          );
        });
      }
      return () => listeners.delete(listener);
    },
  };
}

function parseJson(raw: unknown): unknown {
  if (typeof raw !== "string") return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/** Reads the monitors; keeps every write in memory (a development run must not touch the host's monitor). */
export function shadowMonitors(real: MonitorsApi): MonitorsApi {
  const written = new Map<string, Record<string, number>>();
  const apply = (monitor: Monitor): Monitor => {
    const values = written.get(monitor.connector);
    if (!values) return monitor;
    const controls = { ...monitor.controls };
    for (const [name, value] of Object.entries(values)) {
      const control = controls[name];
      if (control) controls[name] = { ...control, value };
    }
    return { ...monitor, controls };
  };
  return {
    displays: async () => (await real.displays())?.map(apply) ?? null,
    setDisplay: async (connector, values) => {
      written.set(connector, { ...written.get(connector), ...values });
      const monitor = (await real.displays())?.find((each) => each.connector === connector);
      return monitor ? apply(monitor) : null;
    },
    onChanged: (listener) => real.onChanged((monitors) => listener(monitors.map(apply))),
  };
}
