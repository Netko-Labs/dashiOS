/**
 * Dashi's agent on a TV (docs/tv/design.md, "Voice"; decisions.md D1753): what the band can't do by rule goes to the
 * desktop's own assistant (agents/assistant/), driven the first way (D148): Claude Code, headless in Dashi's agent
 * sandbox with the person's own sign-in, on the agents' MCP server, which the TV starts here with the stores it has
 * (desktop.ts). What a tool must ask first is the band's card (asks.ts), answered with the remote. Loaded the first
 * time something is asked of an agent, so a TV that is never asked carries none of it.
 */

import {
  AgentStore,
  type Assistant,
  allowOf,
  hostFiles,
  isHarnessId,
  personAnswered,
  shellPaths,
  startAgents,
  startAssistant,
  talkWords,
  USUAL_NAMES,
} from "../../../agents/index.ts";
import { readAbout } from "../../../persona/index.ts";
import type { SettingsStore } from "../../../settings-app/index.ts";
import type { Outcome } from "../voice/types.ts";
import { tvPolicy } from "./allows.ts";
import { TvAsks } from "./asks.ts";
import { type TvDesktopNeeds, tvDesktop } from "./desktop.ts";
import { answerOutcome, TvHears } from "./words.ts";

/** Past this, an ask is stopped and said so; the assistant's own cap (two minutes) comes first. */
export const AGENT_MAX_MS = 150_000;
/** Claude Code when the person chose no harness (an answerer with a key needs the desktop's vault). */
const HARNESS = "claude-code";

/** What the agent is told of where it is, first, with every ask. */
export const TV_DEVICE =
  "This computer is a TV, worked with a remote from across the room. An app fills the screen: there are no windows to arrange, no Dock, menu bar or Desktops. Helium and the website tools aren't on it; Toasti is the browser. Keep answers short: they are shown on the TV and said aloud.";

/** Said too when the person lets the agent use the web (Settings › Voice & Agent): its own search answers. */
export const TV_WEB =
  "You may search the web and read pages with your own WebSearch and WebFetch tools, for what Dashi's tools don't know (the weather, the news, a fact).";

export interface TvAgentNeeds extends TvDesktopNeeds {
  /** The surface the agent's card is on: a yes counts only if the person pressed there (agents/person.ts). */
  askNamespace: string;
  settings: SettingsStore;
  locked: () => boolean;
  /** The app in front, by name, and its title. */
  front: () => { app: string; title: string } | null;
  /** The apps installed, by name. */
  apps: () => readonly string[];
}

export interface TvAgent {
  /** What the agent asks the person: the band shows it and the remote answers. */
  asks: TvAsks;
  /** Ask the agent: `progress` hears what it is doing as it goes; resolves with what came of it. A new ask stops the last. */
  ask(words: string, progress: (note: string) => void): Promise<Outcome>;
  /** The ask at work stops (Siri pressed again). */
  stop(): void;
  close(): void;
}

export function startTvAgent(needs: TvAgentNeeds): TvAgent {
  const { compositor } = needs;
  const asks = new TvAsks(() => personAnswered((params) => compositor.inputOrigin(params), needs.askNamespace));
  const { desktop, close: closeDesktop } = tvDesktop(needs);
  const allows = () => needs.settings.getSnapshot().data.agents.tvAllows;
  let assistant: Assistant | null = null;
  const agents = startAgents({
    compositor,
    ui: asks,
    store: new AgentStore(),
    // An app fills a TV's screen: there is nothing to tile.
    tile: async () => {},
    desktop,
    tasks: {
      policy: (task) => tvPolicy(assistant?.policy(task) ?? null, allows),
      before: (task, call) => assistant?.before(task, call) ?? null,
      after: (task, undo, ok) => assistant?.after(task, undo, ok),
    },
  });
  const own = startAssistant({
    settings: () => {
      const agentsSettings = needs.settings.getSnapshot().data.agents;
      const answerer = agentsSettings.answerer !== undefined && isHarnessId(agentsSettings.answerer) ? agentsSettings.answerer : HARNESS;
      return { agents: { ...agentsSettings, answerer } };
    },
    agents: () => agents,
    planner: { ask: async () => ({ say: "", failed: {} }) },
    keys: { anthropic: async () => null, openai: async () => null, place: async () => "none" },
    harness: { env: process.env, shell: shellPaths(), files: hostFiles, web: () => allowOf(allows(), "web") === "yes" },
    moment: async () => ({
      window: needs.front() ? { ...(needs.front() ?? { app: "", title: "" }), url: null } : null,
      selection: null,
      time: new Date(),
      language: "en",
      desktop: null,
      apps: needs.apps(),
      names: USUAL_NAMES,
      talk: talkWords("less"),
      about: readAbout(),
      device: allowOf(allows(), "web") === "yes" ? `${TV_DEVICE} ${TV_WEB}` : TV_DEVICE,
    }),
    name: () => "Dashi",
    locked: needs.locked,
    settingNow: () => null,
    setSettingAddress: () => null,
    runUndo: async () => ({ ok: false, error: "Nothing can be put back on a TV yet." }),
    log: (line) => console.error(`dashi-shell: tv agent: ${line}`),
  });
  assistant = own;
  let asking: AbortController | null = null;
  return {
    asks,
    async ask(words, progress) {
      asking?.abort();
      const controller = new AbortController();
      asking = controller;
      let late = false;
      const timer = setTimeout(() => {
        late = true;
        controller.abort();
      }, AGENT_MAX_MS);
      const hears = new TvHears(progress);
      try {
        const answer = await own.ask(words, controller.signal, hears);
        return late ? { kind: "missed", why: "That took too long, so I stopped." } : answerOutcome(answer, hears);
      } finally {
        clearTimeout(timer);
        if (asking === controller) asking = null;
      }
    },
    stop: () => asking?.abort(),
    close() {
      asking?.abort();
      asks.close();
      own.close();
      agents.close();
      closeDesktop();
    },
  };
}
