/** Library on a TV (D1722): the page and the ring, and a film played by dashi-play (the films, places and words: library.test.ts). */

import { expect, test } from "bun:test";
import { TV_FOOT_LINE_MS, type TvKey } from "@dashi/ui/tv";
import { KEEP_MS, STEP_S, TvLibrary } from "../apps/library/lib/model.ts";
import { Places, type PlacesStore, REWIND_S } from "../apps/library/lib/places.ts";
import type { PlayEvent, PlayRequest, Still } from "../apps/library/lib/play/shapes.ts";
import type { Film } from "../src/shared/films/index.ts";
import { fakeClockEachTest, settle } from "./support/time.ts";

const clock = fakeClockEachTest();

const memory = (): PlacesStore => {
  let text: string | null = null;
  return { read: () => text, write: (next) => void (text = next) };
};

const film = (name: string): Film => ({ path: `/home/alex/Videos/${name}.mp4`, name, folder: "", mtime: 5, size: 9 });
const FILMS = [film("Arbour"), film("Brook"), film("Cove"), film("Dune")];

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

interface Rig {
  library: TvLibrary;
  places: Places;
  sent: PlayRequest[];
  /** What dashi-play says. */
  say: (event: PlayEvent) => void;
  /** dashi-play ends by itself. */
  die: () => void;
  stops: number;
  awake: boolean[];
  left: number;
  press: (...keys: Array<TvKey | "center" | "back" | "left" | "right" | "up" | "down">) => void;
}

function rig(options: { alone?: Film; about?: (film: Film) => Still | null; places?: Places } = {}): Rig {
  let heard: (event: PlayEvent) => void = () => {};
  let gone: () => void = () => {};
  const made: Rig = {
    places: options.places ?? new Places(memory()),
    sent: [],
    say: (event) => heard(event),
    die: () => gone(),
    stops: 0,
    awake: [],
    left: 0,
    library: undefined as never,
    press: (...keys) => {
      for (const key of keys) {
        if (typeof key !== "string") made.library.key(key);
        else if (key === "center") made.library.key({ kind: "choose", held: false });
        else if (key === "back") made.library.key({ kind: "back", held: false });
        else made.library.key({ kind: "move", direction: key });
      }
    },
  };
  made.library = new TvLibrary(
    {
      films: async () => FILMS,
      about: options.about ?? (() => null),
      places: made.places,
      play: (onEvent, onGone) => {
        heard = onEvent;
        gone = onGone;
        return { socket: "/run/user/1000/dashi-play-1.sock", send: (request) => void made.sent.push(request), stop: () => void (made.stops += 1) };
      },
      awake: (on) => void made.awake.push(on),
      leave: () => void (made.left += 1),
      now: () => Date.now(),
    },
    options.alone ?? null,
    "en",
  );
  return made;
}

const shown = (made: Rig) => {
  const film = made.library.getSnapshot().shown;
  if (!film) throw new Error("no film is shown");
  return film;
};

test("the ring walks the films, Center plays one, and Back from the films leaves Library", async () => {
  const made = rig();
  expect(made.library.getSnapshot().reading).toBe(true);
  await settle();
  expect(made.library.getSnapshot()).toMatchObject({ scene: "films", at: 0, reading: false });
  made.press("right", "right", { kind: "choose", held: true });
  expect(made.sent).toEqual([]);
  made.press("center");
  expect(made.sent).toEqual([{ type: "open", path: FILMS[2]?.path ?? "", at: 0 }]);
  expect(shown(made)).toMatchObject({ state: "loading", socket: "/run/user/1000/dashi-play-1.sock", lineShown: true });
  made.press("back");
  expect(made.stops).toBe(1);
  await settle();
  expect(made.library.getSnapshot()).toMatchObject({ scene: "films", at: 2 });
  made.press({ kind: "back", held: true });
  expect(made.left).toBe(0);
  made.press("back");
  expect(made.left).toBe(1);
});

test("a film plays: its line goes after a moment, Center pauses, and the screen is kept on only while it plays", async () => {
  const made = rig();
  await settle();
  made.press("center");
  made.say({ type: "state", state: "playing" });
  made.say({ type: "position", at: 1, length: 900, dropped: 0 });
  expect(made.awake.at(-1)).toBe(true);
  expect(shown(made)).toMatchObject({ state: "playing", lineShown: true, length: 900 });
  await clock.advance(TV_FOOT_LINE_MS);
  expect(shown(made).lineShown).toBe(false);
  made.press("center");
  expect(made.sent.at(-1)).toEqual({ type: "pause" });
  made.say({ type: "state", state: "paused" });
  expect(made.awake.at(-1)).toBe(false);
  // A film that stands shows its line for as long as it does.
  await clock.advance(TV_FOOT_LINE_MS * 3);
  expect(shown(made)).toMatchObject({ state: "paused", lineShown: true });
  made.press("center");
  expect(made.sent.at(-1)).toEqual({ type: "play" });
});

test("Left and Right step ten seconds, each from where the last asked, never past the film's ends", async () => {
  const made = rig();
  await settle();
  made.press("center");
  made.say({ type: "state", state: "playing" });
  made.say({ type: "position", at: 100, length: 125, dropped: 0 });
  made.press("right", "right", "right");
  expect(made.sent.slice(-3)).toEqual([
    { type: "seek", to: 100 + STEP_S },
    { type: "seek", to: 100 + STEP_S * 2 },
    { type: "seek", to: 125 },
  ]);
  made.say({ type: "position", at: 4, length: 125, dropped: 0 });
  made.press("left");
  expect(made.sent.at(-1)).toEqual({ type: "seek", to: 0 });
  expect(shown(made).lineShown).toBe(true);
});

