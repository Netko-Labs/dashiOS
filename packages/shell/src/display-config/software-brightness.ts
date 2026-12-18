/** Extra dimming on laptop panels, independent of hardware brightness and
 * Night Shift. A neutral gain is 100%. It never blanks a screen. */
import { isBuiltIn } from "@dashi/ui";
import type { Compositor } from "../compositor/index.ts";

export const SOFTWARE_BRIGHTNESS = { min: 25, max: 100, step: 1 } as const;

export function isSoftwareBrightness(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= SOFTWARE_BRIGHTNESS.min && value <= SOFTWARE_BRIGHTNESS.max;
}

type Levels = Readonly<Record<string, { softwareBrightness?: number }>>;

/** The compositor forgets a connector's local gamma when it goes away. Restore
 * it on reconnect, and only to an output that accepted a hardware ramp. */
export function followSoftwareBrightness(
  host: Pick<Compositor, "outputs" | "gamma" | "on">,
  read: () => Levels,
  subscribe: (listener: () => void) => () => void,
): () => void {
  let stopped = false;
  let last = "";
  let generation = 0;
  const active = new Set<string>();
  let pending = Promise.resolve();
  const refresh = (force: boolean) => {
    const wanted = new Map<string, number>();
    for (const [name, entry] of Object.entries(read())) {
      const level = entry.softwareBrightness;
      if (isBuiltIn(name) && isSoftwareBrightness(level) && level < SOFTWARE_BRIGHTNESS.max) wanted.set(name, level);
    }
    const stamp = JSON.stringify([...wanted]);
    if (!force && stamp === last) return;
    last = stamp;
    const revision = ++generation;
    if (!wanted.size && !active.size) return;
    pending = pending
      .then(async () => {
        if (stopped || generation !== revision) return;
        const outputs = await host.outputs();
        for (const { name, enabled, gammaSupported } of outputs) {
          if (stopped || generation !== revision) return;
          if (!enabled || !gammaSupported || (!wanted.has(name) && !active.has(name))) continue;
          const factor = (wanted.get(name) ?? SOFTWARE_BRIGHTNESS.max) / 100;
          // Remember a pending write too, so a reset while it is in flight
          // cannot leave the screen dim.
          active.add(name);
          await host.gamma({ output: name, red: factor, green: factor, blue: factor });
          if (factor === 1) active.delete(name);
        }
      })
      .catch((error) => {
        last = "";
        console.warn("dashi-shell: unable to set software brightness", error);
      });
  };
  const stopSettings = subscribe(() => refresh(false));
  const stopScreens = host.on((event) => {
    if (event.event === "outputs-changed") refresh(true);
  });
  refresh(true);
  return () => {
    stopped = true;
    stopSettings();
    stopScreens();
  };
}
