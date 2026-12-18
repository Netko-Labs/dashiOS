/**
 * The one popover the menu bar can have open: a dropdown menu, Control
 * Center, the notification center, or a Dock icon's menu. All live on a single overlay surface,
 * so moving from one menu to the next only swaps what that surface shows;
 * the surface itself opens on the first and closes with the last.
 *
 * The surface takes the keyboard (that is how Esc and the arrows reach it),
 * and the compositor then shows every window as inactive. So what the menus
 * need to know about the desktop is read just before the surface opens and
 * kept until it closes, and the menu bar keeps showing that app's name.
 *
 * With several screens each has a menu bar, and the popover opens on the
 * screen of the bar that was clicked (`output`, the screen's name). Clicking
 * or hovering a bar on another screen while a popover is open moves it there.
 */

import { useSyncExternalStore } from "react";
import type { ControlPage } from "../control-center/index.ts";
import type { DockMenuAction } from "../dock/types.ts";
import { type BarStop, barCommand, sideStep, stepStop, stopOfPopover, titleStop } from "./bar-keys.ts";
import { PopoverHost } from "./lib/popover-host.ts";
import type { StatusMenuAction } from "./status-menu.ts";
import type { BarInfo, BarMenuId, MenuEntry, MenuState, Popover } from "./types.ts";

/** How long a right click passed on (`passRightClick`) may take to open its menu and keep the bar's app name. */
const PASSED_MS = 1000;

export class MenuController extends PopoverHost {
  /** Each bar's stops and name, by its screen ("" for a bar placed by the compositor). */
  private readonly bars = new Map<string, BarInfo & { output: string | undefined }>();
  /** What lies under the popover and takes a right click made on it (the Dock), by its screen (D1703). */
  private readonly beneath = new Map<string | undefined, (x: number, fromBottom: number) => void>();
  /** The app the bar named as a right click went on: the menu it opens keeps it (the Dock saw the popover's keyboard, no app's). */
  private passed: { appName: string; at: number } | null = null;

  /** `pass` takes the right clicks made on the popover over it on `output`, `fromBottom` px over the screen's foot; the call it returns stops it. */
  setBeneath(output: string | undefined, pass: (x: number, fromBottom: number) => void): () => void {
    this.beneath.set(output, pass);
    return () => {
      if (this.beneath.get(output) === pass) this.beneath.delete(output);
    };
  }

  /** A right click on the popover's backdrop: it closes, and what lies under it on that screen takes the click, so its menu opens in one click. */
  passRightClick(output: string | undefined, x: number, fromBottom: number): void {
    const { appName } = this.getSnapshot();
    this.passed = appName === null ? null : { appName, at: Date.now() };
    this.close();
    // A screen left to the compositor's choice is whichever the other side names.
    const pass = [...this.beneath].find(([on]) => on === output || on === undefined || output === undefined)?.[1];
    pass?.(x, fromBottom);
  }

  /** A bar says what its stops are now (every time it draws). */
  setBar(output: string | undefined, info: BarInfo): void {
    this.bars.set(output ?? "", { ...info, output });
  }

  /** Opens the bar's item `key` as a press would (Packages' Open on an applet); false when no bar shows it now. */
  openItem(key: string): boolean {
    for (const bar of this.bars.values()) {
      const stop = bar.stops.find((each) => each.key === key);
      if (stop) {
        this.openStop(stop);
        return true;
      }
    }
    return false;
  }

  /** A bar went (its screen left). */
  dropBar(output: string | undefined): void {
    this.bars.delete(output ?? "");
  }

  /**
   * ⌃F2: the keyboard goes to the bar on `output` (the first bar when that
   * screen has none, or none was named), its ring on the Dashi menu; with a
   * menu open from a click, on that menu. Again while it is there: it
   * leaves, and the window that had the keyboard has it back.
   */
  async focusBar(output?: string): Promise<void> {
    if (this.state.bar !== undefined) return this.close();
    if (this.surface) {
      const stops = this.stopsHere();
      const key = stopOfPopover(this.state.popover) ?? stops[0]?.key;
      if (key !== undefined) this.set({ ...this.state, bar: key });
      return;
    }
    const bar = this.bars.get(output ?? "") ?? this.bars.values().next().value;
    const first = bar?.stops[0]?.key;
    if (!bar || first === undefined) return;
    const generation = ++this.generation;
    const context = await this.deps.context(bar.appName);
    if (generation !== this.generation) return;
    this.set({ popover: null, appName: bar.appName, context, ...(bar.output === undefined ? {} : { output: bar.output }), bar: first });
    this.surface = this.open(generation, bar.output);
  }

