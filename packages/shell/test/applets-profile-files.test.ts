import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ProfileDialogs } from "../src/applets/index.ts";

const request = { type: "profile-file", action: "open" } as const;
const save = { type: "profile-file", action: "save", name: "Work.json", text: '{"hello":123}' } as const;
const id = "dev.netko.asus";
const active = () => false;

test("Open shares just a regular file and Save never replaces an existing one", async () => {
  const dir = mkdtempSync(join(tmpdir(), "applet-profiles-"));
  try {
    const dest = join(dir, "real.json");
    let chosen: string | null = dest;
    const dialogs = new ProfileDialogs(async () => ({
      chooseFile: async ({ title }) => {
        expect(title).toContain(id);
        return chosen;
      },
      chooseSaveFile: async ({ name }) => {
        expect(name).toBe(save.name);
        return chosen;
      },
    }));
    expect(await dialogs.ask(id, save, active)).toMatchObject({ result: "saved" });
    expect(statSync(dest).mode & 0o777).toBe(0o600);
    expect(await dialogs.ask(id, { ...save, text: "{}" }, active)).toMatchObject({ result: "failed" });
    expect(readFileSync(dest, "utf8").trim()).toBe(save.text);
    expect(await dialogs.ask(id, request, active)).toEqual({ type: "profile-file", result: "opened", text: save.text });
    writeFileSync(dest, '\uFEFF{  "n": 8 }\r\n');
    expect(await dialogs.ask(id, request, active)).toMatchObject({ result: "opened", text: '{"n":8}' });
    chosen = join(dir, "link.json");
    symlinkSync(dest, chosen);
    expect(await dialogs.ask(id, request, active)).toMatchObject({ result: "failed" });
    expect(await dialogs.ask(id, save, active)).toMatchObject({ result: "failed" });
    chosen = dest;
    writeFileSync(dest, `${" ".repeat(270000)}{}`);
    expect(await dialogs.ask(id, request, active)).toMatchObject({ result: "failed" });
    chosen = join(dir, "wrong.txt");
    expect(await dialogs.ask(id, save, active)).toMatchObject({ result: "failed" });
    chosen = null;
    expect(await dialogs.ask(id, request, active)).toMatchObject({ result: "cancelled" });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a second applet cannot open over a pending dialog, and a disconnected one cannot save", async () => {
  let closed = false;
  const begin = new ProfileDialogs(async () => ({
    chooseFile: async () => null,
    chooseSaveFile: async () => {
      closed = true;
      return "/unreachable/profile.json";
    },
  }));
  const first = begin.ask(id, save, () => closed);
  expect(await begin.ask("dev.other", request, active)).toMatchObject({ result: "failed" });
  expect(await first).toMatchObject({ result: "cancelled" });
});
