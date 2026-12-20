/** Settings › Voice & Agent on a TV, and the agent held to it (D1758). */

import { afterAll, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { allowKindOf, isTvAllows } from "../src/agents/allows.ts";
import { SettingsStore } from "../src/settings-app/index.ts";
import { FlagsStore } from "../src/shared/control-center/index.ts";
import { questionFor, tvPolicy } from "../src/television/lib/agent/allows.ts";
import { claudeProject, forgetAsked } from "../src/television/lib/agent/forget.ts";
import { type ClaudeState, type FireworksState, VoicePart } from "../src/television/lib/settings/voice.ts";
import { settle } from "./support/time.ts";

const dir = mkdtempSync(join(tmpdir(), "tv-voice-settings-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
let files = 0;
const stores = () => ({ settings: new SettingsStore(join(dir, `${files++}.json`)), flags: new FlagsStore(null) });

function part(state: ClaudeState, forget = async () => {}, fireworks: FireworksState = "missing") {
  const made = stores();
  return { made, voice: new VoicePart({ stores: made, claude: async () => state, fireworks: async () => fireworks, forget, account: "pewe@mako" }) };
}
const words = (voice: VoicePart, id: string) => voice.lines().find((line) => line.id === id)?.words;

test("Claude Code's state is read when the settings open, with how to sign in when it isn't", async () => {
  const { voice } = part("signed-out");
  expect(words(voice, "agent")).toBe("Claude Code");
  await voice.refresh();
  expect(words(voice, "agent")).toBe("Claude Code · not signed in");
  expect(voice.lines().find((line) => line.id === "agent-help")?.note).toBe("From a computer: ssh pewe@mako, then run claude auth login");
  const signed = part("signed-in").voice;
  await signed.refresh();
  expect(signed.lines().map((line) => line.id)).not.toContain("agent-help");
});

test("with Fireworks' key there it answers, until the person steps back to Claude Code (D1764)", async () => {
  const { voice, made } = part("signed-in", async () => {}, "ok");
  await voice.refresh();
  expect(words(voice, "agent")).toBe("Fireworks · DeepSeek V4.1 Flash");
  voice.step("agent", -1);
  expect([made.settings.getSnapshot().data.agents.tvAgent, words(voice, "agent")]).toEqual(["claude-code", "Claude Code · signed in"]);
  voice.step("agent", 1);
  expect(made.settings.getSnapshot().data.agents.tvAgent).toBe("fireworks");
});

test("Fireworks chosen with its key file open to others says so, and where the key goes", async () => {
  const { voice, made } = part("signed-in", async () => {}, "open");
  made.settings.patch("agents", { tvAgent: "fireworks" });
  await voice.refresh();
  expect(words(voice, "agent")).toBe("Fireworks · its key file is open to others");
  expect(voice.lines().find((line) => line.id === "agent-help")?.note).toBe(
    "From a computer: ssh pewe@mako, then put it in ~/.config/dashi/keys/fireworks (chmod 600)",
  );
});

test("the agent's defaults, stepped along Yes, Ask first and No, kept in settings.json", () => {
  const { voice, made } = part("signed-in");
  expect(["open", "quit", "settings", "web"].map((kind) => words(voice, `allow:${kind}`))).toEqual(["Yes", "Ask first", "Ask first", "No"]);
  voice.step("allow:web", -1);
  voice.step("allow:open", 1);
  voice.step("allow:open", 1);
  voice.step("allow:open", 1);
  expect(made.settings.getSnapshot().data.agents.tvAllows).toEqual({ web: "ask", open: "no" });
  voice.step("siri", 1);
  expect([words(voice, "siri"), made.settings.getSnapshot().data.voice.on]).toEqual(["Off", false]);
});

test("forgetting says so as it goes", async () => {
  let forgot = 0;
  const { voice } = part("signed-in", async () => void forgot++);
  voice.step("forget", 1);
  expect(words(voice, "forget")).toBe("Forgetting…");
  await settle();
  expect([forgot, words(voice, "forget")]).toEqual([1, "Forgotten"]);
});

test("each tool is a kind of step, or none", () => {
  expect(allowKindOf("launch_app", "act")).toBe("open");
  expect(allowKindOf("force_quit_app", "act")).toBe("quit");
  expect(allowKindOf("close_tab", "web")).toBe("quit");
  expect(allowKindOf("open_url", "web")).toBe("web");
  expect(allowKindOf("set_volume", "settings")).toBe("settings");
  expect(allowKindOf("get_sound", "settings")).toBeNull();
  expect(allowKindOf("list_windows", "see")).toBeNull();
  expect([isTvAllows({ web: "yes" }), isTvAllows({ web: "maybe" }), isTvAllows({ sing: "yes" }), isTvAllows([])]).toEqual([true, false, false, false]);
});

test("No refuses with words for the agent, Ask first asks, Yes runs", () => {
  const inner = { refuses: () => null, site: () => {} };
  const base = { granted: [], refused: [], window: null, name: "Dashi", sites: new Set<string>(), assistant: inner };
  let allows: Record<string, string> = {};
  const policy = tvPolicy(base, () => allows as never);
  const gate = policy?.assistant;
  expect(gate?.refuses("launch_app")).toBeNull();
  expect(gate?.asksFirst?.({ name: "launch_app" } as never)).toBeNull();
  expect(gate?.asksFirst?.({ name: "close_window" } as never)).toEqual(questionFor("close_window"));
  expect(gate?.refuses("open_url")).toContain("Use the web");
  allows = { open: "no", quit: "yes" };
  expect(gate?.refuses("launch_app")).toContain("Open apps and films");
  expect(gate?.asksFirst?.({ name: "close_window" } as never)).toBeNull();
  // No policy of the assistant's: nothing to hold.
  expect(tvPolicy(null, () => undefined)).toBeNull();
});

test("forgetting empties the words kept and Claude Code's sessions of the assistant", async () => {
  const home = join(dir, "home");
  const runtime = "/run/user/1000";
  const project = claudeProject(join(home, ".claude"), join(runtime, "dashi-assistant"));
  expect(project).toBe(join(home, ".claude/projects/-run-user-1000-dashi-assistant"));
  mkdirSync(project, { recursive: true });
  writeFileSync(join(project, "a.jsonl"), "{}");
  const log = join(dir, "conversations.jsonl");
  writeFileSync(log, '{"asked":"what is the weather"}\n');
  await forgetAsked({ HOME: home, XDG_RUNTIME_DIR: runtime }, log);
  expect([existsSync(project), readFileSync(log, "utf8")]).toEqual([false, ""]);
});
