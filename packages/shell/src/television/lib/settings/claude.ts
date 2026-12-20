/**
 * Claude Code's state for Settings › Voice & Agent: here or not, signed in or not, by its own status command (never a
 * model call). The harness catalog is loaded only when the settings open.
 */

import type { ClaudeState } from "./voice.ts";

export async function claudeState(env: Readonly<Record<string, string | undefined>> = process.env): Promise<ClaudeState> {
  const { HARNESSES, harnessStatuses } = await import("../../../agents/ask/harness/index.ts");
  const [status] = await harnessStatuses([HARNESSES["claude-code"]], env);
  if (!status?.installed) return "missing";
  return status.signedIn === null ? "unknown" : status.signedIn ? "signed-in" : "signed-out";
}
