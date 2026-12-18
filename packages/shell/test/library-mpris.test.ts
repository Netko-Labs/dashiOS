/** Library's film as an MPRIS player on the bus (D1729): the name while a film is seen, the methods, what it says. */

import { expect, test } from "bun:test";
import type { Film } from "../apps/library/lib/films.ts";
import { TvLibrary } from "../apps/library/lib/model.ts";
import { type FilmBus, FilmOnBus, MPRIS_NAME, MPRIS_PATH, MPRIS_PLAYER, MPRIS_ROOT } from "../apps/library/lib/mpris.ts";
import { Places } from "../apps/library/lib/places.ts";
import type { PlayEvent, PlayRequest } from "../apps/library/lib/play/shapes.ts";
import type { InterfaceSpec } from "../src/shared/dbus/index.ts";
import { Variant } from "../src/shared/dbus/index.ts";
import { fakeClockEachTest, settle } from "./support/time.ts";

fakeClockEachTest();

const FILM: Film = { path: "/home/alex/Videos/Arbour.mp4", name: "Arbour", folder: "", mtime: 5, size: 9 };
const CALL = { sender: ":1.9", path: MPRIS_PATH, interface: MPRIS_PLAYER, member: "" };

interface Rig {
  library: TvLibrary;
  bus: FilmOnBus;
  /** What dashi-play was sent. */
  sent: PlayRequest[];
  say: (event: PlayEvent) => void;
  /** What happened on the bus, in order. */
  wire: string[];
  left: number;
  call: (member: string, ...args: unknown[]) => void;
  property: (iface: string, name: string) => unknown;
  said: string[];
}

function rig(options: { own?: boolean; connect?: () => Promise<FilmBus> } = {}): Rig {
  let heard: (event: PlayEvent) => void = () => {};
  let served: readonly InterfaceSpec[] = [];
  const made: Rig = {
    library: undefined as never,
    bus: undefined as never,
    sent: [],
    say: (event) => heard(event),
    wire: [],
    left: 0,
    call: (member, ...args) => void served.find((each) => each.name === MPRIS_PLAYER)?.methods?.[member]?.handler(args, { ...CALL, member }),
    property: (iface, name) => served.find((each) => each.name === iface)?.properties?.[name]?.get?.(),
    said: [],
  };
  made.library = new TvLibrary({
    films: async () => [FILM],
    about: () => null,
    places: new Places({ read: () => null, write: () => {} }),
    play: (onEvent) => {
      heard = onEvent;
      return { socket: "/run/user/1000/dashi-play-1.sock", send: (request) => void made.sent.push(request), stop: () => {} };
    },
    awake: () => {},
    leave: () => void (made.left += 1),
    now: () => Date.now(),
  });
  const fake: FilmBus = {
    serve: (path, interfaces) => {
      served = interfaces;
      made.wire.push(`serve ${path}`);
      return {
        path,
        emit: (_iface, signal, ...args) => void made.wire.push(`${signal} ${args.join(" ")}`),
        propertiesChanged: (_iface, names) => void made.wire.push(`changed ${names.join(" ")}`),
        unexport: () => {},
      };
    },
    own: async (name) => {
      made.wire.push(`own ${name}`);
      return options.own ?? true;
    },
    release: async (name) => void made.wire.push(`release ${name}`),
  };
  made.bus = new FilmOnBus(made.library, options.connect ?? (async () => fake), (line) => void made.said.push(line));
  return made;
}

/** A film opened and playing, on the bus. */
async function playing(options: Parameters<typeof rig>[0] = {}): Promise<Rig> {
  const made = rig(options);
  // The films are read first; the tile is then there to choose.
  await settle();
  made.library.choose(0);
  made.say({ type: "state", state: "playing" });
  made.say({ type: "position", at: 12, length: 90, dropped: 0 });
  await made.bus.settled();
  return made;
}

test("the name is Library's while a film is on the screen, and goes when the film is left", async () => {
  const made = rig();
  await made.bus.settled();
  expect(made.wire).toEqual([]);
  const film = await playing();
  expect(film.wire.slice(0, 2)).toEqual([`serve ${MPRIS_PATH}`, `own ${MPRIS_NAME}`]);
  film.library.key({ kind: "back", held: false });
  await film.bus.settled();
  expect(film.wire.at(-1)).toBe(`release ${MPRIS_NAME}`);
  expect(film.property(MPRIS_PLAYER, "PlaybackStatus")).toBe("Stopped");
});

