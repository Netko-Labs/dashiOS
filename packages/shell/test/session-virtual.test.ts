/** `DASHI_BACKEND=virtual`: a session of its own on a machine with no screen, whatever display the caller has. */

import { expect, test } from "bun:test";
import { join } from "node:path";

const SESSION = join(import.meta.dir, "..", "..", "..", "session", "dashi-session");

function planned(env: Record<string, string>): string {
  const run = Bun.spawnSync([SESSION, "--print"], {
    env: { PATH: process.env.PATH ?? "", HOME: "/nonexistent", XDG_RUNTIME_DIR: "/tmp", DASHI_COMP: "/bin/true", DASHI_BUN: process.execPath, ...env },
  });
  return run.stdout.toString();
}

test("a virtual session is not nested, even started from inside a desktop", () => {
  const plan = planned({ DASHI_BACKEND: "virtual", DISPLAY: ":0", WAYLAND_DISPLAY: "wayland-0" });
  expect(plan).toMatch(/^nested: +0$/m);
  expect(plan).toMatch(/^backend: +virtual$/m);
});

test("without it, a session started inside a desktop is nested in it", () => {
  const plan = planned({ DISPLAY: ":0" });
  expect(plan).toMatch(/^nested: +1$/m);
  expect(plan).toMatch(/^backend: +auto$/m);
});
