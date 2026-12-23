/**
 * How glass looks and where it gives way (design.html "Glass", GL-1 to GL-3; decisions.md D730 to
 * D749): the shell decides, the compositor draws. Frost's numbers come from `@dashios/ui`'s `GLASS` for
 * the mode the person is in (`glassStyle`, the kit's), and go to dashi-comp as `glass-style` whenever the mode or a
 * fallback changes:
 * - Reduce Transparency (Settings › Appearance, `appearance.reduceTransparency`): every level is its
 *   solid twin, hairlines kept (GL-3; glass has no rim, D1380);
 * - battery saver (the low-power mode): the wallpaper only, blurred once and kept (x-ray; D723), while
 *   Settings › Battery › Lighter glass on battery saver is on (`appearance.lighterGlassOnSaver`, D729);
 * - Tint glass with the wallpaper (`appearance.tintGlass`, GL-4) off: every level's saturation is 1;
 * - a GPU that can't frost (`{frosted: false}`): the compositor draws no glass, and clients paint their
 *   own fills (dashi_glass_v1 `drawing(none)`); `frosted` says so to the shell's own surfaces;
 * - the lock up (`locked`): thin, regular and paper are the lock's own (`GLASS.locked`: its beads, its live
 *   card, its plates), since nothing else shows then; the session's come back before it unlocks (D982);
 * - Increase contrast (`appearance.increaseContrast`, D1162): every pane's hairline is the glass control edge, 1 pt
 *   wide, which holds 3:1 on the pane and on what is behind it (the Dock over a white window, the snap preview over
 *   one, a widget or a lock card over a photo), where the keel's black at 10 % held 1.0 to 1.5:1.
 * Other apps get glass too unless the person turns it off (`appearance.glassForApps`, D731); the
 * shell's own processes always do (`glass-clients`).
 */

import { type FloorNeed, type GlassInputs, glassStyle } from "@dashios/ui";
import type { Compositor } from "./compositor/index.ts";

/** Sends `glass-style` and `glass-clients` when what they say changes; knows whether the compositor frosts. */
export class GlassSync {
  /** Nothing is sent before Dark Mode is known (a first style in the wrong mode would flash). */
  private dark: boolean | null = null;
  private inputs: Omit<GlassInputs, "dark"> = {
    reduceTransparency: false,
    batterySaver: false,
    lighterOnSaver: true,
    tintGlass: true,
    locked: false,
    increaseContrast: false,
  };
  private sentStyle = "";
  private sentClients = "";
  /** What each surface names to the floor (GL-5): it says so as what it shows changes. */
  private named = new Map<string, readonly FloorNeed[]>();
  /** Whether the compositor frosts (null until it answered): false, the shell's own glass paints its fill. */
  frosted: boolean | null = null;

  constructor(private readonly compositor: Pick<Compositor, "glassStyle" | "glassClients">) {}

  /** Some of the inputs changed. */
  set({ dark, ...inputs }: Partial<GlassInputs>): void {
    this.inputs = { ...this.inputs, ...inputs };
    if (dark !== undefined) this.dark = dark;
    if (this.dark === null) return;
    const style = glassStyle({ ...this.inputs, dark: this.dark }, this.named);
    const key = JSON.stringify(style);
    if (key === this.sentStyle) return;
    this.sentStyle = key;
    this.compositor
      .glassStyle(style)
      .then(({ frosted }) => {
        if (frosted !== this.frosted && !frosted) console.error("dashi-shell: glass: this compositor does not frost; surfaces keep their fills");
        this.frosted = frosted;
      })
      .catch((error) => console.error("dashi-shell: glass keeps its last look:", error instanceof Error ? error.message : error));
  }

  /**
   * The surface `namespace` shows these colours on its glass now (GL-5, D1003): its floor holds them; nothing, or
   * an empty list, gives it the plain floor back. Sent again only when the floor changes.
   */
  name(namespace: string, needs: readonly FloorNeed[]): void {
    if (needs.length === 0) this.named.delete(namespace);
    else this.named.set(namespace, needs);
    this.set({});
  }

  /** Whether other apps get glass (the shell's own processes always do). */
  setApps(others: boolean, deny: readonly string[] = []): void {
    const params = { others, deny: [...deny] };
    const key = JSON.stringify(params);
    if (key === this.sentClients) return;
    this.sentClients = key;
    this.compositor.glassClients(params).catch((error) => console.error("dashi-shell: apps' glass unchanged:", error instanceof Error ? error.message : error));
  }
}
