/**
 * The person's Settings › Voice & Agent, held to (decisions.md D1758): a step of a kind they said No to is refused, and
 * the agent is told why, so the band says so; one they said Ask first to waits for the band's card. Yes runs it, as the
 * assistant's own policy does. The critical list still asks on its own card, whatever this says.
 */

import { ALLOW_KINDS, type AllowKind, allowKindOf, allowOf, type Question, type TaskPolicy, TOOLS, type TvAllows } from "../../../agents/index.ts";

const kindOf = (tool: string): AllowKind | null => allowKindOf(tool, TOOLS.find((each) => each.name === tool)?.scope);

export function tvPolicy(policy: TaskPolicy | null, allows: () => TvAllows | undefined): TaskPolicy | null {
  const inner = policy?.assistant;
  if (!policy || !inner) return policy;
  const choiceFor = (tool: string) => {
    const kind = kindOf(tool);
    return kind ? { kind, choice: allowOf(allows(), kind) } : null;
  };
  return {
    ...policy,
    assistant: {
      ...inner,
      refuses: (tool) => {
        const said = choiceFor(tool);
        if (said?.choice === "no")
          return `The person has said no to this on the TV (Settings › Voice & Agent: ${nameOf(said.kind)}). Tell them so in a sentence; don't try another way.`;
        return inner.refuses(tool);
      },
      asksFirst: (call) => (choiceFor(call.name)?.choice === "ask" ? questionFor(call.name) : null),
    },
  };
}

const nameOf = (kind: string): string => ALLOW_KINDS.find((each) => each.kind === kind)?.name ?? kind;

/** The card's words for a step asked about first: what it does, and the button that goes ahead. */
export function questionFor(tool: string): Question {
  const kind = kindOf(tool);
  const doing = ALLOW_KINDS.find((each) => each.kind === kind)?.doing ?? "do something";
  return {
    summary: doing,
    detail: "You asked to be asked before Dashi does this (Settings › Voice & Agent).",
    action: kind === "quit" ? "Close It" : "Go Ahead",
  };
}
