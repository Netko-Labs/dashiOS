/** The person's folders, as an applet's `files.*` permission binds them (sandbox.ts). */

import { join } from "node:path";
import { FOLDERS, type Folder } from "@dashi/applet";

/** The person's folders from `~/.config/user-dirs.dirs`, else the usual names. */
export function userFolders(home: string, text: string | null): Record<Folder, string> {
  const keys: Record<Folder, [string, string]> = {
    downloads: ["XDG_DOWNLOAD_DIR", "Downloads"],
    documents: ["XDG_DOCUMENTS_DIR", "Documents"],
    pictures: ["XDG_PICTURES_DIR", "Pictures"],
    music: ["XDG_MUSIC_DIR", "Music"],
    videos: ["XDG_VIDEOS_DIR", "Videos"],
    desktop: ["XDG_DESKTOP_DIR", "Desktop"],
  };
  const given = new Map<string, string>();
  for (const line of (text ?? "").split("\n")) {
    const match = /^(XDG_[A-Z]+_DIR)="(.*)"$/.exec(line.trim());
    if (match?.[1] && match[2] !== undefined) given.set(match[1], match[2].replace(/^\$HOME/, home));
  }
  return Object.fromEntries(FOLDERS.map((folder) => [folder, given.get(keys[folder][0]) ?? join(home, keys[folder][1])])) as Record<Folder, string>;
}
