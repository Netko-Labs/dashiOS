/**
 * The agents' MCP server, `$XDG_RUNTIME_DIR/dashi-mcp.sock`: one session per
 * connection (bin/dashi-mcp bridges an agent's stdio to it). ⌃❖Esc reaches
 * here as a compositor shortcut event; Stop in the menu bar calls `stop`.
 * The same server answers at `$XDG_RUNTIME_DIR/dashi-mcp.d/dashi-mcp.sock`,
 * in a folder a task's sandbox binds whole (sandbox.ts `TASK_SOCKET_DIR`):
 * a socket bound alone stays the old one when the shell restarts, a folder
 * shows the new one, so a run's bridge connects again (docs/actions.md,
 * "Agents from the launcher").
 */

import { join } from "node:path";
import { type BrowserBridge, startBrowserBridge } from "../browser/bridge.ts";
import { staleExtensionWatch } from "../browser/stale.ts";
import { type ToastiPlace, toastiPlace, toastiSocket } from "../browser/toasti.ts";
import type { Compositor, Placing } from "../compositor/index.ts";
import type { Arrange, Tile } from "../layout.ts";
import { SHELL_SENDER } from "../notifications/index.ts";
import { isTelevision } from "../shared/machine/television.ts";
import { type AloneGate, NOT_ALONE } from "./alone/index.ts";
import type { Question } from "./confirm.ts";
import { Grants } from "./consent.ts";
import type { ToolResult } from "./context.ts";
import { type Desktop, frontPage, Hands, startToasti, WorkPlaces } from "./desktop/index.ts";
import { type LocalLink, localSession } from "./lib/server-local.ts";
import { personRunner } from "./lib/server-person.ts";
import { sharedSecrets } from "./lib/server-shared.ts";
import { listenAgents } from "./lib/server-sockets.ts";
import { watchAgents } from "./lib/server-watch.ts";
import type { Session } from "./lib/session/session.ts";
import type { TaskHooks, TaskPolicy } from "./lib/session/session-types.ts";
import { LockWatch } from "./lock.ts";
import type { AgentStore, AgentUi } from "./presence.ts";
import { type LoginSource, Vault } from "./secrets/index.ts";
import { SiteGrants } from "./sites.ts";
import type { Call } from "./tools/index.ts";

export interface Agents {
  /** The kept answers; System Settings lists and revokes them through this one. */
  readonly grants: Grants;
  /** The sites agents may use without asking; Settings › Agents edits the person's list through this one. */
  readonly sites: SiteGrants;
  /** Cut one agent off (the pill's stop square). */
  stop(id: number): void;
  /** Cut every agent off (⌃❖Esc). */
  stopAll(): void;
  /** The stores and controllers tools reach (the action registry reads settings through them: actions/). */
  readonly desktop: Desktop;
  /** The Space a new window opens on when an agent at work on another Desktop is opening it; null for the one that shows (desktop/elsewhere.ts). */
  spaceFor(window: Placing): Promise<number | null>;
  /**
   * Carry out a tool's call for the person (the launcher, a key, a link:
   * actions/lib/run.ts): the same code an agent's call runs, named as "you",
   * seeing what the person sees. A tool that asks every time asks `confirm`,
   * the person's own sheet. Nothing runs while the screen is locked.
   */
  runAsPerson(call: Call, confirm: (question: Question) => Promise<boolean>): Promise<ToolResult>;
  /** The page in front in Helium, through Dashi's extension (the launcher's context chip); null without one. */
  frontPage(): Promise<{ url: string; title: string } | null>;
  /** Helium's download records, newest first, through Dashi's extension (Keep Awake's "Until the download finishes"); null without one. */
  downloads(): Promise<unknown>;
  /**
   * A session of the shell's own, for Dashi's assistant when the shell drives the model (agents/assistant/): the same
   * server, tools and consent as a connection on the socket, with `policy` as a launcher run has one.
   */
  connect(task: string, policy: TaskPolicy): LocalLink;
  /** Cut off every connection of a task (the assistant's Stop): what it was doing stops, and no key or button it held stays down. */
  stopTask(task: string): void;
  close(): void;
}

/** Every connection of `task` is cut off, and no key or button it held stays down. */
function stopTask(sessions: ReadonlyMap<number, Session>, hands: Hands, task: string): void {
  for (const session of [...sessions.values()]) if (session.info().task === task) session.stop("stopped");
  void hands.release();
}

/** How many of Helium's newest downloads Keep Awake looks at, and how long it waits for them. */
const DOWNLOADS_ASKED = 20;
const DOWNLOADS_WAIT_MS = 3000;

/** Helium's download records through Dashi's extension; null without it, or when it doesn't answer. */
async function heliumDownloads(browser: BrowserBridge): Promise<unknown> {
  const link = browser.current();
  if (!link) return null;
  const answer = await link.ask("downloads", { limit: DOWNLOADS_ASKED }, DOWNLOADS_WAIT_MS).catch(() => null);
  return answer?.downloads ?? null;
}

