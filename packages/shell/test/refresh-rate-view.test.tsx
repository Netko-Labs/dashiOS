import { afterAll, expect, spyOn, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type NativeEvent, type NativeRoot, type NativeTransport, render } from "@mirinjs/metal";
import type { ReactNode } from "react";
import { outputsOf } from "../src/compositor/outputs.ts";
import { AutoRefresh } from "../src/display-config/auto-refresh.ts";
import type { ApplyResult } from "../src/display-config/manager.ts";
import { useMirror } from "../src/display-config/mirror.ts";
import { monitorsOf } from "../src/display-config/monitors.ts";
import { DisplaysPane } from "../src/settings-app/lib/panes/displays.tsx";
import { OnBatteryRow } from "../src/settings-app/lib/panes/on-battery.tsx";
import { type Arranger, ScreensStore } from "../src/settings-app/lib/screens.ts";
import { PaneStoresContext } from "../src/settings-app/lib/setting.tsx";
import { SettingsStore } from "../src/settings-app/store.ts";
import { Page } from "../src/settings-app/ui.tsx";
import { FlagsStore } from "../src/shared/control-center/flags.ts";
import type { PaneId } from "../src/shared/settings/panes.ts";
import { fakeCompositor } from "./support/compositor.ts";
import { settle } from "./support/time.ts";

// Displays' refresh rate row with Automatic, and Battery & Power's "On battery", on a stand-in for the Metal host.

