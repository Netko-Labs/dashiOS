/**
 * Settings › Accessibility › Blink the caret (D1532, D1535): the setting as
 * the shell reads it, the word every app's process follows, and what GTK apps
 * are told, through gsettings and the portal.
 */

import { expect, test } from "bun:test";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { settingsTable } from "../apps/portal/lib/settings.ts";
import { CaretSync, caretKeys } from "../src/appearance/index.ts";
import { loadSettings } from "../src/settings/index.ts";
import { parseFlags } from "../src/shared/control-center/index.ts";

test("the caret blinks unless the settings say false", () => {
  const dir = mkdtempSync(join(tmpdir(), "dashi-caret-"));
  const read = (appearance: unknown): boolean => {
    const path = join(dir, "settings.json");
    writeFileSync(path, JSON.stringify({ appearance }));
    return loadSettings(path).settings.appearance.blinkCaret;
  };
  expect(read({})).toBe(true);
  expect(read({ blinkCaret: false })).toBe(false);
  expect(read({ blinkCaret: "off" })).toBe(true);
});

test("Control Center's file carries the hosts' word to every app, and drops anything else", () => {
  expect(parseFlags('{"dark":false,"reduceMotion":true,"steadyCaret":true}')).toMatchObject({ reduceMotion: true, steadyCaret: true });
  const plain = parseFlags('{"reduceMotion":1,"steadyCaret":"yes"}');
  expect(plain.reduceMotion).toBeUndefined();
  expect(plain.steadyCaret).toBeUndefined();
});

test("GTK apps hear the blink and Dashi's rhythm, once per change, only where the shell may tell them", async () => {
  expect(caretKeys(false)).toEqual([
    ["cursor-blink", "false"],
    ["cursor-blink-time", "1250"],
    ["cursor-blink-timeout", "10"],
  ]);
  const ran: string[] = [];
  const run = async (command: readonly string[]): Promise<string> => {
    ran.push(command.slice(3).join(" "));
    return "";
  };
  const sync = new CaretSync({ gate: { on: true }, has: () => true, run });
  await sync.apply(true);
  await sync.apply(true);
  expect(ran).toEqual(["cursor-blink true", "cursor-blink-time 1250", "cursor-blink-timeout 10"]);
  await sync.apply(false);
  expect(ran.at(-3)).toBe("cursor-blink false");
  const nested: string[] = [];
  const shut = new CaretSync({
    gate: { on: false, why: "running inside another desktop" },
    has: () => true,
    run: async (command) => {
      nested.push(command.join(" "));
      return "";
    },
  });
  await shut.apply(false);
  expect(nested).toEqual([]);
});

test("the portal serves the same keys to the apps that ask it", () => {
  const table = (blinkCaret?: boolean) =>
    settingsTable({ dark: false, reduceMotion: false, pointerSize: 24, look: {}, ...(blinkCaret === undefined ? {} : { blinkCaret }) }).get(
      "org.gnome.desktop.interface",
    );
  expect(table()?.get("cursor-blink")?.value).toBe(true);
  expect(table(false)?.get("cursor-blink")?.value).toBe(false);
  expect(table()?.get("cursor-blink-time")).toEqual({ signature: "i", value: 1250 });
  expect(table()?.get("cursor-blink-timeout")).toEqual({ signature: "i", value: 10 });
});
