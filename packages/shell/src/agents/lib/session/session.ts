/**
 * One agent's connection: MCP requests and replies, and the consent each
 * tool call waits on. A call needing a scope the person hasn't decided on
 * waits while the sheet asks; "Don't Allow", or no answer in two minutes,
 * refuses it, and the agent is told so it can adapt. A tool that can lose
 * the person's work asks again on every call (`confirm`), however the scope
 * was answered.
 */

import { isRecord } from "@dashi/shape";
import type { Actor } from "../../../acting.ts";
import { logActivity, type Scope } from "../../consent.ts";
import { type ToolResult, toolError } from "../../context.ts";
import { Elsewhere } from "../../desktop/index.ts";
import { connectionHarness } from "../../mark.ts";
import { initializeResult } from "../../mcp-local.ts";
import { grantKey, type Peer } from "../../peer.ts";
import type { AgentInfo, Who } from "../../presence.ts";
import { SessionSecrets } from "../../secrets/index.ts";
import { SiteConsent } from "../../sites.ts";
import { catalog, parseCall } from "../../tools/index.ts";
import { TreeNumbers } from "../../window-tree/index.ts";
import * as mcp from "../mcp.ts";
import { SessionBrowser } from "./session-browser.ts";
import { type CallHost, SessionCalls } from "./session-calls.ts";
import { type QuietClock, SessionQuiet } from "./session-quiet.ts";
import { type ScopeHost, Scopes } from "./session-scopes.ts";
import { SessionSign, signOf } from "./session-sign.ts";
import { SessionStatus } from "./session-status.ts";
import type { Connection, SessionContext, SessionTask } from "./session-types.ts";
import { SessionWatch } from "./session-watch.ts";
import { Wire } from "./session-wire.ts";

export class Session {
  private claims: string | null = null;
  /** What this connection may do, and the calls waiting on the person's answer. */
  private readonly scopes: Scopes;
  private readonly state: SessionStatus;
  private readonly wire: Wire;
  private closed = false;
  private readonly secrets: SessionSecrets;
  /** The calls running now (session-calls.ts). */
  private readonly calls: SessionCalls;
  /** The websites this connection may use, asked one by one (sites.ts). */
  private readonly sites: SiteConsent;
  private readonly browser: SessionBrowser;
  /** When it connected. */
  private readonly since = Date.now();
  private readonly watch: SessionWatch;
  /** The Space it works in, when the person asked it to work on another Desktop. */
  private readonly elsewhere: Elsewhere;
  /** This connection's element numbers in native windows. */
  private readonly trees = new TreeNumbers();
  /** Whether it is in sight: it called a tool a while ago at most, or holds something (session-quiet.ts). */
  private readonly quiet: SessionQuiet;
  /** It called a tool at least once: only then is it in the activity log. */
  private called = false;
  /** When its sign on screen last changed: a picture of the screen waits for it to settle (session-sign.ts). */
  private readonly sign: SessionSign;

  constructor(
    readonly id: number,
    readonly peer: Peer,
    private readonly connection: Connection,
    private readonly ctx: SessionContext,
    private readonly onGone: (session: Session) => void,
    /** In Dashi's agent sandbox, or on another machine (sandbox.ts): only then may it sign in. */
    confined = false,
    /** A run started from the launcher: its card's grants, for this connection only, and nothing kept. */
    private readonly task: SessionTask | null = null,
    clock: QuietClock = {},
  ) {
    this.sign = new SessionSign(clock);
    this.quiet = new SessionQuiet(() => !this.closed && this.published(), clock);
    this.state = new SessionStatus(
      () => this.published(),
      () => this.closed || this.scopes.asking,
    );
    const granted: Set<Scope> = peer.remote ? new Set() : task ? new Set(task.policy.granted) : ctx.grants.get(peer.key);
    this.wire = new Wire(
      connection,
      () => this.closed,
      (line) => this.handle(line),
      () => this.stop("disconnected"),
    );
    this.scopes = new Scopes(granted, ctx, this.scopeHost(), task);
    this.secrets = new SessionSecrets(ctx.secrets, ctx.ui, confined);
    this.sites = new SiteConsent(
      ctx.sites,
      () => grantKey(this.peer, this.claims),
      (site) => this.scopes.askSite(site),
      // A launcher run's sites hold for the whole task, through its follow-ups' connections.
      task?.policy.sites,
      // The sites the person picked for Work alone, while it runs.
      (site) => ctx.alone?.site(site) === true,
    );
    this.browser = new SessionBrowser(ctx.browser, this.sites, ctx.toasti && { place: ctx.toasti, agent: () => this.peer.name });
    this.watch = new SessionWatch(
      () => this.published(),
      () => this.closed,
    );
    this.elsewhere = new Elsewhere(ctx.places);
    this.calls = new SessionCalls(this.callHost());
  }

