/**
 * Spaces' policy: how many there are (kept in settings.json `spaces.count`),
 * what ⌃← ⌃→ and ⌃1…⌃9 do, a swipe following the fingers, and whether
 * activating a window on another Space switches there (settings.json
 * `spaces.switchOnActivate`, on by default as on a Mac). The compositor
 * keeps each window's Space and slides the windows (comp/src/spaces/); every
 * decision is here. Desktops' names (settings.json `spaces.names`) and what
 * each one is called meanwhile (names.ts) are kept here too, and which
 * Spaces are full-screen windows' own Desktops (slots.ts; what goes on them
 * is fullscreen.ts's): those are left out of the count and the names.
 * The Desktops as they are, and what listeners hear, are state.ts's.
 */

import type { CompositorEvent } from "../../compositor/index.ts";
import { MAX_ALL_SPACES, MAX_SPACES, parseSpaces, perScreen } from "../model.ts";
import { renamed, withoutSpace } from "../names.ts";
import { RowsState } from "./rows-state.ts";
import { desktopCount, desktopOrdinal, nearestDesktop, recoverSlots, type Slots, slotOf } from "./slots.ts";
import type { Naming, SpacesCompositor, SpacesSettings } from "./state.ts";

export class SpacesController extends RowsState {
  /** The full-screen Desktops found at the first settings (a restart of the shell). */
  private recovery: Promise<void> | null = null;
  private relabeling = false;
  private relabelAgain = false;
  /** The ×, or a remove, on a full-screen Desktop: its window leaves full screen (fullscreen.ts). */
  leaveFullscreen: ((window: number) => void) | null = null;
  /** Held switches go one at a time; only the newest waiting one is sent. */
  private holding: Promise<void> = Promise.resolve();
  private nextHold: { target: number; progress: number } | null = null;
  private holdBusy = false;
  /** One change of rows at a time (a split, a join, a screen's first Desktops). */
  private arranging: Promise<void> = Promise.resolve();

  constructor(compositor: SpacesCompositor, saveCount: (count: number) => void, naming: Naming = {}) {
    super(compositor, saveCount, naming);
  }

  /** Follow the compositor; returns a function that stops. */
  start(): () => void {
    const stop = this.compositor.on((event) => this.heard(event));
    void this.refresh();
    void this.relabel();
    return stop;
  }

  /**
   * settings.json changed (or was read at startup). Its count is applied only
   * when it is not the one this controller wrote last (a hand edit, or the
   * file at startup), so a change of its own never comes back as an order.
   */
  async apply(settings: SpacesSettings): Promise<void> {
    const followChanged = this.applied?.switchOnActivate !== settings.switchOnActivate;
    this.perScreenWanted = settings.perScreen ?? true;
    this.publish({ names: settings.names ?? [] });
    // First, the full-screen Desktops already there (the shell restarted), so the count below leaves them be.
    await (this.recovery ??= this.recover(settings));
    this.applied = settings;
    const count = settings.count !== undefined && settings.count !== this.saved ? settings.count : undefined;
    if (count !== undefined) this.saved = count;
    // In each screen's own rows the count is each row's; in the shared row, all of them.
    const shared = count !== undefined && !perScreen(this.state);
    if (followChanged || shared) {
      const spaces = shared ? { count: Math.min(MAX_SPACES, count + this.slots.length - desktopCount(this.slots)) } : {};
      await this.ask("spaces", () => this.compositor.spaces({ follow: settings.switchOnActivate, ...spaces }));
    }
    await this.arrange(count !== undefined && !shared ? count : undefined);
  }

  /** The rows as the setting says, one change at a time; `count`, each row's Desktops. */
  private arrange(count?: number): Promise<void> {
    const work = async () => {
      if (count !== undefined) await this.fitRows(count);
      await this.arrangeRows();
    };
    this.arranging = this.arranging.then(work, work).catch((error) => console.error("dashi-shell: arranging the Desktops:", error));
    return this.arranging;
  }

