/**
 * Apps' windows on a TV (decisions.md D1708): each fills the whole main screen, one in front, and there is nothing
 * behind them to see. They are told they are maximized, not full screen: a browser keeps its address bar, and a film's
 * own full screen is still the app's to enter and Back's to leave. A dialog stays its own size, in the middle.
 */

import type { Compositor, CompositorEvent, CompositorWindow, Frame, Output } from "../../compositor/index.ts";

type Placing = Extract<CompositorEvent, { event: "window-placing" }>["window"];
export type WindowsHost = Pick<Compositor, "outputs" | "windows" | "frame" | "place" | "focus" | "close" | "on">;

/** The screen the TV's home and its apps are on. */
export function mainScreen(outputs: readonly Output[]): { name: string; frame: Frame } | null {
  const screen = outputs.find((each) => each.primary && each.frame) ?? outputs.find((each) => each.frame);
  return screen?.frame ? { name: screen.name, frame: screen.frame } : null;
}

/** A window an app is in by itself: not a dialog, nor a sheet on another. */
const isAppWindow = (window: CompositorWindow): boolean => window.parent === undefined && window.sheetOf === undefined;

export interface WindowsHear {
  /** An app's window opened. */
  opened: (window: CompositorWindow) => void;
  /** An app's last window closed, or left the screen: `gone`. */
  left: (gone: CompositorWindow) => void;
}

const failed = (error: unknown): void => console.error("dashi-shell: the TV's windows:", error);

export class TvWindows {
  /** A sheet dashi-portal opens is placed by its window, not here (portal-host/sheets.ts). */
  claim: ((window: Placing) => boolean) | null = null;
  private shown: readonly CompositorWindow[] = [];
  private reads = 0;
  private readonly listeners = new Set<() => void>();
  private readonly stopEvents: () => void;

  constructor(
    private readonly host: WindowsHost,
    private readonly hear: WindowsHear,
  ) {
    this.stopEvents = host.on((event) => this.event(event));
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  /** The apps' windows, dialogs left out. */
  getSnapshot = (): readonly CompositorWindow[] => this.shown;

  close(): void {
    this.stopEvents();
  }

  /** The windows as they are now; resolves with the apps'. */
  async read(): Promise<readonly CompositorWindow[]> {
    const read = ++this.reads;
    const windows = (await this.host.windows()).filter(isAppWindow);
    if (read === this.reads) {
      this.shown = windows;
      for (const listener of this.listeners) listener();
    }
    return windows;
  }

  async place(window: Placing): Promise<void> {
    const screen = mainScreen(await this.host.outputs());
    if (!screen) return;
    const { x, y, width, height } = screen.frame;
    if (window.parent === undefined) {
      // Placed first: until then the compositor puts it where its own size would be centred.
      await this.host.place({ window: window.id, x, y });
      return this.fill(window.id, screen.frame);
    }
    const middle = (from: number, room: number, size: number): number => Math.round(from + Math.max(0, room - size) / 2);
    await this.host.place({ window: window.id, x: middle(x, width, window.width), y: middle(y, height, window.height) });
  }

  /** An app's windows asked to close. */
  async closeAll(ids: readonly number[]): Promise<void> {
    await Promise.all(ids.map((window) => this.host.close({ window })));
  }

  private async fill(window: number, { x, y, width, height }: Frame): Promise<void> {
    await this.host.frame({ window, x, y, width, height, maximized: true });
  }

  private async fillAll(): Promise<void> {
    const screen = mainScreen(await this.host.outputs());
    if (screen) for (const window of await this.read()) if (!window.fullscreen) await this.fill(window.id, screen.frame);
  }

  private async closed(id: number): Promise<void> {
    const gone = this.shown.find((window) => window.id === id);
    const rest = await this.read();
    if (gone && !rest.some((window) => window.appId === gone.appId && window.state === "normal")) this.hear.left(gone);
  }

  private event(event: CompositorEvent): void {
    if (event.event === "window-placing") {
      if (!this.claim?.(event.window)) void this.place(event.window).catch(failed);
    } else if (event.event === "window-opened") {
      if (isAppWindow(event.window)) this.hear.opened(event.window);
      void this.read().catch(failed);
    } else if (event.event === "window-closed") void this.closed(event.id).catch(failed);
    // There is no Dock to bring it back from: the home is what shows, and brings it back (an app's Back puts it away).
    else if (event.event === "window-state") void (event.state === "normal" ? this.read() : this.closed(event.window)).catch(failed);
    else if (event.event === "outputs-changed") void this.fillAll().catch(failed);
  }
}

/** Resolves once no window listed is one `of` the app, or after `ms`. */
export function whenGone(windows: Pick<TvWindows, "subscribe" | "getSnapshot">, of: (appId: string) => boolean, ms: number): Promise<void> {
  const gone = (): boolean => !windows.getSnapshot().some((window) => of(window.appId));
  if (gone()) return Promise.resolve();
  return new Promise((resolve) => {
    const done = (): void => {
      stop();
      clearTimeout(timer);
      resolve();
    };
    const stop = windows.subscribe(() => gone() && done());
    const timer = setTimeout(done, ms);
  });
}
