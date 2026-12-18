/** The applet never gets process names, PIDs, card IDs or a way to quit apps. */
import type { GraphicsInfo, LaptopAsk, LaptopPane } from "@dashi/applet";
import type { GraphicsController } from "../../graphics/index.ts";

interface Controls {
  graphics: Pick<GraphicsController, "getSnapshot" | "subscribe" | "choose" | "refresh">;
  open(pane: LaptopPane): void;
}
export class LaptopActions {
  private stop: (() => void) | null = null;
  private controls: Controls | null = null;

  connect(controls: Controls | null, tell: () => void): void {
    this.stop?.();
    this.controls = controls;
    this.stop = controls?.graphics.subscribe(tell) ?? null;
  }

  info(): GraphicsInfo | undefined {
    const state = this.controls?.graphics.getSnapshot();
    if (!state?.hasCard) return;
    return {
      choice: state.choice,
      current: state.mode,
      switchable: state.switchable && !state.lost,
      status: state.lost ? "lost" : state.power === "active" ? "awake" : state.power === "suspended" ? "asleep" : "unknown",
      inUse: state.holders.length > 0,
      display: state.cardDisplay !== false,
    };
  }

  async act(ask: LaptopAsk, allowed: () => boolean): Promise<string | null> {
    const controls = this.controls;
    if (!controls || !allowed()) return "Laptop controls are unavailable.";
    if ("pane" in ask) {
      controls.open(ask.pane);
      return null;
    }
    if (ask.graphics === "integrated") await controls.graphics.refresh();
    const card = this.info();
    if (!allowed() || controls !== this.controls || !card?.switchable) return "Graphics switching is unavailable.";
    if (ask.graphics === "integrated" && (card.inUse || card.display)) return "Disconnect the display and close apps on the graphics card first.";
    controls.graphics.choose(ask.graphics);
    return null;
  }
}
