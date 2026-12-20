/**
 * Voice & Agent (decisions.md D1758): whether Claude Code is here and signed in (and how to sign it in), whether
 * holding Siri talks to Dashi, the language, what the agent may do without asking (agents/allows.ts), and forgetting
 * what was asked. Siri's switch is the desktop's `voice.on`; what the agent may do is `agents.tvAllows`.
 */

import type { TvSetting } from "@dashi/ui/tv";
import { ALLOW_CHOICES, ALLOW_KINDS, ALLOW_WORDS, type AllowKind, allowOf } from "../../../agents/allows.ts";
import type { Stores } from "./basics.ts";
import { beside, followAll, onOff, type Part, Said, type Step } from "./part.ts";

/** Claude Code on this computer, for the person who is signed in. */
export type ClaudeState = "signed-in" | "signed-out" | "missing" | "unknown";

export interface VoiceNeeds {
  stores: Stores;
  /** Claude Code's state, read each time the settings open (a probe of a few seconds at most). */
  claude: () => Promise<ClaudeState>;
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
const ALLOW = "allow:";

export class VoicePart implements Part {
  private claudeState: ClaudeState = "unknown";
  private readonly said = new Said();

  constructor(private readonly needs: VoiceNeeds) {}

  subscribe = (listener: () => void): (() => void) => followAll(this.said, this.needs.stores.settings)(listener);

  async refresh(): Promise<void> {
    this.claudeState = await this.needs.claude().catch((): ClaudeState => "unknown");
    this.said.tell();
  }

  lines(): readonly TvSetting[] {
    const data = this.needs.stores.settings.getSnapshot().data;
    const steps = ALLOW_CHOICES.map((choice) => ALLOW_WORDS[choice]);
    const lines: TvSetting[] = [
      { id: "agent", name: "Agent", words: CLAUDE_WORDS[this.claudeState], acts: false },
      ...(this.claudeState === "signed-out" || this.claudeState === "missing" ? [this.helpLine()] : []),
      { id: "siri", name: "Hold Siri to talk", words: onOff(data.voice.on !== false), acts: true, steps: ["On", "Off"] },
      { id: "language", name: "Language", words: "English", acts: false },
      ...ALLOW_KINDS.map(({ kind, name }) => ({ id: `${ALLOW}${kind}`, name, words: ALLOW_WORDS[allowOf(data.agents.tvAllows, kind)], acts: true, steps })),
      { id: "forget", name: "Forget what was asked", words: "", acts: true, asks: true },
    ];
    return lines.map((line) => this.said.over(line));
  }

  step(id: string, step: Step): boolean {
    const settings = this.needs.stores.settings;
    if (id === "siri") settings.patch("voice", { on: settings.getSnapshot().data.voice.on === false });
    else if (id === "forget") this.forget();
    else if (id.startsWith(ALLOW)) {
      const kind = ALLOW_KINDS.find((each) => `${ALLOW}${each.kind}` === id)?.kind;
      if (!kind) return false;
      this.allow(kind, step);
    } else return false;
    return true;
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
