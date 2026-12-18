import { View } from "@mirinjs/metal";
import { Fragment, type ReactElement, useEffect, useSyncExternalStore } from "react";

/** The one element the resident root shows, and the commits that show it. */
export class Slot {
  private element: { key: number; element: ReactElement } | null = null;
  private readonly listeners = new Set<() => void>();
  private committed: { key: number; resolve: () => void } | null = null;

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  readonly snapshot = (): { key: number; element: ReactElement } | null => this.element;

  /** Show `element` (null: nothing); resolves once the root has committed it. */
  set(element: ReactElement | null, key: number): Promise<void> {
    this.element = element ? { key, element } : null;
    const done = new Promise<void>((resolve) => {
      this.committed?.resolve();
      this.committed = { key, resolve };
    });
    for (const listener of this.listeners) listener();
    return done;
  }

  /** The root committed what `key` showed. */
  commit(key: number): void {
    if (this.committed?.key !== key) return;
    this.committed.resolve();
    this.committed = null;
  }
}

export function SlotView({ slot }: { slot: Slot }) {
  const shown = useSyncExternalStore(slot.subscribe, slot.snapshot);
  const key = shown?.key ?? 0;
  useEffect(() => slot.commit(key), [slot, key]);
  // A key starts with an empty field. When closed, send a real empty
  // tree: a null root leaves the Metal host holding the last search.
  return shown ? <Fragment key={shown.key}>{shown.element}</Fragment> : <View />;
}
