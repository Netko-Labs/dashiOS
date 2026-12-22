import { expect, test } from "bun:test";
import { checkCandidate, libraries, publication, sameContents } from "../prepare-library-release.ts";

const version = "0.10.1-next.2";
const manifest = (changes: Record<string, unknown> = {}): string =>
  JSON.stringify({ name: "@dashios/schema", version, publishConfig: { access: "public", tag: "next" }, ...changes });

test("only public prereleases on the expected line can reach next", () => {
  expect(checkCandidate("schema", manifest())).toBe(version);
  const publishConfig = { access: "public", tag: "next", registry: "https://example.com" };
  expect(() => checkCandidate("schema", manifest({ publishConfig }))).toThrow();
  expect(() => checkCandidate("schema", manifest({ private: true }))).toThrow();
  expect(() => checkCandidate("schema", manifest({ version: "1.0.0" }))).toThrow();
  expect(() => checkCandidate("schema", manifest({ version: "1.0.0-rc.1" }))).toThrow();
  expect(() => checkCandidate("schema", manifest({ name: "@other/pkg" }))).toThrow();
  expect(() => checkCandidate("schema", manifest({ publishConfig: { access: "public", tag: "latest" } }))).toThrow();
});

test("dependencies precede consumers and private packages stay out", () => {
  expect(libraries).toEqual(["schema", "ui", "sdk"]);
});

test("retry an existing version by comparing its files and never roll back next", () => {
  const older = "0.10.1-next.1";
  expect(publication(version, [older], older)).toBe("publish");
  expect(publication(older, [older, version], version)).toBe("compare");
  expect(() => publication(older, [version], version)).toThrow(/move next/);
});

test("compare all packed files independent of archive order", async () => {
  const pkg = { "package/package.json": manifest() };
  const src = { "package/src/main.ts": "export const answer = 42;" };
  const a = await new Bun.Archive({ ...pkg, ...src }).bytes();
  expect(await sameContents(a, await new Bun.Archive({ ...src, ...pkg }).bytes())).toBe(true);
  expect(await sameContents(a, await new Bun.Archive(pkg).bytes())).toBe(false);
  expect(await sameContents(a, await new Bun.Archive({ ...pkg, "package/src/main.ts": "changed" }).bytes())).toBe(false);
});
