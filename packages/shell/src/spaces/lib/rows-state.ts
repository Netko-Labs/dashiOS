/** The screens with Desktops of their own: on, not mirroring another, and placed (displays.ts's rule, kept small: the agents' server loads this). */
const ownScreens = (outputs: readonly Output[]): { name: string; frame: Frame }[] =>
  outputs.flatMap(({ name, enabled, mirrorOf, frame }) => (enabled && mirrorOf === null && frame ? [{ name, frame }] : []));

/**
 * Each screen's own Desktops (settings.json `spaces.perScreen`, on by
 * default; decisions.md D1640 to D1644): which row a key, a swipe or a new
 * Desktop goes to, the shared row split by screen or the rows joined into
 * one as the setting changes (layout.ts, carried out by `space-layout`), and
 * a screen plugged in for the first time given its Desktops. A screen that
 * goes lends its row to the first screen left until it comes back, which
 * the compositor does by itself (comp/src/wm/spaces/rows.rs). With a
 * compositor older than 0.20 (no `rows`) there is one shared row, as before.
 */

import type { Frame, Output } from "../../compositor/index.ts";
import { screenAt } from "../../layout.ts";
import {
  bindingTarget,
  currentOf,
  MAX_ALL_SPACES,
  MAX_SPACES,
  parseSpaceBinding,
  parseSpaces,
  perScreen,
  rowOf,
  rowOn,
  rowState,
  rowsOf,
  showsSpace,
} from "../model.ts";
import type { SpaceRow } from "../types.ts";
import { joinPlan, type LayoutPlan, newIndexOf, splitPlan } from "./layout.ts";
import { desktopCount, ELSEWHERE, type Slots } from "./slots.ts";
import { DesktopsState } from "./state.ts";

export abstract class RowsState extends DesktopsState {
  /** settings.json `spaces.perScreen`: each screen has its own Desktops. */
  protected perScreenWanted = true;
  /** The screen the pointer is on (active-screen.ts); undefined: the compositor's choice. */
  pointerScreen: () => Promise<string | undefined> = () => Promise.resolve(undefined);

  /** The rows as they are (one shared row when the compositor says none). */
  get rows(): readonly SpaceRow[] {
    return rowsOf(this.state);
  }

  /** Whether Space `space` shows, on its screen or on every screen. */
  shows(space: number): boolean {
    return showsSpace(this.state, space);
  }

  /** The Space that shows in Space `space`'s row. */
  currentOf(space: number): number {
    return currentOf(this.state, space);
  }

  /** The row of Space `space` (the shared one when it is past them all). */
  rowOf(space: number): SpaceRow {
    return rowOf(this.state, space) ?? rowOn(this.state, undefined);
  }

  /** The row screen `screen` shows (the pointer's, when none is said). */
  async rowOn(screen?: string): Promise<SpaceRow> {
    return rowOn(this.state, screen ?? (await this.pointerScreen()));
  }

  /** A Spaces key (keymap.ts), in the row of the screen the pointer is on; false when `name` is not one. */
  binding(name: string): boolean {
    const binding = parseSpaceBinding(name);
    if (!binding) return false;
    void this.rowOn().then((row) => {
      const target = bindingTarget(binding, rowState(row));
      const space = target === null ? undefined : row.spaces[target];
      if (space !== undefined) void this.switchTo(space);
    });
    return true;
  }

  /** A new Space at the end of `screen`'s row (the pointer's; all of them, shared); resolves to its index, or null at the limit. */
  async add(screen?: string): Promise<number | null> {
    const row = perScreen(this.state) ? await this.rowOn(screen) : null;
    if ((row?.spaces.length ?? this.state.count) >= MAX_SPACES || this.state.count >= MAX_ALL_SPACES) return null;
    const at = row ? Math.max(...row.spaces) + 1 : this.state.count;
    const before = this.slots;
    this.slots = [...before.slice(0, at), null, ...before.slice(at)];
    const answer = await this.compositor.spaceAdd(row?.screen ? { at, screen: row.screen } : {}).catch((error) => {
      console.error("dashi-shell: no new Space:", error);
      return null;
    });
    const index = answer?.space;
    if (typeof index === "number") this.followed.inserted(index);
    else this.slots = [...before];
    await this.ask("spaces", () => this.compositor.spaces());
    return typeof index === "number" ? index : null;
  }

