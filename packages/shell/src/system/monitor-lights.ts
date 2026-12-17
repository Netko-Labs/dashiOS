/**
 * The external screens Dashi can dim: each monitor that answers DDC/CI and
 * offers brightness (hardware/monitors.ts). The brightness keys step the one
 * the person is on, Control Center and Settings › Displays slide them. A
 * monitor's 0 is its dimmest, never off (the built-in panel's 0 is its
 * backlight off: brightness.ts).
 */

import type { Monitor, MonitorsApi } from "../hardware/index.ts";
import { monitorName } from "../hardware/index.ts";
import { steppedValue } from "./brightness.ts";

/** A screen that can be dimmed over DDC/CI. */
export interface ScreenLight {
  /** The connector, as the compositor names the screen ("DP-2"). */
  connector: string;
  /** For people: maker and model ("ASUS XG27JCEG"). */
  name: string;
  /** 0 to 1. */
  level: number;
  /** The monitor's own top value. */
  max: number;
}

function lightOf(monitor: Monitor): ScreenLight | null {
  const brightness = monitor.controls.brightness;
  if (monitor.ddc !== "ready" || !brightness || !("max" in brightness) || brightness.max <= 0) return null;
  return { connector: monitor.connector, name: monitorName(monitor), level: Math.min(brightness.value / brightness.max, 1), max: brightness.max };
}

const clamp = (level: number): number => Math.min(Math.max(level, 0), 1);

export class MonitorLights {
  private lights: ScreenLight[] = [];
  private readonly listeners = new Set<() => void>();
  private loaded: Promise<void> | null = null;

  constructor(private readonly api: MonitorsApi | null) {}

  /** Reads the monitors and follows them; returns what stops following. */
  start(): () => void {
    const stop = this.api?.onChanged((monitors) => this.take(monitors)) ?? (() => {});
    void this.load();
    return stop;
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getSnapshot = (): readonly ScreenLight[] => this.lights;

  /** The screen on `connector`, if Dashi can dim it. */
  lightOf(connector: string | undefined): ScreenLight | null {
    return connector === undefined ? null : (this.lights.find((light) => light.connector === connector) ?? null);
  }

  /** Sets `connector`'s brightness to `level` (0..1): shown at once, written by the service (which keeps only the newest). */
  setLevel(connector: string, level: number): void {
    const light = this.lightOf(connector);
    if (!light || !this.api) return;
    const value = Math.round(clamp(level) * light.max);
    this.put({ ...light, level: value / light.max });
    void this.api.setDisplay(connector, { brightness: value });
  }

  /** One key step brighter or dimmer on `connector`; its new level, or null when Dashi can't dim it. */
  async step(connector: string, direction: "up" | "down"): Promise<number | null> {
    if (this.lights.length === 0) await this.load();
    const light = this.lightOf(connector);
    if (!light) return null;
    const value = steppedValue({ name: connector, value: Math.round(light.level * light.max), max: light.max }, direction);
    this.setLevel(connector, value / light.max);
    return value / light.max;
  }

  private load(): Promise<void> {
    this.loaded ??= (this.api?.displays() ?? Promise.resolve(null)).then((monitors) => {
      this.loaded = null;
      if (monitors) this.take(monitors);
    });
    return this.loaded;
  }

  private take(monitors: readonly Monitor[]): void {
    this.lights = monitors.flatMap((monitor) => lightOf(monitor) ?? []);
    this.emit();
  }

  private put(light: ScreenLight): void {
    this.lights = this.lights.map((each) => (each.connector === light.connector ? light : each));
    this.emit();
  }

  private emit(): void {
    for (const listener of [...this.listeners]) listener();
  }
}