  /** The full-screen Desktops from before a restart: a Space whose one window is full screen (slots.ts). */
  private async recover(settings: SpacesSettings): Promise<void> {
    if (settings.fullscreenDesktop === false) return;
    try {
      const [answer, windows] = await Promise.all([this.compositor.spaces(), this.compositor.windows()]);
      const state = parseSpaces(answer);
      if (!state) return;
      // settings.json counts the Desktops only (each screen's, in their own rows): the Spaces beyond that were full-screen ones.
      const rows = Math.max(1, state.rows?.filter((row) => row.screen !== null).length ?? 1);
      const expected = settings.count === undefined ? undefined : Math.max(0, state.count - settings.count * rows);
      this.windows = windows;
      this.slots = recoverSlots(state.count, windows, expected);
      this.publish({ count: state.count, current: state.current, rows: state.rows });
    } catch (error) {
      console.error("dashi-shell: finding full-screen Desktops:", error instanceof Error ? error.message : error);
    }
  }

  /** Ask the compositor how things are. */
  async refresh(): Promise<void> {
    await this.ask("spaces", () => this.compositor.spaces());
  }

  /** Show Space `index`; `carry`, a window on the Space that shows, stays on screen and goes along (`space-switch {carry}`). */
  async switchTo(index: number, carry?: number): Promise<void> {
    if (this.shows(index) || index < 0 || index >= this.state.count) return;
    await this.ask("space-switch", () => this.compositor.spaceSwitch({ space: index, ...(carry === undefined ? {} : { carry }) }));
  }

  /**
   * Remove Space `index`; its windows go to the Desktop on its left (the
   * first's to the second; never onto a full-screen Desktop). The last
   * Desktop stays. A full-screen Desktop's window leaves full screen instead.
   */
  async remove(index: number): Promise<void> {
    const slots = this.slots;
    const owner = slots[index];
    if (owner === undefined) return;
    if (owner !== null) return this.leaveFullscreen?.(owner);
    const within = this.withinRow(index);
    const into = nearestDesktop(within, index);
    if (into === null) return;
    // The compositor gives them to the Space on the left in the row (the first's to the second): not when that is a full-screen one.
    const { spaces } = this.rowOf(index);
    const place = spaces.indexOf(index);
    const beside = spaces[place === 0 ? 1 : place - 1];
    if (beside === undefined || slots[beside] !== null) {
      const windows = await this.compositor.windows().catch(() => []);
      for (const window of windows.filter((each) => (each.space ?? 0) === index)) {
        await this.compositor.spaceMove({ window: window.id, space: into }).catch(() => {});
      }
    }
    const ordinal = desktopOrdinal(slots, index);
    const count = this.state.count;
    this.slots = slots.filter((_, at) => at !== index);
    await this.ask("space-remove", () => this.compositor.spaceRemove({ space: index }));
    if (this.state.count === count) {
      this.slots = [...slots];
      return;
    }
    this.followed.removed(index);
    // Removed: the names after it move down one, as the Desktops did.
    if (ordinal < this.state.names.length) {
      const names = withoutSpace(this.state.names, ordinal);
      this.publish({ names });
      this.naming.saveNames?.(names);
    }
  }

  /** The full-screen Desktops as they are: the window of each, or null (slots.ts). */
  get fullscreenSlots(): Slots {
    return this.slots;
  }

  /** A full-screen Desktop for `window` at index `at`, the Spaces from there moving up one; false when there can't be one. */
  async insertFullscreen(window: number, at: number): Promise<boolean> {
    const row = this.rowOf(Math.max(0, at - 1));
    if (row.spaces.length >= MAX_SPACES || this.slots.length >= MAX_ALL_SPACES || at < 0 || at > this.slots.length) return false;
    const before = this.slots;
    // Known before the compositor says the count changed, so the count saved stays the Desktops'.
    this.slots = [...before.slice(0, at), window, ...before.slice(at)];
    try {
      const state = parseSpaces(await this.compositor.spaceAdd({ at }));
      this.followed.inserted(at);
      if (state) this.set(state);
      return true;
    } catch (error) {
      console.error("dashi-shell: no full-screen Desktop:", error instanceof Error ? error.message : error);
      this.slots = [...before];
      this.publish({});
      return false;
    }
  }

