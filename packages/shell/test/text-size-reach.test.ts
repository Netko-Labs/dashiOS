/** Text size reaches every window (TY-3, D1165): the bar's one row grows with it, and apps follow the shell's size. */

import { afterEach, expect, test } from "bun:test";
import { currentTextSize, setTextSizeSource, TOOLBAR_HEIGHT, toolbarHeight } from "@dashi/ui";
import { ChromeStyle } from "../src/appearance/index.ts";
import { connectTextSize, controlFlags, FlagsStore, parseFlags } from "../src/shared/control-center/index.ts";
import { MENU_BAR_HEIGHT, menuBarHeight } from "../src/theme.ts";

afterEach(() => {
  setTextSizeSource({ subscribe: () => () => {}, textSize: () => 1 });
  controlFlags().set({ textSize: undefined });
});

test("the bar is 28 at Default and grows with the words it holds, one row: 32, 36, 42 at Largest", () => {
  expect([1, 1.15, 1.3, 1.5].map(menuBarHeight)).toEqual([MENU_BAR_HEIGHT, 32, 36, 42]);
});

test("the text size rides Control Center's file to every app's process; the default is no key", () => {
  expect(parseFlags('{"textSize":1.5}')).toEqual({ dnd: false, dark: false, night: false, textSize: 1.5 });
  expect(parseFlags('{"textSize":1}')).toEqual({ dnd: false, dark: false, night: false });
  expect(parseFlags('{"textSize":2}')).toEqual({ dnd: false, dark: false, night: false });
  const flags = new FlagsStore(null);
  flags.set({ textSize: 1.3 });
  expect(flags.getSnapshot().textSize).toBe(1.3);
  flags.set({ textSize: undefined });
  expect("textSize" in flags.getSnapshot()).toBe(false);
});

test("an app connected to the flags reads the shell's size", () => {
  connectTextSize();
  controlFlags().set({ textSize: 1.5 });
  expect(currentTextSize()).toBe(1.5);
  controlFlags().set({ textSize: undefined });
  expect(currentTextSize()).toBe(1);
});

test("a window's toolbar grows by the same factor, and the compositor hears it once per change to centre the lights in it", async () => {
  expect([1, 1.15, 1.3, 1.5].map(toolbarHeight)).toEqual([TOOLBAR_HEIGHT, 44, 49, 57]);
  const asked: unknown[] = [];
  const chrome = new ChromeStyle({
    chrome: async (params) => {
      asked.push(params);
      return {};
    },
  });
  chrome.setRow(toolbarHeight(1.5));
  chrome.setRow(toolbarHeight(1.5));
  chrome.setRow(toolbarHeight(1));
  await Promise.resolve();
  expect(asked).toEqual([{ row: 57 }, { row: TOOLBAR_HEIGHT }]);
});

test("the compositor hears once whether windows are resized by their edges: not on a TV", async () => {
  const asked: unknown[] = [];
  const chrome = new ChromeStyle({
    chrome: async (params) => {
      asked.push(params);
      return {};
    },
  });
  chrome.setResize(false);
  chrome.setResize(false);
  chrome.setResize(true);
  await Promise.resolve();
  expect(asked).toEqual([{ resize: false }, { resize: true }]);
});
