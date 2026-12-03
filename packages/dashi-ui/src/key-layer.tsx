/**
 * The key layer (UI-20; decisions.md D1134; the roast's power-user `mock-keys`): while the person holds ❖, every
 * control that has a key wears it, a raised keycap (UI-19) laid over the control's own glyph, and nothing shows at
 * rest. Dark Mode-like, it is the host's state: the shell tells an app's window when ❖ is held and let go (the menus
 * channel's `keys`), the app kit feeds it in here (`KeyLayer`), and a control names its key (`ToolbarButton`'s and a
 * segment's `keys`). Outside a `KeyLayer` nothing ever shows.
 */

import { View } from "@mirinjs/metal";
import { createContext, createElement, type ReactNode, useContext, useSyncExternalStore } from "react";
import { Keycap } from "./keycap.tsx";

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

/** How far past a control's sides its key may reach (a "⇧❖N" is wider than a 32 button). */
export const KEY_OVER = { reach: 12 } as const;

/** A control's key, laid over it while ❖ is held; nothing at rest, and nothing for a control without one. */
export function KeyOver({ keys, testID }: { keys: string | undefined; testID?: string }) {
  const shown = useKeyLayer();
  if (!shown || keys === undefined) return null;
  return (
    <View
      {...(testID ? { testID } : {})}
      style={{
        position: "absolute",
        left: -KEY_OVER.reach,
        right: -KEY_OVER.reach,
        top: 0,
        bottom: 0,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Keycap keys={keys} tone="raised" />
    </View>
  );
}
