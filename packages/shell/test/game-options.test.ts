import { expect, test } from "bun:test";
import { parsePowerAsk } from "@dashi/applet";
import { gameOptions } from "../bin/dashi-game.ts";

test("MangoHud options exist only for a deliberate game launch and preserve the initial visibility", () => {
  for (const raw of [null, {}, true, [], { power: {} }, { power: { gameOverlay: "off", gameFpsLimit: 75 } }]) expect(gameOptions(raw)).toBe("");
  const power = { gameOverlay: "hidden", gameFpsLimit: 80, gameOverlayPosition: "bottom-right" } as const;
  const ask = { type: "power", choice: "automatic", plan: power } as const;
  expect(parsePowerAsk(ask)).toEqual(ask);
  expect(gameOptions({ power })).toBe("fps,cpu_temp,gpu_temp,gpu_fan,cpu_power,gpu_power,position=bottom-right,no_display,fps_limit=80,show_fps_limit");
  expect(gameOptions({ power: { gameOverlay: "shown", gameFpsLimit: 0 } })).toBe("fps,cpu_temp,gpu_temp,gpu_fan,cpu_power,gpu_power,position=top-left");
});

test("only typed positions and integer rates reach MangoHud, with no command or path from settings", () => {
  for (const bad of [-1, "0", "60,exec=thing", 20.5, 501, [], {}]) {
    const plan = { gameOverlay: "shown", gameFpsLimit: bad };
    expect(parsePowerAsk({ type: "power", choice: "automatic", plan })).toHaveProperty("error");
    expect(gameOptions({ power: plan })).not.toContain("fps_limit");
  }
  const attack = { gameOverlay: "shown", gameOverlayPosition: "top-left,exec=bad", gameFpsLimit: 60, script: "payload" };
  expect(parsePowerAsk({ type: "power", choice: "automatic", plan: attack })).toHaveProperty("error");
  expect(gameOptions({ power: attack })).toBe("fps,cpu_temp,gpu_temp,gpu_fan,cpu_power,gpu_power,position=top-left,fps_limit=60,show_fps_limit");
});
