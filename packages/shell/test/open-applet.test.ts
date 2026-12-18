/** Packages' Open on an installed applet (D1583): the link names the applet, and the shell presses its item in the bar. */

import { expect, test } from "bun:test";
import { openAppletSource } from "../src/applet-store/index.ts";
import { OPEN_APPLET_ADDRESS, openAppletLink } from "../src/shared/links/index.ts";

test("the link names the applet, and the action presses its item or says why not", async () => {
  expect(openAppletLink("dev.netko.asus-control")).toBe("dashi://store/open-applet?id=dev.netko.asus-control");
  const pressed: string[] = [];
  const source = openAppletSource((id) => {
    pressed.push(id);
    return id === "dev.netko.asus-control";
  });
  const [action] = source.actions();
  expect(action?.address).toBe(OPEN_APPLET_ADDRESS);
  // A person's link only: no agent, no launcher row (it names an applet).
  expect(action?.scope).toBeNull();
  expect(action?.source).toBe("packages");
  expect(action?.check({}).ok).toBe(false);
  const found = action?.check({ id: "dev.netko.asus-control" });
  const missing = action?.check({ id: "dev.alexk.timer" });
  if (!found?.ok || !missing?.ok) throw new Error("both ids are well formed");
  expect(await found.run({ window: null })).toEqual({ ok: true, text: "The applet is open." });
  expect(await missing.run({ window: null })).toEqual({ ok: false, error: "It has no item in the menu bar now." });
  expect(pressed).toEqual(["dev.netko.asus-control", "dev.alexk.timer"]);
});