const dir = mkdtempSync(join(tmpdir(), "dashi-refresh-view-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

async function mount(tree: ReactNode) {
  const listeners: ((event: NativeEvent) => void)[] = [];
  const transport: NativeTransport = { send() {}, onEvent: (listener) => listeners.push(listener), onClose() {}, simulate() {}, close() {} };
  // The reconciler can log an update loop after drawing a usable tree.
  const errors = spyOn(console, "error");
  let root: NativeRoot;
  try {
    root = render(tree, transport);
    await settle();
    expect(errors).not.toHaveBeenCalled();
  } finally {
    errors.mockRestore();
  }
  const has = (testID: string): boolean => root.nodeId(testID) !== null && root.nodeId(testID) !== undefined;
  return {
    has,
    press: async (testID: string): Promise<void> => {
      const nodeId = root.nodeId(testID);
      if (!nodeId) throw new Error(`no node ${testID}`);
      for (const listener of listeners) listener({ type: "press", nodeId });
      await settle();
    },
  };
}

/** The G14's panel as dashi-comp reports it, at `refreshMhz`. */
const answer = (refreshMhz: number) => ({
  outputs: [
    {
      name: "eDP-1",
      make: "",
      model: "",
      physicalMm: { width: 300, height: 190 },
      scale: 1.75,
      primary: true,
      frame: { x: 0, y: 0, width: 1646, height: 1029 },
      mode: { width: 2880, height: 1800, refreshMhz },
      modes: [
        { width: 2880, height: 1800, refreshMhz: 120_000, preferred: true, current: refreshMhz === 120_000 },
        { width: 2880, height: 1800, refreshMhz: 60_000, current: refreshMhz === 60_000 },
      ],
    },
  ],
});

function machine() {
  let refreshMhz = 120_000;
  const compositor = fakeCompositor(async (method) => (method === "outputs" ? answer(refreshMhz) : {}), { on: () => () => {} });
  const setMode = async (_name: string, mode: { refreshMhz?: number }): Promise<ApplyResult> => {
    refreshMhz = mode.refreshMhz ?? refreshMhz;
    return { kept: true, reverted: false };
  };
  const arranger = { setMode, onPending: () => () => {}, pending: false } as unknown as Arranger;
  const displays = { monitors: async () => monitorsOf(outputsOf(answer(refreshMhz))), setMode, onModeChange: () => () => {} };
  return { compositor, arranger, displays, rate: () => refreshMhz };
}

test("Displays offers software brightness only on a built-in display with a usable gamma ramp", async () => {
  const at = { settings: new SettingsStore(join(dir, "panel.json")), flags: new FlagsStore(null) };
  for (const [name, gammaSupported, visible] of [
    ["eDP-1", true, true],
    ["eDP-1", false, false],
    ["DP-2", true, false],
  ] as const) {
    const data = answer(120_000);
    const compositor = fakeCompositor(async () => ({ outputs: data.outputs.map((output) => ({ ...output, name, gammaSupported })) }), { on: () => () => {} });
    const screens = new ScreensStore(compositor, at.settings, machine().arranger);
    await screens.refresh();
    if (visible) at.settings.setSoftwareBrightness(name, 52);
    const view = await mount(
      <PaneStoresContext.Provider value={at}>
        <DisplaysPane screens={screens} settings={at.settings} />
      </PaneStoresContext.Provider>,
    );
    expect(view.has(`software-brightness:${name}`)).toBe(visible);
    expect(view.has(`software-brightness-reset:${name}`)).toBe(visible);
    if (visible) {
      await view.press(`software-brightness-reset:${name}`);
      expect(at.settings.getSnapshot().data.displays[name]?.softwareBrightness).toBeUndefined();
    }
  }
});

test("Displays offers Automatic first on the built-in screen; a rate picked turns it off, Automatic turns it back on", async () => {
  const at = { settings: new SettingsStore(join(dir, "settings.json")), flags: new FlagsStore(null) };
  const pc = machine();
  const screens = new ScreensStore(pc.compositor, at.settings, pc.arranger);
  await screens.refresh();
  const refresh = new AutoRefresh({ displays: pc.displays, choice: (name) => at.settings.displayRefresh(name), ready: () => true });
  refresh.setPlugged(false);
  await refresh.idle();
  expect(pc.rate()).toBe(60_000);
  await screens.refresh();
  const view = await mount(
    <PaneStoresContext.Provider value={at}>
      <DisplaysPane screens={screens} settings={at.settings} refresh={refresh} />
    </PaneStoresContext.Provider>,
  );
  expect(view.has("display-refresh:eDP-1:automatic")).toBe(true);
  expect(view.has("display-refresh:eDP-1:120000")).toBe(true);
  await view.press("display-refresh:eDP-1:120000");
  expect(pc.rate()).toBe(120_000);
  expect(at.settings.displayRefresh("eDP-1")).toBe("fixed");
  await view.press("display-refresh:eDP-1:automatic");
  expect(at.settings.displayRefresh("eDP-1")).toBe("automatic");
});

test("Battery & Power's On battery names the refresh rate and goes to its row in Displays", async () => {
  const pc = machine();
  const refresh = new AutoRefresh({ displays: pc.displays, choice: () => "automatic", ready: () => true });
  refresh.setPlugged(true);
  await refresh.idle();
  const shown: Array<[PaneId, string]> = [];
  const view = await mount(
    <Page title="Battery & Power">
      <OnBatteryRow laptop={null} refresh={refresh} show={(pane, row) => shown.push([pane, row])} />
    </Page>,
  );
  expect(view.has("on-battery")).toBe(true);
  expect(view.has("on-battery-graphics")).toBe(false);
  await view.press("on-battery-refresh");
  expect(shown).toEqual([["displays", "refresh-rate"]]);
  // Without a built-in screen to lower, or a card to switch, there is no row.
  const none = await mount(<OnBatteryRow laptop={null} refresh={null} show={() => {}} />);
  expect(none.has("on-battery")).toBe(false);
});

test("without a mirroring service the Control Center tile settles after the first render", async () => {
  const states: ReturnType<typeof useMirror>[] = [];
  function Tile() {
    const state = useMirror(null);
    states.push(state);
    return null;
  }
  await mount(<Tile />);
  expect(states).toEqual([{ screens: 0, on: false }]);
});
