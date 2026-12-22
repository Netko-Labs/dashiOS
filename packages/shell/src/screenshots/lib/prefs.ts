/**
 * The screenshots' own settings in `settings.json` (`screenshots`): whether
 * the card shows after a capture (Settings › Keyboard, "Show the thumbnail
 * after a capture"), the folder captures go to ("Make Screenshots Go Here"),
 * and the recent folders the Save to menu offers. Read at each capture, so a
 * change shows at the next.
 */

import { readFileSync } from "node:fs";
import { isAbsolute } from "node:path";
import { bool, list, str } from "@dashios/schema";
import { ensure, isRaw, prune, readFields, settingsPath, updateSettingsFile } from "../../shared/settings/index.ts";

export const SCREENSHOTS = {
  thumbnail: bool(),
  folder: str({ min: 1, max: 4096 }),
  recent: list(str({ min: 1, max: 4096 }), { max: 8 }),
};

export interface ScreenshotPrefs {
  /** The card after a capture (on unless turned off). */
  thumbnail: boolean;
  /** Where captures go; null: ~/Pictures/Screenshots. */
  folder: string | null;
  /** Folders a capture was last moved to, newest first. */
  recent: string[];
}

export function readPrefs(path: string = settingsPath()): ScreenshotPrefs {
  let raw: unknown = {};
  try {
    raw = JSON.parse(readFileSync(path, "utf8"));
  } catch {
    // No file, or not JSON: the defaults.
  }
  const fields = readFields(isRaw(raw) ? raw : {}, ["screenshots"], SCREENSHOTS);
  return {
    thumbnail: fields.thumbnail ?? true,
    folder: fields.folder !== undefined && isAbsolute(fields.folder) ? fields.folder : null,
    recent: (fields.recent ?? []).filter((each) => isAbsolute(each)),
  };
}

/** Save `change` to the `screenshots` section (a null folder: back to the default); false when it can't be written. */
export function writePrefs(change: Partial<ScreenshotPrefs>, path: string = settingsPath()): boolean {
  try {
    updateSettingsFile(path, (root) => {
      const section = ensure(root, ["screenshots"]);
      if (change.thumbnail !== undefined) section.thumbnail = change.thumbnail;
      if (change.folder !== undefined) {
        if (change.folder === null) delete section.folder;
        else section.folder = change.folder;
      }
      if (change.recent !== undefined) section.recent = change.recent;
      prune(root, ["screenshots"]);
    });
    return true;
  } catch (error) {
    console.error("dashi-shell: the screenshot settings could not be saved:", error);
    return false;
  }
}
