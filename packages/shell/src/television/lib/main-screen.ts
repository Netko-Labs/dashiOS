/**
 * The screen the TV's home, its band and its prompts are on, kept as the screens change (decisions.md D1754).
 *
 * It listens before it first asks: the shell sets each screen's scale as it starts, so the compositor's
 * `outputs-changed` for that can come in the same read as the answer to the first `outputs`, and is heard before an
 * `await` on that answer would go on. A listener added after the first answer misses it, and the TV is laid out for
 * the screen's pixels (1920 × 1080) rather than its points (1280 × 720 at 1.5). Each change asks again, and only the
 * latest answer counts.
 */

import type { Compositor } from "../../compositor/index.ts";
import type { TvScreen } from "./covering.ts";
import { mainScreen } from "./windows.ts";

export type ScreensSource = Pick<Compositor, "outputs" | "on">;

export class MainScreen {
  private screen: TvScreen | null = null;
  private asked = 0;
  private readonly listeners = new Set<() => void>();
  private stop: (() => void) | null = null;

  constructor(private readonly source: ScreensSource) {}

  /** Listens for changes, then reads the screens once; resolves when that first reading is in. */
  async start(): Promise<void> {
    this.stop ??= this.source.on((event) => {
      if (event.event === "outputs-changed") void this.read();
    });
    await this.read();
  }

  close(): void {
    this.stop?.();
    this.stop = null;
  }

  readonly getSnapshot = (): TvScreen | null => this.screen;

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  private async read(): Promise<void> {
    const asked = ++this.asked;
    let screen: TvScreen | null;
    try {
      screen = mainScreen(await this.source.outputs());
    } catch (error) {
      console.error("dashi-shell: the TV's screens:", error);
      return;
    }
    if (asked !== this.asked || sameScreen(screen, this.screen)) return;
    this.screen = screen;
    for (const listener of this.listeners) listener();
  }
}

function sameScreen(a: TvScreen | null, b: TvScreen | null): boolean {
  if (a === null || b === null) return a === b;
  const [x, y] = [a.frame, b.frame];
  return a.name === b.name && x.x === y.x && x.y === y.y && x.width === y.width && x.height === y.height;
}
