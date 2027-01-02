/**
 * Agents approved ahead by whoever runs the machine: `/etc/dashi/agents.json`,
 * for a machine with nobody at its screen to answer the consent sheet (a
 * cloud image). It answers that first sheet, and the one before a force quit
 * or a software change. Payments and sign-ins ask every time, whatever it says.
 *
 * Only root's word counts: a file an ordinary program could have written is
 * ignored, or any agent could approve itself.
 */

import { closeSync, fstatSync, openSync, readFileSync } from "node:fs";
import { type Infer, list, literal, maybe, obj, record, str, union } from "@dashios/schema";
import { ALL_SCOPES, isScope, type Scope } from "../consent.ts";

export const APPROVED_PATH = "/etc/dashi/agents.json";

/** The key that stands for every agent. */
const EVERYONE = "*";
/**
 * Critical tools (consent.ts, `CRITICAL`) it can let run without their sheet. Named one by one: a tool made critical
 * later asks until it is put here.
 */
const UNASKED = {
  force_quit: ["force_quit_app"],
  software: ["request_software_install", "request_software_update"],
} as const satisfies Record<string, readonly string[]>;

type Unasked = keyof typeof UNASKED;

const isUnasked = (value: string): value is Unasked => Object.hasOwn(UNASKED, value);

/** Write bits of group and others. */
const WRITABLE_BY_OTHERS = 0o022;

const File = obj({
  version: literal(1),
  /** By grant key (../peer.ts, `grantKey`): an executable's path, or `ssh:` and the name a remote agent gives. */
  agents: record(union(literal("all"), list(str({ max: 32 }), { max: ALL_SCOPES.length + Object.keys(UNASKED).length }))),
});

export interface Trust {
  uid: number;
  mode: number;
}

/** Whether only root can have written a file with this owner and mode. */
export function rootsWord({ uid, mode }: Trust): boolean {
  return uid === 0 && (mode & WRITABLE_BY_OTHERS) === 0;
}

export class Approved {
  constructor(private readonly agents: Infer<typeof File>["agents"] = {}) {}

  /** What `key` may do without the sheet. */
  get(key: string): Set<Scope> {
    return new Set(this.named(key).filter(isScope));
  }

  /** Whether `key` may run the critical tool `tool` without the sheet it puts up every time. */
  runsUnasked(key: string, tool: string): boolean {
    return this.named(key)
      .filter(isUnasked)
      .some((name) => UNASKED[name].some((each) => each === tool));
  }

  /** What `key` was given, by its own name and as one of everyone. */
  private named(key: string): readonly string[] {
    return [...new Set([EVERYONE, key])].flatMap((name) => {
      const given = Object.hasOwn(this.agents, name) ? this.agents[name] : undefined;
      return given === "all" ? [...ALL_SCOPES, ...Object.keys(UNASKED)] : (given ?? []);
    });
  }
}

/** The file's words, or null when they are not a list of approved agents (a name Dashi doesn't know included). */
export function parseApproved(text: string): Approved | null {
  let read: unknown;
  try {
    read = JSON.parse(text);
  } catch {
    return null;
  }
  const agents = maybe(File, read)?.agents;
  if (!agents) return null;
  const known = Object.values(agents).every((scopes) => scopes === "all" || scopes.every((name) => isScope(name) || isUnasked(name)));
  return known ? new Approved(agents) : null;
}

/** The machine's approved agents; nobody, said in the log, when the file can't be trusted or read. */
export function approvedAhead(path: string = APPROVED_PATH, trusted: (file: Trust) => boolean = rootsWord): Approved {
  const nobody = (why: string): Approved => {
    console.error(`dashi-shell: ${path} ${why}; agents ask on screen`);
    return new Approved();
  };
  let fd: number;
  try {
    fd = openSync(path, "r");
  } catch (error) {
    return error instanceof Error && "code" in error && error.code === "ENOENT" ? new Approved() : nobody("can't be read");
  }
  try {
    if (!trusted(fstatSync(fd))) return nobody("is not root's alone to write");
    return parseApproved(readFileSync(fd, "utf8")) ?? nobody("is not a list of approved agents");
  } catch {
    return nobody("can't be read");
  } finally {
    closeSync(fd);
  }
}
