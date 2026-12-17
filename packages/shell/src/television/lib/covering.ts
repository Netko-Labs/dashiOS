import type { NativeHostOptions } from "@mirinjs/metal";
import type { mainScreen } from "./windows.ts";

export type TvScreen = NonNullable<ReturnType<typeof mainScreen>>;

/** Where a prompt goes when no screen is known: the compositor's choice. */
export const ANY_SCREEN: TvScreen = { name: "", frame: { x: 0, y: 0, width: 1280, height: 720 } };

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
