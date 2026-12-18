/** The capture card's state and what a press on it does (card.tsx, cards.tsx). */

import type { Folder } from "./folders.ts";
import type { Shot } from "./stack.ts";

/** Which menu is open: the front capture's Save to, or Save all's. */
export type MenuFor = "one" | "all";

export interface CardState {
  shots: Shot[];
  menu: MenuFor | null;
  /** The share of the time left, 1 to 0. */
  left: number;
  /** In place (false: sliding out). */
  shown: boolean;
  standard: Folder[];
  recent: Folder[];
  home: string;
  /** Where captures go now. */
  folder: string;
}

export interface CardActions {
  copy(shot: Shot): void;
  trash(shot: Shot): void;
  open(shot: Shot): void;
  /** Move the front capture (`one`) or all of them to `folder`. */
  saveTo(which: MenuFor, folder: string): void;
  chooseFolder(which: MenuFor): void;
  makeDefault(folder: string): void;
  menu(which: MenuFor | null): void;
  dismiss(): void;
  hovered(on: boolean): void;
  dragEnded(shot: Shot, dropped: boolean): void;
  forward(shot: Shot): void;
}

/** The folder a capture's file is in. */
export const folderOf = (path: string): string => path.slice(0, path.lastIndexOf("/")) || "/";
