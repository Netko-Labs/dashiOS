/**
 * The media keys, to whichever player is current (MPRIS): through `playerctl` where it is installed, else to the
 * players on the session bus themselves, asked with `busctl` (systemd's, always there). A TV has no playerctl, and
 * its remote's Play is the only way to pause a film in a browser (D1728).
 */

import { lenientList, obj, str } from "@dashi/shape";
import { hasProgram, type Run } from "../exec.ts";

export type MediaKey = "media-play-pause" | "media-play" | "media-pause" | "media-next" | "media-previous";

/** Each key as playerctl's command and as the MPRIS player's method. */
const COMMANDS: Record<MediaKey, { playerctl: string; method: string }> = {
  "media-play-pause": { playerctl: "play-pause", method: "PlayPause" },
  "media-play": { playerctl: "play", method: "Play" },
  "media-pause": { playerctl: "pause", method: "Pause" },
  "media-next": { playerctl: "next", method: "Next" },
  "media-previous": { playerctl: "previous", method: "Previous" },
};

const PREFIX = "org.mpris.MediaPlayer2.";
const PATH = "/org/mpris/MediaPlayer2";
const PLAYER = "org.mpris.MediaPlayer2.Player";

/** `busctl --json=short list`: the names on the bus. */
const Names = lenientList(obj({ name: str() }, { strict: false }));
/** `busctl --json=short get-property`: a string property. */
const Word = obj({ data: str() }, { strict: false });

export function isMediaKey(name: string): name is MediaKey {
  return Object.hasOwn(COMMANDS, name);
}

function json(text: string | null): unknown {
  try {
    return JSON.parse(text ?? "null");
  } catch {
    return null;
  }
}

/** The player that is playing, else the one that is paused, else the first; null with none on the bus. */
async function currentPlayer(run: Run): Promise<string | null> {
  const names = Names.parse(json(await run(["busctl", "--user", "--json=short", "list"])));
  const players = names.ok ? names.value.map((each) => each.name).filter((name) => name.startsWith(PREFIX)) : [];
  let paused: string | null = null;
  for (const player of players) {
    const status = Word.parse(json(await run(["busctl", "--user", "--json=short", "get-property", player, PATH, PLAYER, "PlaybackStatus"])));
    if (status.ok && status.value.data === "Playing") return player;
    if (status.ok && status.value.data === "Paused") paused ??= player;
  }
  return paused ?? players[0] ?? null;
}

/** Sends the key to the current player; false when there is none to send it to. */
export async function pressMedia(run: Run, key: MediaKey, hasPlayerctl: boolean = hasProgram("playerctl")): Promise<boolean> {
  if (hasPlayerctl) {
    await run(["playerctl", COMMANDS[key].playerctl]);
    return true;
  }
  const player = await currentPlayer(run);
  if (player === null) return false;
  await run(["busctl", "--user", "call", player, PATH, PLAYER, COMMANDS[key].method]);
  return true;
}
