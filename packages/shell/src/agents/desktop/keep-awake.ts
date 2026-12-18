/**
 * keep_awake (tools/lib/machine.ts): Keep Awake for an agent's own work,
 * through the same controller as the menu bar's bean (keepawake/). On, for
 * some minutes or until the agent's connection ends; off, only what it turned
 * on itself. The person's Keep Awake is theirs: an agent never shortens or
 * ends it. No sheet asks (keeping a computer awake spends, shares and loses
 * nothing); the bean in the menu bar says an agent turned it on, and the
 * guards still let it sleep.
 */

import { type RunContext, type ToolResult, text, toolError } from "../context.ts";
import type { Call } from "../tools/index.ts";

export async function keepAwake(call: Extract<Call, { name: "keep_awake" }>, ctx: RunContext): Promise<ToolResult> {
  const keep = ctx.desktop.keepAwake;
  if (!keep) return toolError("Keep Awake isn't running on this computer.");
  if (ctx.agentId === undefined) return toolError("Keep Awake from a tool is for an agent's own work; the person turns it on in the menu bar.");
  const agent = { id: ctx.agentId, name: ctx.agent };
  if (!call.on) {
    ctx.status("Letting the computer sleep");
    const answer = keep.agentOff(agent.id);
    if (answer === "not-theirs") return text("Keep Awake stays on: someone else turned it on, and only they turn it off.", { on: true });
    return text(answer === "was-off" ? "Keep Awake was already off." : "Keep Awake is off: the computer sleeps as the person set it.", { on: false });
  }
  ctx.status("Keeping the computer awake");
  const answer = keep.forAgent(agent, call.minutes ?? null);
  if (answer === "already-on") return text("Keep Awake was already on, as the person set it; it stays so.", { on: true });
  if (answer !== "on") return toolError("Keep Awake can't stay on now: the battery is low (10 % or less, not charging).");
  const forHow = call.minutes === undefined ? "until your connection to Dashi ends" : `for ${call.minutes} min`;
  return text(
    `Keep Awake is on ${forHow}: the computer won't sleep by itself, and the screen won't dim, blank or lock. Turn it off with on: false when your work is done.`,
    { on: true, ...(call.minutes === undefined ? {} : { minutes: call.minutes }) },
  );
}
