/**
 * Wallpaper (WP-3). Yuzu has a single Static or Live choice across the collection.
 * Placement and dimming apply to personal photos. The lock and daily rotation work
 * with any selection. All changes go through the settings store and WallpaperSync.
 */

import { useState } from "react";
import { Caption, Group } from "../../../shared/cards/index.ts";
import { isPhotoPath } from "../../../shared/settings/index.ts";
import { BUNDLED, DEFAULT_WALLPAPER_MODE, selectedRef } from "../../../wallpaper/catalog.ts";
import type { PhotoChooser } from "../../../wallpaper/chooser.ts";
import { resolveLive } from "../../../wallpaper/live/choice.ts";
import { addedFile, chosenTile, inUse, patchFor } from "../../../wallpaper/tiles.ts";
import { useSettings } from "../../hooks.ts";
import { Spot } from "../../spot.tsx";
import type { SettingsStore } from "../../store.ts";
import { Page } from "../../ui.tsx";
import { Setting } from "../setting.tsx";
import { Failure } from "./parts.tsx";
import { AddTile, NO_CHOOSER, TileGrid, useWallpaperTiles, WallpaperHero, WallpaperTile } from "./wallpaper-parts.tsx";

export function WallpaperPane({ settings, chooser, showInFiles }: { settings: SettingsStore; chooser: PhotoChooser; showInFiles?: (path: string) => void }) {
  const { wallpaper, appearance } = useSettings(settings).data;
  const choice = { ...wallpaper, mode: wallpaper.mode ?? DEFAULT_WALLPAPER_MODE };
  const tiles = useWallpaperTiles(wallpaper.photos ?? [], wallpaper.videos ?? []);
  const chosen = chosenTile(choice);
  const shown = inUse(choice);
  const { kind } = resolveLive(choice).wallpaper;
  const video = kind === "video";
  const photo = !video && isPhotoPath(selectedRef(choice));
  const [note, setNote] = useState<string | null>(null);

  const add = () => {
    setNote(null);
    chooser
      .choose("wallpaper")
      .then((path) => {
        if (path === null) return;
        const added = addedFile(path, wallpaper);
        if ("problem" in added) setNote(added.problem);
        else settings.patch("wallpaper", added.patch);
      })
      .catch(() => setNote(NO_CHOOSER));
  };

  return (
    <Page title="Wallpaper">
      <WallpaperHero image={shown.image} title={shown.title} line={shown.line} onShow={() => showInFiles?.(shown.file)} />
      {!photo && !video && (
        <Group>
          <Setting
            id="wallpaper/style"
            detail={kind === "print" && appearance.reduceMotion ? "Reduce Motion keeps the print still." : null}
            control="wallpaper-style"
          />
        </Group>
      )}
      <Caption above>{tiles.length > BUNDLED.length ? "Yuzu and your collection" : "Yuzu"}</Caption>
      <TileGrid>
        {tiles.map((tile) => (
          <WallpaperTile key={tile.ref} tile={tile} selected={tile.ref === chosen} onPress={() => settings.patch("wallpaper", patchFor(tile.ref))} />
        ))}
        <Spot id="wallpaper/add-photo">
          <AddTile onPress={add} />
        </Spot>
      </TileGrid>
      {note !== null && <Failure testID="wallpaper-note">{note}</Failure>}
      <Group>
        {photo && <Setting id="wallpaper/follow" control="wallpaper-follow" />}
        <Setting id="wallpaper/lock-screen" detail={null} control="wallpaper-lock-screen" />
        <Setting id="wallpaper/daily" detail={null} control="wallpaper-daily" />
        {photo && <Setting id="wallpaper/picture" stack={false} detail={null} control="wallpaper-mode" />}
        {kind !== "picture" && <Setting id="wallpaper/pause-on-battery" control="wallpaper-pause-battery" />}
      </Group>
    </Page>
  );
}
