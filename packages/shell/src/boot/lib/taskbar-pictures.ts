/**
 * The taskbar's hover pictures and peek, asked of the compositor (design.html AN-5, decisions.md D1033; the Dock's
 * `PictureHost`): an app's windows by its Dock key (matched to apps as the Dock matches them, `matchEntry`), their live
 * pictures moved from the taskbar's surface to the screen (`window-thumbnails`), the peek with the other windows as
 * thin glass at the windows' own radius (`peek`), a window brought forward or closed. In order, one request at a time.
 */

import { placedOutputs } from "../../arrange/index.ts";
import type { Compositor } from "../../compositor/index.ts";
import type { PictureHost, PicturePlace, PictureWindow } from "../../dock/index.ts";
import { matchEntry } from "../../dock/index.ts";
import type { Entry } from "../../shared/app-entries/index.ts";

export interface PictureHostNeeds {
  compositor: Pick<Compositor, "windows" | "outputs" | "windowThumbnails" | "peek" | "focus" | "close">;
  catalog: readonly Entry[];
  /** The windows' corner radius now (the person's choice): the outlines a peek draws wear it. */
  radius: () => number;
}

/** The Dock key an IPC window's app goes under (the Dock's `appKey`, from the compositor's numbers). */
const keyOf = (catalog: readonly Entry[], appId: string): string => matchEntry(catalog, appId)?.id ?? appId;

/** A surface's places on the screen whose frame is `frame`: the surface spans its width at its foot, `height` tall. */
export function placesOnScreen(
  places: readonly PicturePlace[],
  frame: { x: number; y: number; height: number },
  height: number,
): Array<{ window: number; x: number; y: number; w: number; h: number }> {
  const top = frame.y + frame.height - height;
  return places.map((place) => ({
    window: place.window,
    x: Math.round(frame.x + place.x),
    y: Math.round(top + place.y),
    w: Math.round(place.w),
    h: Math.round(place.h),
  }));
}

export function taskbarPictureHost({ compositor, catalog, radius }: PictureHostNeeds): PictureHost {
  let queue: Promise<unknown> = Promise.resolve();
  const inOrder = (what: string, run: () => Promise<unknown>): void => {
    queue = queue.then(run).catch((error) => console.error(`dashi-shell: the taskbar's ${what}:`, error instanceof Error ? error.message : error));
  };
  return {
    async windows(key: string): Promise<PictureWindow[]> {
      const all = await compositor.windows();
      return all
        .filter((window) => window.sheetOf === undefined && keyOf(catalog, window.appId) === key)
        .sort((a, b) => a.id - b.id)
        .map((window) => ({ id: window.id, title: window.title, shown: window.frame !== null && window.state !== "minimized" }));
    },
    show(places, surfaceHeight, output) {
      inOrder("pictures", async () => {
        if (places.length === 0) return compositor.windowThumbnails({ rects: [] });
        const screens = placedOutputs(await compositor.outputs());
        const screen = screens.find((each) => each.name === output) ?? screens[0];
        if (screen) return compositor.windowThumbnails({ rects: placesOnScreen(places, screen.frame, surfaceHeight) });
      });
    },
    peek(window) {
      inOrder("peek", () => compositor.peek(window === null ? {} : { window, outline: { level: "thin", radius: radius() } }));
    },
    focus(window) {
      inOrder("pictures", () => compositor.focus({ window }));
    },
    close(window) {
      inOrder("pictures", () => compositor.close({ window }));
    },
  };
}
