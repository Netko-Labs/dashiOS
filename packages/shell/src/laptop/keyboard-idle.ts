/**
 * Share the compositor's existing idle clock. The keyboard can go dark
 * during a movie. It never blanks the display or registers a second clock.
 */
import type { IdlePolicy } from "../idle.ts";
import type { ModeStore } from "../power/index.ts";
import type { SettingsStore } from "../settings-app/store.ts";
import type { LaptopStore } from "./store.ts";

export class KeyboardIdle {
  private previous: number | null = null;
  private dim = false;
  private running: Promise<void> | null = null;

  constructor(private readonly light: Pick<LaptopStore, "knob" | "set">) {}

  setIdle(idle: boolean): Promise<void> {
    this.dim = idle;
    this.running ??= this.update().finally(() => {
      this.running = null;
    });
    return this.running;
  }

  private async update(): Promise<void> {
    let dim: boolean;
    do {
      dim = this.dim;
      const value = this.light.knob("kbd-backlight")?.value;
      if (typeof value !== "number") return;
      if (dim && value > 0) {
        this.previous = value;
        if (!(await this.light.set("kbd-backlight", 0))) this.previous = null;
      } else if (!dim && this.previous !== null) {
        const restore = this.previous;
        this.previous = null;
        // A brightness change while away wins over our saved value.
        if (value === 0) await this.light.set("kbd-backlight", restore);
      }
    } while (dim !== this.dim);
  }
}

export function followKeyboardIdle(idle: IdlePolicy | null | undefined, store: LaptopStore, modes: ModeStore, settings: SettingsStore): () => void {
  if (!idle) return () => {};
  const lamp = new KeyboardIdle(store);
  const sync = () => {
    const power = settings.getSnapshot().data.power;
    const battery = modes.getSnapshot().effective?.column === "battery";
    const timeout = battery ? power.keyboardIdleBattery : power.keyboardIdlePlugged;
    void idle.watchKeyboard(timeout ?? 0, (dim) => void lamp.setIdle(dim));
  };
  const stopSettings = settings.subscribe(sync);
  const stopModes = modes.subscribe(sync);
  sync();
  return () => {
    stopSettings();
    stopModes();
    void idle.watchKeyboard(0, null);
  };
}
