/**
 * One version decides which applets this Dashi takes: the shell's own, which
 * is the OS's (D1816). Packages and the launcher's add-ons install by it, and
 * the applets launcher runs by it. Were one of them given the SDK's, which
 * moves on its own, an applet would be installed and then never run, with no
 * word on screen (D1691).
 */

import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

const SHELL = join(import.meta.dir, "..");

/** The shell's own sources, tests aside: path under packages/shell → text. */
const sources = new Map(
  ["src", "apps", "bin"].flatMap((dir) =>
    [...new Bun.Glob("**/*.{ts,tsx}").scanSync({ cwd: join(SHELL, dir) })].map((file): [string, string] => {
      const path = join(dir, file);
      return [path, readFileSync(join(SHELL, path), "utf8")];
    }),
  ),
);

test("what installs an applet and what runs it are given the shell's version", () => {
  const given = [...sources].flatMap(([path, text]) =>
    [...text.matchAll(/^\s*dashiVersion: (?!string\b)(.+),$/gm)].map((match) => ({ path, version: match[1] })),
  );
  // Each place there is today: a rename that hid one from the pattern above would leave the test empty.
  expect(given.map((each) => each.path).sort()).toEqual([
    "apps/software/lib/services.ts",
    "src/applet-store/add-ons.ts",
    "src/applet-store/kill-switch.ts",
    "src/applets/start.tsx",
  ]);
  for (const { path, version } of given) {
    expect(version, path).toBe("shell.version");
    const manifest = /^import shell from "([^"]+)"/m.exec(sources.get(path) ?? "")?.[1] ?? "";
    expect(resolve(SHELL, dirname(path), manifest), path).toBe(join(SHELL, "package.json"));
  }
});

test("the SDK's version, which only says what built an applet, is nowhere in the shell", () => {
  const naming = [...sources].filter(([, text]) => /\bSDK_VERSION\b|@dashios\/sdk\/package\.json/.test(text)).map(([path]) => path);
  expect(naming).toEqual([]);
});
