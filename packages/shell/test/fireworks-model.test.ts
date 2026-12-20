/** Fireworks for Dashi's own loop on a TV (D1764): the request, the stream put together, the key file, and the words. */

import { afterAll, expect, test } from "bun:test";
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readKeyFile } from "../src/agents/ask/key-file.ts";
import { wayOf } from "../src/agents/assistant/index.ts";
import { FIREWORKS_MODEL, fireworksModel } from "../src/agents/assistant/lib/fireworks-model.ts";
import { answererRows } from "../src/agents/index.ts";
import { tvAnswerer } from "../src/television/lib/agent/start.ts";

const KEY = "fw_test_key_0123456789";
const dir = mkdtempSync(join(tmpdir(), "fireworks-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const sse = (...events: unknown[]): Response =>
  new Response(`${events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join("")}data: [DONE]\n\n`, { status: 200 });
const delta = (value: Record<string, unknown>) => ({ choices: [{ index: 0, delta: value }] });

function model(reply: Response | (() => never), key: () => Promise<{ key: string } | { refused: "missing" | "open" | "bad" }> = async () => ({ key: KEY })) {
  const sent: Array<{ url: string; init: RequestInit }> = [];
  const made = fireworksModel({
    key,
    fetch: async (url, init) => {
      sent.push({ url: String(url), init: init ?? {} });
      return typeof reply === "function" ? reply() : reply;
    },
  });
  return { made, sent };
}

const turn = (made: ReturnType<typeof fireworksModel>, said: string[] = []) =>
  made.turn({
    system: "You are Dashi.",
    messages: [made.user("Open Calendar.")],
    tools: [{ name: "launch_app", description: "Open an app", schema: { type: "object", properties: { name: { type: "string" } } } }],
    words: "Open Calendar.",
    signal: new AbortController().signal,
    onText: (text) => said.push(text),
  });

test("one streamed request to Fireworks' fixed address, the key in its header only, every tool offered", async () => {
  const { made, sent } = model(sse(delta({ content: "Opening" }), delta({ content: " it." })));
  const said: string[] = [];
  const end = await turn(made, said);
  expect(sent[0]?.url).toBe("https://api.fireworks.ai/inference/v1/chat/completions");
  const headers = new Headers(sent[0]?.init.headers);
  expect(headers.get("authorization")).toBe(`Bearer ${KEY}`);
  const body = JSON.parse(String(sent[0]?.init.body));
  expect([body.model, body.stream, body.reasoning_effort, body.tools.length, body.messages[0]]).toEqual([
    FIREWORKS_MODEL,
    true,
    "none",
    1,
    { role: "system", content: "You are Dashi." },
  ]);
  expect(String(sent[0]?.init.body)).not.toContain(KEY);
  expect([end.text, said]).toEqual(["Opening it.", ["Opening", " it."]]);
});

test("a tool call that comes in pieces is put together, and goes back with its answer", async () => {
  const { made } = model(
    sse(
      delta({ tool_calls: [{ index: 0, id: "call_1", type: "function", function: { name: "launch_app", arguments: "" } }] }),
      delta({ tool_calls: [{ index: 0, function: { arguments: '{"name":' } }] }),
      delta({ tool_calls: [{ index: 0, function: { arguments: '"Calendar"}' } }] }),
    ),
  );
  const end = await turn(made);
  expect(end.calls).toEqual([{ id: "call_1", name: "launch_app", input: { name: "Calendar" } }]);
  expect(end.echo).toEqual({
    role: "assistant",
    content: "",
    tool_calls: [{ id: "call_1", type: "function", function: { name: "launch_app", arguments: '{"name":"Calendar"}' } }],
  });
  const call = end.calls[0];
  if (!call) throw new Error("no call");
  expect(made.results([{ call, text: "", error: false, images: [{ data: "", mimeType: "image/png" }] }])).toEqual([
    { role: "tool", tool_call_id: "call_1", content: "Done.\n(A picture was taken; you can't see pictures.)" },
  ]);
});

test("what went wrong is said in words, and never with the key", async () => {
  const words = async (reply: Response | (() => never), key?: () => Promise<{ refused: "missing" | "open" | "bad" }>) => {
    try {
      await turn(model(reply, key).made);
      return "answered";
    } catch (error) {
      return error instanceof Error ? error.message : String(error);
    }
  };
  expect(await words(new Response(`{"error":"bad key ${KEY}"}`, { status: 401 }))).toBe("Fireworks refused the key on this TV.");
  expect(await words(new Response("", { status: 503 }))).toBe("Fireworks isn't answering right now.");
  expect(await words(new Response("", { status: 429 }))).toBe("Fireworks is at its limit. Try again in a moment.");
  expect(
    await words(() => {
      throw new TypeError(`fetch failed for ${KEY}`);
    }),
  ).toBe("Fireworks isn't answering right now.");
  expect(await words(sse(), async () => ({ refused: "missing" }))).toBe("There's no Fireworks key on this TV. It goes in ~/.config/dashi/keys/fireworks.");
  expect(await words(sse({ error: { message: `no ${KEY}` } }))).toBe("Fireworks stopped before it answered.");
});

test("the key file is the person's alone, or it isn't used", async () => {
  const path = join(dir, "fireworks");
  expect(await readKeyFile(path)).toEqual({ refused: "missing" });
  writeFileSync(path, `${KEY}\n`);
  chmodSync(path, 0o644);
  expect(await readKeyFile(path)).toEqual({ refused: "open" });
  chmodSync(path, 0o600);
  expect(await readKeyFile(path)).toEqual({ key: KEY });
  writeFileSync(path, "two words");
  expect(await readKeyFile(path)).toEqual({ refused: "bad" });
});

test("a TV runs Fireworks when chosen, or when nothing is chosen and its key is there; the desktop doesn't offer it", () => {
  expect(tvAnswerer({}, () => true)).toBe("fireworks");
  expect(tvAnswerer({}, () => false)).toBe("claude-code");
  expect(tvAnswerer({ tvAgent: "claude-code" }, () => true)).toBe("claude-code");
  expect(tvAnswerer({ tvAgent: "fireworks", answerer: "codex" }, () => false)).toBe("fireworks");
  expect(tvAnswerer({ tvAgent: "claude-code", answerer: "codex" }, () => true)).toBe("codex");
  expect(wayOf("fireworks")).toBe("model");
  expect(answererRows(null).map((row) => row.value)).not.toContain("fireworks");
  expect(answererRows(null, "fireworks").map((row) => row.value)).toContain("fireworks");
});
