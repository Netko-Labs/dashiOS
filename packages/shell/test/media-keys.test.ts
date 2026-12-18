import { expect, test } from "bun:test";
import { pressMedia } from "../src/system/lib/media.ts";

const CHROME = "org.mpris.MediaPlayer2.chromium.instance7";
const MPV = "org.mpris.MediaPlayer2.mpv";

/** A bus with these players, each in a state; what was run is kept. */
function bus(players: Record<string, string>): { run: (command: readonly string[]) => Promise<string | null>; ran: string[] } {
  const ran: string[] = [];
  const run = async (command: readonly string[]): Promise<string | null> => {
    ran.push(command.join(" "));
    if (command.includes("list")) return JSON.stringify([{ name: ":1.4" }, ...Object.keys(players).map((name) => ({ name, pid: 7 }))]);
    if (command.includes("get-property")) return JSON.stringify({ type: "s", data: players[command[4] ?? ""] });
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
