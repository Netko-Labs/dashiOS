import { expect, test } from "bun:test";
import { PROFILE_PROTOCOL, PROTOCOL, ProfileFiles, parseAppletMessage, parseAppletShellMessage, profileJson } from "../src/index.ts";

test("only a file dialog can pick the path in protocol 8", () => {
  expect(PROFILE_PROTOCOL).toBe(8);
  expect(PROTOCOL).toBeGreaterThanOrEqual(PROFILE_PROTOCOL);
  const parse = (request: object, v = PROFILE_PROTOCOL) => parseAppletMessage(JSON.stringify({ type: "profile-file", ...request }), undefined, v);
  expect(parse({ action: "open" }, 7)).toHaveProperty("error");
  expect(parse({ action: "open", path: "secret.json" })).toHaveProperty("error");
  expect(parse({ action: "open" })).toEqual({ type: "profile-file", action: "open" });
  const good = { action: "save", name: "Mi portátil 2.json", text: '{ "ok": true }' };
  expect(parse(good)).toMatchObject({ text: '{"ok":true}' });
  for (const name of ["../test.json", "/app/test.json", "hi.txt", ".json", "../.ssh/mykey", "A\\B.json", "foo\u202ejson.json", "a.json\n"])
    expect(parse({ ...good, name })).toHaveProperty("error");
  for (const text of ["", "null", "[]", "42", '{"n":1e999}', JSON.stringify({ large: "é".repeat(16000) })]) expect(profileJson(text)).toBeNull();
  expect(parseAppletShellMessage('{"type":"profile-file","result":"opened","text":"[]"}')).toBeNull();
});

test("a pending dialog never repeats after reconnect and cancel is distinct from failure", async () => {
  const out: string[] = [];
  const files = new ProfileFiles(
    () => true,
    (line) => out.push(line),
  );
  const open = files.open();
  await expect(files.open()).rejects.toThrow("Finish");
  files.receive({ type: "profile-file", result: "cancelled" });
  expect(await open).toBeNull();
  const save = files.save("Saved.json", '{"ok":true}');
  files.disconnected();
  await expect(save).rejects.toThrow("disconnected");
  expect(out).toHaveLength(2);
  const next = files.save("Next.json", "{}");
  files.receive({ type: "profile-file", result: "saved" });
  expect(await next).toBe(true);
  await expect(files.save("bad", "{}")).rejects.toThrow("filename");
});
