import { expect, test } from "bun:test";
import { pressMedia } from "../src/system/lib/media.ts";

const CHROME = "org.mpris.MediaPlayer2.chromium.instance7";
const MPV = "org.mpris.MediaPlayer2.mpv";
const LIBRARY = "org.mpris.MediaPlayer2.dev.dashi.library";

/** A bus with these players, each in a state, some saying whose they are (`entries`); what was run is kept. */
function bus(
  players: Record<string, string>,
  entries: Record<string, string> = {},
): { run: (command: readonly string[]) => Promise<string | null>; ran: string[] } {
  const ran: string[] = [];
  const run = async (command: readonly string[]): Promise<string | null> => {
    ran.push(command.join(" "));
    if (command.includes("list")) return JSON.stringify([{ name: ":1.4" }, ...Object.keys(players).map((name) => ({ name, pid: 7 }))]);
    const player = command[4] ?? "";
    // A player with no DesktopEntry (Chromium's) answers nothing that reads.
    if (command.includes("DesktopEntry")) return Object.hasOwn(entries, player) ? JSON.stringify({ type: "s", data: entries[player] }) : null;
    if (command.includes("get-property")) return JSON.stringify({ type: "s", data: players[player] });
    return "";
  };
  return { run, ran };
}

test("with playerctl, the key is its command", async () => {
  const { run, ran } = bus({});
  expect(await pressMedia(run, "media-play-pause", true)).toBe(true);
  expect(ran).toEqual(["playerctl play-pause"]);
});

test("without playerctl, the key goes to the player that is playing, over the bus", async () => {
  const { run, ran } = bus({ [MPV]: "Paused", [CHROME]: "Playing" });
  expect(await pressMedia(run, "media-play-pause", false)).toBe(true);
  expect(ran.at(-1)).toBe(`busctl --user call ${CHROME} /org/mpris/MediaPlayer2 org.mpris.MediaPlayer2.Player PlayPause`);
});

test("with nothing playing, the paused player hears it; with no player, nothing is sent", async () => {
  const paused = bus({ [CHROME]: "Stopped", [MPV]: "Paused" });
  expect(await pressMedia(paused.run, "media-play", false)).toBe(true);
  expect(paused.ran.at(-1)).toContain(`${MPV} /org/mpris/MediaPlayer2 org.mpris.MediaPlayer2.Player Play`);
  const none = bus({});
  expect(await pressMedia(none.run, "media-next", false)).toBe(false);
  expect(none.ran.some((line) => line.includes(" call "))).toBe(false);
});

test("a bus that answers nothing readable sends nothing", async () => {
  const ran: string[] = [];
  const run = async (command: readonly string[]): Promise<string | null> => {
    ran.push(command.join(" "));
    return "not json";
  };
  expect(await pressMedia(run, "media-pause", false)).toBe(false);
  expect(ran).toHaveLength(1);
});

test("the player of the app in front hears the key before one that is playing", async () => {
  const byName = bus({ [CHROME]: "Playing", [LIBRARY]: "Paused" });
  expect(await pressMedia(byName.run, "media-play-pause", false, "dev.dashi.library")).toBe(true);
  // Its name on the bus says whose it is: nothing is asked of any player.
  expect(byName.ran).toEqual([
    "busctl --user --json=short list",
    `busctl --user call ${LIBRARY} /org/mpris/MediaPlayer2 org.mpris.MediaPlayer2.Player PlayPause`,
  ]);
  const byEntry = bus({ [CHROME]: "Playing", [MPV]: "Paused" }, { [MPV]: "io.mpv.Mpv" });
  expect(await pressMedia(byEntry.run, "media-play-pause", false, "io.mpv.Mpv")).toBe(true);
  expect(byEntry.ran.at(-1)).toContain(`call ${MPV} `);
});

test("an app in front with no player leaves the key to the one that is playing, then paused, then the first", async () => {
  const playing = bus({ [MPV]: "Paused", [CHROME]: "Playing" });
  expect(await pressMedia(playing.run, "media-pause", false, "dev.dashi.files")).toBe(true);
  expect(playing.ran.at(-1)).toContain(`call ${CHROME} `);
  const paused = bus({ [CHROME]: "Stopped", [MPV]: "Paused" });
  expect(await pressMedia(paused.run, "media-play", false, "dev.dashi.files")).toBe(true);
  expect(paused.ran.at(-1)).toContain(`call ${MPV} `);
  const stopped = bus({ [CHROME]: "Stopped", [MPV]: "Stopped" });
  expect(await pressMedia(stopped.run, "media-play", false)).toBe(true);
  expect(stopped.ran.at(-1)).toContain(`call ${CHROME} `);
});

test("one player alone is sent the key and asked nothing", async () => {
  const { run, ran } = bus({ [CHROME]: "Stopped" });
  expect(await pressMedia(run, "media-play-pause", false, "dev.netko.toasti")).toBe(true);
  expect(ran).toHaveLength(2);
});