test("Up or Down opens the list: a row chosen is asked of dashi-play, and Back only closes the list", async () => {
  const made = rig();
  await settle();
  made.press("center");
  made.say({ type: "state", state: "playing" });
  made.say(TRACKS);
  made.press("down");
  expect(shown(made).menu).toMatchObject({ at: 0 });
  expect(shown(made).menu?.rows.map((row) => row.name)).toEqual(["Start from the beginning", "Off", "English", "English", "Spanish"]);
  made.press("down", "down", "center");
  expect(made.sent.at(-1)).toEqual({ type: "subtitles", track: 0 });
  expect(shown(made).menu).toBeNull();
  made.say({ ...TRACKS, subtitlesAt: 0 });
  made.press("up");
  expect(shown(made).menu?.rows.map((row) => row.chosen)).toEqual([undefined, false, true, true, false]);
  made.press("back");
  expect(shown(made).menu).toBeNull();
  expect(made.stops).toBe(0);
  made.press("up", "center");
  expect(made.sent.at(-1)).toEqual({ type: "seek", to: 0 });
});

test("Back keeps the film's place, and it is taken up a little before it; its end forgets the place", async () => {
  const made = rig();
  await settle();
  made.press("center");
  made.say({ type: "state", state: "playing" });
  made.say({ type: "position", at: 300, length: 900, dropped: 2 });
  made.press("back");
  await settle();
  expect(made.places.of(FILMS[0]?.path ?? "")).toMatchObject({ at: 300, length: 900 });
  expect(made.library.getSnapshot().tiles[0]).toMatchObject({ film: FILMS[0], left: { at: 300, length: 900 } });
  made.press("center");
  expect(made.sent.at(-1)).toEqual({ type: "open", path: FILMS[0]?.path ?? "", at: 300 - REWIND_S });
  made.say({ type: "state", state: "playing" });
  made.say({ type: "position", at: 899, length: 900, dropped: 2 });
  made.say({ type: "state", state: "ended" });
  await settle();
  expect(made.library.getSnapshot().scene).toBe("films");
  expect(made.places.of(FILMS[0]?.path ?? "")).toBeNull();
  expect(made.awake.at(-1)).toBe(false);
});

test("a film's place is written as it plays, so a power cut loses little", async () => {
  const made = rig();
  await settle();
  made.press("center");
  made.say({ type: "state", state: "playing" });
  await clock.advance(KEEP_MS);
  made.say({ type: "position", at: 40, length: 900, dropped: 0 });
  expect(made.places.of(FILMS[0]?.path ?? "")?.at).toBe(40);
});

test("a film that can't be played says why in its place, and Center or Back goes back to the films", async () => {
  const made = rig();
  await settle();
  made.press("center");
  made.say({ type: "error", kind: "unsupported", words: "This film can't be played: this computer has no H.265 decoder." });
  made.say({ type: "state", state: "stopped" });
  expect(shown(made)).toMatchObject({
    state: "stopped",
    note: "This film can't be played: this computer has no H.265 decoder.",
    lineShown: false,
    socket: null,
  });
  expect(made.stops).toBe(1);
  made.press("right", "down", "center");
  await settle();
  expect(made.library.getSnapshot().scene).toBe("films");
  // Known beforehand, no decoder is started at all.
  const known = rig({ about: () => ({ playable: false, needs: "H.265 decoder", length: null, width: null, height: null, written: false }) });
  await settle();
  known.press("center");
  expect(known.sent).toEqual([]);
  expect(shown(known).note).toBe("“Arbour” can’t be played here: this TV has no H.265 decoder");
});

test("sound that can't be played is said beside the film, which goes on; dashi-play gone says the film stopped", async () => {
  const made = rig();
  await settle();
  made.press("center");
  made.say({ type: "state", state: "playing" });
  made.say({ type: "error", kind: "sound", words: "This computer has no DTS decoder: the film plays without sound." });
  expect(shown(made)).toMatchObject({ state: "playing", note: null, notice: "No sound: this TV can’t play this film’s" });
  made.say({ type: "position", at: 50, length: 900, dropped: 0 });
  made.die();
  expect(shown(made)).toMatchObject({ state: "stopped", note: "The film stopped" });
  expect(made.places.of(FILMS[0]?.path ?? "")?.at).toBe(50);
});

test("a film nobody sees waits, and one opened by itself ends Library with it", async () => {
  const made = rig({ alone: FILMS[1] as Film });
  expect(made.sent).toEqual([{ type: "open", path: FILMS[1]?.path ?? "", at: 0 }]);
  made.say({ type: "state", state: "playing" });
  made.library.seen(false);
  expect(made.sent.at(-1)).toEqual({ type: "pause" });
  expect(made.awake.at(-1)).toBe(false);
  made.press("back");
  expect(made.stops).toBe(1);
  expect(made.left).toBe(1);
  // Closing Library ends a film that plays.
  const other = rig();
  await settle();
  other.press("center");
  other.library.close();
  expect(other.stops).toBe(1);
});
