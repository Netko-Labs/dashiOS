/**
 * Locking the screen (⌃❖Q, the Dashi menu, the lid, sleep; Keep Awake's lid locks through `lock()` too). The lock
 * screen is a Metal session-lock surface on every screen, a host each (lib/screens.ts, D554): while it's up,
 * dashi-comp shows and feeds nothing else (comp/src/session/lock.rs). It follows the screens: one plugged in while
 * locked is covered, and the whole lock moves to a screen that is left when its own goes. Every screen shares one
 * scene (lib/scene.ts: at rest, or reaching to sign in on one of them) and the clock's colours (lib/colours.ts).
 * While it's up the shell sends the lock's own glass, and the session's again before it unlocks (D982). It
 * unlocks only after the password checks out; if a lock screen dies first, the session stays locked and a new
 * one takes over, and a restarted shell does the same at startup.
 */

import { type AccessChoices, TextSelectionLook } from "@dashi/ui";
import { type NativeHostTransport, type NativeRoot, render } from "@mirinjs/metal";
import type { ReactNode } from "react";
import { activeScreen } from "../active-screen.ts";
import type { Compositor } from "../compositor/index.ts";
import { screensOf } from "../displays.ts";
import { accountPicture, displayName, sessionUser } from "../shared/accounts/index.ts";
import { spawnShellHost } from "../shared/metal/index.ts";
import { runPower } from "../shutdown.ts";
import { Attempts } from "./lib/attempts.ts";
import { checkPassword } from "./lib/auth.ts";
import { ClockColours } from "./lib/colours.ts";
import { startDevCapture } from "./lib/dev-capture.ts";
import { frostWriter } from "./lib/frost-file.ts";
import { type LookSources, LookStore } from "./lib/look.ts";
import { LockScene } from "./lib/scene.ts";
import { LockScreen } from "./lib/screen.tsx";
import { planLock } from "./lib/screens.ts";
import { readStill } from "./lib/still.ts";
import { connectClockPreview } from "./preview.tsx";
import type { LockLooks, Verdict } from "./types.ts";

/** A lock screen that died comes back after this. */
const RESPAWN_MS = 1000;
/** After an unlock, whether it went through is checked this soon. */
const UNLOCK_CHECK_MS = 300;
/** The whole lock's host, when the compositor named no screens. */
const MAIN = "main";

/** One screen's lock host. */
interface Shown {
  host: NativeHostTransport;
  root: NativeRoot;
  /** The output it covers; undefined: the compositor's choice. */
  output: string | undefined;
  /** The whole lock screen (else the cover). */
  main: boolean;
}

export type LockCompositor = Pick<Compositor, "session" | "outputs" | "windows" | "on" | "capture">;

/** What the lock reads and tells besides the compositor (boot/system.ts). */
export interface LockNeeds extends LookSources {
  /** The lock's look and its answers, where they aren't the desktop's. */
  looks?: LockLooks;
  /** The lock is up (true) or about to go (false): its own glass then (glass-style.ts), the idle clock's short pause. */
  locked?: (locked: boolean) => void;
  /** The Accessibility bead changed the person's settings (D1164): Text size, Increase contrast, Reduce transparency or motion. */
  setAccess?: (change: Partial<AccessChoices>) => void;
}

export class LockController {
  private readonly shown = new Set<Shown>();
  /** Locked from the shell's side: from `lock()` until the password checks out. */
  private wanted = false;
  private unlocking = false;
  private syncing: Promise<void> = Promise.resolve();
  private stopScreens: (() => void) | null = null;
  private readonly user = sessionUser();
  private readonly attempts = new Attempts((answer) => {
    const isPassword = (text: string): Promise<boolean> => checkPassword(this.user, text);
    return this.needs.looks ? this.needs.looks.check(answer, isPassword) : isPassword(answer);
  });
  private name = this.user;
  private readonly scene = new LockScene();
  private readonly look: LookStore;
  private readonly colours: ClockColours;

  constructor(
    private readonly compositor: LockCompositor,
    private readonly needs: LockNeeds = {},
    private readonly spawn: typeof spawnShellHost = spawnShellHost,
  ) {
    this.look = new LookStore(needs);
    this.colours = new ClockColours((dark) => this.look.wallpaper(dark), readStill, frostWriter());
    void displayName(this.user).then((name) => {
      this.name = name;
    });
  }

  /** Settings' picture of the lock reads the clock's colours this lock reads (lock/preview.tsx, D1163). */
  sharePreview(): void {
    connectClockPreview(this.colours);
  }

  /** Startup: a session left locked (the shell restarted) gets its lock screen back. */
  async resume(): Promise<void> {
    const session = await this.compositor.session().catch(() => null);
    if (session?.locked) this.lock();
  }

