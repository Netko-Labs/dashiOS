/**
 * Agents approved ahead by whoever runs the machine: `/etc/dashi/agents.json`,
 * for a machine with nobody at its screen to answer the consent sheet (a
 * cloud image). It answers that first sheet only: what is critical still asks
 * every time (consent.ts, `CRITICAL`).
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
/** Write bits of group and others. */
const WRITABLE_BY_OTHERS = 0o022;

const File = obj({
  version: literal(1),
  /** By grant key (../peer.ts, `grantKey`): an executable's path, or `ssh:` and the name a remote agent gives. */
  agents: record(union(literal("all"), list(str({ max: 32 }), { max: ALL_SCOPES.length }))),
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
    return new Set([...this.named(EVERYONE), ...(key === EVERYONE ? [] : this.named(key))]);
  }

  private named(key: string): readonly Scope[] {
    const scopes = Object.hasOwn(this.agents, key) ? this.agents[key] : undefined;
    return scopes === "all" ? ALL_SCOPES : (scopes ?? []).filter(isScope);
  }
}

/** The file's words, or null when they are not a list of approved agents (a scope Dashi doesn't know included). */
export function parseApproved(text: string): Approved | null {
  let read: unknown;
  try {
    read = JSON.parse(text);
  } catch {
    return null;
  }
  const agents = maybe(File, read)?.agents;
  if (!agents) return null;
  const known = Object.values(agents).every((scopes) => scopes === "all" || scopes.every(isScope));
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
