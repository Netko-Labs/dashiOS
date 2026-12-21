/**
 * Settings' panes wear Ristretto's colours (SE-18, decisions.md D842), and a Control Center tile that is on wears
 * the colour of the pane it opens on its knob (CC-1, D841): what the frames draw, and where they are silent, what
 * was decided.
 */

import { expect, test } from "bun:test";
import { isRistrettoName } from "@dashios/ui";
import { controlColour, SYSTEM_CONTROLS } from "../src/control-center/catalog.ts";
import { PANES, paneColour } from "../src/shared/settings/index.ts";

test("every pane has a Ristretto colour: the frames' twelve and the thirteen decided", () => {
  for (const pane of PANES) expect([pane.id, isRistrettoName(pane.colour)]).toEqual([pane.id, true]);
  const drawn = {
    appearance: "lavender",
    wallpaper: "teal",
    displays: "blue",
    notifications: "red",
    "control-center": "overlay",
    network: "sapphire",
    sound: "pink",
    bluetooth: "blue",
    battery: "green",
    "lock-screen": "overlay",
    "date-time": "peach",
    agents: "mauve",
  } as const;
  for (const [id, colour] of Object.entries(drawn)) expect([id, paneColour(id as keyof typeof drawn)]).toEqual([id, colour]);
  const decided = {
    "desktop-dock": "sky",
    graphics: "green",
    passwords: "yellow",
    privacy: "maroon",
    persona: "rosewater",
    voice: "flamingo",
    "language-region": "sapphire",
  } as const;
  for (const [id, colour] of Object.entries(decided)) expect([id, paneColour(id as keyof typeof decided)]).toEqual([id, colour]);
  for (const id of ["keyboard", "trackpad", "mouse", "about", "users", "recent"] as const) expect(paneColour(id)).toBe("overlay");
});

test("a tile's knob wears its pane's colour: Wi-Fi sapphire, Bluetooth blue, Power green, Dark lavender, Focus red, Night Shift and Mirroring blue", () => {
  expect(["wifi", "bluetooth", "power", "dark", "focus", "night", "mirror", "keyboard", "volume"].map(controlColour)).toEqual([
    "sapphire",
    "blue",
    "green",
    "lavender",
    "red",
    "blue",
    "blue",
    "overlay",
    "pink",
  ]);
  for (const control of SYSTEM_CONTROLS) expect([control.id, controlColour(control.id) !== null]).toEqual([control.id, true]);
  // Keep Awake beside Power wears its own: the bowl's rosewater (CC-8, M6, D1191; was Battery & power's, D915).
  expect(controlColour("keepawake")).toBe("rosewater");
  // An applet's control has no pane: it wears the accent.
  expect(controlColour("applet:weather/rain")).toBeNull();
});
