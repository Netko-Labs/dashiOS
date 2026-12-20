/**
 * `dashi-home-configure` (packages/home/src/configure; decisions.md D1761) from the TV's shell: through `pkexec`, so
 * polkit asks for an administrator (the TV's PIN prompt) before the file changes or the house is listed. The token
 * goes down the tool's stdin and nowhere else; nothing it says back holds it.
 */

import { existsSync } from "node:fs";
import type { Change, Entity, HomeStatus } from "@dashi/home";
import { bool, lenientList, maybe, nullable, obj, optional, str } from "@dashi/shape";
import type { ChangeResult, RunTool } from "../../../shared/accounts/index.ts";
import { cleanText } from "../../../shared/io/index.ts";

const TOOL = "/usr/libexec/dashi/dashi-home-configure";

const SHOWN = obj({ entity: str(), name: optional(str()), control: optional(bool()) }, { strict: false });
const STATUS = obj({ configured: bool(), url: nullable(str()), token: bool(), show: lenientList(SHOWN, { max: 64 }) });
const ENTITIES = lenientList(obj({ entity: str(), name: str() }), { max: 64 });

export interface HomeTool {
  /** Null where the tool isn't installed, or it couldn't say. */
  status(): Promise<HomeStatus | null>;
  set(change: Change): Promise<ChangeResult>;
  entities(): Promise<readonly Entity[] | { message: string }>;
}

/** pkexec's own statuses: the question was dismissed, or the answer was no. */
const DISMISSED = 126;
const REFUSED = 127;

const json = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};

function said(code: number, stderr: string): string {
  if (code === DISMISSED) return "Nothing was changed";
  if (code === REFUSED) return "Not allowed: the PIN wasn't given";
  const words = cleanText(stderr.replace(/^dashi-home-configure: /, "")).slice(0, 120);
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : "That couldn't be changed";
}

export function homeTool(run: RunTool, exists: (path: string) => boolean = existsSync): HomeTool {
  return {
    async status() {
      if (!exists(TOOL)) return null;
      const { code, stdout } = await run(["pkexec", TOOL, "status"], "");
      return code === 0 ? maybe(STATUS, json(stdout)) : null;
    },
    async set(change) {
      const { code, stderr } = await run(["pkexec", TOOL, "set"], JSON.stringify(change));
      return code === 0 ? { ok: true } : { ok: false, message: said(code, stderr) };
    },
    async entities() {
      const { code, stdout, stderr } = await run(["pkexec", TOOL, "entities"], "");
      const listed = code === 0 ? maybe(ENTITIES, json(stdout)) : null;
      return listed ?? { message: code === 0 ? "The hub's answer wasn't one Dashi knows" : said(code, stderr) };
    },
  };
}
