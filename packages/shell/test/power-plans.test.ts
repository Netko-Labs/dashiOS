import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { isRecord } from "@dashi/shape";
import { AppletPower } from "../src/applets/power.ts";
import type { Knob } from "../src/hardware/describe.ts";
import { steamGame, watchGames } from "../src/laptop/lib/games.ts";
import { automaticMode, effectiveMode } from "../src/power/modes/automatic.ts";
import { parseRecipeSets, parseRecipes, resolveRecipe } from "../src/power/modes/recipes.ts";
import { ModeStore } from "../src/power/modes/store.ts";
import { SettingsStore } from "../src/settings-app/store.ts";

const plan = { automaticPlugged: "balanced", automaticBattery: "low-power", boostGames: true, recipeSet: "everyday" } as const;
const ac = { plugged: true, percent: 80 };
const battery = { plugged: false, percent: 75 };

test("gaming only takes over Automatic on AC and manual choices still win", () => {
  expect(automaticMode(ac, plan).mode).toBe("balanced");
  expect(automaticMode(ac, plan, true).mode).toBe("performance");
  expect(automaticMode(ac, { ...plan, boostGames: false }, true).mode).toBe("balanced");
  expect(automaticMode(battery, plan, true).mode).toBe("low-power");
  expect(automaticMode({ ...battery, percent: 11 }, { automaticBattery: "balanced" }).mode).toBe("low-power");
  expect(effectiveMode("low-power", null, ac, plan, true).mode).toBe("low-power");
  expect(effectiveMode("automatic", "balanced", ac, plan, true).mode).toBe("balanced");
});

test("a Steam game and a GameMode registration can open and close in either order", () => {
  expect(["steam", "steamwebhelper", "steam_app_0", "steam_app_15.exe", "Game"].some(steamGame)).toBe(false);
  expect(steamGame("steam_app_730")).toBe(true);
  let window: (yes: boolean) => void = () => {};
  let client: (yes: boolean) => void = () => {};
  let gaming = false;
  let stopped = 0;
  const close = watchGames(
    (f) => {
      window = f;
      return () => stopped++;
    },
    (f) => {
      client = f;
      return () => stopped++;
    },
    (active) => {
      gaming = active;
    },
  );
  window(true);
  client(true);
  window(false);
  expect(gaming).toBe(true);
  client(false);
  expect(gaming).toBe(false);
  client(true);
  window(true);
  client(false);
  expect(gaming).toBe(true);
  close();
  expect(gaming).toBe(false);
  expect(stopped).toBe(2);
});

function g14() {
  const model: unknown = JSON.parse(readFileSync(join(import.meta.dir, "../../../data/models/GA403WR.json"), "utf8"));
  if (!isRecord(model)) throw new Error("missing model");
  const knobs = new Map<string, Knob>([
    ["platform-profile", { value: "balanced", choices: ["low-power", "balanced", "performance"] }],
    ["ppt-spl", { value: 80, min: 15, max: 80 }],
    ["ppt-sppt", { value: 80, min: 25, max: 80 }],
    ["ppt-fppt", { value: 80, min: 35, max: 80 }],
    ["boost", { value: true }],
  ]);
  return { knobs, recipes: parseRecipes(model.recipes), recipeSets: parseRecipeSets(model.recipeSets) };
}

test("the shipped G14 presets fit the three separate CPU limits and never touch clocks or graphics", () => {
  const machine = g14();
  const everyday = machine.recipeSets.get("everyday");
  if (!everyday) throw new Error("missing everyday recipes");
  for (const [mode, column, limits, boost] of [
    ["low-power", "battery", [15, 25, 35], false],
    ["balanced", "plugged", [35, 40, 50], true],
    ["performance", "plugged", [50, 65, 80], true],
  ] as const) {
    expect(resolveRecipe(everyday, mode, column, machine.knobs).knobs).toEqual({
      "platform-profile": mode,
      boost,
      "ppt-spl": limits[0],
      "ppt-sppt": limits[1],
      "ppt-fppt": limits[2],
    });
    expect(Object.keys(everyday[mode][column].knobs).sort()).toEqual(["boost", "epp", "platform-profile", "ppt-fppt", "ppt-spl", "ppt-sppt"]);
  }
  expect(parseRecipeSets({ bad: { balanced: {} } }).size).toBe(0);
});

