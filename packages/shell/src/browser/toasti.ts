/**
 * Toasti, the browser on a TV (Netko-Labs/toasti-tv, its docs/agents.md "On
 * Dashi"; decisions.md D1765): its agents socket,
 * `$XDG_RUNTIME_DIR/toasti/agents.sock`, which speaks MCP (newline-delimited
 * JSON-RPC). The shell is a client of it, one connection per agent of its
 * own, named after the agent; Toasti knows the shell by the kernel's word
 * and doesn't ask the person again (Dashi has: the agent's grant, the site,
 * the TV's "Use the web"). Agents in Dashi's sandbox never see this socket.
 *
 * Toasti's tools have Dashi's names and contracts (open_url, read_page,
 * click_element…), so what the shell carries is the call, and Toasti's
 * answer comes back as it is. Replies are parsed: a page's words are the
 * web's.
 */

import { join } from "node:path";
import { isRecord } from "@dashi/shape";
import { LineBuffer } from "../shared/io/index.ts";

/** The socket, under $XDG_RUNTIME_DIR. */
export const TOASTI_SOCKET = join("toasti", "agents.sock");
/** A call's longest wait: a load is 30 s of Toasti's, `wait_for` 60 s at most. */
const CALL_MS = 90_000;
/** How long joining waits for Toasti to say hello back. */
const JOIN_MS = 5_000;
const MAX_LINE = 64 * 1024 * 1024;
const PROTOCOL = "2025-06-18";

export type ToastiContent = { type: "text"; text: string } | { type: "image"; data: string; mimeType: string };

/** One tool's answer: what the agent reads, Toasti's data beside it (the tab, the tabs), and whether it failed. */
export interface ToastiResult {
  content: ToastiContent[];
  data: Record<string, unknown> | null;
  isError: boolean;
}

/** One agent's connection to Toasti. */
export interface ToastiLink {
  call(tool: string, args: Record<string, unknown>): Promise<ToastiResult>;
  close(): void;
  readonly closed: boolean;
}

export function toastiSocket(runtime: string | undefined = process.env.XDG_RUNTIME_DIR): string | null {
  return runtime ? join(runtime, TOASTI_SOCKET) : null;
}

const failure = (text: string): ToastiResult => ({ content: [{ type: "text", text }], data: null, isError: true });

function contentOf(value: unknown): ToastiContent | null {
  if (!isRecord(value)) return null;
  if (value.type === "text" && typeof value.text === "string") return { type: "text", text: value.text };
  if (value.type === "image" && typeof value.data === "string" && typeof value.mimeType === "string")
    return { type: "image", data: value.data, mimeType: value.mimeType };
  return null;
}

/** A `tools/call` reply's result, or its error, as the agent should read it. */
export function parseToastiReply(reply: unknown): ToastiResult {
  if (!isRecord(reply)) return failure("Toasti answered nothing a tool says.");
  if (isRecord(reply.error)) return failure(typeof reply.error.message === "string" ? reply.error.message.slice(0, 2000) : "Toasti failed.");
  const result = reply.result;
  if (!isRecord(result)) return failure("Toasti answered nothing a tool says.");
  const content = (Array.isArray(result.content) ? result.content : []).map(contentOf).filter((part): part is ToastiContent => part !== null);
  return {
    content: content.length > 0 ? content : [{ type: "text", text: "" }],
    data: isRecord(result.structuredContent) ? result.structuredContent : null,
    isError: result.isError === true,
  };
}

/** Joins Toasti as one agent (`name`, its client name; `title`, the person's name for it); null when Toasti isn't there. */
export async function connectToasti(path: string, agent: { name: string; title: string }): Promise<ToastiLink | null> {
  const waiting = new Map<number, { resolve(reply: unknown): void; timer: Timer }>();
  const lines = new LineBuffer();
  let closed = false;
  const end = () => {
    closed = true;
    for (const [id, wait] of waiting) {
      clearTimeout(wait.timer);
      wait.resolve({ id, error: { message: "Toasti closed." } });
    }
    waiting.clear();
  };
  const socket = await Bun.connect({
    unix: path,
    socket: {
      data(s, bytes) {
        for (const line of lines.push(bytes)) receive(line);
        if (lines.pending > MAX_LINE) s.terminate();
      },
      close: end,
      error: end,
    },
  }).catch(() => null);
  if (!socket) return null;
  function receive(line: string): void {
    let reply: unknown;
    try {
      reply = JSON.parse(line);
    } catch {
      return;
    }
    if (!isRecord(reply) || typeof reply.id !== "number") return;
    const wait = waiting.get(reply.id);
    if (!wait) return;
    waiting.delete(reply.id);
    clearTimeout(wait.timer);
    wait.resolve(reply);
  }
  let lastId = 0;
  const ask = (method: string, params: Record<string, unknown>, ms: number): Promise<unknown> => {
    if (closed) return Promise.resolve({ error: { message: "Toasti closed." } });
    const id = ++lastId;
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        waiting.delete(id);
        resolve({ id, error: { message: "Toasti didn't answer in time." } });
      }, ms);
      waiting.set(id, { resolve, timer });
      socket.write(`${JSON.stringify({ jsonrpc: "2.0", id, method, params })}\n`);
    });
  };
  const hello = await ask("initialize", { protocolVersion: PROTOCOL, capabilities: {}, clientInfo: { name: agent.name, title: agent.title } }, JOIN_MS);
  if (!isRecord(hello) || !isRecord(hello.result)) {
    socket.end();
    return null;
  }
  socket.write(`${JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" })}\n`);
  return {
    call: async (tool, args) => parseToastiReply(await ask("tools/call", { name: tool, arguments: args }, CALL_MS)),
    close() {
      if (closed) return;
      end();
      socket.end();
    },
    get closed() {
      return closed;
    },
  };
}

/** Where Toasti is: one agent joins it, starting Toasti first when asked to (open_url) and it isn't open. */
export interface ToastiPlace {
  join(agent: { name: string; title: string }, start: boolean): Promise<ToastiLink | string>;
}

/** How long a Toasti just started has to open its socket. */
const START_MS = 20_000;
const POLL_MS = 250;

export const TOASTI_CLOSED = "Toasti, the TV's browser, isn't open. open_url opens a page and starts it.";

/** `start` launches Toasti (false: it couldn't); `connect` is connectToasti, but for tests. */
export function toastiPlace(path: string | null, start: () => boolean, connect = connectToasti, waitMs = START_MS): ToastiPlace {
  return {
    async join(agent, starting) {
      if (!path) return "Toasti can't be reached: the session has no XDG_RUNTIME_DIR.";
      const now = await connect(path, agent);
      if (now) return now;
      if (!starting) return TOASTI_CLOSED;
      if (!start()) return "Toasti, the TV's browser, couldn't start.";
      const until = Date.now() + waitMs;
      while (Date.now() < until) {
        await Bun.sleep(POLL_MS);
        const link = await connect(path, agent);
        if (link) return link;
      }
      return "Toasti started, but it didn't answer Dashi in time. Try again in a moment.";
    },
  };
}
