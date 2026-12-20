import type { NativeHostOptions } from "@mirinjs/metal";
import type { mainScreen } from "./windows.ts";

export type TvScreen = NonNullable<ReturnType<typeof mainScreen>>;

/** Where a prompt goes when no screen is known: the compositor's choice. */
export const ANY_SCREEN: TvScreen = { name: "", frame: { x: 0, y: 0, width: 1280, height: 720 } };

/**
 * The TV's own screens, by their layers' names: each stands on the wallpaper, and the compositor draws nothing of the
 * apps under it (IPC `curtain`; decisions.md D1714).
 */
export const CURTAINS: readonly string[] = ["dashi.tv", "dashi.polkit", "dashi.pin", "dashi.ask", "dashi.keep"];

/** A surface over everything on a screen, with the keyboard. */
export function covering(screen: TvScreen, title: string, namespace: string): NativeHostOptions {
  return {
    title,
    width: screen.frame.width,
    height: screen.frame.height,
    surface: {
      layer: "overlay",
      anchor: ["top", "bottom", "left", "right"],
      exclusiveZone: -1,
      keyboard: "exclusive",
      namespace,
      ...(screen.name === "" ? {} : { output: screen.name }),
    },
  };
}
