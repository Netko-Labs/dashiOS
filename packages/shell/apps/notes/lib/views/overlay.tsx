/**
 * What floats over the notes window: a sheet (a folder's name, a deletion)
 * or a menu at a point, which ends in an ellipsis past a width (PA-9).
 */

import { PopupMenu, useTextSize } from "@dashi/ui";
import type { ReactElement } from "react";
import type { Overlays } from "../hooks/use-overlays.ts";
import type { NotesModel } from "../model.ts";
import { NotesSheet } from "./sheets.tsx";

/** The widest a menu gets at Default text: a long folder's name ends in an ellipsis (PA-9). It grows with the text. */
const MENU_MAX_WIDTH = 280;

export function notesOverlay(model: NotesModel, { sheet, menu, closeOverlay }: Overlays): ReactElement | undefined {
  if (sheet) {
    return (
      <NotesSheet
        sheet={sheet}
        onClose={closeOverlay}
        actions={{
          // Made from Move to ▸ New Folder…, the note goes into it and the list stays; else the new folder opens.
          createFolder: (name, move) => {
            const made = model.createFolder(name);
            if (made !== null && move !== undefined) model.moveTo(made, move);
            else if (made !== null) model.setSource({ kind: "folder", name: made });
          },
          renameFolder: (from, to) => model.renameFolder(from, to),
          deleteFolder: (name) => model.deleteFolder(name),
          purge: (id) => model.purge(id),
          emptyTrash: (ids) => model.emptyTrash(ids),
        }}
      />
    );
  }
  if (menu) {
    return <NotesMenu menu={menu} onClose={closeOverlay} />;
  }
  return undefined;
}

function NotesMenu({ menu, onClose }: { menu: NonNullable<Overlays["menu"]>; onClose: () => void }): ReactElement {
  const size = useTextSize();
  return (
    <PopupMenu
      testID="menu"
      x={menu.x}
      y={menu.y}
      anchor={menu.anchor ?? "start"}
      maxWidth={MENU_MAX_WIDTH * size}
      items={menu.items}
      onClose={onClose}
    />
  );
}
