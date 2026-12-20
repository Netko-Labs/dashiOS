/**
 * The TV's shell at work (docs/tv/design.md, "The home screen"; decisions.md D1708): the home is what there is, and an
 * app covers it. It is up from sign-in, comes back on the TV button and when the last window of the app in front closes
 * (unless another app opened that window over itself: then that app is in front again), and goes only once an app has
 * a window to show, so nothing is ever seen between them.
 *
 * Only an app has a pointer: over one the remote's touch surface is a trackpad. On the home, under the lock and while a
 * prompt asks for a PIN or a password it steps a ring, and no pointer is drawn (decisions.md D1713); so it does in one
 * of Dashi's apps with a view of its own for a TV (apps.ts, D1716), whose page has a ring too, and an app with screens
 * of both kinds says which shows (app-touch.ts, D1724). The home, the lock and
 * the prompts are also the screens the wallpaper shows on, so it moves on them and stands still under any app (motion.ts).
 */

import type { Home } from "@dashi/home";
import type { Compositor, CompositorWindow } from "../../compositor/index.ts";
import { type OpenOverlay, type OverlayHandle, openOverlay } from "../../overlay.tsx";
import { accountPicture, displayName, sessionUser } from "../../shared/accounts/index.ts";
import type { Entry } from "../../shared/app-entries/index.ts";
import { runPower } from "../../shutdown.ts";
import type { AppTouch } from "./app-touch.ts";
import { isTvNative } from "./apps.ts";
import { covering } from "./covering.ts";
import type { MainScreen } from "./main-screen.ts";
import type { TvMotion } from "./motion.ts";
import { type MediaSource, TelevisionScreen } from "./screen.tsx";
import type { TvSettings } from "./settings/model.ts";
import { HomeSignals } from "./signals.ts";
import type { RemoteTouch } from "./touch.ts";
import { mainScreen, type TvWindows, whenGone } from "./windows.ts";

/** An app that shows no window for this long isn't coming (a browser on its first start takes ten seconds). */
export const OPENING_MS = 30_000;
/** An app's windows still there this long after they were asked to close are left. */
export const CLOSING_MS = 5000;

export interface TelevisionNeeds {
  compositor: Pick<Compositor, "outputs" | "focus" | "session" | "cursorShown">;
  windows: Pick<TvWindows, "subscribe" | "getSnapshot" | "read" | "closeAll">;
  home: Home;
  touch: Pick<RemoteTouch, "ask" | "close">;
  /** What an app said touch is for while it is in front; without it the app in front alone decides. */
  appTouch?: Pick<AppTouch, "subscribe" | "wordOf">;
  settings: Pick<TvSettings, "subscribe" | "getSnapshot" | "step" | "refresh">;
  media: MediaSource;
  /** The apps to list, in order. */
  apps: () => readonly Entry[];
  installedApp: (appId: string) => Entry | undefined;
  launch: (entry: Entry) => void;
  /** Told whether an app covers the wallpaper: it stands still then. */
  motion: Pick<TvMotion, "cover">;
  onLocked: (listener: (locked: boolean) => void) => () => void;
  screens?: Pick<MainScreen, "subscribe" | "getSnapshot">; // The main screen as it changes: the home follows its size.
  open?: OpenOverlay;
}

const complain = (error: unknown): void => console.error("dashi-shell: the TV's home:", error);

export class Television {
  private shown: OverlayHandle | null = null;
  /** Opening, or open: what `show` and `hide` last asked for. */
  private wanted = false;
  /** It comes up when the screen unlocks: it was up when it locked, or was asked for since. */
  private underLock = false;
  /** As the lock says it: the compositor says so a moment later, and the home is asked for in between. */
  private locked = false;
  /** Prompts on the screen. */
  private asking = 0;
  /** As last told to the remote and the compositor; null before that. */
  private pointing: boolean | null = null;
  /** As last told to the wallpaper: an app covers it. */
  private covered: boolean | null = null;
  /** The app brought forward a moment ago: the one in front, until the windows are read again. */
  private coming: string | null = null;
  private opening: ReturnType<typeof setTimeout> | null = null;
  /** The app in front when the home was asked for: its tile gets the ring. */
  private from: string | undefined;
  /** The windows an app opened over itself, by id: the window that was in front then. */
  private readonly over = new Map<number, number>();
  private readonly signals = new HomeSignals();
  private readonly person: { name: Promise<string>; picture?: string | undefined };
  private readonly stopLock: () => void;
  private readonly stopWindows: () => void;
  private readonly stopWords: () => void;

