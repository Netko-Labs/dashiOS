/**
 * The toolbar's controls: back and forward before the omnibox; view switch,
 * new folder, and the menu after it. In the Trash, Empty is a glyph in New
 * Folder's slot, so the toolbar keeps its shape in every place. A narrow
 * window (`compact`, chrome.ts) leaves both to the "…" menu, which has them.
 * (⇧-click and ❖-click select several: no select mode.) Files names the keys
 * that do the same (`ToolbarKeys`): while ❖ is held each control wears its key
 * (design.html UI-20, D1134); the chooser has none.
 */

import { MORE, Segmented, SPACE, ToolbarButton } from "@dashios/ui";
import { View } from "@mirinjs/metal";
import { useFiles, useFilesOps, useFilesState } from "./context.ts";
import { BACK, FOLDER_PLUS, FORWARD, GRID, LIST, sidebarGlyph } from "./glyphs.ts";

/** The keys that do what the toolbar's controls do (Files' menus' keys), worn over them while ❖ is held. */
export interface ToolbarKeys {
  back: string;
  forward: string;
  icons: string;
  list: string;
  newFolder: string;
}

export function Leading({ keys }: { keys?: ToolbarKeys }) {
  const { store } = useFiles();
  const state = useFilesState();
  return (
    <View style={{ flexDirection: "row", gap: SPACE.xxs, flexShrink: 0 }}>
      <ToolbarButton
        glyph={BACK}
        tooltip="Back"
        testID="back"
        disabled={!state.canBack}
        onPress={() => store.goBack()}
        {...(keys ? { keys: keys.back } : {})}
      />
      <ToolbarButton
        glyph={FORWARD}
        tooltip="Forward"
        testID="forward"
        disabled={!state.canForward}
        onPress={() => store.goForward()}
        {...(keys ? { keys: keys.forward } : {})}
      />
    </View>
  );
}

/** Icons or List: the kit's Segmented with glyph segments, each named (UI-2), each with its key when Files gives them. */
export function ViewPicker({ keys }: { keys?: ToolbarKeys }) {
  const { store } = useFiles();
  const { view } = useFilesState();
  const options = [
    { value: "icons" as const, label: "Icons", glyph: GRID, ...(keys ? { keys: keys.icons } : {}) },
    { value: "list" as const, label: "List", glyph: LIST, ...(keys ? { keys: keys.list } : {}) },
  ];
  return <Segmented testID="view" options={options} value={view} onChange={(next) => store.setView(next)} />;
}

export function Controls({
  onNewFolder,
  onMenu,
  menuOpen = false,
  compact = false,
  keys,
}: {
  onNewFolder: () => void;
  /** "…" was pressed: where the menu's top right goes. */
  onMenu: (point: { x: number; y: number }) => void;
  /** "…"'s menu is open: the button stays lit. */
  menuOpen?: boolean;
  /** A narrow window: New Folder and Empty are in "…" only. */
  compact?: boolean;
  keys?: ToolbarKeys;
}) {
  const { actions } = useFiles();
  const ops = useFilesOps();
  const state = useFilesState();
  return (
    <>
      <ViewPicker {...(keys ? { keys } : {})} />
      {compact ? null : state.location.kind === "trash" ? (
        <ToolbarButton
          glyph={sidebarGlyph("trash")}
          testID="empty-trash"
          tooltip="Empty Trash"
          disabled={state.items.length === 0}
          onPress={actions.confirmEmptyTrash}
        />
      ) : (
        <ToolbarButton
          glyph={FOLDER_PLUS}
          testID="new-folder"
          tooltip="New folder"
          disabled={!ops.writable}
          onPress={onNewFolder}
          {...(keys ? { keys: keys.newFolder } : {})}
        />
      )}
      <ToolbarButton
        glyph={MORE}
        testID="more"
        tooltip="More"
        active={menuOpen}
        // Hung from "…": the menu's right edge under the button's (anchor "end" in view.tsx).
        onPress={(event) => onMenu({ x: (event.bounds?.x ?? 0) + (event.bounds?.width ?? 32), y: (event.bounds?.y ?? 0) + (event.bounds?.height ?? 28) + 4 })}
      />
    </>
  );
}
