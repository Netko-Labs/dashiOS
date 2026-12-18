import { expect, test } from "bun:test";
import { parsePowerAsk, parsePowerState } from "../src/power.ts";

test("only named preferences can accompany a power mode", () => {
  const base = { type: "power", choice: "automatic" } as const;
  const good = {
    ...base,
    plan: { boostGames: true, automaticPlugged: "balanced", automaticBattery: "low-power", recipeSet: "everyday", fullBy: "08:30", chargeLimit: 80 },
  } as const;
  expect(parsePowerAsk(good)).toEqual(good);
  for (const plan of [
    {},
    { boostGames: 1 },
    { recipeSet: "../file" },
    { automaticPlugged: "auto" },
    { automaticBattery: "quiet" },
    { fullBy: "24:15" },
    { chargeLimit: 150 },
    { "gpu-mux": 0 },
    { "ppt-spl": 60 },
  ]) {
    expect(parsePowerAsk({ ...base, plan })).toHaveProperty("error");
  }
  const state = { ...good, column: "plugged", mode: "balanced", available: ["balanced"], automatic: true, failed: false, why: null };
  expect(parsePowerState(state)).toMatchObject({ plan: good.plan, column: "plugged" });
  expect(parsePowerState({ ...state, plan: { turbo: true } })?.plan).toBeUndefined();
});
