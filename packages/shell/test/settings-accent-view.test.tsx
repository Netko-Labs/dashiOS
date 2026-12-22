import { afterAll, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ACCENT_CHOICES, type AccentName } from "@dashios/ui";
import { type NativeEvent, type NativeRoot, type NativeTransport, render } from "@mirinjs/metal";
import type { ReactNode } from "react";
import { AppearancePane } from "../src/settings-app/appearance.tsx";
import { PaneStoresContext } from "../src/settings-app/lib/setting.tsx";
import { SettingsStore } from "../src/settings-app/store.ts";
import { FlagsStore } from "../src/shared/control-center/flags.ts";
import { settle } from "./support/time.ts";

// Settings › Appearance › Accent colour on a stand-in for the Metal host (CO-10): Ristretto's ten discs, a disc
// writes the choice by name, mauve is no setting, and the row names the pick. No Custom…, no wallpaper (D835), and
// no preview: Tint glass with the wallpaper follows the discs, as the frames draw the card (D1061).

const dir = mkdtempSync(join(tmpdir(), "dashi-accent-view-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

async function mount(tree: ReactNode) {
  const listeners: ((event: NativeEvent) => void)[] = [];
  const sent: string[] = [];
  const transport: NativeTransport = {
    send: (frame) => sent.push(JSON.stringify(frame)),
    onEvent: (listener) => listeners.push(listener),
    onClose() {},
    simulate() {},
    close() {},
  };
  const root: NativeRoot = render(tree, transport);
  await settle();
  const has = (testID: string): boolean => root.nodeId(testID) !== null && root.nodeId(testID) !== undefined;
  return {
    has,
    last: () => sent.at(-1) ?? "",
    press: async (testID: string): Promise<void> => {
      const nodeId = root.nodeId(testID);
      if (!nodeId) throw new Error(`no node ${testID}`);
      for (const listener of listeners) listener({ type: "press", nodeId });
      await settle();
    },
  };
}

function pane(accent?: AccentName) {
  const at = { settings: new SettingsStore(join(dir, `settings-${Math.random()}.json`)), flags: new FlagsStore(null) };
  if (accent) at.settings.patch("appearance", { accent });
  const tree = (
    <PaneStoresContext.Provider value={at}>
      <AppearancePane flags={at.flags} settings={at.settings} />
    </PaneStoresContext.Provider>
  );
  return { at, tree };
}

test("ten discs, mauve first; a disc writes the accent by name; mauve is no setting", async () => {
  const { at, tree } = pane();
  const view = await mount(tree);
  expect(view.has("accent-swatches")).toBe(true);
  expect(view.has("accent-preview")).toBe(false);
  expect(view.has("appearance-tint-glass")).toBe(true);
  for (const name of ACCENT_CHOICES) expect(view.has(`accent-${name}`)).toBe(true);
  expect(view.has("accent-custom")).toBe(false);
  expect(view.has("accent-wallpaper")).toBe(false);
  await view.press("accent-sapphire");
  expect(at.settings.getSnapshot().data.appearance.accent).toBe("sapphire");
  await view.press("accent-mauve");
  expect(at.settings.getSnapshot().data.appearance.accent).toBeUndefined();
});

test("the row names the pick", async () => {
  const view = await mount(pane("peach").tree);
  expect(view.last()).toContain("Accent colour · Peach");
  expect((await mount(pane().tree)).last()).toContain("Accent colour · Mauve");
});