export function socketPath(): string | null {
  const dir = process.env.XDG_RUNTIME_DIR;
  return dir ? join(dir, "dashi-mcp.sock") : null;
}

export interface AgentsOptions {
  compositor: Compositor;
  ui: AgentUi;
  store: AgentStore;
  /** Tile, fill, center, or give a window its own frame back (arrange.ts). */
  tile(window: number, to: Arrange): Promise<void>;
  /** How the shell arranged a window, or null at its own frame (arrange.ts). */
  arrangement?(window: number): Tile | null;
  /** The stores and controllers tools reach besides windows (desktop/). */
  desktop: Desktop;
  /** The login sources sign-in uses (secrets/passwords.ts); none without. */
  sources?: () => readonly LoginSource[];
  /** Dashi's vault, for cards and payments. */
  vault?: Pick<Vault, "cards" | "pay">;
  /** Runs started from the launcher (agents/handoff/): a connection from one's sandbox gets its policy. */
  tasks?: TaskHooks & { policy(task: string): TaskPolicy | null };
  /** Work alone (alone/): what agents use without asking for a set time; it hears of the lock and of ⌃❖Esc. */
  alone?: AloneGate & { screenLocked(): void; stop(): unknown; subscribe?(listener: () => void): () => void };
}

/** On a TV the browser is Toasti: each agent joins it as Dashi's, through the shell (desktop/toasti.ts, decisions.md D1765). */
const onTelevision = (): { toasti?: ToastiPlace } => (isTelevision() ? { toasti: toastiPlace(toastiSocket(), startToasti) } : {});

export function startAgents({
  compositor,
  ui,
  store,
  tile,
  arrangement = () => null,
  desktop,
  sources = () => [],
  vault = new Vault(),
  tasks,
  alone,
}: AgentsOptions): Agents {
  const sessions = new Map<number, Session>();
  const publish = () => store.set([...sessions.values()].map((session) => session.info()));
  const lock = new LockWatch(compositor);
  const grants = new Grants();
  const hands = new Hands(compositor);
  const places = new WorkPlaces(compositor, () => desktop.spaces);
  const sites = new SiteGrants();
  // Dashi's browser extension joins here through its host (docs/actions.md, "Websites").
  const browser: BrowserBridge = startBrowserBridge();
  // An extension older than the package's is said once, with what to do (browser/stale.ts, decisions.md D117).
  browser.onExtension(staleExtensionWatch((notice) => desktop.notifications.notify(notice, 0, SHELL_SENDER)));
  const { secrets, mask, close: closeAtspi } = sharedSecrets(compositor, sources, vault);
  // What every tool reaches, an agent's or the person's own run.
  const shared = { compositor, ui, desktop, hands, places, mask, secrets, lock, browser, tile, arrangement };
  const context = { ...shared, grants, publish, sites, ...onTelevision(), ...(tasks ? { tasks } : {}), ...(alone ? { alone } : {}) };
  const runAsPerson = personRunner({ ...shared, alone: () => alone?.status() ?? NOT_ALONE });

  const stopSessions = (stopping: Session[]) => {
    const names = stopping.map((session) => session.peer.name);
    for (const session of stopping) session.stop("stopped");
    // Their cursor goes, and nothing they held stays down.
    void hands.release();
    if (names.length > 0) ui.stopped(names);
  };

  // ⌃❖Esc, a revoked answer and the lock reach every connection, and Work alone (lib/server-watch.ts).
  const unwatch = watchAgents({ compositor, grants, sites, lock, alone, sessions: () => [...sessions.values()], stopSessions, publish });

  // Work alone going on or off changes who is in sight (session-quiet.ts).
  const offAlone = alone?.subscribe?.(publish);

  let lastId = 0;
  const nextId = (): number => ++lastId;
  const path = socketPath();
  if (!path) console.error("dashi-shell: no XDG_RUNTIME_DIR; agents can't connect");
  const listening = path ? listenAgents(path, { sessions, context, tasks, publish, nextId }) : null;

  return {
    grants,
    sites,
    desktop,
    spaceFor: (window) => places.spaceFor(window),
    runAsPerson,
    frontPage: () => frontPage(browser.current()),
    downloads: () => heliumDownloads(browser),
    connect: (task, policy) => localSession({ sessions, context, publish, nextId }, { id: task, policy }, "Dashi’s assistant"),
    stopTask: (task) => stopTask(sessions, hands, task),
    stop(id) {
      const session = sessions.get(id);
      if (session) stopSessions([session]);
    },
    stopAll() {
      alone?.stop();
      if (listening) stopSessions([...sessions.values()]);
    },
    close() {
      unwatch();
      offAlone?.();
      lock.close();
      hands.close();
      places.close();
      listening?.close();
      browser.close();
      closeAtspi();
    },
  };
}
