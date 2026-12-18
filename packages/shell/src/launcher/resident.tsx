/**
 * Keep the launcher's Metal host, GPU context, fonts and React root for
 * the session. With layer-visibility we can keep its renderer too. A ❖
 * tap on the same screen need only paint a fresh tree in the old window.
 *
 * Without that call, open a new window each time on the resident host.
 * With a host too old to hide its window, use an ordinary overlay. A host
 * that dies is replaced a moment later and closes the current opening.
 */

import { MOTION, TextSelectionLook } from "@dashi/ui";
import { type NativeHostOptions, type NativeHostTransport, type NativeRoot, type NativeWindowOptions, render, spawnNativeHost, View } from "@mirinjs/metal";
import type { ReactElement } from "react";
import type { OverlayHandle } from "../overlay.tsx";
import { noteHost, shellHostOptions } from "../shared/metal/index.ts";
import { Slot, SlotView } from "./lib/resident-slot.tsx";

type Spawn = (binary: string, options: NativeHostOptions) => NativeHostTransport;

/**
 * The launcher's motion (docs/design.html, Motion): it fades in from 0.96 of its size over
 * 160 ms (the compositor's `layer-motion`), and its list follows its rows' height over 120 ms
 * (a resident host's `heightTransitionMs`), both ease-out cubic, both off with Reduce Motion.
 */
export const LAUNCHER_MOTION = { namespace: "dashi.launcher", openMs: MOTION.open, fromScale: 0.96, heightMs: MOTION.quick } as const;

/** What a host binary that can hide and open again names. */
export const RESIDENT_MARKER = "MIRIN_METAL_RESIDENT";
/** A host that died is replaced after this long. */
const RESPAWN = { afterMs: 1500 } as const;
/** Without a paint or an IPC answer, go back to opening native windows. */
const REUSE_LIMIT_MS = 200;

/** Whether the host binary keeps a deferred host resident: it names `MIRIN_METAL_RESIDENT`. */
export async function hostIsResident(binary: string): Promise<boolean> {
  const grep = Bun.spawn(["grep", "-aqF", RESIDENT_MARKER, binary], { stdout: "ignore", stderr: "ignore" });
  return (await grep.exited) === 0;
}

/** The window part of an overlay's options. */
const windowOf = ({ title, appId, width, height, surface, titleBar }: NativeHostOptions): NativeWindowOptions => ({
  title,
  appId: appId ?? "dev.dashi.shell",
  width,
  height,
  surface,
  titleBar,
});

/** Hide a resident host's window: `hide()` on a transport that has it, else its line. */
function hideWindow(host: NativeHostTransport): void {
  const hide: unknown = Reflect.get(host, "hide");
  if (typeof hide === "function") hide.call(host);
  else host.send('{"hide":true}');
}

export interface ResidentOptions {
  /** Whether the binary keeps hosts resident (`hostIsResident`). */
  supports?: (binary: string) => Promise<boolean>;
  spawn?: Spawn;
  /** Unmap or remap this overlay in place. An older compositor rejects the request. */
  visibility?: ((visible: boolean) => Promise<unknown>) | undefined;
  /** Hears each open's first frame, ms after `open` was asked (the timing log). */
  onFrame?: (ms: number) => void;
}

type Opening = {
  key: number;
  onClosed: (() => void) | undefined;
  openedAt: number;
  window: NativeWindowOptions;
  phase: "mount" | "paint" | "show" | "native" | "ready";
  fallback?: ReturnType<typeof setTimeout>;
};

export class ResidentHost {
  private host: NativeHostTransport | null = null;
  private root: NativeRoot | null = null;
  private readonly slot = new Slot();
  private readonly supported: Promise<boolean>;
  private isSupported = false;
  private shown: Opening | null = null;
  private hidden: { window: NativeWindowOptions; ready: Promise<boolean> } | null = null;
  private prepared: (() => void) | null = null;
  private opens = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private stopped = false;

  constructor(
    private readonly binary: string,
    private readonly options: ResidentOptions = {},
  ) {
    this.supported = (options.supports ?? hostIsResident)(binary).catch(() => false);
    void this.supported.then((ok) => {
      this.isSupported = ok;
      if (ok) this.start();
    });
  }

  /** Resolves once it is known whether the launcher is resident (tests). */
  ready(): Promise<boolean> {
    return this.supported;
  }

  /** Whether `open` would show now: the host is resident and up. */
  isReady(): boolean {
    return this.isSupported && this.host !== null && !this.stopped;
  }

  /**
   * Paint a sample once off screen, then unmount it. Only with
   * session.hiddenLayers, so it cannot take the keyboard.
   */
  prepare(options: NativeHostOptions, sample: ReactElement): void {
    const host = this.host;
    const window = windowOf(options);
    const surface = options.surface;
    if (!host || !this.options.visibility || this.stopped || this.opens > 0 || this.hidden) return;
    if (!surface || !("namespace" in surface) || surface.namespace !== LAUNCHER_MOTION.namespace) return;
    const ready = this.slot.set(sample, -1).then(async () => {
      if (this.host !== host) return false;
      const frame = Promise.withResolvers<void>();
      this.prepared = frame.resolve;
      host.open({ ...window, surface: { ...surface, namespace: `hidden:${surface.namespace}` } });
      const kept = await this.keep(host, frame.promise);
      if (this.prepared === frame.resolve) this.prepared = null;
      if (this.host === host) void this.slot.set(null, 0);
      return kept;
    });
    this.hidden = { window, ready };
  }

