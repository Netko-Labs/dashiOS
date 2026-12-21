/**
 * The capture card (board 2): after a person's capture, the picture slides
 * up in the screen's bottom right corner on regular glass, with one row of
 * actions that stay in sight: Copy (it goes ahead), Save to ▾, and Delete
 * (its glyph in red). The line under the picture says where the file is.
 * Captures stack: the newest in front, two peeking out behind it, a count,
 * and "Save all N". A thin bar runs down the time before it tucks away. The
 * card is never in a capture (its namespace is held out of every hold).
 */

import { KeySink, type MenuEntry, MenuList, type MenuRowKind, tidyEntries } from "@dashios/ui";
import { type PointerInfo, View } from "@mirinjs/metal";
import { useEffect, useRef, useState } from "react";
import type { Folder } from "./lib/folders.ts";
import { CARD_WIDTH, cardHeight, cardRect, MARGIN, menuRect, pictureHeight } from "./lib/layout.ts";
import { FrontCard, Peeks } from "./lib/parts.tsx";
import { isSwipeAway, peeksOf } from "./lib/stack.ts";
import { type CardActions, type CardState, folderOf, type MenuFor } from "./lib/types.ts";

/** Sliding in and out. */
const SLIDE_MS = 220;

/** The Save to menu's rows: the four, the recent ones, then choosing another and making it where captures go. */
export function saveMenu(state: CardState, which: MenuFor, actions: CardActions): MenuEntry[] {
  const front = state.shots[0];
  const here = which === "one" && front ? folderOf(front.path) : null;
  const row = (folder: Folder): MenuEntry => ({ label: folder.label, checked: folder.path === here, onPress: () => actions.saveTo(which, folder.path) });
  const recent = state.recent.filter((folder) => !state.standard.some((each) => each.path === folder.path));
  return [
    ...state.standard.map(row),
    { type: "separator" },
    ...recent.map(row),
    { type: "separator" },
    { label: "Choose Folder…", onPress: () => actions.chooseFolder(which) },
    ...(here ? [{ label: "Make Screenshots Go Here", disabled: here === state.folder, onPress: () => actions.makeDefault(here) }] : []),
  ];
}

/** The rows the menu draws, by kind, for its height. */
export const menuRows = (entries: readonly MenuEntry[]): MenuRowKind[] =>
  tidyEntries(entries).map((entry) => (entry.type === "separator" ? "separator" : "item"));

/** Appearing doesn't animate: the card is drawn below its place first, then moves up into it. */
function useRisen(): boolean {
  const [risen, setRisen] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setRisen(true), 16);
    return () => clearTimeout(timer);
  }, []);
  return risen;
}

/** A drag across the card: it follows to the right, and far enough dismisses it. */
function useSwipe(onAway: () => void): { dx: number; onPointer: (event: PointerInfo) => void } {
  const from = useRef<{ x: number; y: number } | null>(null);
  const [dx, setDx] = useState(0);
  const onPointer = (event: PointerInfo): void => {
    if (event.phase === "down") from.current = { x: event.x, y: event.y };
    else if (event.phase === "move" && from.current) setDx(Math.max(0, event.x - from.current.x));
    else if (event.phase === "up" && from.current) {
      const away = isSwipeAway(event.x - from.current.x, event.y - from.current.y);
      from.current = null;
      if (away) onAway();
      else setDx(0);
    }
  };
  return { dx, onPointer };
}

export function CaptureCard({ state, actions }: { state: CardState; actions: CardActions }) {
  const risen = useRisen();
  const swipe = useSwipe(actions.dismiss);
  const front = state.shots[0];
  if (!front) return null;
  const picture = pictureHeight(front.width, front.height);
  const peeks = peeksOf(state.shots);
  const place = cardRect(picture, peeks.length);
  const up = risen && state.shown;
  const entries = state.menu ? tidyEntries(saveMenu(state, state.menu, actions)) : [];
  const menu = state.menu ? menuRect(menuRows(entries), place, CARD_WIDTH) : null;
  return (
    <View style={{ flex: 1 }}>
      {/* Its keys once it has them (a click on it): Esc closes the menu, else the card. */}
      <KeySink testID="capture-card:keys" onKey={(key) => key.kind === "escape" && (state.menu ? actions.menu(null) : actions.dismiss())} />
      <View
        testID="capture-card"
        onHoverChange={(on) => actions.hovered(on)}
        onPointer={swipe.onPointer}
        style={{
          position: "absolute",
          left: MARGIN + swipe.dx + (up ? 0 : CARD_WIDTH + MARGIN),
          bottom: MARGIN,
          width: CARD_WIDTH,
          height: place.height,
          opacity: up ? 1 : 0,
          transitionMs: swipe.dx > 0 ? 0 : SLIDE_MS,
        }}
      >
        <Peeks peeks={peeks} height={cardHeight(picture)} onForward={actions.forward} />
        <FrontCard state={state} actions={actions} front={front} picture={picture} height={cardHeight(picture)} />
      </View>
      {menu ? (
        <View style={{ position: "absolute", left: menu.x, top: menu.y }}>
          <MenuList
            testID="capture-card:menu"
            items={entries}
            minWidth={menu.width}
            maxWidth={menu.width}
            maxHeight={menu.height}
            onChoose={() => actions.menu(null)}
          />
        </View>
      ) : null}
    </View>
  );
}