  /** A key while the ring is in the bar and nothing is open (popover.tsx): move, open, or leave. */
  barKey(key: string): void {
    const bar = this.state.bar;
    const command = barCommand(key);
    if (bar === undefined || command === null) return;
    if (command.kind === "leave") return this.close();
    const stops = this.stopsHere();
    if (command.kind === "move") {
      const next = stepStop(
        stops.map((stop) => stop.key),
        bar,
        command.toward,
      );
      if (next !== null && next !== bar) this.set({ ...this.state, bar: next });
      return;
    }
    const stop = stops.find((each) => each.key === bar);
    if (stop) this.openStop(stop);
  }

  /**
   * ← or → in a menu that dropped from the bar (clicked or from the keys):
   * the next title's menu opens in its place; past the titles the menu
   * closes and the ring stands on the status item.
   */
  side(toward: "left" | "right"): void {
    const stops = this.stopsHere();
    const step = sideStep(stops, this.state.bar ?? stopOfPopover(this.state.popover), toward);
    if (!step) return;
    this.set({ ...this.state, popover: null, bar: step.key });
    const stop = stops.find((each) => each.key === step.key);
    if (step.opens && stop) this.openStop(stop);
  }

  /**
   * Esc in what is open: back to the bar when the keyboard came from it, so
   * a second Esc leaves; closed otherwise.
   */
  back(): void {
    if (this.state.bar !== undefined && this.surface) this.set({ ...this.state, popover: null });
    else this.close();
  }

  private openStop(stop: BarStop): void {
    // An item that only acts (an app's item, the recording's stop) leaves the bar first, so its window gets the keyboard.
    if (stop.kind === "action") {
      this.close();
      stop.open();
      return;
    }
    this.opening = stop.key;
    try {
      stop.open();
    } finally {
      this.opening = null;
    }
  }

  /** What a screen reader says for a stop of the bar the popover is on. */
  labelOf(key: string): string | null {
    return this.stopsHere().find((stop) => stop.key === key)?.label ?? null;
  }

  /** The stops of the bar the popover is on. */
  private stopsHere(): readonly BarStop[] {
    return (this.bars.get(this.state.output ?? "") ?? this.bars.values().next().value)?.stops ?? [];
  }

  /** A click on a title: opens its menu, or closes it if it is the open one. */
  toggleMenu(id: BarMenuId, x: number, appName: string, output?: string): Promise<void> {
    const open = this.state.popover;
    if (open?.kind === "menu" && open.id === id && this.isOn(output)) {
      this.close();
      return Promise.resolve();
    }
    return this.show({ kind: "menu", id, x }, appName, output);
  }

  /** The pointer reached a title: if a menu is open, it switches to this one (on this title's screen). */
  hoverMenu(id: BarMenuId, x: number, output?: string): void {
    const open = this.state.popover;
    if (open?.kind !== "menu") return;
    if (!this.isOn(output)) this.relocate({ kind: "menu", id, x }, output);
    else if (open.id !== id) this.set({ ...this.state, popover: { kind: "menu", id, x }, ...(this.state.bar === undefined ? {} : { bar: titleStop(id) }) });
  }

  /**
   * A right-click or long press on a Dock icon, or on the Dock itself. The menu ends `above` px over the
   * screen's bottom edge (popover.tsx's default clears the floating Dock).
   */
  openDockMenu(x: number, entries: readonly MenuEntry<DockMenuAction>[], appName: string, output?: string, above?: number): Promise<void> {
    const passed = this.passed !== null && Date.now() - this.passed.at < PASSED_MS ? this.passed.appName : appName;
    this.passed = null;
    return this.show({ kind: "dock-menu", x, entries, ...(above === undefined ? {} : { above }) }, passed, output);
  }

  /**
   * A click on the status icons (the main page), on the network glyph (the
   * Wi-Fi page) or on the speaker or the microphone (the Sound page): opens
   * Control Center there, or closes it. Asking for a page while it shows
   * another turns the page instead.
   */
  toggleControlCenter(appName: string, page: ControlPage = "main", output?: string): Promise<void> {
    const open = this.state.popover;
    if (open?.kind === "control-center" && this.isOn(output)) {
      if (page !== "main" && open.page !== page) this.setControlPage(page);
      else this.close();
      return Promise.resolve();
    }
    return this.show({ kind: "control-center", page }, appName, output);
  }

