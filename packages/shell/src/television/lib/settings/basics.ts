/**
 * The lines the TV had before it had sections: the desktop's own settings read and changed through their registry (so
 * a TV and a desktop keep one file), the wallpaper, where sound plays, and Dashi's version.
 */

import type { TvSetting } from "@dashi/ui/tv";
import type { SettingsStore } from "../../../settings-app/index.ts";
import { accepts, describeValue, type RegistryStores, type SettingId, type SettingValue, settingRow, valueOf } from "../../../settings-app/registry/index.ts";
import type { SoundStore } from "../../../sound/index.ts";
import { BUNDLED, chosenTile, DEFAULT_WALLPAPER_MODE, patchFor, wallpaperTiles } from "../../../wallpaper/index.ts";
import { TV_PRINT_STYLE } from "../motion.ts";
import { around, capital, type Part, type Step } from "./part.ts";

export type Stores = RegistryStores & { settings: SettingsStore };

/** A registry row as a line, with the name it has on a TV where the desktop's leans on its pane. */
export function registryLine(stores: Stores, id: SettingId, name?: string): TvSetting {
  const row = settingRow(id);
  const value = valueOf(row, stores);
  return { id, name: name ?? row.name ?? row.title, words: value === null ? "" : capital(describeValue(row, value)), acts: true };
}

/** A switch turns over, a choice goes round. */
export function stepRegistry(stores: Stores, id: SettingId, step: Step): void {
  const row = settingRow(id);
  const value = valueOf(row, stores);
  const options = row.options ?? [];
  const next: SettingValue | undefined =
    typeof value === "boolean"
      ? !value
      : around(
          options,
          options.findIndex((option) => option.value === value),
          step,
        )?.value;
  if (row.value && accepts(row.value.schema, next)) row.value.set(stores, next);
}

const LOOK_ROWS: readonly SettingId[] = ["accessibility/increase-contrast", "accessibility/reduce-motion"];

/** Wallpaper & Look: the print, whether it moves, contrast and motion. */
export function lookPart(stores: Stores): Part {
  const settings = stores.settings;
  const wallpaper = () => {
    const { wallpaper } = settings.getSnapshot().data;
    const tiles = wallpaperTiles(wallpaper.photos ?? []);
    const chosen = chosenTile({ ...wallpaper, mode: wallpaper.mode ?? DEFAULT_WALLPAPER_MODE });
    return { tiles, at: tiles.findIndex((tile) => tile.ref === chosen) };
  };
  // The prints move: what the person chose, or what a TV does until then.
  const moves = (): boolean => (settings.getSnapshot().data.wallpaper.style ?? TV_PRINT_STYLE) === "live";
  return {
    subscribe: settings.subscribe,
    lines: () => {
      const { tiles, at } = wallpaper();
      return [
        { id: "wallpaper", name: "Wallpaper", words: tiles[at]?.title ?? BUNDLED[0]?.title ?? "", acts: true },
        { id: "style", name: "Wallpaper style", words: moves() ? "Live" : "Static", acts: true, steps: ["Live", "Static"] },
        ...LOOK_ROWS.map((id) => registryLine(stores, id)),
      ];
    },
    step: (id, step) => {
      if (id === "wallpaper") {
        const { tiles, at } = wallpaper();
        const next = around(tiles, at, step);
        if (next) settings.patch("wallpaper", patchFor(next.ref));
      } else if (id === "style") settings.patch("wallpaper", { style: moves() ? "static" : "live" });
      else {
        const row = LOOK_ROWS.find((each) => each === id);
        if (!row) return false;
        stepRegistry(stores, row, step);
      }
      return true;
    },
  };
}

/** Sound: where it plays, among the outputs plugged in. */
export function soundPart(sound: Pick<SoundStore, "subscribe" | "getSnapshot" | "choose">): Part {
  return {
    subscribe: sound.subscribe,
    lines: () => {
      const { outputs } = sound.getSnapshot();
      const output = outputs.find((each) => each.current);
      return [{ id: "sound", name: "Sound plays on", words: output?.label ?? "Nothing", acts: outputs.length > 1 }];
    },
    step: (id, step) => {
      if (id !== "sound") return false;
      const { outputs } = sound.getSnapshot();
      const next = around(
        outputs,
        outputs.findIndex((output) => output.current),
        step,
      );
      if (next) void sound.choose(next.id);
      return true;
    },
  };
}

/** About: Dashi's version. */
export function aboutPart(version: string): Part {
  return {
    subscribe: () => () => {},
    lines: () => [{ id: "version", name: "Dashi", words: version, acts: false }],
    step: () => false,
  };
}
