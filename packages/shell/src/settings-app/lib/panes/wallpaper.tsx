/**
 * Wallpaper (design.html WP-3, `desktop-settings-wallpaper-*`): the hero is the wallpaper in use, in the look showing
 * now, its name, what it does, and Show in Files; then the Static and Live choice and the seven Yuzu prints, each a
 * tile half Light and half Dark, the photos and videos the person added, and "Add a photo…" (a photo or a video,
 * through the desktop's file chooser; where it doesn't answer the pane says how to get it back, never a typed path,
 * SE-A30); then the rows: Follow Light and Dark (off, the look Dashi's keeps), Show on the lock screen, Change every
 * day, and for a photo how it fills the screen, and when to pause motion.
 * All of it is settings.json `appearance.wallpaper`, which the shell sends to the compositor as it changes
 * (wallpaper/sync.ts).
 */

import { useDark } from "@dashi/ui";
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
  const dark = useDark();
  const { wallpaper, appearance } = useSettings(settings).data;
  const choice = { ...wallpaper, mode: wallpaper.mode ?? DEFAULT_WALLPAPER_MODE };
  const tiles = useWallpaperTiles(wallpaper.photos ?? [], wallpaper.videos ?? []);
  const chosen = chosenTile(choice);
  const shown = inUse(choice, dark);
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
        <Setting id="wallpaper/follow" control="wallpaper-follow" />
        {wallpaper.follow === false && !photo && !video && <Setting id="wallpaper/look" stack={false} detail={null} control="wallpaper-look" />}
        <Setting id="wallpaper/lock-screen" detail={null} control="wallpaper-lock-screen" />
        <Setting id="wallpaper/daily" detail={null} control="wallpaper-daily" />
        {photo && <Setting id="wallpaper/picture" stack={false} detail={null} control="wallpaper-mode" />}
        {kind !== "picture" && <Setting id="wallpaper/pause-on-battery" control="wallpaper-pause-battery" />}
      </Group>
    </Page>
  );
}
