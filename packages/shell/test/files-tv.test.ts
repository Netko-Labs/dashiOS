/** Files on a TV (D1717): the Places, a folder's grid, and Back up the folders, to the Places and out. */

import { expect, test } from "bun:test";
import type { TvKey } from "@dashi/ui/tv";
import { TvFiles, type TvFilesStore } from "../apps/files/lib/tv/model.ts";
import { tvPlaces } from "../apps/files/lib/tv/places.ts";
import { folderAt, type Location } from "../src/shared/file-browser/location.ts";
import type { FileItem } from "../src/shared/files/index.ts";

const HOME = "/home/alex";
const DIRS = [
  { name: "DESKTOP", path: `${HOME}/Desktop` },
  { name: "DOCUMENTS", path: `${HOME}/Documents` },
  { name: "DOWNLOAD", path: `${HOME}/Downloads` },
  { name: "PICTURES", path: `${HOME}/Pictures` },
  { name: "MUSIC", path: `${HOME}/Music` },
  { name: "VIDEOS", path: `${HOME}/Videos` },
] as const;
const volume = (id: string, mountPoint: string | null, ejectable = true) => ({
  id,
  name: id,
  mountPoint,
  device: null,
  fstype: "vfat",
  size: null,
  ejectable,
  disk: null,
});
const item = (path: string, kind: "folder" | "file"): FileItem => ({ path, name: path.split("/").pop() ?? "", kind, hidden: false }) as FileItem;

const MOVE = (direction: "up" | "down" | "left" | "right"): TvKey => ({ kind: "move", direction });
const CENTER: TvKey = { kind: "choose", held: false };
const BACK: TvKey = { kind: "back", held: false };

/** A store whose folders are `tree`: what each path holds. */
function files(tree: Readonly<Record<string, FileItem[]>>, inFolder?: string) {
  const said: string[] = [];
  const hearing = new Set<() => void>();
  let state = {
    location: folderAt(inFolder ?? HOME) as Location,
    listed: folderAt(inFolder ?? HOME) as Location,
    loading: false,
    error: null as string | null,
  };
  let notice: { id: number; text: string; error: boolean } | null = null;
  const tell = (): void => {
    for (const listener of hearing) listener();
  };
  const go = (location: Location): void => {
    said.push(`go ${location.kind === "folder" ? location.path : location.kind}`);
    state = { location, listed: location, loading: false, error: null };
    tell();
  };
  const store = {
    env: { home: HOME, dirs: DIRS, trash: { files: `${HOME}/.local/share/Trash/files` } },
    subscribe: (listener: () => void) => {
      hearing.add(listener);
      return () => hearing.delete(listener);
    },
    getSnapshot: () => ({ ...state, volumes: [volume("/", "/", false), volume("USB", "/run/media/alex/USB"), volume("away", null)], notice }),
    visible: () => (state.location.kind === "folder" ? (tree[state.location.path] ?? []) : []),
    go,
    goUp: () => go(folderAt(state.location.kind === "folder" ? state.location.path.slice(0, state.location.path.lastIndexOf("/")) : HOME)),
    activate: (which: FileItem) => (which.kind === "folder" ? go(folderAt(which.path)) : void said.push(`open ${which.name}`)),
  };
  const tv = new TvFiles(store as unknown as TvFilesStore, () => said.push("leave"), inFolder !== undefined);
  const press = (...keys: TvKey[]): void => {
    for (const key of keys) tv.key(key);
  };
  return {
    tv,
    said,
    press,
    view: () => tv.getSnapshot(),
    /** The store reading a folder: the last one's items are still its own. */
    loading: () => {
      state = { ...state, loading: true };
      tell();
    },
    say: (text: string) => {
      notice = { id: 1, text, error: true };
      tell();
    },
  };
}

const TREE = {
  [`${HOME}/Pictures`]: [item(`${HOME}/Pictures/Trip`, "folder"), ...Array.from({ length: 11 }, (_, index) => item(`${HOME}/Pictures/p${index}.jpg`, "file"))],
  [`${HOME}/Pictures/Trip`]: [item(`${HOME}/Pictures/Trip/sea.jpg`, "file")],
};

test("the Places are Home and where people keep things, then the drives that are in", () => {
  const places = tvPlaces({ home: HOME, dirs: DIRS }, [volume("/", "/", false), volume("USB", "/run/media/alex/USB"), volume("away", null)]);
  expect(places.map((place) => place.name)).toEqual(["Home", "Documents", "Downloads", "Pictures", "Music", "Videos", "USB"]);
  expect(places.at(-1)).toEqual({ id: "volume:USB", name: "USB", location: folderAt("/run/media/alex/USB"), drive: "usb" });
});

