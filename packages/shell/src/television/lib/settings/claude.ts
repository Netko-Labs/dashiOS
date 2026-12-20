/**
 * Claude Code's state for Settings › Voice & Agent: here or not, signed in or not, by its own status command (never a
 * model call); and whether Fireworks' key is there. The harness catalog is loaded only when the settings open.
 */

import type { ClaudeState, FireworksState } from "./voice.ts";

export async function claudeState(env: Readonly<Record<string, string | undefined>> = process.env): Promise<ClaudeState> {
  const { HARNESSES, harnessStatuses } = await import("../../../agents/ask/harness/index.ts");
  const [status] = await harnessStatuses([HARNESSES["claude-code"]], env);
  if (!status?.installed) return "missing";
  return status.signedIn === null ? "unknown" : status.signedIn ? "signed-in" : "signed-out";
}

/** Fireworks' key for Settings › Voice & Agent (D1764): there and the person's alone, or why not; never the key. */
export async function fireworksState(): Promise<FireworksState> {
  const { fireworksKey } = await import("../../../agents/ask/key-file.ts");
  const read = await fireworksKey();
  return "key" in read ? "ok" : read.refused;
}
