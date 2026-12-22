/**
 * The sheet Software shows over its page, if any, in order: the screenshot,
 * the catalogs, the question or consent sheet at the head of the queue, then
 * the failure of a change. One at a time; the page is under it.
 */

import { PopupMenu } from "@dashios/ui";
import type { ReactNode } from "react";
import { AppletConsentSheet, type StoreImages } from "../../../src/shared/applet-store/index.ts";
import { ExtensionSettingsSheet } from "../../../src/shared/extension-settings/settings-sheet.tsx";
import { CatalogsSheet } from "./applets/catalogs-sheet.tsx";
import { settingsSheet } from "./applets/settings-open.ts";
import type { AppletStore } from "./applets/store.ts";
import { PictureView } from "./gallery.tsx";
import { type RowMenu, rowMenu } from "./row-menu.ts";
import { FailureSheet, Question } from "./sheets.tsx";
import { SourcesSheet } from "./sources-sheet.tsx";
import type { SoftwareState } from "./store.ts";
import type { WindowSheets } from "./use-window-sheets.ts";

export interface WindowOverlayInput {
  sheets: WindowSheets;
  /** The extension whose Settings… is open (applets/settings-open.ts), or null. */
  settings: string | null;
  openUrl: (url: string) => void;
  failure: SoftwareState["failure"];
  applets: AppletStore;
  appletImages: StoreImages;
  /** A row's right-click menu (row-menu.ts), under any sheet. */
  menu: RowMenu | null;
}

/** A plain function, not a component: the overlay is the sheet's element or nothing. */
export function windowOverlay({ sheets, settings, openUrl, failure, applets, appletImages, menu }: WindowOverlayInput): ReactNode {
  const ask = sheets.asks[0];
  const extension = settings ? applets.getSnapshot().installed.find((applet) => applet.manifest.id === settings) : undefined;
  if (extension) return <ExtensionSettingsSheet applet={extension} openUrl={openUrl} onClose={settingsSheet.close} />;
  if (sheets.picture) return <PictureView file={sheets.picture} onClose={() => sheets.setPicture(null)} />;
  if (sheets.catalogs) return <CatalogsSheet onClose={sheets.closeCatalogs} />;
  if (sheets.sources) return <SourcesSheet onClose={sheets.closeSources} />;
  if (ask?.kind === "consent") {
    return (
      <AppletConsentSheet
        manifest={ask.entry.manifest}
        kind={ask.update ? "update" : "get"}
        reviewed={ask.entry.reviewed}
        signed
        granted={applets.granted(ask.entry.manifest.id)}
        icon={appletImages.cached(ask.entry.icon ?? null)}
        onAnswer={(yes) => sheets.answer({ yes })}
      />
    );
  }
  if (ask) return <Question ask={ask} onAnswer={sheets.answer} />;
  if (failure) return <FailureSheet failure={failure} onClose={sheets.closeFailure} />;
  if (menu) return <PopupMenu testID="row-menu" x={menu.x} y={menu.y} items={menu.items} onClose={rowMenu.close} />;
  return undefined;
}