test("it starts on the Places, and Center goes into the one with the ring", () => {
  const { view, press, said } = files(TREE);
  expect([view().scene, view().title, view().where, view().at]).toEqual(["places", "Files", "Places", 0]);
  press(MOVE("right"), MOVE("right"), MOVE("right"), CENTER);
  expect(said).toEqual([`go ${HOME}/Pictures`]);
  expect([view().scene, view().title, view().where, view().at]).toEqual(["folder", "Pictures", "Home", 0]);
  expect(view().items).toHaveLength(12);
});

test("in a folder the ring steps over its grid, a folder is gone into and a file opens in its app", () => {
  const { view, press, said } = files(TREE);
  press(MOVE("right"), MOVE("right"), MOVE("right"), CENTER);
  press(MOVE("down"), MOVE("down"), MOVE("right"));
  // Twelve tiles, five across: the third row has two, and the ring stops on its last.
  expect(view().at).toBe(11);
  press(CENTER);
  expect(said.at(-1)).toBe("open p10.jpg");
  press(MOVE("up"), MOVE("up"), MOVE("left"), CENTER);
  expect([view().title, view().where, view().items.map((each) => each.name)]).toEqual(["Trip", "Home  ›  Pictures", ["sea.jpg"]]);
});

test("Back goes up a folder to the tile it left from, then to the Places, then out of Files", () => {
  const { view, press, said } = files({
    ...TREE,
    [`${HOME}/Pictures`]: [...Array.from({ length: 7 }, (_, index) => item(`${HOME}/Pictures/p${index}.jpg`, "file")), item(`${HOME}/Pictures/Trip`, "folder")],
  });
  press(MOVE("right"), MOVE("right"), MOVE("right"), CENTER);
  press(MOVE("down"), MOVE("right"), MOVE("right"), CENTER);
  expect(view().title).toBe("Trip");
  press(BACK);
  expect([view().title, view().at]).toEqual(["Pictures", 7]);
  press(BACK);
  expect([view().scene, view().at, said.at(-1)]).toEqual(["places", 3, `go ${HOME}/Pictures`]);
  press(BACK);
  expect(said.at(-1)).toBe("leave");
});

test("a button kept down says it once", () => {
  const { view, press, said } = files(TREE);
  press(MOVE("right"), MOVE("right"), MOVE("right"), CENTER, { kind: "choose", held: true }, { kind: "back", held: true }, { kind: "back", held: true });
  expect([view().title, said]).toEqual(["Pictures", [`go ${HOME}/Pictures`]]);
});

test("an empty folder says so, and one still being read shows neither its tiles nor that", () => {
  const { view, press, loading } = files(TREE);
  press(MOVE("right"), CENTER);
  expect([view().title, view().note]).toEqual(["Documents", "Nothing in this folder"]);
  press(BACK, MOVE("right"), MOVE("right"), CENTER);
  loading();
  expect([view().title, view().items, view().note]).toEqual(["Pictures", [], ""]);
});

test("what the store says takes the hint's place", () => {
  const { view, say } = files(TREE);
  say("“a.xyz” couldn’t be opened");
  expect(view().notice).toBe("“a.xyz” couldn’t be opened");
});

test("opened on a folder it starts there, and Back from it is the Places", () => {
  const { view, press } = files(TREE, `${HOME}/Pictures`);
  expect([view().scene, view().title]).toEqual(["folder", "Pictures"]);
  press(BACK);
  expect([view().scene, view().at]).toEqual(["places", 0]);
});

test("a file something of the TV's own shows doesn't open in its desktop app; a folder is always gone into", () => {
  const said: string[] = [];
  const state = { location: folderAt(`${HOME}/Pictures`) as Location, listed: folderAt(`${HOME}/Pictures`) as Location, loading: false, error: null };
  const store = {
    env: { home: HOME, dirs: DIRS, trash: { files: `${HOME}/.local/share/Trash/files` } },
    subscribe: () => () => {},
    getSnapshot: () => ({ ...state, volumes: [], notice: null }),
    visible: () => [item(`${HOME}/Pictures/Trip`, "folder"), item(`${HOME}/Pictures/sea.jpg`, "file"), item(`${HOME}/Pictures/notes.txt`, "file")],
    go: () => void said.push("go"),
    goUp: () => {},
    activate: (which: FileItem) => void said.push(`open ${which.name}`),
  };
  const shows = (which: FileItem): boolean => {
    if (!which.name.endsWith(".jpg")) return false;
    said.push(`show ${which.name}`);
    return true;
  };
  const tv = new TvFiles(store as unknown as TvFilesStore, () => {}, true, shows);
  tv.choose(1);
  tv.choose(2);
  tv.choose(0);
  expect(said).toEqual(["show sea.jpg", "open notes.txt", "open Trip"]);
});
