/**
 * Whether a harness is signed in, on the "Hand it off" rows
 * (agents/handoff/lib/harness-list.ts): each launcher open looks again, but
 * the program is asked only when it or its login changed. Fake `claude` and
 * `codex` on PATH count their runs.
 */

import { afterEach, expect, test } from "bun:test";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { GrantsMemory } from "../src/agents/handoff/grants.ts";
import { startHandoff } from "../src/agents/handoff/service.ts";
import { until } from "./support/time.ts";

const dirs: string[] = [];

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function desk() {
  const home = mkdtempSync(join(tmpdir(), "dashi-sign-in-"));
  dirs.push(home);
  const bin = join(home, "bin");
  mkdirSync(bin);
  const runs = (name: string): number => {
    try {
      return readFileSync(join(home, `${name}.runs`), "utf8").length;
    } catch {
      return 0;
    }
  };
  const install = (name: string, body: string, version = "1") => {
    const path = join(bin, name);
    writeFileSync(path, `#!/bin/sh\n# ${version}\nprintf x >> '${join(home, `${name}.runs`)}'\n${body}\n`);
    chmodSync(path, 0o755);
  };
  const codex = (version?: string) => install("codex", `test -f '${join(home, ".codex", "auth.json")}'`, version);
  const claude = () =>
    install("claude", `if test -f '${join(home, ".claude", ".credentials.json")}'; then echo '{"loggedIn":true}'; else echo '{"loggedIn":false}'; fi`);
  const handoff = startHandoff({
    settings: { getSnapshot: () => ({ data: { agents: {} } }), subscribe: () => () => {} },
    env: { HOME: home, PATH: bin, XDG_RUNTIME_DIR: home },
    shell: { bun: "/usr/bin/bun", bridge: "/b", dashiAgent: "/a", task: "/t" },
    memory: new GrantsMemory(null),
    askLater: (ask) => ask(),
  });
  const signed = (id: string) => handoff.harnesses().find((row) => row.id === id)?.signedIn;
  return { home, bin, runs, install, codex, claude, handoff, signed };
}

test("an open asks a harness once; the next opens keep its answer", async () => {
  const { codex, claude, runs, handoff, signed } = desk();
  codex();
  claude();
  handoff.refresh();
  await until(() => signed("codex") === false && signed("claude-code") === false, "the first answers");
  for (let open = 0; open < 5; open++) handoff.refresh();
  expect([runs("codex"), runs("claude")]).toEqual([1, 1]);
  handoff.close();
});

test("signing in, updating and removing are noticed on the next open", async () => {
  const { home, bin, codex, runs, handoff, signed } = desk();
  handoff.refresh();
  expect(handoff.harnesses()).toEqual([]);

  codex();
  handoff.refresh();
  await until(() => signed("codex") === false, "installed: asked");
  expect(runs("codex")).toBe(1);

  mkdirSync(join(home, ".codex"));
  writeFileSync(join(home, ".codex", "auth.json"), "{}");
  handoff.refresh();
  await until(() => signed("codex") === true, "signed in: asked again");
  expect(runs("codex")).toBe(2);

  codex("2.0.0");
  handoff.refresh();
  await until(() => runs("codex") === 3, "updated: asked again");
  handoff.refresh();
  expect(runs("codex")).toBe(3);

  rmSync(join(bin, "codex"));
  handoff.refresh();
  expect(handoff.harnesses()).toEqual([]);
  codex("2.0.0");
  handoff.refresh();
  await until(() => runs("codex") === 4, "installed again: asked again");
  handoff.close();
});

test("an answer that can't be read is asked for again on the next open", async () => {
  const { home, install, runs, handoff, signed } = desk();
  // Its first run prints nothing.
  install("claude", `test "$(cat '${join(home, "claude.runs")}')" = x && exit 1; echo '{"loggedIn":true}'`);
  await until(() => {
    handoff.refresh();
    return signed("claude-code") === true;
  }, "asked again");
  handoff.refresh();
  expect(runs("claude")).toBe(2);
  handoff.close();
});
