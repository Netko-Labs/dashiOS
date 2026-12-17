/** The login screen on a TV (D1700): when it is one, and the size it is laid out at. */

import { expect, test } from "bun:test";
import { pinWorks } from "../src/pin.ts";
import { scalesToSet } from "../src/screens.ts";
import { hintFor } from "../src/sign-in.ts";
import { isTv, tvScale } from "../src/tv.ts";
import { phaseOf, sinceTyped, tvHint } from "../src/tv-view.tsx";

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

test("the keys wait only while greetd is busy", () => {
  expect(phaseOf({ kind: "prompt", message: "Password", secret: true, notice: null, wrong: true })).toBe("wrong");
  expect(phaseOf({ kind: "prompt", message: "Password", secret: true, notice: null, wrong: false })).toBe("asking");
  expect([phaseOf({ kind: "checking" }), phaseOf({ kind: "started" }), phaseOf({ kind: "error", message: "No." })]).toEqual(["busy", "busy", "failed"]);
});

test("the line asks for what the keys give, and what PAM says comes first", () => {
  const session = { id: "dashi", name: "Dashi" } as Parameters<typeof tvHint>[1];
  const asked = { kind: "prompt", message: "Password", secret: true, notice: null, wrong: false } as const;
  expect([tvHint(asked, session, "pin"), tvHint(asked, session, "password")]).toEqual(["Enter your PIN", "Enter your password"]);
  expect(tvHint({ ...asked, wrong: true }, session, "pin")).toBe("Wrong PIN. Try again.");
  expect(tvHint({ ...asked, wrong: true, notice: "Too many wrong PINs." }, session, "password")).toBe("Too many wrong PINs.");
});

test("a PIN that was turned off is not offered", () => {
  const files = new Set(["/var/lib/dashi-signin/pins/1000", "/var/lib/dashi-signin/pins/1001", "/var/lib/dashi-signin/pins/1001.off"]);
  expect([1000, 1001, 1002].map((uid) => pinWorks(uid, (path) => files.has(path)))).toEqual([true, false, false]);
});

test("the last answer's mistake is gone once the next is begun, and comes with each new one", () => {
  const wrong = { kind: "prompt", message: "Password", secret: true, notice: null, wrong: true } as const;
  expect(phaseOf(sinceTyped(wrong, null))).toBe("wrong");
  expect(phaseOf(sinceTyped(wrong, wrong))).toBe("asking");
  expect(phaseOf(sinceTyped({ ...wrong }, wrong))).toBe("wrong");
});
