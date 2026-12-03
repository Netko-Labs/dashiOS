/**
 * The key layer (UI-20; decisions.md D1134, D1222; the roast's power-user `mock-keys`): while the person holds ❖,
 * every control that has a key wears it, a raised keycap (UI-19) hung under the control, centred, so its glyph stays
 * in sight, and nothing shows at rest. Dark Mode-like, it is the host's state: the shell tells an app's window when ❖
 * is held and let go (the menus channel's `keys`), the app kit feeds it in here (`KeyLayer`), and a control names its
 * key (`ToolbarButton`'s and a segment's `keys`). Outside a `KeyLayer` nothing ever shows.
 */

import { type Bounds, createPortal, View } from "@mirinjs/metal";
import { createContext, createElement, type ReactNode, useContext, useState, useSyncExternalStore } from "react";
import { KEYCAP, Keycap } from "./keycap.tsx";
import { SPACE } from "./theme/index.ts";
import { useWindowLayer } from "./tooltip.tsx";

/** Where "❖ is held" comes from: the app kit's menus connection, a test's stand-in. */
export interface KeyLayerSource {
  subscribe(listener: () => void): () => void;
  shown(): boolean;
}

const NEVER: KeyLayerSource = { subscribe: () => () => {}, shown: () => false };
const Source = createContext<KeyLayerSource>(NEVER);

/** Everything under it shows its keys while `source` says ❖ is held. */
export function KeyLayer({ source, children }: { source: KeyLayerSource; children?: ReactNode }): ReactNode {
  return createElement(Source.Provider, { value: source }, children);
}

/** Whether ❖ is held now; repaints the caller when it is pressed or let go. */
export function useKeyLayer(): boolean {
  const source = useContext(Source);
  return useSyncExternalStore(source.subscribe, source.shown);
}

/** How far past a control's sides its key may reach (a "⇧❖N" is wider than a 32 button), and how far under it it hangs. */
export const KEY_OVER = { reach: 12, gap: SPACE.xs } as const;

/**
 * Where a control's key hangs in its window: centred under `control`, `KEY_OVER.gap` below it (and `drop` more: a
 * segment sits inside its track, so it hangs by the track's inset to line up with the buttons' keys), as wide as it
 * may reach.
 */
export function keyPlace(control: Bounds, drop = 0): { left: number; top: number; width: number } {
  return {
    left: control.x - KEY_OVER.reach,
    top: control.y + control.height + KEY_OVER.gap + drop,
    width: control.width + 2 * KEY_OVER.reach,
  };
}

/**
 * A control's key while ❖ is held, hung under it so its glyph stays in sight (D1222); nothing at rest, and nothing for a
 * control without one. Drawn in the window's top layer (as a tooltip is), so the content under the toolbar never
 * paints over it: a `place` ruler the control's size says where the control is. Outside a window's layer (no
 * `AppWindow`) it hangs from the control itself.
 */
export function KeyOver({ keys, testID, drop = 0 }: { keys: string | undefined; testID?: string; drop?: number }) {
  const shown = useKeyLayer();
  const layer = useWindowLayer();
  const [control, setControl] = useState<Bounds | null>(null);
  if (!shown || keys === undefined) return null;
  const cap = <Keycap keys={keys} tone="raised" />;
  const id = testID ? { testID } : {};
  if (layer === null) {
    const hang = KEYCAP.height + KEY_OVER.gap + drop;
    return (
      <View {...id} style={{ position: "absolute", left: -KEY_OVER.reach, right: -KEY_OVER.reach, bottom: -hang, alignItems: "center" }}>
        {cap}
      </View>
    );
  }
  const place = control ? keyPlace(control, drop) : null;
  return (
    <>
      <View
        {...(testID ? { testID: `${testID}:place` } : {})}
        onLayout={(bounds) => setControl((now) => (now && sameBounds(now, bounds) ? now : bounds))}
        style={{ position: "absolute", left: 0, top: 0, right: 0, bottom: 0 }}
      />
      {place &&
        createPortal(
          <View {...id} style={{ position: "absolute", left: place.left, top: place.top, width: place.width, alignItems: "center" }}>
            {cap}
          </View>,
          layer,
        )}
    </>
  );
}

const sameBounds = (a: Bounds, b: Bounds): boolean => a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;
