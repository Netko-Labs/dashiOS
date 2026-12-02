/**
 * The taskbar's hover pictures wired to its keys (design.html AN-5, D1033): pictures-model.ts decides when they show,
 * taskbar-pictures.tsx draws them, and the PictureHost asks the compositor. This holds the windows of the key whose
 * pictures are open (asked again as its windows come and go), sends their live pictures once the cards have held
 * still, peeks at the one rested on when it shows, and gives the surface's input region: the bar, and the pictures
 * (with the gap under them) only while they show, so the room over the bar never takes a click meant for a window.
 */

import type { Bounds } from "@mirinjs/metal";
import { type ReactNode, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { TASKBAR } from "../../theme.ts";
import type { PictureHost, PicturePlace, PictureWindow } from "../types.ts";
import { HoverPictures, PICTURES_HEADROOM, type PicturesLaid, picturesLaid } from "./pictures-model.ts";
import type { TaskbarKey } from "./taskbar-model.ts";
import { PicturesPanel } from "./taskbar-pictures.tsx";

/** How long the cards must hold still before their pictures are drawn: a few frames, as the launcher's. */
export const SETTLE_MS = 50;
/** The bar's width before it is laid out: wider than any screen, so the whole bar takes clicks from the start. */
const ANY_WIDTH = 65_535;

export interface TaskbarHoverInput {
  host: PictureHost | null;
  keys: readonly TaskbarKey[];
  /** Where each key was last laid out on the surface (its pixels). */
  laid: { readonly current: ReadonlyMap<string, Bounds> };
  /** The bar's width (the surface's), once laid out. */
  width: number | null;
  output: string | undefined;
  /** The rects that take the pointer, on the surface: the bar, and the pictures while they show. */
  onRegion?: ((rects: readonly Bounds[]) => void) | undefined;
}

export interface TaskbarHover {
  keyHover(key: string, inside: boolean): void;
  /** The key whose pictures the pointer is in: it stays lit. */
  held(key: string): boolean;
  /** A press, a menu, a drag: the pictures go. */
  dismiss(): void;
  panel: ReactNode;
}

/** The surface's rects that take the pointer: the bar, then the pictures' column while they show. */
export function hoverRegion(width: number | null, open: PicturesLaid | null): Bounds[] {
  const bar = { x: 0, y: PICTURES_HEADROOM, width: width ?? ANY_WIDTH, height: TASKBAR.height };
  return open ? [bar, { x: open.x, y: 0, width: open.width, height: PICTURES_HEADROOM }] : [bar];
}

/** The open key's windows, asked of the compositor again whenever how many it has changes; none while closed. */
function useOpenWindows(host: PictureHost | null, open: TaskbarKey | null, onEmpty: () => void): PictureWindow[] {
  const [windows, setWindows] = useState<PictureWindow[]>([]);
  const entryKey = open?.entry.key ?? null;
  const count = open?.entry.windows.length ?? 0;
  // biome-ignore lint/correctness/useExhaustiveDependencies: asked again when the key or its count of windows changes.
  useEffect(() => {
    if (!host || entryKey === null) return void setWindows([]);
    let live = true;
    void host
      .windows(entryKey)
      .then((list) => {
        if (!live) return;
        setWindows(list);
        if (list.length === 0) onEmpty();
      })
      .catch((error) => console.error("dashi-shell: the taskbar's pictures:", error instanceof Error ? error.message : error));
    return () => {
      live = false;
    };
  }, [host, entryKey, count]);
  return windows;
}

/** The live pictures' places, sent once the cards have held still `SETTLE_MS`, and taken back when they go. */
function usePictureSender(host: PictureHost | null, output: string | undefined) {
  const frames = useRef(new Map<number, Bounds>());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sent = useRef(false);
  const cancel = (): void => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  // Gone with the taskbar (a style switched, the bar hidden): nothing left waiting, and no picture left on screen.
  // biome-ignore lint/correctness/useExhaustiveDependencies: the host and the screen of the bar's first draw; a new bar is a new host.
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
      if (sent.current) host?.show([], TASKBAR.height + PICTURES_HEADROOM, output);
    },
    [],
  );
  return {
    place(window: number, bounds: Bounds | null, shown: readonly number[]): void {
      if (bounds) frames.current.set(window, bounds);
      else frames.current.delete(window);
      cancel();
      timer.current = setTimeout(() => {
        timer.current = null;
        const places: PicturePlace[] = shown.flatMap((id) => {
          const box = frames.current.get(id);
          return box && box.width > 0 && box.height > 0 ? [{ window: id, x: box.x, y: box.y, w: box.width, h: box.height }] : [];
        });
        sent.current = places.length > 0;
        host?.show(places, TASKBAR.height + PICTURES_HEADROOM, output);
      }, SETTLE_MS);
    },
    clear(): void {
      cancel();
      frames.current.clear();
      if (sent.current) host?.show([], TASKBAR.height + PICTURES_HEADROOM, output);
      sent.current = false;
    },
  };
}