  /** Remove `window`'s full-screen Desktop (what is still on it goes to the Space on its left). */
  async removeFullscreen(window: number): Promise<void> {
    const index = slotOf(this.slots, window);
    if (index === null || this.slots.length <= 1) return;
    const before = this.slots;
    const count = this.state.count;
    this.slots = before.filter((_, at) => at !== index);
    await this.ask("space-remove", () => this.compositor.spaceRemove({ space: index }));
    if (this.state.count === count) this.slots = [...before];
    else this.followed.removed(index);
    this.publish({});
  }

  /** Put `window` on Space `index`, or on a new one at the end. Never onto a full-screen Desktop, nor a full-screen window off its own. */
  async move(window: number, index: number | "new", screen?: string): Promise<void> {
    if (this.slots.includes(window) || (index !== "new" && (this.slots[index] ?? null) !== null)) return;
    const space = index === "new" ? await this.add(screen) : index;
    if (space === null) return;
    await this.compositor.spaceMove({ window, space }).catch((error) => console.error("dashi-shell: the window did not move:", error));
  }

  /** Call Desktop `index` `text` (nothing: after its apps again), and remember it. A full-screen Desktop keeps its app's name. */
  rename(index: number, text: string): void {
    if (index < 0 || index >= this.state.count || (this.slots[index] ?? null) !== null) return;
    const names = renamed(this.state.names, desktopOrdinal(this.slots, index), text);
    this.publish({ names });
    this.naming.saveNames?.(names);
  }

  /** Hold a switch to `target` `progress` of the way (a swipe). Requests never pile up: the newest wins. */
  hold(target: number, progress: number): void {
    this.nextHold = { target, progress };
    if (this.holdBusy) return;
    this.holdBusy = true;
    this.holding = (async () => {
      while (this.nextHold) {
        const { target: space, progress: at } = this.nextHold;
        this.nextHold = null;
        await this.compositor.spaceSwitch({ space, progress: at }).catch(() => {});
      }
      this.holdBusy = false;
    })();
  }

  /** The swipe ended: let the held switch finish at `target`, or go back to `origin`. */
  async release(space: number): Promise<void> {
    this.nextHold = null;
    await this.holding;
    await this.ask("space-switch", () => this.compositor.spaceSwitch({ space }));
  }

  /** Read the windows again for the automatic names; one read at a time, the last change wins. */
  async relabel(): Promise<void> {
    if (this.relabeling) {
      this.relabelAgain = true;
      return;
    }
    this.relabeling = true;
    try {
      do {
        this.relabelAgain = false;
        this.windows = await this.compositor.windows();
        this.publish({});
      } while (this.relabelAgain);
    } catch (error) {
      console.error("dashi-shell: naming Desktops:", error instanceof Error ? error.message : error);
    } finally {
      this.relabeling = false;
    }
  }

  private heard(event: CompositorEvent): void {
    switch (event.event) {
      case "space": {
        const state = parseSpaces(event);
        if (state) this.set(state);
        break;
      }
      // Known at once, so a full-screen window's Desktop is named after it even before the windows are read again.
      case "window-space":
        this.windows = this.windows.map((window) => (window.id === event.window ? { ...window, space: event.space } : window));
        void this.relabel();
        break;
      // A screen came or went: one plugged in for the first time gets its own Desktops.
      case "outputs-changed":
        void this.refresh().then(() => this.arrange());
        break;
      // What is on each Desktop changed: so may what it is called.
      case "window-opened":
      case "window-closed":
      case "window-state":
        void this.relabel();
        break;
    }
  }

  protected removeDesktop(index: number): Promise<void> {
    return this.remove(index);
  }
}
