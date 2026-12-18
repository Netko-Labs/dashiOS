/** Library on a TV (D1722): the films found under Videos, where each was left, and the list over a film (the page and a film played: library-film.test.ts). */

import { expect, test } from "bun:test";
import { menuRows } from "../apps/library/lib/menu.ts";
import { Places, type PlacesStore } from "../apps/library/lib/places.ts";
import type { PlayEvent, Still } from "../apps/library/lib/play/shapes.ts";
import { Stills } from "../apps/library/lib/stills.ts";
import { filmTiles } from "../apps/library/lib/tiles.ts";
import { clockTime, lengthWords, timesWords, trackWords } from "../apps/library/lib/words.ts";
import type { FileItem } from "../src/shared/files/index.ts";
import { FILM_DEPTH, type Film, findFilms } from "../src/shared/films/index.ts";
import { settle } from "./support/time.ts";

const VIDEOS = "/home/alex/Videos";
const file = (path: string, mime = "video/mp4"): FileItem =>
  ({ path, name: path.split("/").pop() ?? "", kind: "file", mime, mtime: 5, size: 9_000_000, hidden: false, isLink: false }) as FileItem;
const folder = (path: string, more: Partial<FileItem> = {}): FileItem =>
  ({ path, name: path.split("/").pop() ?? "", kind: "folder", mime: "inode/directory", mtime: 0, hidden: false, isLink: false, ...more }) as FileItem;

const TREE: Readonly<Record<string, FileItem[]>> = {
  [VIDEOS]: [
    folder(`${VIDEOS}/Holidays`),
    folder(`${VIDEOS}/.cache`, { hidden: true }),
    folder(`${VIDEOS}/Linked`, { isLink: true }),
    file(`${VIDEOS}/Tidepool.webm`, "video/webm"),
    file(`${VIDEOS}/Harbour 10.mp4`),
    file(`${VIDEOS}/Harbour 2.mp4`),
    file(`${VIDEOS}/notes.txt`, "text/plain"),
    file(`${VIDEOS}/Harbour 2.srt`, "application/x-subrip"),
  ],
  [`${VIDEOS}/Holidays`]: [file(`${VIDEOS}/Holidays/Ferry.mkv`, "video/x-matroska")],
  [`${VIDEOS}/.cache`]: [file(`${VIDEOS}/.cache/x.mp4`)],
  [`${VIDEOS}/Linked`]: [file(`${VIDEOS}/Linked/y.mp4`)],
};
const read = async (path: string): Promise<FileItem[]> => TREE[path] ?? [];

test("the films are every film under Videos, by name, hidden folders and links passed by", async () => {
  const films = await findFilms(VIDEOS, read);
  expect(films.map((film) => [film.name, film.folder])).toEqual([
    ["Ferry", "Holidays"],
    ["Harbour 2", ""],
    ["Harbour 10", ""],
    ["Tidepool", ""],
  ]);
});

test("folders are looked into only so deep", async () => {
  const deep = (level: number): string => `${VIDEOS}${Array.from({ length: level }, (_, index) => `/d${index + 1}`).join("")}`;
  const tree = Object.fromEntries(Array.from({ length: 7 }, (_, level) => [deep(level), [folder(deep(level + 1)), file(`${deep(level)}/f${level}.mp4`)]]));
  expect(await findFilms(VIDEOS, async (path) => tree[path] ?? [])).toHaveLength(FILM_DEPTH + 1);
});

test("times, lengths and tracks in words", () => {
  expect([clockTime(0), clockTime(247.9), clockTime(3765)]).toEqual(["0:00", "4:07", "1:02:45"]);
  expect([lengthWords(36), lengthWords(90), lengthWords(5400), lengthWords(5520), lengthWords(7200)]).toEqual([
    "36 s",
    "2 min",
    "1 h 30 min",
    "1 h 32 min",
    "2 h",
  ]);
  expect(timesWords(724, 5426)).toBe("12:04  ·  −1:18:22");
  expect(timesWords(12, null)).toBe("0:12");
  expect(trackWords({ id: 0, name: "", language: "en" }, "en")).toBe("English");
  expect(trackWords({ id: 1, name: "Comentario", language: "spa" }, "en")).toBe("Spanish  ·  Comentario");
  expect(trackWords({ id: 2, name: "Track 3", language: null }, "en")).toBe("Track 3");
  expect(trackWords({ id: 1, name: "Director", language: "not a code" }, "en")).toBe("Director");
});

const memory = (text: string | null = null): PlacesStore & { text: string | null } => {
  const store = { text, read: () => store.text, write: (next: string) => void (store.text = next) };
  return store;
};

test("a film's place is kept once it is begun, and forgotten when it is seen to its end", () => {
  const store = memory();
  const places = new Places(store);
  places.left("/v/a.mp4", 12, 5400, 1);
  expect(places.of("/v/a.mp4")).toBeNull();
  expect(store.text).toBeNull();
  places.left("/v/a.mp4", 600, 5400, 2);
  expect(places.of("/v/a.mp4")).toEqual({ at: 600, length: 5400, when: 2 });
  // Another Library reads the same file.
  expect(new Places(memory(store.text)).of("/v/a.mp4")?.at).toBe(600);
  places.left("/v/a.mp4", 5390, 5400, 3);
  expect(places.of("/v/a.mp4")).toBeNull();
  expect(new Places(memory(store.text)).of("/v/a.mp4")).toBeNull();
});