test("a film behind the home is no player: the name goes, and comes back when it is seen again", async () => {
  const made = await playing();
  made.bus.seen(false);
  await made.bus.settled();
  expect(made.wire.at(-1)).toBe(`release ${MPRIS_NAME}`);
  made.bus.seen(true);
  await made.bus.settled();
  expect(made.wire.at(-1)).toBe(`own ${MPRIS_NAME}`);
  expect(made.wire.filter((line) => line.startsWith("serve"))).toHaveLength(1);
});

test("PlayPause, Play and Pause ask dashi-play what Center does, and the status follows what it says", async () => {
  const made = await playing();
  expect(made.property(MPRIS_PLAYER, "PlaybackStatus")).toBe("Playing");
  made.call("PlayPause");
  expect(made.sent.at(-1)).toEqual({ type: "pause" });
  made.say({ type: "state", state: "paused" });
  expect(made.property(MPRIS_PLAYER, "PlaybackStatus")).toBe("Paused");
  expect(made.wire.at(-1)).toBe("changed PlaybackStatus");
  expect(made.library.getSnapshot().shown?.state).toBe("paused");
  made.call("PlayPause");
  expect(made.sent.at(-1)).toEqual({ type: "play" });
  made.call("Pause");
  expect(made.sent.at(-1)).toEqual({ type: "pause" });
  made.call("Play");
  expect(made.sent.at(-1)).toEqual({ type: "play" });
});

test("Play reaches the film with its menu open, which Center would not", async () => {
  const made = await playing();
  made.library.key({ kind: "move", direction: "down" });
  expect(made.library.getSnapshot().shown?.menu).not.toBeNull();
  made.call("PlayPause");
  expect(made.sent.at(-1)).toEqual({ type: "pause" });
  expect(made.library.getSnapshot().shown?.menu).not.toBeNull();
});

test("what the film is: its name, its length and its place, in microseconds", async () => {
  const made = await playing();
  const about = made.property(MPRIS_PLAYER, "Metadata");
  if (!(about instanceof Map)) throw new Error("Metadata is no dictionary");
  expect(about.get("xesam:title")).toEqual(new Variant("s", "Arbour"));
  expect(about.get("mpris:length")).toEqual(new Variant("x", 90_000_000));
  expect(made.property(MPRIS_PLAYER, "Position")).toBe(12_000_000);
  expect(made.property(MPRIS_ROOT, "DesktopEntry")).toBe("dev.dashi.library");
  expect(made.property(MPRIS_ROOT, "Identity")).toBe("Library");
});

test("Seek and SetPosition go to a place inside the film, and the bus hears a place that jumped", async () => {
  const made = await playing();
  const track = (made.property(MPRIS_PLAYER, "Metadata") as Map<string, Variant>).get("mpris:trackid")?.value;
  made.call("Seek", 10_000_000n);
  expect(made.sent.at(-1)).toEqual({ type: "seek", to: 22 });
  expect(made.wire.at(-1)).toBe("Seeked 22000000");
  made.call("SetPosition", track, 40_000_000n);
  expect(made.sent.at(-1)).toEqual({ type: "seek", to: 40 });
  const asked = made.sent.length;
  made.call("SetPosition", track, 400_000_000n);
  made.call("SetPosition", "/some/other/track", 5_000_000n);
  expect(made.sent).toHaveLength(asked);
  // Played to, not moved to: nothing is said.
  const told = made.wire.length;
  made.say({ type: "position", at: 41, length: 90, dropped: 0 });
  expect(made.wire).toHaveLength(told);
});

test("Stop leaves the film as Back does", async () => {
  const made = await playing();
  made.call("Stop");
  await made.bus.settled();
  expect(made.library.getSnapshot().scene).toBe("films");
  expect(made.wire.at(-1)).toBe(`release ${MPRIS_NAME}`);
});

test("without a bus, or with the name another's, the film plays on and it is said once", async () => {
  const none = await playing({
    connect: async () => {
      throw new Error("no session bus");
    },
  });
  expect(none.library.getSnapshot().shown?.state).toBe("playing");
  none.bus.seen(false);
  none.bus.seen(true);
  await none.bus.settled();
  expect(none.said).toHaveLength(1);
  expect(none.said[0]).toContain("no session bus");
  const taken = await playing({ own: false });
  expect(taken.said).toHaveLength(1);
  taken.say({ type: "state", state: "paused" });
  expect(taken.wire.some((line) => line.startsWith("changed"))).toBe(false);
});
