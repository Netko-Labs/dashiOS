/** Spaces, the overview, and live pictures (docs/compositor-ipc.md, "Spaces and overview", "Live pictures"). */

import { bool, int, list, nullable, num, obj, optional, str } from "@dashios/schema";
import { FrameShape, WindowId } from "../../wire.ts";
import { GlassLevel } from "./chrome.ts";
import { Done, method } from "./spec.ts";

/** A Space's index, from 0 (every screen's together: 64). */
const Space = int({ min: 0, max: 63 });

/** One row: its screen (null: every screen's), its Spaces in order, and the one it shows. */
const Row = obj({ screen: nullable(str()), spaces: list(num()), current: num() });

/** How many Spaces there are and which shows; `space-add` also says the new one's index; `rows`, each screen's own (0.20). */
const Spaces = obj({ count: num(), current: num(), space: optional(num()), rows: optional(list(Row)) }, { strict: false });

/** A picture's rect: global logical, a positive size. */
const Picture = { x: num(), y: num(), w: num(), h: num() };

export const SPACES = {
  spaces: method("shell", obj({ count: optional(int({ min: 1, max: 64 })), follow: optional(bool()), quiet: optional(list(Space)) }), Spaces),
  "space-add": method("shell", obj({ at: optional(int({ min: 0 })), screen: optional(str()) }), Spaces),
  /** Every Space at once: each made of the old Spaces it takes windows from, on a screen or shared (D1641). */
  "space-layout": method("shell", obj({ spaces: list(obj({ from: list(Space), screen: nullable(str()) }), { max: 64 }) }), Spaces),
  "space-remove": method("shell", obj({ space: Space }), Spaces),
  "space-switch": method("granted", obj({ space: Space, progress: optional(num()), carry: optional(WindowId) }), Spaces),
  "space-move": method("granted", obj({ window: WindowId, space: Space }), Done),
  overview: method("shell", obj({ windows: optional(list(obj({ id: num({ min: 0 }), rect: FrameShape }))), duration: optional(num({ min: 0 })) }), Done),
  "space-previews": method("shell", obj({ output: str(), rects: list(obj({ space: Space, ...Picture, screen: optional(str()) }), { max: 64 }) }), Done),
  "window-thumbnails": method("shell", obj({ rects: list(obj({ window: num({ min: 0 }), ...Picture }), { max: 64 }) }), Done),
  /** The taskbar's peek (AN-5): `window` alone, the others panes of `outline`'s glass; no `window`, as they are. */
  peek: method("shell", obj({ window: optional(WindowId), outline: optional(obj({ level: GlassLevel, radius: num({ min: 0, max: 64_000 }) })) }), Done),
};