test("an applet can save a plan, which survives restart and follows the last game and the cable", async () => {
  const dir = mkdtempSync(join(tmpdir(), "dashi-plans-"));
  try {
    const path = join(dir, "settings.json");
    const settings = new SettingsStore(path, null);
    const store = new ModeStore({ profiles: null, hardware: null, settings: () => settings.getSnapshot().data.power, saveChoice: () => {} });
    settings.subscribe(() => store.settingsChanged());
    store.setMachine(g14());
    store.setPowerSource(ac);
    const endpoint = new AppletPower();
    endpoint.connect(store, settings);
    expect(endpoint.state()?.plan).toBeUndefined();
    expect(endpoint.state(true)?.plan?.recipeSet).toBeNull();
    expect(endpoint.choose("automatic", { recipeSet: "missing" })).toContain("unknown");
    expect(endpoint.choose("automatic", plan)).toBeNull();
    expect(new SettingsStore(path, null).getSnapshot().data.power).toMatchObject(plan);
    expect(endpoint.state(true)).toMatchObject({ column: "plugged", mode: "balanced", plan });
    store.setGaming(true);
    expect(endpoint.state()?.mode).toBe("performance");
    store.setPowerSource(battery);
    expect(endpoint.state(true)).toMatchObject({ column: "battery", mode: "low-power" });
    store.setPowerSource(ac);
    store.setGaming(false);
    expect(endpoint.state()?.mode).toBe("balanced");
    expect(endpoint.choose("automatic", { chargeLimit: 80, fullChargeOnce: true })).toBeNull();
    expect(endpoint.state(true)?.plan).toMatchObject({ ...plan, chargeLimit: 80, fullChargeOnce: true });
    expect(endpoint.choose("automatic", { recipeSet: null })).toBeNull();
    expect(endpoint.state(true)?.plan?.recipeSet).toBeNull();
    await store.idle();
    const revision = endpoint.state(true)?.recipeRevision;
    expect(typeof revision).toBe("number");
    await store.reapply();
    expect(endpoint.state(true)?.recipeRevision).not.toBe(revision);
    expect(endpoint.state()?.recipeRevision).toBeUndefined();
    endpoint.connect(null);
    await store.idle();
  } finally {
    rmSync(dir, { force: true, recursive: true });
  }
});

test("a game closing during a power write never presents the superseded revision as ready", async () => {
  const starts = Promise.withResolvers<boolean>();
  const finishes = Promise.withResolvers<boolean>();
  const store = new ModeStore({
    hardware: null,
    profiles: {
      read: async () => null,
      watch: () => () => {},
      set: (profile) => (profile === "performance" ? starts.promise : finishes.promise),
    },
    settings: () => plan,
    saveChoice: () => {},
  });
  store.setProfiles(["power-saver", "balanced", "performance"], "balanced");
  store.setMachine(g14());
  store.setPowerSource(ac);
  await store.idle();
  const old = store.getSnapshot().recipeRevision;
  expect(typeof old).toBe("number");
  const ready: string[] = [];
  store.subscribe(() => {
    const state = store.getSnapshot();
    if (state.effective && state.recipeRevision != null) ready.push(state.effective.mode);
  });
  store.setGaming(true);
  expect(store.getSnapshot()).toMatchObject({ effective: { mode: "performance" }, recipeRevision: null });
  store.setGaming(false);
  starts.resolve(true);
  await starts.promise;
  await Promise.resolve();
  expect(ready).toEqual([]);
  finishes.resolve(true);
  await store.idle();
  expect(ready).toEqual(["balanced"]);
  expect(store.getSnapshot().recipeRevision).not.toBe(old);
});

test("all G14 factory modes replace both burst limits and the boost switch after an Everyday profile", () => {
  const machine = g14();
  const preset = machine.recipeSets.get("everyday");
  if (!preset) throw new Error("missing everyday recipes");
  const quiet = resolveRecipe(preset, "low-power", "battery", machine.knobs).knobs;
  const daily = resolveRecipe(preset, "balanced", "plugged", machine.knobs).knobs;
  for (const [mode, acLimit, dcLimit] of [
    ["low-power", 30, 15],
    ["balanced", 55, 30],
    ["performance", 80, 45],
  ] as const) {
    for (const column of ["plugged", "battery"] as const) {
      const factory = resolveRecipe(machine.recipes, mode, column, machine.knobs).knobs;
      for (const previous of [quiet, daily]) {
        expect({ ...previous, ...factory }).toMatchObject({
          "ppt-spl": column === "plugged" ? acLimit : dcLimit,
          "ppt-sppt": 80,
          "ppt-fppt": 80,
          boost: mode !== "low-power" || column !== "battery",
        });
      }
    }
  }
});
