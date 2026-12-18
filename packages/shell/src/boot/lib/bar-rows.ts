/**
 * The menu bars' one row follows the text size at once (VS-1, D1165, D1252): 28 at Default and 32, 36, 42 above it.
 * Each bar's host is noted here as it opens, with its screen; when the size changes, every bar is resized to the new
 * height across its screen's width and its exclusive zone moved with it (mirin's `exclusiveZone` line), so windows
 * step out of its way, with no new login. A host that does not take the line (its `protocol` line lacks
 * `exclusiveZone`: a mirin from before it) keeps the row it opened with until the next login, as before.
 */

import type { NativeHostTransport } from "@mirinjs/metal";
import { placedScreens } from "../../active-screen.ts";
import type { Output } from "../../compositor/index.ts";
import { sayFirstFrame } from "../../shared/metal/index.ts";
import { menuBarHeight } from "../../theme.ts";

export type BarHost = Pick<NativeHostTransport, "onEvent" | "onClose" | "setSize" | "setExclusiveZone">;

export interface BarRowsDeps {
  /** The text size now. */
  textSize: () => number;
  /** The compositor's screens (a bar spans its screen's width); none without a compositor. */
  outputs: () => Promise<readonly Output[]>;
}

interface Bar {
  output: string | undefined;
  /** Its host takes the `exclusiveZone` line (it said so). */
  moves: boolean;
  /** The height it is now. */
  height: number;
}

export class BarRows {
  private readonly bars = new Map<BarHost, Bar>();

  constructor(private readonly deps: BarRowsDeps) {}

  /** The bars' row at the text size now: what a bar opens at. */
  height(): number {
    return menuBarHeight(this.deps.textSize());
  }

  /** A bar's host as it opens on `output`, at the height now: it follows the text size once it says it can. */
  note(host: BarHost, output: string | undefined): void {
    const bar: Bar = { output, moves: false, height: this.height() };
    this.bars.set(host, bar);
    // How long the bar was missing after the shell (re)started: the log says when it first drew.
    sayFirstFrame(host, "menu bar");
    host.onEvent((event) => {
      if (event.type !== "protocol") return;
      bar.moves = event.exclusiveZone === true;
      // The size may have changed while its host started.
      void this.fit(host, bar);
    });
    host.onClose(() => this.bars.delete(host));
  }

  /** The text size changed: every bar that can takes the new row. */
  async follow(): Promise<void> {
    await Promise.all([...this.bars].map(([host, bar]) => this.fit(host, bar)));
  }

  private async fit(host: BarHost, bar: Bar): Promise<void> {
    if (!bar.moves || bar.height === this.height()) return;
    const width = await this.widthOf(bar.output);
    // The size now, which may have changed again meanwhile; a bar that closed meanwhile is left.
    const height = this.height();
    if (width === null || !this.bars.has(host) || bar.height === height) return;
    bar.height = height;
    // The size first: the host commits the zone with it, so windows move as the bar grows.
    host.setSize(width, height);
    host.setExclusiveZone(height);
  }

  /** The width in points of the screen a bar spans (no name: the compositor's first), or null when it can't say. */
  private async widthOf(output: string | undefined): Promise<number | null> {
    const screens = placedScreens(await this.deps.outputs().catch(() => []));
    const screen = output === undefined ? screens[0] : screens.find((each) => each.name === output);
    return screen?.frame.width ?? null;
  }
}