  constructor(private readonly needs: TelevisionNeeds) {
    const user = sessionUser();
    this.person = { name: displayName(user), picture: accountPicture(user) };
    this.stopLock = needs.onLocked((locked) => this.lockChanged(locked));
    // Another app's window came in front, or the one in front went. Not before the first word: that is `begin`'s.
    this.stopWindows = needs.windows.subscribe(() => this.pointing !== null && this.follow());
    // The app in front said its screen changed: one of its own, or a page a pointer works.
    this.stopWords = needs.appTouch?.subscribe(() => this.pointing !== null && this.follow()) ?? (() => {});
  }

  /** At sign-in: the home, unless the shell only restarted under an app. */
  async begin(): Promise<void> {
    // A session left locked by a shell that died.
    if ((await this.needs.compositor.session()).locked) this.lockChanged(true);
    const windows = await this.needs.windows.read().catch(() => []);
    if (!windows.some((window) => window.state === "normal")) this.show();
    this.follow();
  }

  /** The home; one that is up comes back from its rest. `from`: the app left for it, when its window is gone already. */
  show(from?: string): void {
    if (this.locked) {
      this.underLock = true;
      return;
    }
    this.forget();
    if (this.wanted) return this.signals.call();
    // The ring starts on the app the person came from: the one in front until now.
    this.from = from ?? this.front();
    this.wanted = true;
    this.follow();
    void this.open().catch((error) => {
      this.hide();
      complain(error);
    });
  }

  /** Opens a prompt over whatever shows. */
  ask: OpenOverlay = (options, element, onClosed, onHost) => {
    this.asking += 1;
    this.follow();
    const answered = (): void => {
      this.asking -= 1;
      this.follow();
      onClosed?.();
    };
    return (this.needs.open ?? openOverlay)(options, element, answered, onHost);
  };

  /**
   * An app's window opened. One nobody here asked for waits behind the home, which says it runs; one an app opened
   * over itself (a picture Files opens in Photos) is remembered with that app's window, which comes back after it.
   */
  opened(window: Pick<CompositorWindow, "id"> & { appId?: string }): void {
    const under = this.needs.windows.getSnapshot().find((each) => each.state === "normal" && each.id !== window.id);
    if (under && under.appId !== window.appId && !this.wanted && !this.locked) this.over.set(window.id, under.id);
    if (this.opening) this.bringForward(window);
  }

  /** An app's last window closed, or was put away: the app it was opened from is in front again, else the home. */
  left(gone: Pick<CompositorWindow, "id"> & { appId?: string }): void {
    const under = this.over.get(gone.id);
    this.over.delete(gone.id);
    const back = under === undefined ? undefined : this.needs.windows.getSnapshot().find((each) => each.id === under && each.state === "normal");
    if (back && !this.wanted) this.bringForward(back);
    else this.show(gone.appId);
  }

  /** Dashi's voice band is up, or gone: the home's buttons make room (D1732). */
  listening(up: boolean): void {
    this.signals.listen(up);
  }

  /** The app in front, where an app is: not while the home or the lock shows. */
  inFront(): string | undefined {
    return this.wanted || this.locked ? undefined : this.front();
  }

  /** As the home opens it; with `args` (a film, an address) started with them, closed first if `fresh` (Library). */
  openWith(entry: Entry, args: readonly string[] = [], fresh = false): void {
    if (args.length === 0) return void this.openApp(entry).catch(complain);
    void this.startWith(entry, args, fresh).catch(complain);
  }

  close(): void {
    this.stopLock();
    this.stopWindows();
    this.stopWords();
    this.hide();
    this.needs.touch.close();
    this.needs.home.stop();
  }

