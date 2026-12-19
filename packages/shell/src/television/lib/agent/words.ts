/**
 * The agent's words on a TV (start.ts; decisions.md D1753): what it says as it works is the band's note, one line at a
 * time; what it says last is the answer, said aloud; what went wrong is a sentence the band shows, with what to do.
 */

import type { Hears, SpokenAnswer } from "../../../agents/index.ts";
import type { Outcome } from "../voice/types.ts";

/** The longest note the band shows of what the agent is doing. */
const NOTE_MAX = 80;

const oneLine = (text: string): string => {
  const line = text.replace(/\s+/g, " ").trim();
  return line.length > NOTE_MAX ? `${line.slice(0, NOTE_MAX - 1)}…` : line;
};

/** What an ask hears as the agent works: its lines, the last one kept for the answer, and its steps as notes. */
export class TvHears implements Hears {
  readonly by = "voice" as const;
  readonly language = "en";
  private said = "";

  constructor(private readonly progress: (note: string) => void) {}

  say(text: string): void {
    this.said += text;
    // A finished line before the last is what it is doing: the band's note.
    const done = this.said
      .split(/\n\n+/)
      .slice(0, -1)
      .filter((line) => line.trim() !== "");
    const last = done.at(-1);
    if (last) this.progress(oneLine(last));
  }

  step(title: string): void {
    this.progress(oneLine(title));
  }

  /** What it said last: the answer. */
  lastWords(): string {
    return (
      this.said
        .split(/\n\n+/)
        .map((line) => line.trim())
        .filter(Boolean)
        .at(-1) ?? ""
    );
  }
}

/** What the assistant's answer comes to on the band. */
export function answerOutcome(answer: SpokenAnswer, hears: TvHears): Outcome {
  if (answer.failed) {
    if (answer.failed.go === "launcher")
      return { kind: "missed", why: "Sign Claude in first.", hint: "Run “claude” once on this TV’s account, then ask again" };
    if (answer.failed.go === "agents")
      return { kind: "missed", why: "Claude Code isn’t on this TV.", hint: "Install it for this TV’s account, then ask again" };
    return { kind: "missed", why: answer.say || "That didn’t work." };
  }
  const words = [hears.lastWords(), answer.say].filter(Boolean).join(" ").trim();
  return words ? { kind: "answer", answer: words } : { kind: "done", outcome: "Done" };
}
