/** Small pieces the pages share: what a click asks the window for, and an app's or applet's icon. */

import type { InstalledApplet, UnreadableApplet } from "@dashi/applet";
import { ON_COLOUR, RADIUS, toneFor, toneOf, useDark, WEIGHT } from "@dashi/ui";
import { Image, Text, View } from "@mirinjs/metal";
import { createContext, useContext } from "react";
import type { StoreApplet } from "../../../src/shared/applet-store/index.ts";
import { AppIcon as SquircleIcon } from "../../../src/shared/apps/index.ts";
import type { CatalogEntry, Installation, InstalledApp, Offer } from "../../../src/shared/software/index.ts";
import { useImage } from "./hooks.ts";

/**
 * One row geometry for every app and applet in a list (Installed, Updates,
 * the applets): the icon, the row's least height, and the inset of its
 * content from the card's outer edge (the card's 1 px edge and the row's 12
 * of padding). Section headings and the About text use the same inset, so
 * a heading's button ends where the rows' buttons do.
 */
export const ROW = { icon: 44, minHeight: 60, inset: 13 } as const;

/** What a click asks for; the window provides it (and the sheets that come first). */
export interface Actions {
  openApp(id: string): void;
  openApplet(id: string): void;
  /** Gets an app: at once, or after the trust card as a sheet when it asks for broad access. */
  install(id: string, name: string): void;
  launch(id: string): void;
  update(app: InstalledApp, name: string): void;
  /** Updates every app in an installation. */
  updateAll(installation: Installation): void;
  /** Asks first (Remove…), with "Also delete its settings and data". */
  remove(app: InstalledApp): void;
  /** Stops a change, or takes a waiting one back. */
  cancel(key: string): void;
  /** Gets or updates an applet: the consent sheet first when it asks for anything new. */
  getApplet(entry: StoreApplet): void;
  /** Asks first; one installed that no longer reads goes the same way. */
  removeApplet(applet: InstalledApplet | UnreadableApplet): void;
  openUrl(url: string): void;
  /** Opens a catalog row's page, on one of its sources (its default when none is named). */
  openEntry(key: string, source?: string): void;
  /** Gets a package: its sheet first (not sandboxed, the password). */
  getPackage(entry: CatalogEntry, offer: Offer): void;
  /** Asks first, then removes a package (the password). */
  removePackage(entry: CatalogEntry, offer: Offer): void;
  /** Starts an app a package installed. */
  openPackage(entry: CatalogEntry): void;
  /** Shows a screenshot's file at the window's full size. */
  showPicture(file: string): void;
}

export const ActionsContext = createContext<Actions | null>(null);

export function useActions(): Actions {
  const actions = useContext(ActionsContext);
  if (!actions) throw new Error("Software's actions are not provided");
  return actions;
}

/** RADIUS.icon was an app icon's corner on its 44 tile: an applet's picture and a letter tile while an icon downloads keep it. */
const ICON_TILE = 44;
export const iconRadius = (size: number): number => (RADIUS.icon * size) / ICON_TILE;
/** A letter tile's initial, as a share of the tile. */
const INITIAL_SHARE = 0.46;

/** An app's (or applet's) icon from a file or a URL in its image cache; until it is here, its first letter in white on a tile of its colour (CO-16's order, by its name). */
export function AppIcon({
  url,
  file,
  name,
  size,
  source = "flathub",
}: {
  url?: string | null | undefined;
  file?: string | null;
  name: string;
  size: number;
  source?: "flathub" | "applets";
}) {
  const downloaded = useImage(file ? null : (url ?? null), source);
  const dark = useDark();
  const path = file ?? downloaded;
  // An icon keeps its size in a row short of room: the words beside it give way. An app's sits on the squircle as
  // everywhere else (IC-8: on Dashi's milk, or its picture cut to the squircle); an applet's is its own picture.
  if (path)
    return (
      <View style={{ width: size, height: size, flexShrink: 0 }}>
        {source === "flathub" ? (
          <SquircleIcon source={path} style={{ width: size, height: size }} />
        ) : (
          <Image source={path} style={{ width: size, height: size, borderRadius: iconRadius(size) }} />
        )}
      </View>
    );
  return (
    <View
      style={{
        width: size,
        height: size,
        flexShrink: 0,
        borderRadius: iconRadius(size),
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: toneOf(toneFor(name), dark).fill,
      }}
    >
      <Text style={{ fontSize: Math.round(size * INITIAL_SHARE), fontWeight: WEIGHT.semibold, color: ON_COLOUR }}>
        {([...name.trim()][0] ?? "?").toUpperCase()}
      </Text>
    </View>
  );
}
