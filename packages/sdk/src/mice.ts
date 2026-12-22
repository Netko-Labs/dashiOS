/**
 * Logitech mice, for an applet with `hardware.mice` (docs/hardware.md,
 * "Mice"; docs/applets.md, "Permissions"): dashi-logitech's
 * `dev.dashi.Mice1` on the system bus, reached through the sandbox's proxy,
 * which lets through `List`, `Set`, `SetButton`, `SwitchHost` and the
 * `Changed` signal. The service is a package of its own
 * (`dashi-logitech`): without it a call fails as an unknown name.
 *
 *   List()                               → s  the JSON `parseMice` reads
 *   Set(s id, a{sv} values)              → s  the mouse's JSON, with the values on their way
 *   SetButton(s id, s control, s action) → s  ditto
 *   SwitchHost(s id, u host)             → s  Easy-Switch, now (not saved)
 *   Changed(s json)                         a mouse came, went, woke, or was set
 *
 * `values`' keys are `MOUSE_SETTINGS`': `dpi` (`u`, the nearest the sensor
 * takes), `smartShift` (`u`, 0 to 254 quarter turns a second; 0 keeps the
 * wheel clicking), and the booleans (`b`). A button's action is one of
 * `MOUSE_ACTIONS`, or `shortcut:` and a chord (`shortcut:ctrl+shift+z`);
 * Dashi carries it out with no applet running.
 */

import { bool, type Infer, int, lenientList, literal, maybe, nullable, obj, str, union } from "@dashios/schema";

/** Where the mice are on the system bus. */
export const MICE = { destination: "dev.dashi.Mice1", path: "/dev/dashi/Mice1", interface: "dev.dashi.Mice1" } as const;

/** What a button can do: its own thing, or one of Dashi's (`shortcut:<chord>` besides). */
export const MOUSE_ACTIONS = [
  "native",
  "overview",
  "desktop-next",
  "desktop-previous",
  "launcher",
  "media-play-pause",
  "media-next",
  "media-previous",
  "volume-up",
  "volume-down",
  "volume-mute",
] as const;
export type MouseAction = (typeof MOUSE_ACTIONS)[number] | `shortcut:${string}`;

/** The keys `Set` takes. */
export const MOUSE_SETTINGS = ["dpi", "smartShift", "freeSpin", "hiResScroll", "invertScroll", "invertThumbWheel"] as const;

const ACTION =
  /^(native|overview|desktop-next|desktop-previous|launcher|media-play-pause|media-next|media-previous|volume-(up|down|mute)|shortcut:[A-Za-z0-9_-]+(\+[A-Za-z0-9_-]+)*)$/;

/** Whether `action` is one a button can have. */
export const isMouseAction = (action: string): action is MouseAction => action.length <= 57 && ACTION.test(action);

const COUNT = int({ min: 0, max: 0xffff });
const ID = str({ min: 1, max: 16, pattern: /^046d:[0-9a-f]{4}$/ });

const DpiShape = union(obj({ value: COUNT, min: COUNT, max: COUNT, step: COUNT }), obj({ value: COUNT, choices: lenientList(COUNT, { max: 512 }) }));

const ButtonShape = obj(
  { control: str({ min: 1, max: 4, pattern: /^[0-9a-f]+$/ }), action: str({ min: 1, max: 64, safe: true }), movement: bool() },
  { strict: false },
);

const MouseShape = obj(
  {
    id: ID,
    name: str({ min: 0, max: 64, safe: true }),
    connection: literal("bolt", "unifying", "bluetooth"),
    online: bool(),
    battery: nullable(obj({ percent: nullable(int({ min: 0, max: 100 })), charging: bool() })),
    dpi: nullable(DpiShape),
    smartShift: nullable(obj({ value: int({ min: 0, max: 254 }), min: COUNT, max: COUNT, freeSpin: bool() })),
    hiResScroll: nullable(bool()),
    invertScroll: nullable(bool()),
    invertThumbWheel: nullable(bool()),
    hosts: nullable(obj({ count: int({ min: 0, max: 8 }), current: int({ min: 0, max: 255 }), paired: lenientList(nullable(bool()), { max: 8 }) })),
    buttons: lenientList(ButtonShape, { max: 32 }),
  },
  { strict: false },
);

const MiceShape = obj(
  {
    /** `dashi`: Dashi drives the mice; `other`: `drivenBy` does (OpenLogi), and Dashi leaves them alone; `none`: no session asked. */
    driver: literal("dashi", "other", "none"),
    drivenBy: nullable(str({ min: 1, max: 32, safe: true })),
    mice: lenientList(MouseShape, { max: 16 }),
  },
  { strict: false },
);

export type Mouse = Infer<typeof MouseShape>;
export type MiceStatus = Infer<typeof MiceShape>;

function json(raw: unknown): unknown {
  if (typeof raw !== "string") return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/** `List()`'s or `Changed`'s JSON, or null when it isn't that. */
export function parseMice(raw: unknown): MiceStatus | null {
  return maybe(MiceShape, json(raw));
}

/** One mouse's JSON (`Set`'s, `SetButton`'s, `SwitchHost`'s reply), or null. */
export function parseMouse(raw: unknown): Mouse | null {
  return maybe(MouseShape, json(raw));
}
