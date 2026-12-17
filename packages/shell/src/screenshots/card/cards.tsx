/**
 * The capture card's controller (card.tsx): what a person's capture brings
 * up, held as one stack on one surface in the bottom right corner of the
 * screen the pointer is on. It copies every capture to the clipboard as it is
 * taken, card or not; the card moves a capture to another folder, puts it in
 * the Trash, opens it in Preview, and carries it out by dragging. The stack
 * tucks away after its time (`TUCK_MS`), which stops while the pointer is on
 * it; the files stay where they are.
 */

import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { useSyncExternalStore } from "react";
import type { Compositor } from "../../compositor/index.ts";
import { launchEntry, loadEntries } from "../../entries.ts";
import type { OpenOverlay, OverlayHandle } from "../../overlay.tsx";
import { shellDir } from "../../shared/apps/first-party.ts";
import { systemClipboard } from "../../shared/clipboard/clipboard.ts";
import { quietContext, trashPaths, userDirs } from "../../shared/files/index.ts";
import { CARD_NAMESPACE } from "../lib/held.ts";
import { readPrefs, writePrefs } from "../lib/prefs.ts";
import { defaultScreenshotDirectory, screenshotDirectory, type Taken } from "../screenshots.ts";
import { CaptureCard, menuRows, saveMenu } from "./card.tsx";
import { moveShot, recentFolders, standardFolders, withRecent } from "./lib/folders.ts";
import { CARD_WIDTH, cardRect, menuRect, pictureHeight, SURFACE_HEIGHT, SURFACE_WIDTH } from "./lib/layout.ts";
import {
  bringForward,
  type Countdown,
  movedShot,
  peeksOf,
  pushShot,
  resumeCountdown,
  type Shot,
  shareLeft,
  startCountdown,
  stopCountdown,
  timeLeft,
  withoutShot,
} from "./lib/stack.ts";
import type { CardActions, CardState, MenuFor } from "./lib/types.ts";

/** The time bar's steps. */
const TICK_MS = 100;
/** The card slides out before its surface closes. */
const OUT_MS = 240;

export interface CardDeps {
  open: OpenOverlay;
  compositor: Pick<Compositor, "inputRegion"> | null;
  /** The screen the card shows on: the pointer's. */
  output(): Promise<string | undefined>;
}

type Listener = () => void;

export class CaptureCards {
  private state: CardState;
  private readonly listeners = new Set<Listener>();
  private countdown: Countdown | null = null;
  private tick: ReturnType<typeof setInterval> | null = null;
  /** The pointer is on the card: a new capture under it starts held too. */
  private hovering = false;
  private overlay: OverlayHandle | null = null;
  private opening: Promise<void> | null = null;
  private nextId = 1;
  private region = "";

  constructor(private readonly deps: CardDeps) {
    this.state = { shots: [], menu: null, left: 1, shown: false, standard: [], recent: [], home: homedir(), folder: defaultScreenshotDirectory() };
  }

  /** A person took `taken`: to the clipboard, and on the card unless it is turned off. */
  async taken(taken: Taken): Promise<void> {
    const copied = await systemClipboard()
      .writeFile?.(taken.path, "image/png")
      .catch(() => false);
    if (!readPrefs().thumbnail) return;
    const shot: Shot = { id: this.nextId++, path: taken.path, width: taken.width, height: taken.height, copied: copied === true };
    this.set({ ...this.folders(), shots: pushShot(this.state.shots, shot), shown: true, menu: null });
    this.restart();
    await this.show();
  }

  /** Every card away (the screen locked, the shell ending); the files stay. */
  close(): void {
    this.stopTicking();
    this.set({ shots: [], menu: null, shown: false });
    this.overlay?.close();
    this.overlay = null;
  }

  private readonly actions: CardActions = {
    copy: (shot) => {
      void systemClipboard()
        .writeFile?.(shot.path, "image/png")
        .then(() => this.remove(shot.id));
    },
    trash: (shot) => {
      void trashPaths([shot.path], quietContext()).then((result) => {
        if (result.failed.length > 0) console.error(`dashi-shell: the capture could not go to the Trash: ${result.failed[0]?.reason}`);
        this.remove(shot.id);
      });
    },
    open: (shot) => {
      const entry = loadEntries().find((each) => each.id === "dev.dashi.preview" && each.exec);
      if (entry?.exec) launchEntry({ ...entry, exec: [...entry.exec, shot.path] });
      this.remove(shot.id);
    },
    saveTo: (which, folder) => void this.saveTo(which, folder),
    chooseFolder: (which) => void this.chooseFolder(which),
    makeDefault: (folder) => {
      writePrefs({ folder: folder === defaultScreenshotDirectory() ? null : folder });
      this.set({ ...this.folders(), menu: null });
    },
    menu: (which) => {
      this.set({ menu: which });
      this.sendRegion();
      // An open menu holds the card.
      if (which || this.hovering) this.pause();
      else this.resume();
    },
    dismiss: () => this.tuck(),
    hovered: (on) => {
      this.hovering = on;
      if (on) this.pause();
      else if (!this.state.menu) this.resume();
    },
    dragEnded: (shot, dropped) => {
      // A drag takes the pointer off the card without a hover's end: the time runs on from here.
      this.hovering = false;
      if (!this.state.menu) this.resume();
      if (dropped) this.remove(shot.id);
    },
    forward: (shot) => this.set({ shots: bringForward(this.state.shots, shot.id) }),
  };

