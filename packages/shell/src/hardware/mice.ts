/**
 * The shell's side of the mice (docs/hardware.md, "Mice"): dashi-logitech's
 * `dev.dashi.Mice1`, a package of its own, so a machine may lack it and
 * every call here then answers null. The shell says who drives the mice
 * (`Drive`: Dashi, or OpenLogi when its agent runs) and hears `Button`,
 * what a diverted button did, sent to it alone. The settings are the
 * applets' and Settings' to change (`@dashios/sdk/mice`); this side reads
 * them and carries out the buttons (mouse/).
 *
 * A development run never calls `Drive`: the host's own mouse is left alone.
 */

import { type Infer, int, literal, maybe, nullable, obj, str } from "@dashios/schema";
import { MICE, type MiceStatus, parseMice } from "@dashios/sdk/mice";
import type { BusLike } from "../shared/dbus/index.ts";
import type { HardwareBus } from "./client.ts";

const ButtonShape = obj(
  {
    mouse: str({ min: 1, max: 16, pattern: /^046d:[0-9a-f]{4}$/ }),
    control: str({ min: 1, max: 4, pattern: /^[0-9a-f]+$/ }),
    action: str({ min: 1, max: 64, safe: true }),
    phase: literal("down", "move", "up"),
    dx: int({ min: -32768, max: 32767 }),
    dy: int({ min: -32768, max: 32767 }),
    dpi: nullable(int({ min: 1, max: 0xffff })),
  },
  { strict: false },
);

/** What a diverted button did: pressed, moved while held (the gesture button), or let go. */
export type MouseButtonEvent = Infer<typeof ButtonShape>;

/** `Button`'s JSON, or null when it isn't that. */
export function parseButton(raw: unknown): MouseButtonEvent | null {
  if (typeof raw !== "string") return null;
  try {
    return maybe(ButtonShape, JSON.parse(raw));
  } catch {
    return null;
  }
}

export interface MiceApi {
  /** Null without dashi-logitech. */
  list(): Promise<MiceStatus | null>;
  /** `""`: Dashi drives the mice for this session; `openlogi`: OpenLogi does, and Dashi lets go. */
  drive(other: "" | "openlogi"): Promise<MiceStatus | null>;
  onChanged(listener: (status: MiceStatus) => void): () => void;
  /** A diverted button's event; only the session that drives the mice hears them. */
  onButton(listener: (event: MouseButtonEvent) => void): () => void;
}

/** The mice through dashi-logitech, on the connection dashi-hardware is called on. */
export function miceClient(link: HardwareBus): MiceApi {
  const call = async (member: string, signature?: string, body?: unknown[]): Promise<unknown[] | null> => {
    try {
      const bus: BusLike = await link.bus();
      return await bus.call({ ...MICE, member, ...(signature ? { signature, body: body ?? [] } : {}) });
    } catch {
      return null;
    }
  };
  const changed = new Set<(status: MiceStatus) => void>();
  const buttons = new Set<(event: MouseButtonEvent) => void>();
  let watching = false;
  const watch = (): void => {
    if (watching) return;
    watching = true;
    link.onConnect(async (bus) => {
      const rule = { type: "signal", sender: MICE.destination, interface: MICE.interface, path: MICE.path } as const;
      await bus.subscribe({ ...rule, member: "Changed" }, (message) => {
        const status = parseMice(message.body[0]);
        if (status) for (const each of [...changed]) each(status);
      });
      await bus.subscribe({ ...rule, member: "Button" }, (message) => {
        const event = parseButton(message.body[0]);
        if (event) for (const each of [...buttons]) each(event);
      });
    });
  };
  return {
    list: async () => parseMice((await call("List"))?.[0]),
    drive: async (other) => parseMice((await call("Drive", "s", [other]))?.[0]),
    onChanged: (listener) => {
      changed.add(listener);
      watch();
      return () => changed.delete(listener);
    },
    onButton: (listener) => {
      buttons.add(listener);
      watch();
      return () => buttons.delete(listener);
    },
  };
}
