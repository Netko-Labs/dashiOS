import { expect, test } from "bun:test";
import { dashiSatisfies, SDK_VERSION } from "../src/index.ts";

test("the runtime's version is this package's, so an applet made for this Dashi runs on it (D1691)", async () => {
  const { version } = (await Bun.file(new URL("../package.json", import.meta.url)).json()) as { version: string };
  expect(SDK_VERSION).toBe(version);
  expect(dashiSatisfies(">=0.10", SDK_VERSION)).toBe(true);
  expect(dashiSatisfies(">=0.9", SDK_VERSION)).toBe(true);
});
