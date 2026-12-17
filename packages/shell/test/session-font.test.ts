/**
 * Dashi's UI face reaches every Metal host (decisions.md D1100): the session and the login screen
 * name it, and the portal's dialogs, started by D-Bus, are told it with the display.
 */

import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { SESSION_VARIABLES } from "../src/session/lib/environment.ts";
import { INTERFACE_FAMILY } from "../src/shared/appearance/look.ts";

const ROOT = join(import.meta.dir, "..", "..", "..");

test("the session and the login screen name the shell's face, unless one is set already", () => {
  for (const script of ["session/dashi-session", "session/dashi-greeter"]) {
    const text = readFileSync(join(ROOT, script), "utf8");
    expect(text).toContain(`export MIRIN_METAL_FONT="\${MIRIN_METAL_FONT:-${INTERFACE_FAMILY}}"`);
  }
});

test("services started on demand hear the face with the display", () => {
  expect(SESSION_VARIABLES).toContain("MIRIN_METAL_FONT");
});
