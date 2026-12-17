/**
 * The screens' modes for applets (protocol 7, docs/applets.md "Version 7:
 * the screens"). An applet with `hardware.displays` hears each screen's
 * connector, pixels, refresh and scale after the welcome and whenever the
 * screens change, so a monitor's applet can say what the monitor runs at
 * ("5120 × 2880 · 75 Hz") without asking the compositor, which it may not.
 * Read from `outputs`, as Settings › Displays reads them.
 */

import type { Manifest, ScreenMode } from "@dashi/applet";
import type { Compositor, Output } from "../../compositor/index.ts";

/** Panels that are the laptop's own: never DDC/CI, never another applet's monitor. */
const BUILT_IN = /^(eDP|LVDS|DSI)-/;

/** The screens that show something, as the wire carries them. Pure. */
export function screenModes(outputs: readonly Output[]): ScreenMode[] {
  return outputs.flatMap((output) =>
    output.enabled && output.mode
      ? [
          {
            output: output.name,
            width: output.mode.width,
            height: output.mode.height,
            refreshHz: Math.round(output.mode.refreshMhz / 10) / 100,
            scale: output.scale,
            builtIn: BUILT_IN.test(output.name),
          },
        ]
      : [],
  );
}

/** Whether a manifest may hear the screens: it reaches the monitors (`hardware.displays`). */
export const mayHearScreens = (manifest: Manifest | null | undefined): boolean =>
  manifest?.permissions.some((permission) => permission.kind === "hardware" && permission.scope === "displays") ?? false;

/** The applets' end of the compositor's screens: read on first need, again on `outputs-changed`. */
export class AppletScreens {
  private modes: ScreenMode[] | null = null;
  private readonly listeners = new Set<() => void>();
  private stopEvents: (() => void) | null = null;

  constructor(private readonly compositor: Pick<Compositor, "outputs" | "on">) {}

  /** What the compositor said last; null before it has. */
  state(): ScreenMode[] | null {
    return this.modes;
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    if (!this.stopEvents) {
      this.stopEvents = this.compositor.on((event) => {
        if (event.event === "outputs-changed") void this.read();
      });
      void this.read();
    }
    return () => {
      this.listeners.delete(listener);
      if (this.listeners.size > 0) return;
      this.stopEvents?.();
      this.stopEvents = null;
    };
  }

  private async read(): Promise<void> {
    try {
      this.modes = screenModes(await this.compositor.outputs());
    } catch (error) {
      console.error("dashi-shell: applets: could not read the screens:", error);
      return;
    }
    for (const listener of [...this.listeners]) listener();
  }
}

/** One connection's side: the screens now (once known) and on every change, each state once. */
export function attachScreens(screens: Pick<AppletScreens, "state" | "subscribe">, send: (modes: ScreenMode[]) => void): () => void {
  let last = "";
  const tell = (): void => {
    const modes = screens.state();
    if (!modes) return;
    const line = JSON.stringify(modes);
    if (line === last) return;
    last = line;
    send(modes);
  };
  const stop = screens.subscribe(tell);
  tell();
  return stop;
}