  /** Whether the window is shown now. */
  isShown(): boolean {
    return this.shown !== null;
  }

  /**
   * Show `element` in a window opened as `options` say, or null when there is
   * no resident host (the caller opens it another way). `onClosed` runs once,
   * however it went.
   */
  open(options: NativeHostOptions, element: ReactElement, onClosed?: () => void): OverlayHandle | null {
    const host = this.host;
    if (!this.isReady() || !host || this.shown) return null;
    const key = ++this.opens;
    const shown: Opening = { key, onClosed, openedAt: performance.now(), window: windowOf(options), phase: "mount" };
    this.shown = shown;
    void this.show(host, shown, element);
    return { close: () => this.hide(key) };
  }

  private async show(host: NativeHostTransport, shown: Opening, element: ReactElement): Promise<void> {
    const hidden = this.hidden;
    if (hidden) {
      // A rapid second tap waits for both the unmap and the empty tree.
      const kept = await hidden.ready;
      if (this.shown !== shown) return;
      if (kept && JSON.stringify(hidden.window) === JSON.stringify(shown.window)) {
        // The host only reports a first frame once per native window. A
        // freshly mounted root reports its own bounds on its first paint.
        shown.phase = "paint";
        shown.fallback = setTimeout(() => this.replace(shown), REUSE_LIMIT_MS);
        await this.slot.set(
          <View style={{ flex: 1 }} onLayout={() => this.painted(shown)}>
            {element}
          </View>,
          shown.key,
        );
        return;
      }
      if (kept) hideWindow(host);
      this.hidden = null;
    }
    await this.slot.set(element, shown.key);
    if (this.shown !== shown) return;
    shown.phase = "native";
    host.open(shown.window);
  }

  private painted(shown: Opening): void {
    if (this.shown !== shown || shown.phase !== "paint" || !this.options.visibility) return;
    shown.phase = "show";
    this.hidden = null;
    void this.options.visibility(true).then(
      () => {
        if (shown.phase === "show") this.readyFrame(shown);
      },
      () => this.replace(shown),
    );
  }

  /** Lost output, no paint or failed remap: keep the new tree, reopen its native window. */
  private replace(shown: Opening): void {
    if (this.shown !== shown || !this.host || (shown.phase !== "paint" && shown.phase !== "show")) return;
    clearTimeout(shown.fallback);
    this.hidden = null;
    shown.phase = "native";
    hideWindow(this.host);
    this.host.open(shown.window);
  }

  private readyFrame(shown: Opening): void {
    if (this.shown !== shown || (shown.phase !== "native" && shown.phase !== "show")) return;
    clearTimeout(shown.fallback);
    shown.phase = "ready";
    this.options.onFrame?.(performance.now() - shown.openedAt);
  }

  /** Hide the window that open `key` showed (a later open is left alone). */
  private hide(key: number): void {
    const shown = this.shown;
    if (!shown || shown.key !== key) return;
    this.shown = null;
    clearTimeout(shown.fallback);
    const host = this.host;
    const blank = this.slot.set(null, 0);
    if (host && shown.phase === "ready" && this.options.visibility) {
      this.hidden = { window: shown.window, ready: this.keep(host, Promise.all([this.options.visibility(false), blank])) };
    } else if (host && (shown.phase === "native" || shown.phase === "show" || shown.phase === "ready")) {
      hideWindow(host);
    }
    shown.onClosed?.();
  }

  private async keep(host: NativeHostTransport, done: Promise<unknown>): Promise<boolean> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<false>((resolve) => {
      timer = setTimeout(() => resolve(false), REUSE_LIMIT_MS);
    });
    const ready = done.then(
      () => true,
      () => false,
    );
    const kept = await Promise.race([ready, timeout]);
    clearTimeout(timer);
    if (!kept && this.host === host) hideWindow(host);
    return kept;
  }

  stop(): void {
    this.stopped = true;
    if (this.timer) clearTimeout(this.timer);
    const shown = this.shown;
    this.shown = null;
    this.hidden = null;
    clearTimeout(shown?.fallback);
    this.root?.unmount();
    this.root = null;
    this.host?.close();
    this.host = null;
    shown?.onClosed?.();
  }

  private start(): void {
    if (this.host || this.stopped) return;
    const host = noteHost((this.options.spawn ?? spawnNativeHost)(this.binary, shellHostOptions({ appId: "dev.dashi.shell", deferred: true })));
    this.host = host;
    this.root = render(
      <TextSelectionLook>
        <SlotView slot={this.slot} />
      </TextSelectionLook>,
      host,
    );
    host.onEvent((event) => {
      const kind: string = event.type;
      const shown = this.shown;
      if (kind !== "frame" || this.host !== host) return;
      this.prepared?.();
      if (shown?.phase === "native") this.readyFrame(shown);
    });
    host.onClose(() => {
      if (this.host !== host) return;
      this.host = null;
      this.root?.unmount();
      this.root = null;
      // Shown when it went (a crash, the compositor closed it): that is a close.
      const shown = this.shown;
      this.shown = null;
      this.hidden = null;
      clearTimeout(shown?.fallback);
      void this.slot.set(null, 0);
      shown?.onClosed?.();
      if (!this.stopped) this.timer = setTimeout(() => this.restart(), RESPAWN.afterMs);
    });
  }

  private restart(): void {
    this.timer = null;
    this.start();
  }
}
