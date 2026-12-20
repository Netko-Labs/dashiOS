/**
 * Which agent answers on a TV (Settings › Voice & Agent; decisions.md D1764): Claude Code, headless in the sandbox
 * with the person's own sign-in (D1753), or Fireworks' DeepSeek V4.1 Flash in Dashi's own loop with the person's key in
 * a file (ask/key-file.ts). Kept in settings.json under `agents.tvAgent`; until the person picks, Fireworks when its key
 * is there (the owner asked for it), else Claude Code.
 */

export type TvAgentChoice = "claude-code" | "fireworks";

export const TV_AGENTS: readonly TvAgentChoice[] = ["claude-code", "fireworks"];

export const TV_AGENT_NAMES: Readonly<Record<TvAgentChoice, string>> = { "claude-code": "Claude Code", fireworks: "Fireworks" };

export const isTvAgentChoice = (value: unknown): value is TvAgentChoice => value === "claude-code" || value === "fireworks";

/** The agent a TV runs now: the person's pick, else Fireworks when its key is there, else Claude Code. */
export const tvAgentOf = (chosen: TvAgentChoice | undefined, hasFireworksKey: boolean): TvAgentChoice =>
  chosen ?? (hasFireworksKey ? "fireworks" : "claude-code");