  info(): AgentInfo {
    const watching = this.watch.now();
    return {
      id: this.id,
      name: this.peer.name,
      key: grantKey(this.peer, this.claims),
      status: this.state.shown(this.elsewhere.label),
      ...(this.elsewhere.away === null ? {} : { space: this.elsewhere.away }),
      scopes: [...this.scopes.granted],
      ...(this.task ? { task: this.task.id } : {}),
      detail: this.peer.detail,
      claims: this.claims,
      remote: this.peer.remote,
      harness: connectionHarness(this.peer.name, this.claims),
      since: this.since,
      waiting: this.scopes.busy,
      ...watching,
      quiet: this.quiet.quiet(this.holds(watching.watching ?? null)),
      ...(this.quiet.acted === null ? {} : { acted: this.quiet.acted }),
    };
  }

  /** What keeps it in sight however long ago it called: a sheet up, a call running, the screen seen or recorded, a Desktop of its own, Work alone. */
  /** What it shows changed: its sign is noted (a picture of the screen waits for it to settle), then the lists are made again. */
  private published(): void {
    this.sign.saw(signOf(this.info()));
    this.ctx.publish();
  }

  private holds(watching: AgentInfo["watching"]): boolean {
    if (this.scopes.busy || this.calls.running || watching !== null || this.elsewhere.space !== null) return true;
    // Work alone: an agent that has called is acting without asking for as long as it lasts.
    return this.quiet.acted !== null && this.ctx.alone?.status().on === true;
  }

  /** Who this agent is in what it changes: the name it shows with (a remote one's claimed name), and its grants' key. */
  private actor(): Actor {
    const name = this.peer.remote ? (this.claims ?? "") : this.peer.name;
    return { agent: name.replace(/\p{Cc}/gu, "").slice(0, 32) || "Agent", key: grantKey(this.peer, this.claims) };
  }

  /** Settings revoked what this agent was allowed for good (with `scopes`, only those): it is asked again. */
  revoke(key: string, scopes?: readonly Scope[]): void {
    if (grantKey(this.peer, this.claims) === key) this.scopes.revoke(scopes);
  }

  receive(chunk: Uint8Array): void {
    this.wire.receive(chunk);
  }

  /** The socket can take more: flush what waited. */
  drain(): void {
    this.wire.drain();
  }

  private send(message: unknown): void {
    this.wire.send(message);
  }

  private handle(line: string): void {
    if (this.closed) return;
    const incoming = mcp.parse(line);
    if (incoming.kind === "invalid") this.send(mcp.error(incoming.id, incoming.code, incoming.message));
    const cancelled = mcp.cancelledRequest(incoming);
    if (cancelled !== null) return this.cancel(cancelled);
    if (incoming.kind !== "request") return;
    const { id, method, params } = incoming;
    switch (method) {
      case "initialize": {
        const info = params.clientInfo;
        const name = isRecord(info) && typeof info.name === "string" ? info.name : null;
        // Control characters out, and short: it is shown on the sheet.
        this.claims = name ? name.replace(/\p{Cc}/gu, "").slice(0, 64) : null;
        // An agent over SSH is known by its name; its stored grants show up now. A launcher run has its card's only.
        if (!this.task) this.scopes.loadKept();
        this.send(mcp.result(id, initializeResult(params)));
        this.ctx.publish();
        return;
      }
      case "ping":
        return this.send(mcp.result(id, {}));
      case "tools/list":
        return this.send(mcp.result(id, { tools: catalog() }));
      case "tools/call": {
        // Any call counts as doing something, a read too: it looks at the person's computer (D136).
        this.called = true;
        this.quiet.act();
        this.published();
        const call = parseCall(params);
        if ("unknown" in call) return this.send(mcp.error(id, mcp.INVALID_PARAMS, `Unknown tool: ${call.unknown}`));
        if ("arguments" in call) return this.reply(id, String(params.name), toolError(call.arguments));
        return this.scopes.call(id, call);
      }
      default:
        this.send(mcp.error(id, mcp.METHOD_NOT_FOUND, "Method not found"));
    }
  }