  /** Turns Control Center's page; nothing happens if it is not open. */
  setControlPage(page: ControlPage): void {
    const open = this.state.popover;
    if (open?.kind === "control-center" && open.page !== page) this.set({ ...this.state, popover: { kind: "control-center", page } });
  }

  /**
   * A click on a status item with a menu: opens it below the item (its right
   * edge at `right`), or closes it if it is the one open. `key` names the
   * item ("battery", or an extra's key).
   */
  toggleStatusMenu(key: string, right: number, entries: readonly MenuEntry<StatusMenuAction>[], appName: string, output?: string): Promise<void> {
    const open = this.state.popover;
    if (open?.kind === "status-menu" && open.key === key && this.isOn(output)) {
      this.close();
      return Promise.resolve();
    }
    return this.show({ kind: "status-menu", key, right, entries }, appName, output);
  }

  /** A click on the battery item: its panel under it, or closed if it is open. */
  toggleBattery(right: number, appName: string, output?: string): Promise<void> {
    return this.toggle({ kind: "battery", right }, appName, output);
  }

  /** A click on Keep Awake's bean: its menu under it (keepawake/panel.tsx), or closed if it is open. */
  toggleKeepAwake(right: number, appName: string, output?: string): Promise<void> {
    return this.toggle({ kind: "keep-awake", right }, appName, output);
  }

  /** `popover` opened, or closed when one of its kind is open on that screen. */
  private toggle(popover: Popover, appName: string, output?: string): Promise<void> {
    if (this.state.popover?.kind === popover.kind && this.isOn(output)) {
      this.close();
      return Promise.resolve();
    }
    return this.show(popover, appName, output);
  }

  /** A right press on the bare desktop of `output` (IPC `desktop-press`): its menu at `x`, `y` on the popover's surface. */
  openDesktopMenu = (x: number, y: number, output?: string): Promise<void> => this.show({ kind: "desktop-menu", x, y }, "Desktop", output);

  /** The desktop menu's Edit Widgets: the notification area, its widgets in edit. */
  editWidgets = (output?: string): Promise<void> => this.show({ kind: "notification-center", editing: true }, "Desktop", output);

  /** Control Center's battery row: the battery panel takes Control Center's place. */
  showBatteryFromControlCenter(): void {
    if (this.state.popover?.kind === "control-center") this.set({ ...this.state, popover: { kind: "battery", right: null } });
  }

  /** A click on the agent mark: the agents' panel, or closed if it is open; `focus` a run's card (a notification's Show). */
  toggleAgents(appName: string, right: number, focus: string | null = null, output?: string): Promise<void> {
    if (this.state.popover?.kind === "agents" && this.isOn(output) && focus === null) {
      this.close();
      return Promise.resolve();
    }
    return this.show({ kind: "agents", right, focus }, appName, output);
  }

  /** A click on "…": the hidden status items, or closed if they are showing. */
  toggleOverflow(appName: string, right: number, keys: readonly string[], output?: string): Promise<void> {
    return this.toggle({ kind: "overflow", right, keys }, appName, output);
  }

  /** The bar's hidden items changed while "…" is open: the row follows (an extra came or went). */
  setOverflow(keys: readonly string[]): void {
    const open = this.state.popover;
    if (open?.kind !== "overflow") return;
    if (keys.length === 0) return this.close();
    if (open.keys.join("\n") !== keys.join("\n")) this.set({ ...this.state, popover: { ...open, keys } });
  }

  /** Open the notification area (never closes it), with the bar's own app name: the lock screen's press, after the password. */
  openNotificationCenter(output?: string): Promise<void> {
    if (this.state.popover?.kind === "notification-center" && this.isOn(output)) return Promise.resolve();
    const bar = this.bars.get(output ?? "") ?? this.bars.values().next().value;
    return this.show({ kind: "notification-center" }, bar?.appName ?? "Desktop", output ?? bar?.output);
  }

  /** A click on the clock. */
  toggleNotificationCenter(appName: string, output?: string): Promise<void> {
    return this.toggle({ kind: "notification-center" }, appName, output);
  }
}

export function useMenus(controller: MenuController): MenuState {
  return useSyncExternalStore(controller.subscribe, controller.getSnapshot);
}
