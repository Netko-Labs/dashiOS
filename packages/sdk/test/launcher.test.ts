import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sdk from "../package.json";

test("the checkout launcher uses the published versions by default and honors --local", () => {
  const cwd = mkdtempSync(join(tmpdir(), "dashi-new-"));
  const launcher = join(import.meta.dir, "../../../session/dashi-applet");
  try {
    for (const name of ["registry", "local"]) {
      const result = Bun.spawnSync(["sh", launcher, "new", name, ...(name === "local" ? ["--local"] : [])], {
        cwd,
        env: { ...process.env, DASHI_BUN: process.execPath },
      });
      expect(result.exitCode, result.stderr.toString()).toBe(0);
      const pkg: unknown = JSON.parse(readFileSync(join(cwd, name, "package.json"), "utf8"));
      expect(pkg).toHaveProperty(["dependencies", sdk.name], sdk.version);
      if (name === "local") expect(pkg).toHaveProperty(["overrides", sdk.name], expect.stringMatching(/^file:/));
      else expect(pkg).not.toHaveProperty("overrides");
    }
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});
