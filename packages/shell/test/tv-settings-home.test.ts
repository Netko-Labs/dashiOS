/** The TV's Settings › Home (docs/tv/design.md, "Settings"; decisions.md D1761): the hub, its token and the tiles. */

import { expect, test } from "bun:test";
import type { Change, HomeStatus } from "@dashi/home";
import { HomePart } from "../src/television/lib/settings/home.ts";
import { homeTool } from "../src/television/lib/settings/home-tool.ts";
import type { TextAsk } from "../src/television/lib/settings/network.ts";
import { settle } from "./support/time.ts";

const TOKEN = "eyJ-a-secret-token";

function home(start: HomeStatus | null) {
  let status = start;
  const changes: Change[] = [];
  const asked: TextAsk[] = [];
  const tool = {
    status: async () => status,
    set: async (change: Change) => {
      changes.push(change);
      if (status)
        status = {
          ...status,
          configured: true,
          url: change.url ?? status.url,
          token: status.token || change.token !== undefined,
          show: change.show ?? status.show,
        };
      return { ok: true as const };
    },
    entities: async () => [
      { entity: "light.sofa", name: "Sofa" },
      { entity: "climate.hall", name: "Hall" },
    ],
  };
  const part = new HomePart({ tool, home: { subscribe: () => () => {}, get: () => ({ online: true, tiles: [] }) }, askText: (ask) => void asked.push(ask) });
  const line = (id: string) => part.lines().find((each) => each.id === id);
  return { part, changes, asked, line };
}

const NONE: HomeStatus = { configured: false, url: null, token: false, show: [] };

test("set up from nothing: the address, then the token on hidden keys, saved together; the token is never on a line", async () => {
  const { part, changes, asked, line } = home(NONE);
  await part.refresh();
  expect(line("home-hub")).toMatchObject({ words: "Not set up", note: "Center sets it up", asks: true });
  expect(line("home-tiles")).toBeUndefined();
  part.step("home-hub");
  expect(asked[0]?.answer("homeassistant.local")).toBe("An address starting http:// or https://");
  expect(asked[0]?.answer("http://ha.local:8123")).toBeNull();
  expect(asked[1]).toMatchObject({ secure: true });
  expect(asked[1]?.answer(` ${TOKEN} `)).toBeNull();
  await settle();
  expect(changes).toEqual([{ url: "http://ha.local:8123", token: TOKEN }]);
  expect(line("home-hub")).toMatchObject({ words: "ha.local:8123", note: "Connected" });
  expect(line("home-token")?.words).toBe("Saved");
  expect(JSON.stringify(part.lines())).not.toContain(TOKEN);
});

test("the tiles: listed from the hub once asked, the chosen first, and each shown or hidden", async () => {
  const { part, changes, line } = home({ configured: true, url: "http://ha.local:8123", token: true, show: [{ entity: "climate.hall", name: "Hall" }] });
  await part.refresh();
  expect(line("home-tiles")?.words).toBe("1 chosen");
  part.step("home-tiles");
  await settle();
  expect(part.lines().map((each) => `${each.id} ${each.words}`)).toContain("tile:climate.hall Shown");
  expect(line("tile:light.sofa")?.words).toBe("Hidden");
  part.step("tile:light.sofa");
  await settle();
  expect(changes).toEqual([{ show: [{ entity: "climate.hall", name: "Hall" }, { entity: "light.sofa" }] }]);
  expect(line("tile:light.sofa")?.words).toBe("Shown");
});

test("the tool goes through pkexec, the token only down its stdin, and its refusals are said in words", async () => {
  const ran: { command: readonly string[]; input: string }[] = [];
  const answers = [
    { code: 0, stdout: JSON.stringify({ configured: true, url: "http://ha", token: true, show: [] }), stderr: "" },
    { code: 126, stdout: "", stderr: "" },
    { code: 1, stdout: "", stderr: "dashi-home-configure: the hub refused the token\n" },
  ];
  const tool = homeTool(
    async (command, input) => {
      ran.push({ command, input });
      return answers.shift() ?? { code: 1, stdout: "", stderr: "" };
    },
    () => true,
  );
  expect(await tool.status()).toEqual({ configured: true, url: "http://ha", token: true, show: [] });
  expect(await tool.set({ token: TOKEN })).toEqual({ ok: false, message: "Nothing was changed" });
  expect(await tool.entities()).toEqual({ message: "The hub refused the token" });
  expect(ran.map((each) => each.command.join(" "))).toEqual([
    "pkexec /usr/libexec/dashi/dashi-home-configure status",
    "pkexec /usr/libexec/dashi/dashi-home-configure set",
    "pkexec /usr/libexec/dashi/dashi-home-configure entities",
  ]);
  expect(ran[1]?.input).toBe(JSON.stringify({ token: TOKEN }));
  expect(
    await homeTool(
      async () => answers[0] ?? { code: 1, stdout: "", stderr: "" },
      () => false,
    ).status(),
  ).toBeNull();
});
