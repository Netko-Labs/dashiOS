/** A television (television/lib/television.tsx) over a compositor, windows and a home that only say what was asked of them. */

import type { Home } from "@dashi/home";
import type { NativeHostOptions } from "@mirinjs/metal";
import type { ReactElement } from "react";
import type { Entry } from "../../src/shared/app-entries/index.ts";
import type { TelevisionScreenProps } from "../../src/television/lib/screen.tsx";
import { Television, type TelevisionNeeds } from "../../src/television/lib/television.tsx";

export const entry = (id: string, more: Partial<Entry> = {}): Entry => ({ id, name: id, icon: "", keywords: [], ...more });
const FRAME = { x: 0, y: 0, width: 1280, height: 720 };
const HOUSE: Home = { subscribe: () => () => {}, get: () => ({ online: true, tiles: [] }), act: () => {}, stop: () => {} };

let running: Television | null = null;
/** After each test: the last television made is closed. */
export const closeTelevision = (): void => running?.close();

export function television(
  windows: { id: number; appId: string; state: string; pid?: number | null }[] = [],
  locked = false,
  /** What an app said touch is for (television/lib/app-touch.ts); none by default. */
  appTouch?: TelevisionNeeds["appTouch"],
) {
  const opened: { options: NativeHostOptions; props: TelevisionScreenProps; die: () => void }[] = [];
  const said: string[] = [];
  const motion: string[] = [];
  let lock: (locked: boolean) => void = () => {};
  const none = { subscribe: () => () => {}, getSnapshot: () => [] };
  // The windows as the compositor lists them, front first; `shown` is what was last read of them.
  const live = { windows };
  let shown: typeof windows = [];
  const hearing = new Set<() => void>();
  const read = async (): Promise<typeof windows> => {
    shown = live.windows;
    for (const listener of hearing) listener();
    return shown;
  };
  const needs = {
    compositor: {
      outputs: async () => [{ name: "HDMI-A-1", primary: true, frame: FRAME }],
      session: async () => ({ locked }),
      cursorShown: async ({ shown }: { shown: boolean }) => void said.push(shown ? "arrow" : "no arrow"),
      focus: async ({ window }: { window: number }) => void said.push(`focus ${window}`),
    },
    windows: {
      subscribe: (listener: () => void) => {
        hearing.add(listener);
        return () => hearing.delete(listener);
      },
      getSnapshot: () => shown,
      read,
      closeAll: async (ids: number[]) => void said.push(`close ${ids}`),
    },
    home: HOUSE,
    touch: { ask: (use: string) => void said.push(use), close: () => {} },
    ...(appTouch ? { appTouch } : {}),
    settings: { ...none, step: () => {}, refresh: async () => {} },
    media: { subscribe: () => () => {}, getSnapshot: () => null, command: async () => {} },
    apps: () => [entry("files"), entry("film")],
    installedApp: (id: string) => entry(id),
    launch: ({ id }: Entry) => void said.push(`launch ${id}`),
    motion: { cover: (covered: boolean) => void motion.push(covered ? "still" : "moves") },
    onLocked: (listener: (locked: boolean) => void) => {
      lock = listener;
      return () => {};
    },
    open: (options: NativeHostOptions, element: ReactElement, onClosed?: () => void) => {
      opened.push({ options, props: element.props as TelevisionScreenProps, die: () => onClosed?.() });
      return { close: () => void said.push("closed") };
    },
  };
  running = new Television(needs as unknown as TelevisionNeeds);
  /** The windows changed, and the shell read them again (windows.ts). */
  const put = (now: typeof windows): Promise<typeof windows> => {
    live.windows = now;
    return read();
  };
  return { tv: running, opened, said, motion, put, setLocked: (on: boolean) => lock(on) };
}
