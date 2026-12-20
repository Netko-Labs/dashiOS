/**
 * Voice & Agent (decisions.md D1758, D1764): who answers, Claude Code or Fireworks, and whether it can (Claude Code here
 * and signed in, Fireworks' key there; how to set it up when not), whether
 * holding Siri talks to Dashi, the language, what the agent may do without asking (agents/allows.ts), and forgetting
 * what was asked. Siri's switch is the desktop's `voice.on`; what the agent may do is `agents.tvAllows`.
 */

import type { TvSetting } from "@dashi/ui/tv";
import { ALLOW_CHOICES, ALLOW_KINDS, ALLOW_WORDS, type AllowKind, allowOf } from "../../../agents/allows.ts";
import { TV_AGENT_NAMES, TV_AGENTS, type TvAgentChoice, tvAgentOf } from "../../../agents/tv-agent.ts";
import type { Stores } from "./basics.ts";
import { beside, followAll, onOff, type Part, Said, type Step } from "./part.ts";

/** Claude Code on this computer, for the person who is signed in. */
export type ClaudeState = "signed-in" | "signed-out" | "missing" | "unknown";
/** Fireworks' key file (agents/ask/key-file.ts): there and the person's alone, or why not. */
export type FireworksState = "ok" | "missing" | "open" | "bad" | "unknown";

export interface VoiceNeeds {
  stores: Stores;
  /** Claude Code's state, read each time the settings open (a probe of a few seconds at most). */
  claude: () => Promise<ClaudeState>;
  /** Fireworks' key, read as the settings open (D1764). */
  fireworks: () => Promise<FireworksState>;
  /** Forgets what was asked: the conversation, its words kept on disk, Claude Code's sessions of it. */
  forget: () => Promise<void>;
  /** Where to sign in from: "pewe@mako". */
  account: string;
}

const CLAUDE_WORDS: Readonly<Record<ClaudeState, string>> = {
  "signed-in": "Claude Code · signed in",
  "signed-out": "Claude Code · not signed in",
  missing: "Claude Code isn't on this TV",
  unknown: "Claude Code",
};
const FIREWORKS_WORDS: Readonly<Record<FireworksState, string>> = {
  ok: "Fireworks · DeepSeek V4.1 Flash",
  missing: "Fireworks · no key on this TV",
  open: "Fireworks · its key file is open to others",
  bad: "Fireworks · its key file holds no key",
  unknown: "Fireworks",
};
const ALLOW = "allow:";
/** Where Fireworks' key goes, as the person types it (agents/ask/key-file.ts). */
const KEY_FILE = "~/.config/dashi/keys/fireworks";

export class VoicePart implements Part {
  private claudeState: ClaudeState = "unknown";
  private fireworksState: FireworksState = "unknown";
  private readonly said = new Said();

  constructor(private readonly needs: VoiceNeeds) {}

  subscribe = (listener: () => void): (() => void) => followAll(this.said, this.needs.stores.settings)(listener);

  async refresh(): Promise<void> {
    [this.claudeState, this.fireworksState] = await Promise.all([
      this.needs.claude().catch((): ClaudeState => "unknown"),
      this.needs.fireworks().catch((): FireworksState => "unknown"),
    ]);
    this.said.tell();
  }

  lines(): readonly TvSetting[] {
    const data = this.needs.stores.settings.getSnapshot().data;
    const steps = ALLOW_CHOICES.map((choice) => ALLOW_WORDS[choice]);
    const lines: TvSetting[] = [
      ...this.agentLines(data.agents.tvAgent),
      { id: "siri", name: "Hold Siri to talk", words: onOff(data.voice.on !== false), acts: true, steps: ["On", "Off"] },
      { id: "language", name: "Language", words: "English", acts: false },
      ...ALLOW_KINDS.map(({ kind, name }) => ({ id: `${ALLOW}${kind}`, name, words: ALLOW_WORDS[allowOf(data.agents.tvAllows, kind)], acts: true, steps })),
      { id: "forget", name: "Forget what was asked", words: "", acts: true, asks: true },
    ];
    return lines.map((line) => this.said.over(line));
  }

  step(id: string, step: Step): boolean {
    const settings = this.needs.stores.settings;
    if (id === "agent") this.choose(step);
    else if (id === "siri") settings.patch("voice", { on: settings.getSnapshot().data.voice.on === false });
    else if (id === "forget") this.forget();
    else if (id.startsWith(ALLOW)) {
      const kind = ALLOW_KINDS.find((each) => `${ALLOW}${each.kind}` === id)?.kind;
      if (!kind) return false;
      this.allow(kind, step);
    } else return false;
    return true;
  }

  /** Who answers (agents/tv-agent.ts), what state it is in, and how to set it up when it can't answer. */
  private agentLines(chosen: TvAgentChoice | undefined): TvSetting[] {
    const agent = tvAgentOf(chosen, this.fireworksState !== "missing" && this.fireworksState !== "unknown");
    const steps = TV_AGENTS.map((each) => TV_AGENT_NAMES[each]);
    const words = agent === "fireworks" ? FIREWORKS_WORDS[this.fireworksState] : CLAUDE_WORDS[this.claudeState];
    const line: TvSetting = { id: "agent", name: "Agent", words, acts: true, steps };
    if (agent === "fireworks")
      return this.fireworksState === "ok" || this.fireworksState === "unknown"
        ? [line]
        : [
            line,
            {
              id: "agent-help",
              name: "The key",
              words: "",
              note: `From a computer: ssh ${this.needs.account}, then put it in ${KEY_FILE} (chmod 600)`,
              acts: false,
            },
          ];
    return this.claudeState === "signed-out" || this.claudeState === "missing" ? [line, this.helpLine()] : [line];
  }

  private choose(step: Step): void {
    const settings = this.needs.stores.settings;
    const now = tvAgentOf(settings.getSnapshot().data.agents.tvAgent, this.fireworksState !== "missing" && this.fireworksState !== "unknown");
    const next = beside(TV_AGENTS, TV_AGENTS.indexOf(now), step);
    if (next) settings.patch("agents", { tvAgent: next });
  }

  private helpLine(): TvSetting {
    const how = this.claudeState === "missing" ? "install Claude Code, then run claude auth login" : "run claude auth login";
    return { id: "agent-help", name: "To sign in", words: "", note: `From a computer: ssh ${this.needs.account}, then ${how}`, acts: false };
  }

  private allow(kind: AllowKind, step: Step): void {
    const settings = this.needs.stores.settings;
    const allows = settings.getSnapshot().data.agents.tvAllows;
    const next = beside(ALLOW_CHOICES, ALLOW_CHOICES.indexOf(allowOf(allows, kind)), step);
    if (next) settings.patch("agents", { tvAllows: { ...allows, [kind]: next } });
  }

  private forget(): void {
    this.said.set("forget", "Forgetting…");
    void this.needs.forget().then(
      () => this.said.set("forget", "Forgotten"),
      () => this.said.set("forget", "Not forgotten"),
    );
  }
}
