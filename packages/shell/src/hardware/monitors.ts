/**
 * External monitors over DDC/CI, through dashi-hardware (docs/hardware.md,
 * "Monitors"): `Displays()`, `SetDisplay(connector, a{sv})` and the
 * `DisplaysChanged` signal. The service checks every value against what the
 * monitor offers; this side only parses what it says and asks.
 *
 * A development run reads the monitors but never writes them
 * (`shadowMonitors`): what it sets is kept in memory.
 */

// The one parser of what the service says is @dashi/applet's (displays.ts), which applets with `hardware.displays` use too.
import { type Monitor, parseDisplays, parseMonitor } from "@dashi/applet";
import { type BusLike, variant } from "../shared/dbus/index.ts";
import { HARDWARE, type HardwareBus } from "./client.ts";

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
      return parseMonitor(reply?.[0]);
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
