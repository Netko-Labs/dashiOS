/** Print only MangoHud options built from typed Dashi fields. In
 * particular never accept arbitrary paths, commands or configuration. */
import { readFileSync } from "node:fs";
import { POWER_FIELDS } from "../src/power/modes/settings.ts";
import { isRaw, readFields, settingsPath } from "../src/shared/settings/file.ts";

export function gameOptions(raw: unknown): string {
  if (!isRaw(raw)) return "";
  const { gameOverlay, gameOverlayPosition, gameFpsLimit } = readFields(raw, ["power"], POWER_FIELDS);
  if (!gameOverlay || gameOverlay === "off") return "";
  const flags = ["fps", "cpu_temp", "gpu_temp", "gpu_fan", "cpu_power", "gpu_power", `position=${gameOverlayPosition ?? "top-left"}`];
  if (gameOverlay === "hidden") flags.push("no_display");
  if (gameFpsLimit) flags.push(`fps_limit=${gameFpsLimit}`, "show_fps_limit");
  return flags.join(",");
}

if (import.meta.main) {
  try {
    const options = gameOptions(JSON.parse(readFileSync(settingsPath(), "utf8")));
    if (options) process.stdout.write(options);
  } catch {
    // Missing or bad settings must never prevent the game from starting.
  }
}
