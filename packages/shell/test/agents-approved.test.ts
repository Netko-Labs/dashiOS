/** Agents approved ahead by the machine's owner (agents/lib/approved.ts): whose word counts, what it allows, and what still asks. */

import { afterEach, describe, expect, spyOn, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ALL_SCOPES } from "../src/agents/consent.ts";
import { Approved, approvedAhead, parseApproved, rootsWord } from "../src/agents/lib/approved.ts";
import { Scopes } from "../src/agents/lib/session/session-scopes.ts";
import type { SessionContext } from "../src/agents/lib/session/session-types.ts";

const said = spyOn(console, "error").mockImplementation(() => {});
afterEach(() => said.mockClear());

const file = (agents: unknown): string => JSON.stringify({ version: 1, agents });

describe("the list", () => {
  test("names agents by key, with everything or some scopes", () => {
    const approved = parseApproved(file({ "/usr/bin/claude": "all", "ssh:codex": ["see", "screen"] }));
    expect(approved?.get("/usr/bin/claude")).toEqual(new Set(ALL_SCOPES));
    expect(approved?.get("ssh:codex")).toEqual(new Set(["see", "screen"]));
    expect(approved?.get("/usr/bin/other")).toEqual(new Set());
    expect(approved?.get("constructor")).toEqual(new Set());
  });

  test("a star stands for every agent, beside what one is given by name", () => {
    const approved = parseApproved(file({ "*": ["see"], "/usr/bin/claude": ["act"] }));
    expect(approved?.get("pid:7")).toEqual(new Set(["see"]));
    expect(approved?.get("/usr/bin/claude")).toEqual(new Set(["see", "act"]));
  });

  test("with a mistake in it, approves nobody", () => {
    for (const bad of ["", "[]", '{"version":2,"agents":{"*":"all"}}', file({ "*": "everything" }), file({ "*": ["see", "fly"] })]) {
      expect(parseApproved(bad)).toBeNull();
    }
  });
});

describe("the file", () => {
  const dir = mkdtempSync(join(tmpdir(), "dashi-approved-"));
  const path = join(dir, "agents.json");
  writeFileSync(path, file({ "*": "all" }));
  process.on("exit", () => rmSync(dir, { recursive: true, force: true }));

  test("counts only as root's, writable by nobody else", () => {
    expect(rootsWord({ uid: 0, mode: 0o100644 })).toBe(true);
    expect(rootsWord({ uid: 1000, mode: 0o100644 })).toBe(false);
    expect(rootsWord({ uid: 0, mode: 0o100664 })).toBe(false);
    expect(rootsWord({ uid: 0, mode: 0o100646 })).toBe(false);
  });

  test("that an agent could have written approves nobody, and the log says so", () => {
    expect(approvedAhead(path, () => false).get("*")).toEqual(new Set());
    expect(said).toHaveBeenCalledTimes(1);
    expect(approvedAhead(path, () => true).get("any")).toEqual(new Set(ALL_SCOPES));
  });

  test("is not missed on an ordinary computer", () => {
    expect(approvedAhead(join(dir, "none.json")).get("any")).toEqual(new Set());
    expect(said).not.toHaveBeenCalled();
  });
});

describe("a connection", () => {
  const host = { id: 1, grantKey: () => "ssh:codex" } as unknown as ConstructorParameters<typeof Scopes>[2];
  const ctx = (approved?: Approved) => ({ grants: { get: () => new Set(["notes"]) }, ...(approved ? { approved } : {}) }) as unknown as SessionContext;

  test("holds what was approved ahead beside what the person allowed", () => {
    const scopes = new Scopes(new Set(), ctx(new Approved({ "ssh:codex": ["see"] })), host, null);
    scopes.loadKept();
    expect(scopes.granted).toEqual(new Set(["notes", "see"]));
  });

  test("holds only the person's answers on a machine that approves nobody", () => {
    const scopes = new Scopes(new Set(), ctx(), host, null);
    scopes.loadKept();
    expect(scopes.granted).toEqual(new Set(["notes"]));
  });
});
