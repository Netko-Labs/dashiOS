/**
 * The folders column: All Notes, the default folder and the ones you made,
 * Recently Deleted, and New folder, each the kit's SidebarItem. A narrow
 * window shows it as the kit's rail of glyphs, each named by its tooltip
 * with its count (layout.ts, LA-5). Every row has its right-click menu, and
 * the row a menu is open for wears the kit's target ring (`target`, D1795);
 * the sidebar's empty space has its own menu (the window's, D1796).
 */

import { SidebarItem, SidebarSection } from "@dashios/ui";
import { View } from "@mirinjs/metal";
import { DEFAULT_FOLDER_NAME } from "../../../../src/shared/notes/index.ts";
import { FOLDER, FOLDER_PLUS, NOTES, TRASH } from "../glyphs.ts";
import type { Source } from "../list.ts";

export interface FolderCounts {
  all: number;
  deleted: number;
  /** By folder name; "" is the default folder. */
  byFolder: ReadonlyMap<string, number>;
}

interface SidebarProps {
  folders: readonly string[];
  counts: FolderCounts;
  source: Source;
  onSource: (source: Source) => void;
  onNewFolder: () => void;
  onFolderMenu: (name: string, x: number, y: number) => void;
  /** All Notes' menu, or Recently Deleted's: `target` names the row. */
  onPlaceMenu: (place: Source, x: number, y: number, target: string) => void;
  /** New folder's menu (the sidebar's own). */
  onSidebarMenu: (x: number, y: number, target: string) => void;
  /** The row whose menu is open ("folder:<name>", "source:all", "source:trash", "new-folder"). */
  target: string | null;
  /** Only the glyphs, each named by its tooltip. */
  rail?: boolean;
}

export function Sidebar({ folders, counts, source, onSource, onNewFolder, onFolderMenu, onPlaceMenu, onSidebarMenu, target, rail = false }: SidebarProps) {
  const folder = (name: string, label: string) => (
    <View key={`folder:${name}`} testID={`folder-row:${name || "default"}`} onContextMenu={(event) => onFolderMenu(name, event.x, event.y)}>
      <SidebarItem
        testID={`folder:${name || "default"}`}
        label={label}
        glyph={FOLDER}
        badge={String(counts.byFolder.get(name) ?? 0)}
        selected={source.kind === "folder" && source.name === name}
        onPress={() => onSource({ kind: "folder", name })}
        rail={rail}
        target={target === `folder:${name}`}
      />
    </View>
  );
  return (
    <>
      <SidebarSection>
        <View testID="source-row:all" onContextMenu={(event) => onPlaceMenu({ kind: "all" }, event.x, event.y, "source:all")}>
          <SidebarItem
            testID="source:all"
            label="All Notes"
            glyph={NOTES}
            badge={String(counts.all)}
            selected={source.kind === "all"}
            onPress={() => onSource({ kind: "all" })}
            rail={rail}
            target={target === "source:all"}
          />
        </View>
      </SidebarSection>
      <SidebarSection {...(rail ? {} : { title: "Folders" })}>
        {folder("", DEFAULT_FOLDER_NAME)}
        {folders.map((name) => folder(name, name))}
      </SidebarSection>
      <View style={{ flex: 1 }} />
      <View testID="source-row:trash" onContextMenu={(event) => onPlaceMenu({ kind: "trash" }, event.x, event.y, "source:trash")}>
        <SidebarItem
          testID="source:trash"
          label="Recently Deleted"
          glyph={TRASH}
          badge={counts.deleted > 0 ? String(counts.deleted) : undefined}
          selected={source.kind === "trash"}
          onPress={() => onSource({ kind: "trash" })}
          rail={rail}
          target={target === "source:trash"}
        />
      </View>
      {/* New folder is a place to go to make one: a row like the others, never chosen. */}
      <View testID="new-folder-row" onContextMenu={(event) => onSidebarMenu(event.x, event.y, "new-folder")}>
        <SidebarItem
          testID="new-folder"
          label="New folder"
          glyph={FOLDER_PLUS}
          selected={false}
          onPress={onNewFolder}
          rail={rail}
          target={target === "new-folder"}
        />
      </View>
    </>
  );
}
