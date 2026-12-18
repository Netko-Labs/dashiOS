/** Where Files starts on a TV: Home and the folders people keep things in, then the drives that are in. Pure. */

import type { Env } from "../../../../src/shared/file-browser/env.ts";
import { favorites, type Location } from "../../../../src/shared/file-browser/location.ts";
import type { FilesState } from "../../../../src/shared/file-browser/store-state.ts";

export interface TvPlace {
  id: string;
  name: string;
  location: Location;
  /** A drive, which has no folder's icon: `usb` for one that can be taken out. */
  drive?: "usb" | "drive";
}

/** The desktop's own: Recents is a list of files from everywhere, and nobody keeps things on a TV's Desktop. */
const LEFT_OUT: ReadonlySet<string> = new Set(["recents", "dir:DESKTOP"]);

export function tvPlaces(env: Pick<Env, "dirs" | "home">, volumes: FilesState["volumes"]): TvPlace[] {
  const folders = favorites(env.dirs, env.home).filter((place) => !LEFT_OUT.has(place.id));
  // The computer's own disk is not a place to browse from a sofa; a drive that isn't mounted has nothing to show.
  const drives = volumes.flatMap((volume): TvPlace[] =>
    volume.mountPoint === null || volume.mountPoint === "/"
      ? []
      : [{ id: `volume:${volume.id}`, name: volume.name, location: { kind: "folder", path: volume.mountPoint }, drive: volume.ejectable ? "usb" : "drive" }],
  );
  return [...folders.map(({ id, name, location }) => ({ id, name, location })), ...drives];
}
