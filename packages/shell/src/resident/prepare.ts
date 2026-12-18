import type { NativeHostOptions } from "@mirinjs/metal";
import type { ReactElement } from "react";
import type { Compositor } from "../compositor/index.ts";
import type { ResidentHost } from "./host.tsx";

interface Sample {
  window: NativeHostOptions;
  element: ReactElement;
}

/** A single optional paint after login. An older compositor would show the hidden window and take the keyboard. */
export function prepareAfter(
  delay: number,
  compositor: Pick<Compositor, "session">,
  host: Pick<ResidentHost, "isReady" | "isShown" | "prepare">,
  sample: () => Promise<Sample | null>,
): () => void {
  let stopped = false;
  const prepare = async () => {
    if (!host.isReady() || host.isShown()) return;
    const session = await compositor.session();
    if (!session.hiddenLayers || session.locked || stopped) return;
    const first = await sample();
    if (first && !stopped) host.prepare(first.window, first.element);
  };
  const timer = setTimeout(() => void prepare().catch(() => {}), delay);
  return () => {
    stopped = true;
    clearTimeout(timer);
  };
}
