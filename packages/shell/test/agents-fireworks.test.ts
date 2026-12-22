import { expect, test } from "bun:test";
import { opencodeCommand } from "../src/agents/ask/harness/index.ts";
import { modelFor, modelLabel } from "../src/agents/assistant/lib/channel.ts";
import { isModelChoices } from "../src/agents/assistant/models.ts";
import { modelOptions } from "../src/settings-app/lib/panes/agents-models.tsx";

const auto = "fireworks-ai/auto";
const flash = "fireworks-ai/accounts/fireworks/routers/deepseek-v4p1-flash-1017-ultrafast";
const turn = { prompt: "dark mode", system: "Be Dashi.", session: null, mcp: { command: "/usr/bin/bun", args: ["dashi-mcp.ts"], env: {} } };
const agent = { name: "dashi-task", description: "Works" };

test("Settings keeps custom models and separates Nexus routing from pinned Flash by channel", () => {
  const choices = { opencode: { typed: auto, spoken: flash } };
  expect(isModelChoices(choices)).toBe(true);
  expect(modelOptions("opencode", null, [flash, "custom/own"]).map((item) => item.value)).toEqual([auto, flash, "custom/own"]);
  expect(modelFor(choices, "opencode", "typing")).toBe(auto);
  expect(modelFor(choices, "opencode", "voice")).toBe(flash);
  expect(modelLabel("opencode", flash)).toBe("OpenCode · DeepSeek Flash Ultra-fast");
  expect(modelLabel("opencode", auto)).toBe("OpenCode · Fireworks Nexus Auto");
  expect(modelLabel("opencode", "custom/own")).toBe("OpenCode · custom/own");
});

test("only the selected Fireworks model is registered, with OpenCode's own credentials and Dashi's restrictions", () => {
  for (const model of [auto, flash]) {
    const command = opencodeCommand({ ...turn, model }, agent);
    expect(command.args.slice(-4)).toEqual(["--model", model, "--", turn.prompt]);
    const config = JSON.parse(command.env.OPENCODE_CONFIG_CONTENT ?? "{}");
    expect(config.provider).toEqual({ "fireworks-ai": { models: { [model.slice("fireworks-ai/".length)]: { name: expect.any(String) } } } });
    expect(config.permission.bash).toBe("deny");
    expect(config.mcp.dashi.enabled).toBe(true);
    expect(config.tools).toEqual({ "*": false, read: true, "dashi_*": true });
  }
  for (const request of [turn, { ...turn, model: "custom/own" }]) {
    const command = opencodeCommand(request, agent);
    expect(JSON.parse(command.env.OPENCODE_CONFIG_CONTENT ?? "{}").provider).toBeUndefined();
  }
});
