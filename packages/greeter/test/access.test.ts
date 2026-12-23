/** The login screen's Accessibility bead keeps its own choices (D1164): Text size and Increase contrast reach the kit. */

import { afterEach, expect, test } from "bun:test";
import { setAppearanceSource, setTextSizeSource } from "@dashios/ui";
import { LoginAccess } from "../src/access.ts";

afterEach(() => {
  setTextSizeSource({ subscribe: () => () => {}, textSize: () => 1 });
  setAppearanceSource({ subscribe: () => () => {}, isDark: () => false });
});

test("a change is the login screen's own, heard at once; connected, the kit reads its Text size and contrast", () => {
  const access = new LoginAccess();
  let heard = 0;
  access.subscribe(() => heard++);
  access.change({ textSize: 1.5 });
  access.change({ increaseContrast: true });
  expect([access.get().textSize, access.get().increaseContrast, access.get().reduceTransparency, heard]).toEqual([1.5, true, false, 2]);
  expect(access.connect()).toBe(access);
});

test("the glass is the lock's by night, solid under Reduce transparency", () => {
  const access = new LoginAccess();
  const frosted = access.glass();
  expect(frosted.mode).toBe("frosted");
  access.change({ reduceTransparency: true });
  expect(access.glass().mode).toBe("solid");
  access.change({ reduceTransparency: false, increaseContrast: true });
  expect(access.glass().hairline).not.toEqual(frosted.hairline);
});
