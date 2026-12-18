/**
 * Keep Awake's menu on the popover surface (menus/lib/popover.tsx draws it
 * for the `keep-awake` popover): it follows Keep Awake and the apps' holds as
 * they change, and asks Helium for its downloads as it opens, so "Until the
 * download finishes" is there when one is.
 */

import { useEffect, useSyncExternalStore } from "react";
import { KeepAwakePanel } from "./panel.tsx";
import type { KeepAwakeSource } from "./types.ts";

export function KeepAwakePopover({ source, right, close, escape }: { source: KeepAwakeSource; right: number; close: () => void; escape: () => void }) {
  const snapshot = useSyncExternalStore(source.subscribe, source.getSnapshot);
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, as the menu opens.
  useEffect(() => source.refresh(), []);
  return <KeepAwakePanel snapshot={snapshot} apps={source.apps()} actions={source.actions} right={right} onClose={close} onEscape={escape} />;
}
