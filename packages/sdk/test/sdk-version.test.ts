import { expect, test } from "bun:test";
import sdk from "../package.json";
import { SDK_VERSION } from "../src/index.ts";

test("build metadata records this SDK release", () => {
  expect(SDK_VERSION).toBe(sdk.version);
});