  /** The app in front: the first of the windows that show, as the compositor lists them. */
  private front(): string | undefined {
    return this.coming ?? this.needs.windows.getSnapshot().find((window) => window.state === "normal")?.appId;
  }

  /**
   * The pointer is there for an app that needs one, and for nothing of the TV's own; the wallpaper rests under any app.
   * The app in front has the say when it has said one (app-touch.ts); else it is the app that decides it (apps.ts).
   */
  private follow(): void {
    const covered = !this.wanted && !this.locked && this.asking === 0;
    const front = this.front();
    const said = this.needs.appTouch?.wordOf(front);
    const pointing = covered && (said === undefined ? !isTvNative(front) : said === "pointer");
    if (pointing !== this.pointing) {
      this.pointing = pointing;
      this.needs.touch.ask(pointing ? "pointer" : "steps");
      this.needs.compositor.cursorShown({ shown: pointing }).catch(complain);
    }
    if (covered === this.covered) return;
    this.covered = covered;
    this.needs.motion.cover(covered);
  }

  private hide(): void {
    this.wanted = false;
    this.follow();
    const shown = this.shown;
    this.shown = null;
    shown?.close();
  }

  /** No app is being waited for. */
  private forget(): void {
    if (this.opening) clearTimeout(this.opening);
    this.opening = null;
    this.signals.open(null);
  }

  private bringForward(window: Pick<CompositorWindow, "id"> & { appId?: string }): void {
    this.signals.open(null);
    this.coming = window.appId ?? null;
    this.hide();
    // In front now, the compositor lists it first: read again, and go by that.
    const read = this.needs.compositor.focus({ window: window.id }).then(() => this.needs.windows.read());
    void read.catch(complain).then(() => {
      this.coming = null;
      this.follow();
    });
  }

  private lockChanged(locked: boolean): void {
    this.locked = locked;
    if (locked) {
      this.underLock = this.wanted;
      return this.hide();
    }
    if (this.underLock) {
      this.underLock = false;
      this.show();
    }
    this.follow();
  }

  private async open(): Promise<void> {
    const screen = mainScreen(await this.needs.compositor.outputs());
    if (!this.wanted || this.shown) return;
    if (!screen) return this.hide();
    const { width, height } = screen.frame;
    void this.needs.settings.refresh();
    const handle = (this.needs.open ?? openOverlay)(
      covering(screen, "Home", "dashi.tv"),
      <TelevisionScreen
        {...this.needs}
        size={{ width, height }}
        signals={this.signals}
        from={this.from}
        person={this.person}
        onApp={(entry) => void this.openApp(entry).catch(complain)}
        onCloseApp={(entry) => void this.closeApp(entry).catch(complain)}
        onPower={runPower}
      />,
      // Its host died, or the screen went: the TV button opens it again.
      () => {
        if (this.shown === handle) this.hide();
      },
    );
    this.shown = handle;
  }

  private async windowsOf(entry: Entry): Promise<CompositorWindow[]> {
    return (await this.needs.windows.read()).filter((window) => this.needs.installedApp(window.appId)?.id === entry.id);
  }

  /** The app's window comes forward if it has one, else it starts and the home waits for its window. */
  private async openApp(entry: Entry): Promise<void> {
    const [window] = await this.windowsOf(entry);
    if (window) return this.bringForward(window);
    this.forget();
    this.signals.open(entry.id);
    this.opening = setTimeout(() => this.forget(), OPENING_MS);
    this.needs.launch(entry);
  }

  private async startWith(entry: Entry, args: readonly string[], fresh: boolean): Promise<void> {
    if (fresh) {
      const gone = whenGone(this.needs.windows, (appId) => this.needs.installedApp(appId)?.id === entry.id, CLOSING_MS);
      await this.closeApp(entry);
      await gone;
    }
    const launched = { ...entry, exec: [...(entry.exec ?? []), ...args] };
    const [window] = await this.windowsOf(entry);
    if (window) {
      this.needs.launch(launched);
      return this.bringForward(window);
    }
    await this.openApp(launched);
  }

  private async closeApp(entry: Entry): Promise<void> {
    await this.needs.windows.closeAll((await this.windowsOf(entry)).map((window) => window.id));
  }
}
