/** The service's socket and the login screen's client on it. */

import { afterEach, expect, test } from "bun:test";
import { mkdtempSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { connectHome, type Home, type HomeTile } from "../src/index.ts";
import { lineReader, MAX_LINE } from "../src/protocol.ts";
import { type Server, serve } from "../src/server.ts";

const open: (Home | Server)[] = [];
afterEach(() => {
  for (const each of open.splice(0)) each.stop();
});

const SOFA: HomeTile = { id: "0", kind: "light", name: "Sofa", words: "Off", on: false, acts: true };
const next = (home: Home): Promise<void> =>
  new Promise((resolve) => {
    const stop = home.subscribe(() => {
      stop();
      resolve();
    });
  });

test("a client gets the picture on connecting and at each change, and names a tile to act on", async () => {
  const path = join(mkdtempSync(join(tmpdir(), "dashi-home-")), "home.sock");
  const asked = Promise.withResolvers<string>();
  const server = serve(path, asked.resolve);
  server.show({ online: true, tiles: [SOFA] });
  expect(statSync(path).mode & 0o777).toBe(0o660);
  const home = connectHome(path);
  open.push(home, server);
  await next(home);
  expect(home.get()).toEqual({ online: true, tiles: [SOFA] });
  server.show({ online: true, tiles: [{ ...SOFA, on: true }] });
  await next(home);
  expect(home.get().tiles[0]?.on).toBe(true);
  home.act("0");
  expect(await asked.promise).toBe("0");
});

test("no service, no tiles", () => {
  const home = connectHome("/nonexistent/home.sock");
  open.push(home);
  expect(home.get()).toEqual({ online: false, tiles: [] });
});

test("lines come whole, and an endless one is refused", () => {
  const read = lineReader();
  expect(read('{"a"')).toEqual([]);
  expect(read(":1}\n{}\n")).toEqual(['{"a":1}', "{}"]);
  expect(read("x".repeat(MAX_LINE + 1))).toBeNull();
});
