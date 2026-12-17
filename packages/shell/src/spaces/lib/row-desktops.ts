/**
 * One screen's row of Desktops, as Mission Control's row shows it on that
 * screen (decisions.md D1642): the controller's Desktops cut to the row, its
 * own Desktop 1 first, and every act on it (switch, add, remove, rename, a
 * window dropped) turned back into the Space it is. With one shared row
 * (`screen` null) it is the controller itself.
 */

import type { SpacesController } from "./controller.ts";
import type { Desktops } from "./state.ts";

export type RowController = Pick<SpacesController, "getSnapshot" | "subscribe" | "rows" | "switchTo" | "add" | "remove" | "rename" | "move" | "relabel">;

export class RowDesktops {
  private cut: { from: Desktops; snapshot: Desktops; spaces: readonly number[] } | null = null;

  constructor(
    private readonly controller: RowController,
    /** The screen whose row this is; null: the shared row, all of them. */
    readonly screen: string | null,
  ) {}

  /** The row's Spaces, in order. */
  get spaces(): readonly number[] {
    const all = this.controller.getSnapshot();
    const row = this.screen === null ? undefined : this.controller.rows.find((each) => each.screen === this.screen);
    return row?.spaces ?? Array.from({ length: all.count }, (_, index) => index);
  }

  /** The Space the row's `local`th Desktop is. */
  spaceAt(local: number): number {
    return this.spaces[local] ?? local;
  }

  subscribe = (listener: () => void): (() => void) => this.controller.subscribe(listener);

  getSnapshot = (): Desktops => {
    const all = this.controller.getSnapshot();
    if (this.screen === null) return all;
    const spaces = this.spaces;
    if (this.cut?.from === all && this.cut.spaces.join() === spaces.join()) return this.cut.snapshot;
    const showing = this.controller.rows.find((row) => row.screen === this.screen)?.current;
    const shown = showing === undefined ? 0 : spaces.indexOf(showing);
    const snapshot: Desktops = {
      ...all,
      count: spaces.length,
      current: Math.max(0, shown),
      labels: spaces.map((space) => all.labels[space] ?? ""),
      fullscreen: spaces.map((space) => all.fullscreen[space] ?? null),
    };
    this.cut = { from: all, snapshot, spaces };
    return snapshot;
  };

  switchTo(local: number): Promise<void> {
    return this.controller.switchTo(this.spaceAt(local));
  }

  add(): Promise<number | null> {
    return this.controller.add(this.screen ?? undefined);
  }

  remove(local: number): Promise<void> {
    return this.controller.remove(this.spaceAt(local));
  }

  rename(local: number, text: string): void {
    this.controller.rename(this.spaceAt(local), text);
  }

  move(window: number, local: number | "new"): Promise<void> {
    return this.controller.move(window, local === "new" ? "new" : this.spaceAt(local), this.screen ?? undefined);
  }

  relabel(): Promise<void> {
    return this.controller.relabel();
  }
}
