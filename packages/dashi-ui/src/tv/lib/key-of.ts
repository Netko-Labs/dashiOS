import type { WindowKeyInfo } from "@mirinjs/metal";
import { keyInputFor } from "../../keys.ts";
import type { Direction, TvKey } from "./types.ts";

const DIRECTIONS: Readonly<Record<string, Direction>> = { up: "up", down: "down", left: "left", right: "right" };

/** A key press as the TV's screens read it. */
export function tvKeyOf(key: WindowKeyInfo): TvKey {
  const direction = key.ctrl || key.alt || key.meta ? undefined : DIRECTIONS[key.key];
  if (direction) return { kind: "move", direction };
  const input = keyInputFor(key);
  if (input?.kind === "enter") return { kind: "choose", held: key.repeat };
  if (input?.kind === "escape") return { kind: "back", held: key.repeat };
  if (input?.kind === "backspace") return { kind: "backspace" };
  return input?.kind === "text" ? input : { kind: "other" };
}
