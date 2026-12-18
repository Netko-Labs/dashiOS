/**
 * The media keys, to whichever player is current (MPRIS): through `playerctl` where it is installed, else to the
 * players on the session bus themselves, asked with `busctl` (systemd's, always there). A TV has no playerctl, and
 * its remote's Play is the only way to pause a film in a browser (D1728). Over the bus the player of the app in
 * front comes first (D1729): a film in Library hears Play, not a video paused in a browser behind it.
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
const ROOT = "org.mpris.MediaPlayer2";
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

/** One string property of a player; null when it has none, or doesn't answer. */
async function word(run: Run, player: string, iface: string, property: string): Promise<string | null> {
  const said = Word.parse(json(await run(["busctl", "--user", "--json=short", "get-property", player, PATH, iface, property])));
  return said.ok ? said.value.data : null;
}

/** The player whose app is `front`: by its name on the bus where that says it, else by its `DesktopEntry`. */
async function playerOf(run: Run, players: readonly string[], front: string): Promise<string | null> {
  const named = players.find((player) => player === PREFIX + front || player.startsWith(`${PREFIX}${front}.`));
  if (named) return named;
  for (const player of players) if ((await word(run, player, ROOT, "DesktopEntry")) === front) return player;
  return null;
}

/**
 * The player the key is for: the one of the app in front, else the one that is playing, else the one that is
 * paused, else the first; null with none on the bus. One player alone is asked nothing.
 */
async function currentPlayer(run: Run, front: string | undefined): Promise<string | null> {
  const names = Names.parse(json(await run(["busctl", "--user", "--json=short", "list"])));
  const players = names.ok ? names.value.map((each) => each.name).filter((name) => name.startsWith(PREFIX)) : [];
  if (players.length <= 1) return players[0] ?? null;
  const ahead = front ? await playerOf(run, players, front) : null;
  if (ahead) return ahead;
  let paused: string | null = null;
  for (const player of players) {
    const status = await word(run, player, PLAYER, "PlaybackStatus");
    if (status === "Playing") return player;
    if (status === "Paused") paused ??= player;
  }
  return paused ?? players[0] ?? null;
}

/** Sends the key to the current player; false when there is none to send it to. `front` is the app in front, if known. */
export async function pressMedia(run: Run, key: MediaKey, hasPlayerctl: boolean = hasProgram("playerctl"), front?: string): Promise<boolean> {
  if (hasPlayerctl) {
    await run(["playerctl", COMMANDS[key].playerctl]);
    return true;
  }
  const player = await currentPlayer(run, front);
  if (player === null) return false;
  await run(["busctl", "--user", "call", player, PATH, PLAYER, COMMANDS[key].method]);
  return true;
}
