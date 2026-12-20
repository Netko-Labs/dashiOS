/**
 * Forgetting what was asked of Dashi's agent on a TV (Settings › Voice & Agent; decisions.md D1758): the exchanges kept
 * in words (`conversations.jsonl`) and the sessions Claude Code kept of the assistant's asks (its project for the
 * assistant's folder, `$XDG_RUNTIME_DIR/dashi-assistant`). The conversation held in memory is ended by its caller.
 */

import { existsSync } from "node:fs";
import { rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { talkLogPath } from "../../../agents/index.ts";

/** Claude Code's folder for a working directory: every character not a letter or a digit as "-". */
export const claudeProject = (configDir: string, cwd: string): string => join(configDir, "projects", cwd.replace(/[^A-Za-z0-9]/g, "-"));

export async function forgetAsked(env: Readonly<Record<string, string | undefined>> = process.env, log: string = talkLogPath()): Promise<void> {
  if (existsSync(log)) await writeFile(log, "");
  const home = env.HOME;
  const runtime = env.XDG_RUNTIME_DIR;
  if (!home || !runtime) return;
  const config = env.CLAUDE_CONFIG_DIR || join(home, ".claude");
  await rm(claudeProject(config, join(runtime, "dashi-assistant")), { recursive: true, force: true });
}
