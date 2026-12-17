/** The login screen on a TV (D1700): when it is one, and the size it is laid out at. */

import { expect, test } from "bun:test";
import { scalesToSet } from "../src/screens.ts";
import { hintFor } from "../src/sign-in.ts";
import { isTv, tvScale } from "../src/tv.ts";
import { contrastOf, phaseOf, tilesShown } from "../src/tv-view.tsx";

test("only the TV's own command asks for it", () => {
  expect(isTv({ DASHI_GREETER_TV: "1" })).toBe(true);
  expect(isTv({ DASHI_GREETER_TV: "0" })).toBe(false);
  expect(isTv({})).toBe(false);
});

test("a TV is laid out 540 points tall, whatever its size in millimetres says", () => {
  expect([tvScale(2160), tvScale(1080), tvScale(480), tvScale(4320)]).toEqual([4, 2, 1, 4]);
  const tv = { name: "HDMI-A-1", enabled: true, scale: 1, mode: { width: 3840, height: 2160 }, physicalMm: { width: 0, height: 0 } };
  expect(scalesToSet({ outputs: [tv] }, true)).toEqual([{ name: "HDMI-A-1", scale: 4 }]);
  expect(scalesToSet({ outputs: [{ ...tv, scale: 4 }] }, true)).toEqual([]);
});

test("a remote has no Return to press", () => {
  const session = { id: "dashi", name: "Dashi" } as Parameters<typeof hintFor>[1];
  expect(hintFor({ kind: "error", message: "No." }, session, true).hint).toBe("No. Choose Sign In to try again.");
  expect(hintFor({ kind: "error", message: "No." }, session).hint).toBe("No. Press Return to try again.");
});

test("a home that doesn't answer isn't shown as it was", () => {
  const tiles = [{ id: "0", kind: "lock", name: "Front door", words: "Locked", on: false, acts: false } as const];
  expect(tilesShown({ online: true, tiles })).toEqual(tiles);
  expect(tilesShown({ online: false, tiles })[0]?.words).toBe("Not answering");
});

test("the keys wait only while greetd is busy", () => {
  expect(phaseOf({ kind: "prompt", message: "Password", secret: true, notice: null, wrong: true })).toBe("wrong");
  expect(phaseOf({ kind: "prompt", message: "Password", secret: true, notice: null, wrong: false })).toBe("asking");
  expect([phaseOf({ kind: "checking" }), phaseOf({ kind: "started" }), phaseOf({ kind: "error", message: "No." })]).toEqual(["busy", "busy", "failed"]);
});

test("Contrast takes the print away too", () => {
  expect(contrastOf({ increaseContrast: true })).toEqual({ increaseContrast: true, reduceTransparency: true });
  expect(contrastOf({ textSize: 1.3 })).toEqual({ textSize: 1.3 });
});
