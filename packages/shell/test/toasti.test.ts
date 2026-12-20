import { afterEach, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { isRecord } from "@dashi/shape";
import type { RunContext } from "../src/agents/context.ts";
import { toastiCall } from "../src/agents/desktop/toasti.ts";
import { parseCall } from "../src/agents/index.ts";
import { toastiName } from "../src/agents/lib/session/session-browser.ts";
import { connectToasti, parseToastiReply, TOASTI_CLOSED, type ToastiLink, toastiPlace } from "../src/browser/index.ts";

/** A fake Toasti's agents socket: it answers initialize and the tools a test gives it, and keeps what it was asked. */
function fakeToasti(tools: Record<string, (args: Record<string, unknown>) => Record<string, unknown>>) {
  const dir = mkdtempSync(join(tmpdir(), "toasti-test-"));
  const path = join(dir, "agents.sock");
  const calls: Array<[string, Record<string, unknown>]> = [];
  const hellos: unknown[] = [];
  let buffered = "";
  const server = Bun.listen({
    unix: path,
    socket: {
      data(socket, bytes) {
        buffered += bytes.toString();
        const lines = buffered.split("\n");
        buffered = lines.pop() ?? "";
        for (const line of lines) {
          const message: unknown = JSON.parse(line);
          if (!isRecord(message) || message.id === undefined) continue;
          const params = isRecord(message.params) ? message.params : {};
          let result: unknown;
          if (message.method === "initialize") {
            hellos.push(params.clientInfo);
            result = { protocolVersion: "2025-06-18", serverInfo: { name: "toasti" }, capabilities: { tools: {} } };
          } else {
            const name = String(params.name);
            const args = isRecord(params.arguments) ? params.arguments : {};
            calls.push([name, args]);
            const data = tools[name]?.(args) ?? {};
            result = { content: [{ type: "text", text: `${name} done` }], structuredContent: data };
          }
          socket.write(`${JSON.stringify({ jsonrpc: "2.0", id: message.id, result })}\n`);
        }
      },
    },
  });
  return {
    path,
    calls,
    hellos,
    close() {
      server.stop(true);
      rmSync(dir, { recursive: true, force: true });
    },
  };
}

const TABS = {
  tabs: [
    { id: "t1", title: "Inbox", url: "https://mail.example/inbox", yours: false, front: true },
    { id: "t4", title: "Lichess", url: "https://lichess.org/", yours: true, front: false },
  ],
};

function harness(link: ToastiLink | string, allowed: string[] = ["lichess.org"]) {
  const asked: string[] = [];
  const statuses: string[] = [];
  const browser = {
    link: () => null,
    whenConnected: async () => null,
    allowSite: async (site: string) => {
      asked.push(site);
      return allowed.includes(site);
    },
    mayUse: (site: string) => allowed.includes(site),
    tab: null as number | null,
    opened: new Set<number>(),
    toasti: async () => link,
  };
  const ctx = { browser, status: (words: string) => statuses.push(words), mayName: () => false } as unknown as RunContext;
  return { ctx, browser, asked, statuses };
}

const call = (name: string, args: Record<string, unknown> = {}) => {
  const parsed = parseCall({ name, arguments: args });
  if ("arguments" in parsed || "unknown" in parsed) throw new Error(JSON.stringify(parsed));
  return parsed as Parameters<typeof toastiCall>[0];
};

let fake: ReturnType<typeof fakeToasti> | null = null;
let link: ToastiLink | null = null;
afterEach(() => {
  link?.close();
  fake?.close();
  link = null;
  fake = null;
});

async function joined(tools: Parameters<typeof fakeToasti>[0]) {
  fake = fakeToasti({ list_tabs: () => TABS, ...tools });
  link = await connectToasti(fake.path, { name: "claude-code", title: "Claude Code" });
  if (!link) throw new Error("didn't join");
  return { fake, link };
}

describe("Dashi's agents in Toasti", () => {
  test("an agent joins under its own name, and its call comes back as Toasti said it", async () => {
    const { fake, link } = await joined({ read_page: () => ({ tab: "t4" }) });
    expect(fake.hellos).toEqual([{ name: "claude-code", title: "Claude Code" }]);
    const result = await link.call("read_page", { tab: "t4" });
    expect(result).toEqual({ content: [{ type: "text", text: "read_page done" }], data: { tab: "t4" }, isError: false });
  });

  test("Toasti not there: no link", async () => {
    expect(await connectToasti("/nonexistent/toasti.sock", { name: "a", title: "A" })).toBeNull();
    const place = toastiPlace(null, () => true);
    expect(await place.join({ name: "a", title: "A" }, false)).toContain("XDG_RUNTIME_DIR");
    const closed = toastiPlace(
      "/nonexistent/toasti.sock",
      () => false,
      async () => null,
    );
    expect(await closed.join({ name: "a", title: "A" }, false)).toBe(TOASTI_CLOSED);
    expect(await closed.join({ name: "a", title: "A" }, true)).toContain("couldn't start");
  });

  test("read_page reads the agent's own tab, once its site is allowed, with Toasti's argument names", async () => {
    const { fake, link } = await joined({ read_page: () => ({ tab: "t4" }) });
    const h = harness(link);
    const result = await toastiCall(call("read_page", { max_chars: 4000 }), h.ctx);
    expect(result.isError).toBeUndefined();
    expect(h.asked).toEqual(["lichess.org"]);
    expect(h.statuses).toEqual(["Reading lichess.org"]);
    expect(fake.calls.at(-1)).toEqual(["read_page", { mode: "all", cursor: 0, max_chars: 4000, tab: "t4" }]);
    expect(h.browser.tab).toBe(4);
  });

  test("a site the person didn't allow: nothing goes to Toasti", async () => {
    const { fake, link } = await joined({});
    const h = harness(link);
    const result = await toastiCall(call("click_element", { ref: 3, tab: "t1" }), h.ctx);
    expect(result.isError).toBe(true);
    expect(h.asked).toEqual(["mail.example"]);
    expect(fake.calls.map(([name]) => name)).toEqual(["list_tabs"]);
  });

  test("open_url opens a new tab, which becomes the agent's; a redirect to another site asks for that one", async () => {
    const { fake, link } = await joined({ new_tab: () => ({ tab: "t7", url: "https://accounts.example/login" }) });
    const h = harness(link);
    const result = await toastiCall(call("open_url", { url: "https://lichess.org/" }), h.ctx);
    expect(fake.calls.at(-1)).toEqual(["new_tab", { url: "https://lichess.org/" }]);
    expect(h.asked).toEqual(["lichess.org", "accounts.example"]);
    expect(result.isError).toBe(true);
    expect(h.browser.tab).toBe(7);
    expect([...h.browser.opened]).toEqual([7]);
  });

  test("list_tabs names a site not allowed, and nothing more", async () => {
    const { link } = await joined({});
    const h = harness(link);
    const result = await toastiCall(call("list_tabs"), h.ctx);
    expect(result.structuredContent?.tabs).toEqual([
      { tab: "t1", site: "mail.example", yours: false, front: true },
      { tab: "t4", url: "https://lichess.org/", title: "Lichess", yours: true, front: false },
    ]);
  });

  test("wait_for's seconds are Toasti's timeout; what Toasti can't wait for yet is said", async () => {
    const { fake, link } = await joined({ wait_for: () => ({ tab: "t4", met: true }) });
    const h = harness(link);
    await toastiCall(call("wait_for", { text_gone: "Loading", timeout: 5, tab: "t4" }), h.ctx);
    expect(fake.calls.at(-1)).toEqual(["wait_for", { text_gone: "Loading", timeout: 5, tab: "t4" }]);
    const unsupported = await toastiCall(call("list_downloads"), h.ctx);
    expect(unsupported.isError).toBe(true);
  });

  test("a click that lands on a site not allowed only names it", async () => {
    const { link } = await joined({ click_element: () => ({ tab: "t4", url: "https://ads.example/x", title: "Secret" }) });
    const h = harness(link);
    const result = await toastiCall(call("click_element", { ref: 2 }), h.ctx);
    expect(JSON.stringify(result)).not.toContain("Secret");
    expect(result.structuredContent).toEqual({ tab: "t4", site: "ads.example" });
  });

  test("Toasti closed: the tool says so, and open_url is what starts it", async () => {
    const h = harness(TOASTI_CLOSED);
    const result = await toastiCall(call("read_page"), h.ctx);
    expect(result.content[0]).toEqual({ type: "text", text: TOASTI_CLOSED });
  });
});

describe("Toasti's words", () => {
  test("a reply's error and odd parts", () => {
    expect(parseToastiReply({ error: { message: "nope" } })).toEqual({ content: [{ type: "text", text: "nope" }], data: null, isError: true });
    expect(parseToastiReply({ result: { content: [{ type: "video" }], isError: true } })).toEqual({
      content: [{ type: "text", text: "" }],
      data: null,
      isError: true,
    });
  });

  test("an agent's name for Toasti", () => {
    expect(toastiName("Claude Code")).toEqual({ name: "claude-code", title: "Claude Code" });
    expect(toastiName("Dashi’s assistant").name).toBe("dashi-s-assistant");
    expect(toastiName("\u0007")).toEqual({ name: "agent", title: "Agent" });
  });
});

describe("one connection an agent", () => {
  test("joined once, closed when the agent leaves", async () => {
    let joins = 0;
    let closes = 0;
    const one: ToastiLink = { call: async () => ({ content: [], data: null, isError: false }), close: () => closes++, closed: false };
    const place = {
      join: async () => {
        joins++;
        return one;
      },
    };
    const { SessionBrowser } = await import("../src/agents/lib/session/session-browser.ts");
    const bridge = { current: () => null, whenConnected: async () => null, onExtension: () => () => {}, close() {} };
    const sites = { allow: async () => true, has: () => true } as unknown as ConstructorParameters<typeof SessionBrowser>[1];
    const session = new SessionBrowser(bridge, sites, { place, agent: () => "Claude Code" });
    const run = session.run();
    expect(await run.toasti?.(false)).toBe(one);
    expect(await run.toasti?.(true)).toBe(one);
    expect(joins).toBe(1);
    session.close();
    expect(closes).toBe(1);
    expect(await run.toasti?.(true)).toBe("This agent has stopped.");
    expect(new SessionBrowser(bridge, sites).run().toasti).toBeUndefined();
  });
});
