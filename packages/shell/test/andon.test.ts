import { describe, expect, test } from "bun:test";
import { RISTRETTO, RISTRETTO_MODES } from "@dashi/ui";
import type { Toplevel } from "@mirinjs/metal";
import { AT_REST, drawnLamp, frontTone, keyLamps, keyMark, lampPicture } from "../src/dock/lib/andon.ts";
import { appColour, isLit, keyState } from "../src/dock/lib/app-colour.ts";
import { stepsAt } from "../src/dock/lib/lamp.tsx";
import { taskbarCenters, taskbarClick, taskbarKeys } from "../src/dock/lib/taskbar-model.ts";
import { iconPath } from "../src/shared/apps/index.ts";

const window = (id: number, over: Partial<Toplevel> = {}): Toplevel =>
  ({ id, appId: "dev.dashi.files", title: "", activated: false, minimized: false, ...over }) as Toplevel;
const files = { name: "Files", id: "dev.dashi.files", icon: iconPath("files"), exec: ["files"] };

describe("Andon's lamps (AN-1, AN-2)", () => {
  test("at rest a key has no lamp; the pointer's is white; the window in front's is the app's own colour, rising from its mark", () => {
    expect(keyLamps(AT_REST, "dock", "light", null)).toEqual([]);
    expect(keyLamps({ ...AT_REST, hover: true }, "bar", "light", null)).toMatchObject([{ role: "pointer", shape: "plate", colour: "white", alpha: 1 }]);
    const front = keyLamps({ ...AT_REST, front: true }, "dock", "light", RISTRETTO.red.light);
    expect(front).toMatchObject([{ role: "front", shape: "foot" }]);
    expect(front[0]?.colour).toBe(frontTone(RISTRETTO.red.light, "light") ?? "none");
    expect(keyLamps({ ...AT_REST, front: true, hover: true }, "bar", "dark", null).map((lamp) => lamp.role)).toEqual(["front", "pointer"]);
  });

  test("a window that asks lights its key pink and nothing else; minimized is the dot alone", () => {
    expect(keyLamps({ ...AT_REST, attention: true, front: true, hover: true }, "dock", "dark", null)).toMatchObject([
      { role: "attention", colour: RISTRETTO_MODES.dark.attention.fill },
    ]);
    expect(keyLamps({ ...AT_REST, front: true, minimized: true }, "bar", "light", null)).toEqual([]);
    expect(keyMark({ ...AT_REST, attention: true }, "dock")).toEqual({ width: 4, pink: true, strong: true });
    expect(keyMark({ ...AT_REST, front: true }, "dock").width).toBe(10);
    expect(keyMark({ ...AT_REST, front: true }, "bar")).toEqual({ width: 16, pink: false, strong: true });
    expect(keyMark(AT_REST, "bar")).toEqual({ width: 6, pink: false, strong: false });
  });

  test("a lamp is drawn on the milk with its colour taken towards the milk's, so it reads as under it; softer on the solid twin", () => {
    const lamp = keyLamps({ ...AT_REST, hover: true }, "dock", "dark", null)[0];
    if (!lamp) throw new Error("no lamp");
    expect(drawnLamp(lamp, "dark", false).colour).not.toBe("#ffffff");
    expect(drawnLamp(lamp, "dark", true)).toEqual({ colour: "#ffffff", alpha: lamp.alpha * 0.42 });
    const picture = lampPicture(lamp, 44, "dark", false);
    expect(picture.width).toBeGreaterThan(44 * 1.24);
    expect(picture.svg).toContain("feGaussianBlur");
  });

  test("an app with no colour of its own lights a cool slate by day, white by night", () => {
    expect(frontTone(null, "light")).toMatch(/^#[0-9A-F]{6}$/);
    expect(frontTone(null, "dark")).toBeNull();
  });

  test("attention breathes three times, then holds; a fade ends where it is going", () => {
    const steps = [
      [1, 600, (t: number) => t],
      [0.3, 1000, (t: number) => t],
    ] as const;
    expect(stepsAt(0, steps, 300)).toEqual({ value: 0.5, done: false });
    expect(stepsAt(0, steps, 600 + 500)).toEqual({ value: 0.65, done: false });
    expect(stepsAt(0, steps, 5000)).toEqual({ value: 0.3, done: true });
  });
});

describe("a key's state and colour", () => {
  test("in front, minimized, lit while the app runs and shows (Hotaru)", () => {
    const front = keyState({ windows: [window(1, { activated: true })] }, { hover: false, attention: false });
    expect(front).toMatchObject({ front: true, minimized: false });
    const hidden = keyState({ windows: [window(1, { minimized: true })] }, { hover: false, attention: false });
    expect(hidden.minimized).toBe(true);
    expect(isLit(true, front)).toBe(true);
    expect(isLit(true, hidden)).toBe(false);
  });

  test("Dashi's app wears its tile's colour; a known app its listed glow; another none until measured", () => {
    expect(appColour(iconPath("calendar"), "light")).toBe(RISTRETTO.red.light);
    expect(appColour("/usr/share/icons/hicolor/128x128/apps/firefox.png", "dark", "firefox")).toBe("#FF7139");
    expect(appColour("/opt/unknown/icon.png", "dark", "unknown")).toBeNull();
  });
});

describe("the taskbar: icons only, one key per app (AN-5)", () => {
  const entry = (key: string, windows: Toplevel[]) => ({ key, app: { ...files, id: key }, windows, pinned: true });

  test("one key per app, the kept first, whatever its windows", () => {
    const layout = { pinned: [entry("a", [window(1), window(2)])], running: [entry("b", [window(3)])] };
    expect(taskbarKeys(layout).map((key) => key.key)).toEqual(["app:a", "app:b"]);
    expect(taskbarCenters(["a"], new Map([["app:a", { x: 10, width: 44 }]]))).toEqual([32]);
    expect(taskbarCenters(["a"], new Map())).toBeNull();
  });

  test("Windows' rule: start it; restore it; minimize the only window in front; with more, bring the next forward", () => {
    expect(taskbarClick(entry("a", []))).toEqual({ kind: "launch" });
    expect(taskbarClick(entry("a", [window(1, { minimized: true })]))).toEqual({ kind: "activate", window: 1 });
    expect(taskbarClick(entry("a", [window(1, { activated: true })]))).toEqual({ kind: "minimize", window: 1 });
    expect(taskbarClick(entry("a", [window(1, { activated: true }), window(2)]))).toEqual({ kind: "activate", window: 2 });
    expect(taskbarClick(entry("a", [window(1), window(2)]))).toEqual({ kind: "activate", window: 2 });
  });
});
