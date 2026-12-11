/** Small pieces the pages share: what a click asks the window for, and an app's or applet's icon. */

import type { InstalledApplet, UnreadableApplet } from "@dashi/applet";
import { ICON_NEUTRALS, useDark } from "@dashi/ui";
import { Svg, View } from "@mirinjs/metal";
import { createContext, type ReactNode, useContext } from "react";
import type { StoreApplet } from "../../../src/shared/applet-store/index.ts";
import { AppIcon as SquircleIcon } from "../../../src/shared/apps/index.ts";
import { SQUIRCLE_SVG } from "../../../src/shared/icons/index.ts";
import type { CatalogEntry, Installation, InstalledApp, Offer } from "../../../src/shared/software/index.ts";
import { PACKAGE_BOX } from "./glyphs.ts";
import { useImage } from "./hooks.ts";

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
  /** Opens an installed applet's popover or window, as its item in the menu bar does. */
  openAppletItem(id: string): void;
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
  if (!actions) throw new Error("Packages' actions are not provided");
  return actions;
}

/** The box glyph on the generic package tile, as a share of the tile. */
const BOX_SHARE = 0.6;

/**
 * A tile that stands where an icon goes, on the icons' squircle (IC-1, RA-1: an app icon has no radius): the
 * generic package while an icon downloads or when there is none, a terminal tool's glyph. `fill` is its colour; what it holds sits in its middle.
 */
export function SquircleTile({ size, fill, children }: { size: number; fill: string; children: ReactNode }) {
  return (
    <View style={{ width: size, height: size, flexShrink: 0, alignItems: "center", justifyContent: "center", position: "relative" }}>
      <View style={{ position: "absolute", left: 0, top: 0 }}>
        <Svg markup={SQUIRCLE_SVG} size={size} color={fill} />
      </View>
      {children}
    </View>
  );
}

/**
 * The generic package (D1546): the v2 box, outlined, on the icons' neutral tile (milk by day, espresso by night),
 * for an item with no icon, or until its icon is here. Never its first letter.
 */
export function PackageTile({ size }: { size: number }) {
  const dark = useDark();
  return (
    <SquircleTile size={size} fill={dark ? ICON_NEUTRALS.espresso : ICON_NEUTRALS.milk}>
      <Svg markup={PACKAGE_BOX} size={Math.round(size * BOX_SHARE)} color={dark ? ICON_NEUTRALS.foam : ICON_NEUTRALS.steam} />
    </SquircleTile>
  );
}

/**
 * An app's (or applet's) icon from a file or a URL in its image cache, on the squircle as everywhere else (IC-8: on
 * Dashi's milk, or its picture cut to the squircle); until it is here, or when it has none, the generic package.
 */
export function AppIcon({
  url,
  file,
  size,
  source = "flathub",
}: {
  url?: string | null | undefined;
  file?: string | null;
  /** Its name: what the icon stands for (the tile never shows it). */
  name: string;
  size: number;
  source?: "flathub" | "applets";
}) {
  const downloaded = useImage(file ? null : (url ?? null), source);
  const path = file ?? downloaded;
  // An icon keeps its size in a row short of room: the words beside it give way.
  if (path)
    return (
      <View style={{ width: size, height: size, flexShrink: 0 }}>
        <SquircleIcon source={path} style={{ width: size, height: size }} />
      </View>
    );
  return <PackageTile size={size} />;
}
