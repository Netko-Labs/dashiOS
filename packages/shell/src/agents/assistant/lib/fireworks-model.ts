/**
 * Fireworks with the person's key, for the shell's own loop (decisions.md D1764): one streamed Chat Completions
 * request a turn to api.fireworks.ai, OpenAI's shape, every tool offered (a request of 400 still answers in under two
 * seconds). The model is DeepSeek V4.1 Flash on Fireworks' ultrafast router, without reasoning, which answered a tool
 * call in about half a second and wrote some 900 tokens a second when it was measured. The key is read for each turn
 * (ask/key-file.ts) and goes in this request's headers only; the base URL is fixed, so nothing in the session can send
 * it elsewhere, and no error says it.
 */

import { isRecord } from "@dashi/shape";
import { AnswerError, type Fetch, type KeyRead } from "../../ask/index.ts";
import { type CallResult, type ChatModel, linesOf, parsed, send, TIMEOUT_MS, type WantedCall } from "./models.ts";

export const FIREWORKS_HOST = "api.fireworks.ai";
const CHAT_URL = `https://${FIREWORKS_HOST}/inference/v1/chat/completions`;
export const FIREWORKS_MODEL = "accounts/fireworks/routers/deepseek-v4p1-flash-1214-ultrafast";
/** What one turn may write; an answer on a TV is a few sentences, a tool call fewer tokens still. */
const MAX_TOKENS = 2048;

export interface FireworksOptions {
  key(): Promise<KeyRead>;
  /** The model the person named; DeepSeek V4.1 Flash when null. */
  model?: string | null;
  fetch?: Fetch;
}

const REFUSED_WORDS = {
  missing: "There's no Fireworks key on this TV. It goes in ~/.config/dashi/keys/fireworks.",
  open: "The Fireworks key file can be read by others, so it isn't used. Make it yours alone (chmod 600).",
  bad: "The Fireworks key file doesn't hold a key.",
} as const;

/** What a status says, in words for the band; never the body, which could echo what was sent. */
export function fireworksFailure(status: number): AnswerError {
  if (status === 401 || status === 403) return new AnswerError("no-key", "Fireworks refused the key on this TV.");
  if (status === 404) return new AnswerError("failed", "Fireworks doesn't have that model.");
  if (status === 429) return new AnswerError("failed", "Fireworks is at its limit. Try again in a moment.");
  if (status >= 500) return new AnswerError("no-answer", "Fireworks isn't answering right now.");
  return new AnswerError("failed", `Fireworks answered ${status}.`);
}

interface Pending {
  id: string;
  name: string;
  args: string;
}

/** The stream's tool calls, put together by their index as their pieces come. */
function addCalls(pending: Pending[], deltas: unknown): void {
  for (const delta of Array.isArray(deltas) ? deltas : []) {
    if (!isRecord(delta)) continue;
    const index = typeof delta.index === "number" ? delta.index : pending.length;
    const fn = isRecord(delta.function) ? delta.function : {};
    const call = pending[index] ?? { id: "", name: "", args: "" };
    if (typeof delta.id === "string" && delta.id) call.id = delta.id;
    if (typeof fn.name === "string") call.name += fn.name;
    if (typeof fn.arguments === "string") call.args += fn.arguments;
    pending[index] = call;
  }
}

/** A result as the model reads it: its words; a picture is named, since this model is told only text. */
const resultText = (result: CallResult): string => {
  const words = result.text || (result.error ? "It failed." : "Done.");
  const pictures = result.images.length;
  return pictures === 0 ? words : `${words}\n(${pictures === 1 ? "A picture was" : `${pictures} pictures were`} taken; you can't see pictures.)`;
};

async function request(options: FireworksOptions, body: Record<string, unknown>, signal: AbortSignal): Promise<Response> {
  const read = await options.key();
  if ("refused" in read) throw new AnswerError("no-key", REFUSED_WORDS[read.refused]);
  try {
    return await send(options.fetch)(CHAT_URL, {
      method: "POST",
      headers: { authorization: `Bearer ${read.key}`, "content-type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)]),
    });
  } catch (error) {
    if (signal.aborted) throw error;
    throw new AnswerError("no-answer", "Fireworks isn't answering right now.");
  }
}

export function fireworksModel(options: FireworksOptions): ChatModel {
  let serial = 0;
  return {
    user: (text) => ({ role: "user", content: text }),
    said: (text) => ({ role: "assistant", content: text }),
    results: (results) => results.map((result) => ({ role: "tool", tool_call_id: result.call.id, content: resultText(result) })),
    async turn({ system, messages, tools, signal, onText }) {
      const response = await request(
        options,
        {
          model: options.model ?? FIREWORKS_MODEL,
          messages: [{ role: "system", content: system }, ...messages],
          stream: true,
          reasoning_effort: "none",
          max_tokens: MAX_TOKENS,
          tools: tools.map((tool) => ({ type: "function", function: { name: tool.name, description: tool.description, parameters: tool.schema } })),
        },
        signal,
      );
      if (!response.ok) throw fireworksFailure(response.status);
      let text = "";
      const pending: Pending[] = [];
      for await (const line of linesOf(response)) {
        const data = line.startsWith("data:") ? line.slice(5).trim() : "";
        if (data === "" || data === "[DONE]") continue;
        const event = parsed(data);
        if (isRecord(event?.error)) throw new AnswerError("failed", "Fireworks stopped before it answered.");
        const choice = Array.isArray(event?.choices) ? event.choices[0] : null;
        const delta = isRecord(choice) && isRecord(choice.delta) ? choice.delta : null;
        if (!delta) continue;
        if (typeof delta.content === "string" && delta.content !== "") {
          text += delta.content;
          onText(delta.content);
        }
        addCalls(pending, delta.tool_calls);
      }
      const turn = ++serial;
      const made = pending.filter((call) => call.name !== "").map((call, at) => ({ ...call, id: call.id || `fireworks-${turn}-${at}` }));
      const calls: WantedCall[] = made.map((call) => ({ id: call.id, name: call.name, input: parsed(call.args) ?? {} }));
      const echo = {
        role: "assistant",
        content: text,
        ...(made.length > 0
          ? { tool_calls: made.map((call) => ({ id: call.id, type: "function", function: { name: call.name, arguments: call.args || "{}" } })) }
          : {}),
      };
      return { text: text.trim(), calls, echo };
    },
  };
}