export function useTaskbarHover({ host, keys, laid, width, output, onRegion }: TaskbarHoverInput): TaskbarHover {
  const latest = useRef(keys);
  latest.current = keys;
  const pictures = useMemo(() => new HoverPictures((key) => (latest.current.find((each) => each.key === key)?.entry.windows.length ?? 0) > 0), []);
  useEffect(() => () => pictures.close(), [pictures]);
  const state = useSyncExternalStore(pictures.subscribe, pictures.getSnapshot);
  const open = (state.open !== null && keys.find((each) => each.key === state.open)) || null;
  const windows = useOpenWindows(host, open, () => pictures.dismiss());
  const sender = usePictureSender(host, output);
  const box = open ? laid.current.get(open.key) : undefined;
  const layout = open && box && windows.length > 0 && width ? picturesLaid(windows.length, box.x + box.width / 2, width) : null;
  const shown = layout ? windows.slice(-layout.count) : [];
  // Closed, or moved on to another key: the pictures drawn so far go at once, before the new cards settle.
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs as the pictures open, close or change hands.
  useEffect(() => {
    sender.clear();
  }, [layout === null, open?.key]);
  // Peek only at a window that shows (minimized and other Spaces' windows draw nothing alone).
  const peekable = state.peek !== null && shown.some((window) => window.id === state.peek && window.shown) ? state.peek : null;
  // A peek ends when the pointer moves on, and when the bar goes mid-peek: every window shows as it is again.
  useEffect(() => {
    host?.peek(peekable);
    return () => {
      if (peekable !== null) host?.peek(null);
    };
  }, [host, peekable]);
  const regionKey = layout ? `${layout.x}:${layout.width}` : "";
  // biome-ignore lint/correctness/useExhaustiveDependencies: sent when the pictures' room or the bar's width changes.
  useEffect(() => onRegion?.(hoverRegion(width, layout)), [regionKey, width, onRegion]);
  const panel =
    open && layout ? (
      <PicturesPanel
        icon={open.entry.app.icon}
        appName={open.entry.app.name}
        windows={shown}
        laid={layout}
        top={0}
        onInside={(inside) => pictures.inside(inside)}
        onPoint={(window) => pictures.pointAt(window)}
        onPick={(window) => {
          host?.focus(window);
          pictures.dismiss();
        }}
        onClose={(window) => host?.close(window)}
        onPicture={(window, bounds) =>
          sender.place(
            window,
            bounds,
            shown.map((each) => each.id),
          )
        }
      />
    ) : null;
  return {
    keyHover: (key, inside) => (inside ? pictures.keyEnter(key) : pictures.keyLeave(key)),
    held: (key) => state.open === key && state.inside,
    dismiss: () => pictures.dismiss(),
    panel,
  };
}