  /** The screen locked: a sheet nobody can reach comes down. */
  screenLocked(): void {
    // Its answer is "Don't Allow", but ask() sees the lock and fails the
    // waiting calls without remembering a refusal.
    if (!this.closed && this.scopes.busy) this.ctx.ui.dismiss(this.id);
  }

  private get who(): Who {
    return { name: this.peer.name, detail: this.peer.detail, claims: this.claims, remote: this.peer.remote };
  }

  /**
   * The agent gave up on request `id` (its client timed out): a call still
   * waiting for its scope is dropped, one running is aborted, so its sheet
   * comes down and nothing it would still have typed is typed. No reply is sent.
   */
  private cancel(id: mcp.Id): void {
    if (this.calls.cancel(id)) return;
    if (this.scopes.drop(id)) this.log(null, "cancelled");
  }

  /** What a running call uses of this connection. */
  private callHost(): CallHost {
    return {
      id: this.id,
      agent: this.peer.name.replace(/\p{Cc}/gu, "").slice(0, 32) || "Agent",
      ctx: this.ctx,
      task: this.task,
      actor: () => this.actor(),
      who: () => this.who,
      secrets: this.secrets,
      scopes: this.scopes,
      browser: this.browser,
      elsewhere: this.elsewhere,
      trees: this.trees,
      watch: this.watch,
      setStatus: (text) => this.state.set(text),
      signDrawn: () => this.sign.drawn(signOf(this.info())),
      ended: (tool, outcome) => {
        this.log(tool, outcome);
        this.state.settle();
      },
      reply: (id, tool, result) => this.reply(id, tool, result),
    };
  }

  /** What the scopes call on this connection. */
  private scopeHost(): ScopeHost {
    return {
      id: this.id,
      who: () => this.who,
      grantKey: () => grantKey(this.peer, this.claims),
      closed: () => this.closed,
      setStatus: (text) => this.state.set(text),
      resetStatus: () => this.state.reset(),
      run: (id, call, free) => void this.calls.run(id, call, free),
      reply: (id, tool, result) => this.reply(id, tool, result),
    };
  }

  private reply(id: mcp.Id, tool: string, result: ToolResult): void {
    if (this.closed) return;
    this.log(tool, result.isError ? "error" : "ok");
    this.send(mcp.result(id, result));
    // The wait runs from the end of its last call, however long that one took.
    this.quiet.act();
    this.state.settle();
  }

  private log(tool: string | null, outcome: string): void {
    logActivity({ agent: this.peer.name, claims: this.claims, tool, outcome });
  }

  /** Cut the agent off (Stop), or note that it left. */
  stop(why: "stopped" | "disconnected"): void {
    if (this.closed) return;
    this.closed = true;
    this.quiet.close();
    // A connection that came and went without one call is not written down: it did nothing (D139).
    if (this.called) this.log(null, why);
    // What it was doing stops (nothing more is typed), and its sheets, and a "Your turn" it left up, come down.
    this.calls.stop();
    this.browser.close();
    // A Space it added for itself goes with it, once nothing is left there.
    void this.elsewhere.leave();
    this.ctx.ui.dismiss(this.id);
    this.connection.terminate();
    this.onGone(this);
  }
}
