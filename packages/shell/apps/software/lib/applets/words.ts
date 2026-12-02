/** The applets in words: their categories (and the tile each wears, shared with Flathub's), and the chip a row shows. Pure. */

import type { Category } from "@dashi/applet";
import { showsOf } from "@dashi/applet";
import type { RistrettoName } from "@dashi/ui";
import type { AppletStatus, StoreApplet } from "../../../../src/shared/applet-store/index.ts";
import { CATEGORY_COLOURS, CATEGORY_GLYPHS, DISCOVER } from "../glyphs.ts";
import type { Chip, Operation } from "../model.ts";

export const CATEGORY_LABELS: Readonly<Record<Category, string>> = {
  hardware: "Hardware",
  productivity: "Productivity",
  network: "Network",
  status: "Status",
  media: "Media",
  developer: "Developer",
  utilities: "Utilities",
};

/** Each applet category's nearest Flathub one, whose glyph and colour its tile wears, so one category looks the same across the store. */
const NEAREST: Readonly<Record<Category, string>> = {
  hardware: "System",
  productivity: "Office",
  network: "Network",
  status: "Science",
  media: "AudioVideo",
  developer: "Development",
  utilities: "Utility",
};

export const tileOf = (id: Category): { glyph: string; colour: RistrettoName } => {
  const nearest = NEAREST[id];
  return { glyph: CATEGORY_GLYPHS[nearest] ?? DISCOVER, colour: CATEGORY_COLOURS[nearest] ?? "overlay" };
};

/** What the store says, under the list, of the applets a catalog lists that this Dashi can't read; null when there are none. */
export const skippedWords = (count: number): string | null => (count === 0 ? null : `${count} applet${count === 1 ? " needs" : "s need"} a newer Dashi`);

/** An applet's chip: Get, Update (with "…" when the consent sheet comes first), Installed in plain words, or why it can't be had. */
export function appletChip(status: AppletStatus, operation: Operation | undefined, asks: boolean): Chip {
  if (operation) return { kind: "busy", operation };
  switch (status.kind) {
    case "get":
      return status.version ? { kind: "get", asks } : { kind: "unavailable", detail: "Needs a newer Dashi" };
    case "update":
      return { kind: "update", asks };
    case "pulled":
      return status.good ? { kind: "update", asks } : { kind: "unavailable", detail: "Turned off" };
    case "installed":
      return { kind: "installed" };
    case "unreadable":
      return status.good ? { kind: "update", asks } : { kind: "unavailable", detail: "Needs an update" };
  }
}

/** An add-on that shows in the launcher (its manifest's `shows`, else having commands: @dashi/applet's `showsOf`). */
export const isExtension = (entry: Pick<StoreApplet, "manifest">): boolean => showsOf(entry.manifest).includes("launcher");

/** An add-on that puts an item in the menu bar. */
export const inMenuBar = (entry: Pick<StoreApplet, "manifest">): boolean => showsOf(entry.manifest).includes("menu-bar");