  private async saveTo(which: MenuFor, folder: string): Promise<void> {
    const shots = which === "one" ? this.state.shots.slice(0, 1) : this.state.shots;
    let now = this.state.shots;
    for (const shot of shots) {
      try {
        now = movedShot(now, shot.id, await moveShot(shot.path, folder));
      } catch (error) {
        console.error("dashi-shell: the capture could not be moved:", error);
      }
    }
    const prefs = readPrefs();
    const standard = this.folders().standard;
    writePrefs({ recent: withRecent(prefs.recent, folder, standard) });
    this.set({ ...this.folders(), shots: now, menu: null });
    if (which === "all") this.tuck();
    else this.restart();
  }

  private async chooseFolder(which: MenuFor): Promise<void> {
    this.set({ menu: null });
    const front = this.state.shots[0];
    const child = Bun.spawn(
      [
        process.execPath,
        join(shellDir, "apps", "dialog", "main.tsx"),
        "--file-selection",
        "--directory",
        "--title=Save To",
        ...(front ? [`--filename=${dirname(front.path)}/`] : []),
      ],
      { stdin: "ignore", stdout: "pipe", stderr: "ignore" },
    );
    const [out, code] = await Promise.all([new Response(child.stdout).text(), child.exited]);
    const folder = out.trim();
    if (code === 0 && folder.startsWith("/")) await this.saveTo(which, folder);
    else this.resume();
  }

  private folders(): Pick<CardState, "standard" | "recent" | "folder"> {
    const home = this.state.home;
    const standard = standardFolders(defaultScreenshotDirectory(), userDirs(), home);
    return { standard, recent: recentFolders(readPrefs().recent, home), folder: screenshotDirectory() };
  }

  private remove(id: number): void {
    const shots = withoutShot(this.state.shots, id);
    if (shots.length === 0) return this.tuck();
    this.set({ shots, menu: null });
    this.restart();
  }

  /** Slide out, then close. */
  private tuck(): void {
    this.stopTicking();
    this.hovering = false;
    this.set({ shown: false, menu: null });
    setTimeout(() => {
      if (this.state.shown) return;
      this.set({ shots: [] });
      this.overlay?.close();
      this.overlay = null;
    }, OUT_MS);
  }

  private restart(): void {
    this.countdown = startCountdown(Date.now());
    if (this.hovering || this.state.menu) this.pause();
    this.startTicking();
  }

  private pause(): void {
    if (this.countdown) this.countdown = stopCountdown(this.countdown, Date.now());
  }

  private resume(): void {
    if (this.countdown) this.countdown = resumeCountdown(this.countdown, Date.now());
  }

  private startTicking(): void {
    this.tick ??= setInterval(() => {
      const countdown = this.countdown;
      if (!countdown) return;
      const now = Date.now();
      if (timeLeft(countdown, now) <= 0) return this.tuck();
      const left = shareLeft(countdown, now);
      if (Math.abs(left - this.state.left) > 0.005) this.set({ left });
    }, TICK_MS);
  }

  private stopTicking(): void {
    if (this.tick) clearInterval(this.tick);
    this.tick = null;
    this.countdown = null;
  }

  private async show(): Promise<void> {
    this.sendRegion();
    if (this.overlay) return;
    this.opening ??= (async () => {
      const output = await this.deps.output().catch(() => undefined);
      if (this.overlay || this.state.shots.length === 0) return;
      this.region = "";
      this.overlay = this.deps.open(
        {
          title: "Capture",
          width: SURFACE_WIDTH,
          height: SURFACE_HEIGHT,
          surface: {
            layer: "overlay",
            anchor: ["bottom", "right"],
            keyboard: "on-demand",
            namespace: CARD_NAMESPACE,
            ...(output === undefined ? {} : { output }),
          },
        },
        <Card store={this} />,
        () => {
          this.overlay = null;
        },
      );
      this.sendRegion();
    })().finally(() => {
      this.opening = null;
    });
    await this.opening;
  }

  /** The surface takes the pointer only on the card and its open menu. */
  private sendRegion(): void {
    const front = this.state.shots[0];
    if (!front || !this.deps.compositor) return;
    const card = cardRect(pictureHeight(front.width, front.height), peeksOf(this.state.shots).length);
    const rects = [card];
    if (this.state.menu) rects.push(menuRect(menuRows(saveMenu(this.state, this.state.menu, this.actions)), card, CARD_WIDTH));
    const key = JSON.stringify(rects);
    if (key === this.region) return;
    this.region = key;
    this.deps.compositor.inputRegion({ namespace: CARD_NAMESPACE, rects }).catch(() => {});
  }

  private set(change: Partial<CardState>): void {
    this.state = { ...this.state, ...change };
    for (const listener of this.listeners) listener();
    this.sendRegion();
  }

  readonly subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  readonly snapshot = (): CardState => this.state;

  /** For the view: the actions, with Esc. */
  get act(): CardActions {
    return this.actions;
  }
}

function Card({ store }: { store: CaptureCards }) {
  const state = useSyncExternalStore(store.subscribe, store.snapshot);
  return <CaptureCard state={state} actions={store.act} />;
}
