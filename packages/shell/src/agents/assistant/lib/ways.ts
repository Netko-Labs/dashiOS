/**
 * The two ways an ask drives Dashi's tools (decisions.md D148), on the same
 * server with the same policy: a harness the person set up, in the sandbox
 * (harness.ts), or the shell's own loop for a key or a model on this
 * computer (model-loop.ts). Each gives back everything that was said, or
 * throws what went wrong.
 */

import { ANSWERERS, AnswerError, atLimitWords, fireworksKey, HARNESSES, type HarnessId, promptStyle, styledPrompt } from "../../ask/index.ts";
import type { TaskPolicy } from "../../lib/session/session-types.ts";
import { contextBlock, type Moment } from "../context.ts";
import type { Conversation } from "../conversation.ts";
import { assistantPrompt, SMALL_ASSISTANT_PROMPT } from "../prompt.ts";
import type { AssistantOptions } from "../types.ts";
import { claudeModel } from "./claude-model.ts";
import { fireworksModel } from "./fireworks-model.ts";
import { askHarness } from "./harness.ts";
import { localModel } from "./local-model.ts";
import { askModel } from "./model-loop.ts";
import type { ChatModel } from "./models.ts";
import type { Running } from "./running.ts";

export interface WayAsk {
  options: AssistantOptions;
  talk: Conversation;
  /** The conversation's id: its connections' task. */
  task: string;
  words: string;
  moment: Moment;
  run: Running;
  say(text: string): void;
  /** The language the words were heard in, when they told it. */
  spoke?: string | undefined;
  /** The model this turn's channel names (lib/channel.ts); null for the answerer's own default. */
  model?: string | null;
}

export const isAbort = (error: unknown): boolean => error instanceof DOMException && error.name === "AbortError";

/** Way one: the harness, in the sandbox, on the full server. */
export async function viaHarness({ options, talk, task, words, moment, run, say, spoke, model }: WayAsk, harness: HarnessId): Promise<string> {
  const info = HARNESSES[harness];
  const ask = (session: string | null) => {
    const interrupted = session !== null && talk.exchanges.at(-1)?.interrupted ? "(They stopped you before you finished the last one.)\n" : "";
    const prompt = `${interrupted}${words}\n\n${contextBlock(moment, { fresh: session === null, earlier: session === null ? talk.exchanges : [], spoke })}`;
    return askHarness(options.harness, { harness, task, prompt, system: assistantPrompt(), session, signal: run.signal, say, model: model ?? null });
  };
  let end = await ask(talk.session);
  // A session that can't be resumed (it was cleared away): the same ask again, told what was said before.
  if (end.error && talk.session !== null && end.said === "" && run.steps.length === 0 && !run.signal.aborted) end = await ask(null);
  if (run.signal.aborted) throw new DOMException("Stopped.", "AbortError");
  const name = ANSWERERS[harness].name;
  if (end.missing) throw new AnswerError("not-installed", `${name} isn’t installed.`);
  talk.session = end.session;
  // It ended badly having done nothing: whatever it printed ("Not logged in · Please run /login") is not an answer.
  if (end.error && (end.said === "" || run.steps.length === 0)) {
    options.log?.(`assistant harness: ${end.error}`);
    throw info.signedOut(end.error)
      ? new AnswerError("not-signed-in", `${name} isn’t signed in, so I can’t do that yet. Sign in once in Terminal, then ask again.`)
      : atLimitWords(end.error)
        ? new AnswerError("failed", `${name}’s model is at its limit. Try again later.`)
        : new AnswerError("failed", "It stopped before it answered.");
  }
  return end.said;
}

/** The models the shell's own loop drives: Claude with a key, Fireworks with a key in a file, or one on this computer. */
export type ModelKind = "claude" | "fireworks" | "local";

/** Which of them a choice the loop answers is. */
export const modelKind = (choice: string | undefined): ModelKind => (choice === "local" || choice === "fireworks" ? choice : "claude");

function modelOf(kind: ModelKind, options: AssistantOptions, chosen: string | null | undefined): ChatModel {
  const fetching = options.fetch ? { fetch: options.fetch } : {};
  if (kind === "local") return localModel({ model: () => chosen ?? null, ...fetching });
  if (kind === "fireworks") return fireworksModel({ key: options.keys.fireworks ?? (() => fireworksKey()), model: chosen ?? null, ...fetching });
  return claudeModel({ key: async () => (await options.keys.anthropic())?.key ?? null, ...(chosen ? { model: chosen } : {}), ...fetching });
}

/** Way two: the shell's own loop, for a key or a model on this computer. */
export async function viaModel(
  { options, talk, task, words, moment, run, say, spoke, model: chosen }: WayAsk,
  kind: ModelKind,
  policy: TaskPolicy,
): Promise<string> {
  const agents = options.agents();
  if (!agents) throw new AnswerError("failed", "Dashi's tools aren't running in this session.");
  const local = kind === "local";
  const model = modelOf(kind, options, chosen);
  const system = local ? styledPrompt(SMALL_ASSISTANT_PROMPT, promptStyle.get().small) : assistantPrompt();
  const before = talk.messages;
  const prompt = `${words}\n\n${contextBlock(moment, { fresh: before.length === 0, spoke })}`;
  const link = agents.connect(task, policy);
  let said = "";
  const hear = (text: string): void => {
    said += text;
    say(text);
  };
  try {
    const end = await askModel({ model, link, system, messages: before, words, prompt, signal: run.signal, say: hear });
    talk.messages = end.messages;
    return end.said;
  } catch (error) {
    // What was heard of it stays in the conversation, so "no, the other one" makes sense.
    if (isAbort(error)) talk.messages = [...before, model.user(prompt), model.said(`${said.trim()} (interrupted)`.trim())];
    throw error;
  } finally {
    link.close();
  }
}
