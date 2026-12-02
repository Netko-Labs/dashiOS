// The login screen's wallpaper (decisions.md D849): Mochi's Dark look, from the shell's folder beside the greeter.
import { expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { LOGIN_WALLPAPER, loginWallpaper } from "../src/wallpaper.ts";

test("the login screen asks for Mochi by night, where the picture is", () => {
  expect(LOGIN_WALLPAPER.endsWith("/shell/wallpapers/mochi-dark.webp")).toBe(true);
  expect(existsSync(LOGIN_WALLPAPER)).toBe(true);
  expect(loginWallpaper()).toEqual({ path: LOGIN_WALLPAPER, mode: "fill" });
  expect(loginWallpaper("/nowhere/mochi-dark.webp", () => false)).toBeNull();
});