  /** The VM's picture of the real lock screen, when a checkout's session asks for it (lib/dev-capture.ts); never in an installed one. */
  devCapture(env: Readonly<Record<string, string | undefined>> = process.env): (() => void) | null {
    return startDevCapture(env, {
      locked: () => this.isLocked,
      capture: (path, output) => this.compositor.capture({ path, ...(output === undefined ? {} : { output }) }),
      screens: async () => screensOf(await this.compositor.outputs()).map((screen) => screen.name),
    });
  }

  get isLocked(): boolean {
    return this.wanted;
  }

  lock(): void {
    if (this.wanted) return;
    this.wanted = true;
    this.unlocking = false;
    this.scene.rest();
    this.needs.locked?.(true);
    // Screens plugged in or out while locked are covered or let go.
    this.stopScreens = this.compositor.on((event) => {
      if (event.event === "outputs-changed") this.sync();
    });
    this.sync();
  }

  /** The person came back (the pointer moved, the lid opened): at rest, reach to sign in on the whole lock's screen (LK-4). */
  reach(): void {
    if (!this.wanted || this.scene.getSnapshot().phase !== "rest") return;
    const main = [...this.shown].find((each) => each.main);
    this.scene.reach(main?.output ?? MAIN);
  }

  /** A host on every screen, the whole lock screen on one (lib/screens.ts); one at a time. */
  private sync(): void {
    this.syncing = this.syncing.then(() => this.place()).catch((error) => console.error("dashi-shell: lock screen:", error));
  }

  private async place(): Promise<void> {
    if (!this.wanted) return;
    const screens = await this.compositor
      .outputs()
      .then((outputs) => screensOf(outputs).map((screen) => screen.name))
      .catch(() => [] as string[]);
    const person = this.shown.size === 0 ? await activeScreen(this.compositor) : undefined;
    const main = [...this.shown].find((each) => each.main);
    const plan = planLock(screens, person, main?.output);
    if (!this.wanted) return;
    for (const each of [...this.shown]) {
      const keep = each.main ? each.output === plan.main : each.output !== undefined && plan.covers.includes(each.output);
      if (!keep) this.close(each);
    }
    // The whole lock screen first: the person's keys and pointer are there.
    if (![...this.shown].some((each) => each.main)) this.open(plan.main, true);
    for (const output of plan.covers) if (![...this.shown].some((each) => !each.main && each.output === output)) this.open(output, false);
  }

  private open(output: string | undefined, main: boolean): void {
    const host = this.spawn({
      title: "Lock",
      appId: "dev.dashi.lock",
      width: 1280,
      height: 800,
      surface: { role: "lock", ...(output === undefined ? {} : { output }) },
    });
    const root = render(<TextSelectionLook>{this.face(host, output, main)}</TextSelectionLook>, host);
    const shown: Shown = { host, root, output, main };
    this.shown.add(shown);
    host.onClose(() => {
      if (!this.shown.delete(shown)) return;
      root.unmount();
      // Gone without unlocking (or dead before the unlock went through): the
      // compositor keeps the session locked, so put a lock screen back for
      // the person to get in. resume() asks first, so after an unlock this
      // does nothing.
      if (this.unlocking) return;
      setTimeout(() => this.sync(), RESPAWN_MS);
    });
  }

  private face(host: NativeHostTransport, output: string | undefined, main: boolean): ReactNode {
    const { looks, setAccess } = this.needs;
    const common = {
      main,
      name: this.name,
      picture: accountPicture(this.user),
      onSubmit: (password: string) => this.submit(host, password),
      waitMs: () => this.attempts.waitMs(),
      // The Dashi menu's own path: logind on a real session, refused anywhere else.
      onPower: runPower,
    };
    if (looks) {
      const access = { subscribe: this.look.subscribe, get: () => this.look.getSnapshot().access };
      return looks.draw({ ...common, access, onAccess: (change) => setAccess?.(change) });
    }
    return (
      <LockScreen
        {...common}
        host={output ?? MAIN}
        scene={this.scene}
        look={this.look}
        colours={this.colours}
        {...(setAccess ? { onAccess: setAccess } : {})}
      />
    );
  }

  /** Close one host from our side (its screen left, or the session unlocked). */
  private close(shown: Shown): void {
    if (!this.shown.delete(shown)) return;
    shown.root.unmount();
    shown.host.close();
  }

  private async submit(host: NativeHostTransport, password: string): Promise<Verdict> {
    const verdict = await this.attempts.try(password);
    if (verdict !== "right") return verdict;
    this.unlocking = true;
    this.wanted = false;
    this.stopScreens?.();
    this.stopScreens = null;
    // The session's glass again before the desktop shows.
    this.needs.locked?.(false);
    // That host unlocks the session (every screen) and exits; the others go with it.
    host.unlock();
    for (const each of [...this.shown]) if (each.host !== host) this.close(each);
    this.scene.rest();
    // A cover whose lock came after the unlock would hold the session locked: then the lock screen comes back.
    setTimeout(() => void this.resume(), UNLOCK_CHECK_MS);
    return verdict;
  }
}