  /** The slots of Space `space`'s row: every Space of another row is ELSEWHERE (slots.ts), so a search stays in the row. */
  withinRow(space: number): Slots {
    const row = this.rowOf(space);
    return this.slots.map((slot, index) => (row.spaces.includes(index) ? slot : ELSEWHERE));
  }

  /** How many Desktops there are as settings.json keeps them: in each screen's own rows, the most a row has. */
  protected desktopsToSave(): number {
    if (!perScreen(this.state)) return desktopCount(this.slots);
    return Math.max(1, ...this.rows.map((row) => desktopCount(row.spaces.map((space) => this.slots[space] ?? null))));
  }

  /** The rows as the setting says: split by screen, or joined; and every screen with Desktops of its own. */
  protected async arrangeRows(): Promise<void> {
    if (!this.state.rows) return;
    const split = perScreen(this.state);
    if (this.perScreenWanted && !split) await this.split();
    else if (!this.perScreenWanted && split) await this.relayout(joinPlan(this.rows, this.slots, this.state.names));
    else if (this.perScreenWanted) await this.giveScreensRows();
  }

  private async split(): Promise<void> {
    const [outputs, windows] = await Promise.all([this.compositor.outputs(), this.compositor.windows()]);
    const screens = ownScreens(outputs);
    const screenOf = (id: number) => {
      const frame = windows.find((window) => window.id === id)?.frame;
      return frame ? (screenAt({ x: frame.x + frame.width / 2, y: frame.y + frame.height / 2 }, screens) ?? undefined) : undefined;
    };
    const names = screens.map((screen) => screen.name);
    await this.relayout(splitPlan(this.state.count, this.slots, this.state.names, names, screenOf));
  }

  /** A screen with no row of its own (plugged in for the first time) gets as many Desktops as the most a screen has. */
  private async giveScreensRows(): Promise<void> {
    const screens = ownScreens(await this.compositor.outputs());
    const count = Math.min(MAX_SPACES, this.desktopsToSave());
    for (const { name } of screens) {
      if (this.rows.some((row) => row.screen === name)) continue;
      for (let made = 0; made < count; made++) {
        await this.ask("space-add", () => this.compositor.spaceAdd({ at: this.state.count, screen: name }));
      }
    }
  }

  /** Every Space laid out again at once (layout.ts); what follows a Space, the names and the full-screen Desktops follow. */
  protected async relayout(plan: LayoutPlan): Promise<void> {
    if (plan.spaces.length === 0) return;
    const before = this.slots;
    this.slots = plan.slots;
    try {
      const state = parseSpaces(await this.compositor.spaceLayout({ spaces: plan.spaces }));
      this.followed.remap((index) => newIndexOf(plan, index));
      this.publish({ names: plan.names });
      this.naming.saveNames?.(plan.names);
      if (state) this.set(state);
    } catch (error) {
      this.slots = before;
      console.error("dashi-shell: laying out the Desktops:", error instanceof Error ? error.message : error);
    }
  }

  /** settings.json's count in each screen's own rows: every row grows or shrinks to it at its end. */
  protected async fitRows(count: number): Promise<void> {
    for (const screen of this.rows.map((row) => row.screen)) {
      const row = () => this.rows.find((each) => each.screen === screen);
      const desktops = () => (row()?.spaces ?? []).filter((space) => (this.slots[space] ?? null) === null);
      while ((row()?.spaces.length ?? MAX_SPACES) < MAX_SPACES && desktops().length < count) {
        const at = Math.max(...(row()?.spaces ?? [this.state.count - 1])) + 1;
        const before = this.state.count;
        this.slots = [...this.slots.slice(0, at), null, ...this.slots.slice(at)];
        await this.ask("space-add", () => this.compositor.spaceAdd({ at, ...(screen === null ? {} : { screen }) }));
        if (this.state.count === before) break;
        this.followed.inserted(at);
      }
      while (desktops().length > Math.max(1, count)) {
        const last = desktops().at(-1);
        if (last === undefined) break;
        await this.removeDesktop(last);
      }
    }
  }

  /** Remove Desktop `index` (controller.ts). */
  protected abstract removeDesktop(index: number): Promise<void>;

  /** Show Space `index` (controller.ts). */
  abstract switchTo(index: number, carry?: number): Promise<void>;
}
