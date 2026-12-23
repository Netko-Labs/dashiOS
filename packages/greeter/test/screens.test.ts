import { expect, test } from "bun:test";

import { mainScreen, parseScreens, type Screen, scalesToSet } from "../src/screens.ts";
import { type Show, Stage } from "../src/stage.ts";

test("the enabled screens, and the main one first of all", () => {
  const screens = parseScreens({
    outputs: [
      { name: "eDP-1", enabled: true, primary: false },
      { name: "DP-1", enabled: true, primary: true },
      { name: "HDMI-A-1", enabled: false, primary: false },
      { name: 7 },
    ],
  });
  expect(screens).toEqual([
    { name: "eDP-1", primary: false },
    { name: "DP-1", primary: true },
  ]);
  expect(mainScreen(screens)).toBe("DP-1");
  expect(mainScreen([{ name: "eDP-1", primary: false }])).toBe("eDP-1");
  expect(mainScreen([])).toBeUndefined();
  expect(parseScreens(null)).toEqual([]);
});

test("each screen gets the scale its density wants; one already there, or unknown in size, is left", () => {
  // A 14" 2880×1800 panel (300×190 mm, a real laptop's): 2, as the desktop picks with nothing saved.
  const panel = { name: "eDP-1", enabled: true, scale: 1, mode: { width: 2880, height: 1800 }, physicalMm: { width: 300, height: 190 } };
  expect(scalesToSet({ outputs: [panel] })).toEqual([{ name: "eDP-1", scale: 2 }]);
  expect(scalesToSet({ outputs: [{ ...panel, scale: 2 }] })).toEqual([]);
  // No physical size (a VM, a projector): left at its scale.
  expect(scalesToSet({ outputs: [{ ...panel, physicalMm: { width: 0, height: 0 } }] })).toEqual([]);
  expect(scalesToSet({ outputs: [{ ...panel, enabled: false }] })).toEqual([]);
  expect(scalesToSet(null)).toEqual([]);
});

const PANEL: Screen = { name: "eDP-1", primary: true };
const MONITOR: Screen = { name: "DP-1", primary: false };

test("a connected screen has the form even when the panel is the main one; of several, the main one, else the first", () => {
  expect(mainScreen([PANEL, MONITOR])).toBe("DP-1");
  expect(mainScreen([PANEL, MONITOR, { name: "HDMI-A-1", primary: true }])).toBe("HDMI-A-1");
  expect(mainScreen([PANEL, { name: "HDMI-A-1", primary: false }, MONITOR])).toBe("HDMI-A-1");
});

/** A stage whose surfaces are only noted: what opened and closed, and what shows now. */
function stage() {
  const said: string[] = [];
  const showing = new Set<string>();
  const show: Show = (what, output) => {
    const name = `${what}@${output ?? "any"}`;
    said.push(`+${name}`);
    showing.add(name);
    return {
      output,
      close: () => {
        said.push(`-${name}`);
        showing.delete(name);
      },
    };
  };
  return { stage: new Stage(show), said, now: () => [...showing].sort() };
}

test("a screen plugged in takes the form and leaves the panel a backdrop; unplugged, the form is back on the panel", () => {
  const { stage: on, said, now } = stage();
  on.arrange([PANEL]);
  expect(now()).toEqual(["form@eDP-1"]);
  on.arrange([PANEL, MONITOR]);
  expect(now()).toEqual(["backdrop@eDP-1", "form@DP-1"]);
  on.arrange([PANEL]);
  expect(now()).toEqual(["form@eDP-1"]);
  // The same screens again open nothing.
  const before = said.length;
  on.arrange([PANEL]);
  expect(said.length).toBe(before);
});

test("no screens: nothing shows, and a screen of the same name that comes back shows the form again", () => {
  const { stage: on, now } = stage();
  on.arrange([PANEL]);
  on.arrange([]);
  expect(now()).toEqual([]);
  on.openAnyway();
  expect(now()).toEqual([]);
  on.arrange([PANEL]);
  expect(now()).toEqual(["form@eDP-1"]);
});

test("a compositor that says nothing: the form opens anywhere, and moves once it is told", () => {
  const { stage: on, now } = stage();
  on.openAnyway();
  expect(now()).toEqual(["form@any"]);
  on.arrange([PANEL, MONITOR]);
  expect(now()).toEqual(["backdrop@eDP-1", "form@DP-1"]);
  on.close();
  expect(now()).toEqual([]);
});
