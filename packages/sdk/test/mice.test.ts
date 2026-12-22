import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { isMouseAction, MICE, MOUSE_ACTIONS, parseMice, parseMouse } from "../src/mice.ts";
import { consentLines, parsePermission, permissionTitle } from "../src/permissions.ts";

/** `List()` for the fake 3S, as dashi-hardware's own test writes it (data/fixtures/mx-master-3s). */
const LIST = readFileSync(join(import.meta.dir, "../../../data/fixtures/mx-master-3s/list.json"), "utf8");

test("hardware.mice is a permission, in words on the consent sheet", () => {
  const permission = parsePermission("hardware.mice");
  expect(permission).toEqual({ kind: "hardware", scope: "mice" });
  if ("error" in permission) throw new Error("valid");
  expect(consentLines([permission])).toEqual(["Change your Logitech mouse’s speed, wheel and buttons"]);
  expect(permissionTitle(permission)).toBe("Mouse");
});

test("the service's List parses: the 3S, its settings and its buttons", () => {
  const status = parseMice(LIST);
  expect(status?.driver).toBe("dashi");
  const mouse = status?.mice[0];
  expect(mouse?.id).toBe("046d:b034");
  expect(mouse?.name).toBe("MX Master 3S");
  expect(mouse?.dpi).toEqual({ value: 1000, min: 200, max: 8000, step: 50 });
  expect(mouse?.battery).toEqual({ percent: 45, charging: false });
  expect(mouse?.hosts?.count).toBe(3);
  // The gesture button is Overview until someone says otherwise; left and right are never listed.
  expect(mouse?.buttons.find((each) => each.control === "c3")?.action).toBe("overview");
  expect(mouse?.buttons.some((each) => each.control === "50" || each.control === "51")).toBe(false);
  expect(parseMouse(JSON.stringify(mouse))?.id).toBe("046d:b034");
});

test("what isn't the service's JSON is refused", () => {
  expect(parseMice("not json")).toBeNull();
  expect(parseMice(JSON.stringify({ driver: "solaar", drivenBy: null, mice: [] }))).toBeNull();
  expect(parseMouse(JSON.stringify({ id: "../etc", name: "x" }))).toBeNull();
  // OpenLogi drives: the status says so, with no mice.
  expect(parseMice(JSON.stringify({ driver: "other", drivenBy: "openlogi", mice: [] }))?.drivenBy).toBe("openlogi");
});

test("button actions: Dashi's names, or a shortcut", () => {
  for (const action of MOUSE_ACTIONS) expect(isMouseAction(action)).toBe(true);
  expect(isMouseAction("shortcut:ctrl+shift+z")).toBe(true);
  expect(isMouseAction("shortcut:")).toBe(false);
  expect(isMouseAction("shortcut:ctrl+")).toBe(false);
  expect(isMouseAction("rm -rf")).toBe(false);
  expect(MICE.interface).toBe("dev.dashi.Hardware1.Mice");
});
