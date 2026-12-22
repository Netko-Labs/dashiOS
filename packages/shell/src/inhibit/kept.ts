/**
 * The apps' holds, kept for the login session (decisions.md D1492): a video
 * that asked over org.freedesktop.ScreenSaver or the portal asks once, so a
 * shell that restarts would forget it and let the computer sleep mid-film.
 * The holds are written to the session's file (shared/session-state) as they
 * change; the next shell takes back those whose caller is still on the bus,
 * with their ids, so the app's UnInhibit still finds its own (portal-host/).
 * Keep Awake's own hold is not one of them: Keep Awake keeps itself
 * (keepawake/kept.ts).
 */

import { bool, type Infer, int, lenientList, literal, num, obj, str } from "@dashios/schema";
import type { SessionFile } from "../shared/session-state/index.ts";
import type { Hold, InhibitStore } from "./store.ts";

const HoldShape = obj({
  id: int({ min: 1 }),
  owner: str({ min: 1, max: 255 }),
  appId: str({ max: 200 }),
  reason: str({ max: 200 }),
  flags: int({ min: 0, max: 15 }),
  since: num(),
  ignored: bool(),
  via: literal("portal", "screensaver"),
});

const KeptHoldsShape = obj({ version: literal(1), holds: lenientList(HoldShape) });

const toHold = (hold: Infer<typeof HoldShape>): Hold => hold;

/** The holds a shell before this one kept; none when there is no file or it doesn't parse. */
export function keptHolds(file: SessionFile | null): Hold[] {
  const text = file?.read();
  if (!text) return [];
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return [];
  }
  const parsed = KeptHoldsShape.parse(value);
  return parsed.ok ? parsed.value.holds.map(toHold) : [];
}

/** Write the apps' holds to `file` whenever they change; returns the stop. */
export function keepHolds(store: InhibitStore, file: SessionFile | null): () => void {
  if (!file) return () => {};
  return store.subscribe(() => {
    const holds = store.getSnapshot().filter((hold) => hold.via !== "dashi");
    file.write(holds.length > 0 ? `${JSON.stringify({ version: 1, holds })}\n` : null);
  });
}
