import { expect, test } from "bun:test";
import { KEYMAP } from "../src/keymap/keymap.ts";
import { LauncherKeys } from "../src/launcher/keys.ts";
import { chordLabel, chordWhen, collision, isKeyMap, isPersonChord, personRules, RECORD_RULES, withKey } from "../src/launcher/person-keys.ts";

test("dedicated laptop keys are assignable without Super and ordinary keys still require it", () => {
  const launch = "XF86Launch1";
  const address = "dashi://store/open-applet?id=dev.netko.asus";
  const map = withKey({}, address, launch);
  expect(isKeyMap(map)).toBe(true);
  expect(personRules(map)).toEqual([{ when: launch, bind: address }]);
  expect(chordLabel(launch)).toContain("ROG");
  expect(collision("XF86AudioMicMute", KEYMAP)).toEqual({ kind: "taken", does: "mic-mute" });
  expect(withKey(map, address, null)).toEqual({});
  for (const key of ["x", "Return", "F10", "XF86PowerOff", "XF86Launch1|a", "*", "toString", "__proto__"]) expect(isPersonChord(key)).toBe(false);
  expect(chordWhen({ key: launch, ctrl: false, alt: false, shift: false })).toBe("super+XF86Launch1");
});

test("hardware key recordings are isolated to the launcher's shortcut recorder", () => {
  const keys = new LauncherKeys();
  const events: string[] = [];
  keys.subscribeCommands((event) => {
    if (event.kind === "record") events.push(chordWhen(event.chord));
  });
  const record = (when: string) => keys.binding(RECORD_RULES.find((rule) => rule.when === when)?.bind ?? "missing");
  record("XF86AudioMicMute");
  keys.record(true);
  for (const key of ["XF86Launch1", "XF86KbdLightOnOff", "XF86AudioMicMute", "XF86AudioLowerVolume", "XF86AudioRaiseVolume"]) expect(record(key)).toBe(true);
  expect(keys.binding("launcher-record:Return")).toBe(false);
  keys.record(false);
  record("XF86Launch1");
  expect(events).toEqual(["XF86Launch1", "XF86KbdLightOnOff", "XF86AudioMicMute", "XF86AudioLowerVolume", "XF86AudioRaiseVolume"]);
});
