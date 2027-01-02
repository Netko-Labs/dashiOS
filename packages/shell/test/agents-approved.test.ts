/** Agents approved ahead by the machine's owner (agents/lib/approved.ts): whose word counts, what it allows, and what still asks. */

import { afterEach, describe, expect, spyOn, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ALL_SCOPES, CRITICAL } from "../src/agents/consent.ts";
import { Approved, approvedAhead, parseApproved, rootsWord } from "../src/agents/lib/approved.ts";
import { Scopes } from "../src/agents/lib/session/session-scopes.ts";
import type { SessionContext, SessionTask } from "../src/agents/lib/session/session-types.ts";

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

  test("lets force quit and software run unasked when it names them, never what pays or signs in", () => {
    const approved = parseApproved(file({ "/usr/bin/claude": "all", "ssh:codex": ["act", "software"], "ssh:pi": ["act"] }));
    const runs = (key: string) => Object.values(CRITICAL).flatMap((tools: readonly string[]) => tools.filter((tool) => approved?.runsUnasked(key, tool)));
    expect(runs("/usr/bin/claude")).toEqual(["force_quit_app", "request_software_install", "request_software_update"]);
    expect(runs("ssh:codex")).toEqual(["request_software_install", "request_software_update"]);
    expect(runs("ssh:pi")).toEqual([]);
    expect(approved?.get("ssh:codex")).toEqual(new Set(["act"]));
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

  describe("about a critical action", () => {
    const question = { summary: "", detail: "", action: "" };
    /** Whether `tool` went ahead, and whether the sheet was put up (it is always answered no). */
    const asked = async (tool: string | null, { locked = false, task = null as SessionTask | null } = {}) => {
      let sheets = 0;
      const ui = {
        confirm: async () => {
          sheets++;
          return false;
        },
      };
      const context = { ...ctx(new Approved({ "*": "all" })), ui, lock: { isLocked: locked } } as unknown as SessionContext;
      const live = { ...host, closed: () => false, who: () => ({}), setStatus: () => {} } as unknown as typeof host;
      const signal = new AbortController().signal;
      const scopes = new Scopes(new Set(), context, live, task);
      const yes = tool === null ? await scopes.criticalYes(question, signal) : await scopes.asks(signal, tool).confirm(question);
      return { yes, sheets };
    };

    test("goes ahead without the sheet when the owner answered for it", async () => {
      expect(await asked("force_quit_app")).toEqual({ yes: true, sheets: 0 });
      expect(await asked("request_software_install")).toEqual({ yes: true, sheets: 0 });
    });

    test("still asks for anything else, a critical button in a window, and a launcher run", async () => {
      const task = { policy: { granted: [], refused: [] } } as unknown as SessionTask;
      expect(await asked("pay")).toEqual({ yes: false, sheets: 1 });
      expect(await asked(null)).toEqual({ yes: false, sheets: 1 });
      expect(await asked("force_quit_app", { task })).toEqual({ yes: false, sheets: 1 });
    });

    test("does nothing on a locked screen", async () => {
      expect(await asked("force_quit_app", { locked: true })).toEqual({ yes: false, sheets: 0 });
    });
  });

  test("holds only the person's answers on a machine that approves nobody", () => {
    const scopes = new Scopes(new Set(), ctx(), host, null);
    scopes.loadKept();
    expect(scopes.granted).toEqual(new Set(["notes"]));
  });
});