test("a places file that doesn't read holds no places", () => {
  expect(new Places(memory("not json")).of("/v/a.mp4")).toBeNull();
  expect(new Places(memory('{"/v/a.mp4":{"at":"soon"}}')).of("/v/a.mp4")).toBeNull();
  expect(new Places(memory("[1,2]")).of("/v/a.mp4")).toBeNull();
});

const film = (name: string): Film => ({ path: `${VIDEOS}/${name}.mp4`, name, folder: "", mtime: 5, size: 9 });
const FILMS = [film("Arbour"), film("Brook"), film("Cove"), film("Dune")];

test("films begun come first, the one left last before the others", () => {
  const places = new Places(memory());
  places.left(FILMS[2]?.path ?? "", 100, 900, 10);
  places.left(FILMS[1]?.path ?? "", 200, 900, 20);
  expect(filmTiles(FILMS, places).map((tile) => [tile.film.name, tile.left?.at ?? null])).toEqual([
    ["Brook", 200],
    ["Cove", 100],
    ["Arbour", null],
    ["Dune", null],
  ]);
});

const TRACKS: Extract<PlayEvent, { type: "tracks" }> = {
  type: "tracks",
  audio: [
    { id: 0, name: "", language: "en" },
    { id: 1, name: "", language: "es" },
  ],
  subtitles: [{ id: 0, name: "", language: "en" }],
  audioAt: 0,
  subtitlesAt: null,
};

test("the list over a film: start over, subtitles from Off, and sound when there is a choice", () => {
  expect(menuRows(null).map((row) => row.name)).toEqual(["Start from the beginning"]);
  const rows = menuRows(TRACKS, "en");
  expect(rows.map((row) => [row.heading ?? "", row.name, row.chosen ?? false])).toEqual([
    ["", "Start from the beginning", false],
    ["Subtitles", "Off", true],
    ["", "English", false],
    ["Sound", "English", true],
    ["", "Spanish", false],
  ]);
  expect(rows[2]?.asks).toEqual({ type: "subtitles", track: 0 });
  expect(menuRows({ ...TRACKS, audio: [TRACKS.audio[0] as (typeof TRACKS.audio)[0]], subtitles: [] }).map((row) => row.name)).toEqual([
    "Start from the beginning",
  ]);
});

test("a film's frame is made once, a few at a time, and kept with what the film is", async () => {
  const files = new Map<string, string>();
  const made: string[] = [];
  const waiting: Array<() => void> = [];
  const needs = {
    root: "/cache/library",
    exists: (path: string) => files.has(path),
    read: (path: string) => files.get(path) ?? null,
    write: (path: string, text: string) => void files.set(path, text),
    make: (path: string, out: string): Promise<Still | null> =>
      new Promise((done) => {
        made.push(path);
        waiting.push(() => {
          const playable = !path.includes("Brook");
          if (playable) files.set(out, "a JPEG");
          done({ playable, needs: playable ? null : "H.265 decoder", length: playable ? 900 : null, width: 1920, height: 1080, written: playable });
        });
      }),
  };
  const stills = new Stills(needs);
  let told = 0;
  stills.subscribe(() => void (told += 1));
  for (const each of FILMS) expect(stills.get(each)).toBeNull();
  // Two at once; the rest wait.
  expect(made).toEqual([FILMS[0]?.path ?? "", FILMS[1]?.path ?? ""]);
  expect(stills.get(FILMS[0] as Film)).toBeNull();
  expect(made).toHaveLength(2);
  while (waiting.length > 0) {
    waiting.shift()?.();
    await settle();
  }
  // Of the ones that waited, the last asked is made first: it is on the page in sight.
  expect(made.slice(2)).toEqual([FILMS[3]?.path ?? "", FILMS[2]?.path ?? ""]);
  expect(told).toBe(4);
  expect(stills.get(FILMS[0] as Film)).toMatchObject({ picture: expect.stringMatching(/\.jpg$/), still: { playable: true, length: 900 } });
  expect(stills.peek(FILMS[1] as Film)).toMatchObject({ picture: null, still: { playable: false, needs: "H.265 decoder" } });
  // Another Library reads what was kept, and makes nothing.
  const next = new Stills(needs);
  expect(next.peek(FILMS[0] as Film)).toBeNull();
  expect(next.get(FILMS[0] as Film)?.still.length).toBe(900);
  expect(made).toHaveLength(4);
  // But a film that could not be played is asked about again: a decoder may have been installed since.
  expect(next.get(FILMS[1] as Film)).toBeNull();
  expect(made).toHaveLength(5);
  waiting.shift()?.();
  await settle();
  expect(next.get(FILMS[1] as Film)?.still.playable).toBe(false);
  expect(made).toHaveLength(5);
  // A film that changed is another film to it.
  expect(next.get({ ...(FILMS[0] as Film), size: 10 })).toBeNull();
  expect(made).toHaveLength(6);
});
