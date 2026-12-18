// Settings › Extensions' model: the choices kept in install.json (taken back, updating by itself, on
// or off), what the applet runs with, what an update keeps, and the pane's words. Applets are in a
// temporary folder; nothing runs.

import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  carriedChoices,
  grantedManifest,
  grantedNames,
  type InstalledApplet,
  type InstallRecord,
  type Manifest,
  parseManifest,
  parseRecord,
} from "@dashi/applet";
import { kindOf, ManagedExtensions } from "../src/applets/index.ts";
import { bylineOf, reachRows, tilesWords } from "../src/settings-app/lib/extensions-words.ts";
import { installedFrom } from "../src/shared/applet-store/merge.ts";

const ASUS = {
  id: "dev.netko.asus-control",
  name: "ASUS Control",
  version: "0.3.0",
  dashi: ">=0.4",
  entry: "src/main.tsx",
  summary: "Fans, power and lights for ROG and TUF laptops.",
  author: { name: "Alex Kim" },
  permissions: ["hardware.power", "hardware.fans", "hardware.tuning", "power.mode"],
};

function manifest(extra: Record<string, unknown> = {}): Manifest {
  const parsed = parseManifest({ ...ASUS, ...extra });
  if ("error" in parsed) throw new Error(parsed.error);
  return parsed;
}

const RECORD: InstallRecord = {
  version: "0.3.0",
  sha256: "0".repeat(64),
  authorKey: null,
  source: "catalog",
  catalog: "https://applets.example.com/index.json",
  consent: ["hardware.power", "hardware.fans", "hardware.tuning", "power.mode"],
};

function installed(record: Partial<InstallRecord> = {}, extra: Record<string, unknown> = {}): InstalledApplet {
  const dir = mkdtempSync(join(tmpdir(), "dashi-extensions-"));
  mkdirSync(dir, { recursive: true });
  return { manifest: manifest(extra), record: { ...RECORD, ...record }, dir };
}

const onDisk = (applet: InstalledApplet): InstallRecord | null => parseRecord(readFileSync(join(applet.dir, "install.json"), "utf8"));

function managed(applets: InstalledApplet[], answer = true) {
  const asked: string[][] = [];
  const store = new ManagedExtensions({
    root: "/nowhere",
    scan: () => applets,
    follow: () => () => {},
    askAgain: async (_applet, names) => {
      asked.push([...names]);
      return answer;
    },
  });
  store.subscribe(() => {});
  return { store, asked };
}

test("install.json keeps what was taken back and updating by itself; what runs leaves them out", () => {
  const record = parseRecord(JSON.stringify({ ...RECORD, withheld: ["hardware.fans"], autoUpdate: false }));
  expect(record).toMatchObject({ withheld: ["hardware.fans"], autoUpdate: false });
  // An empty list and a true are the same as none.
  expect(parseRecord(JSON.stringify({ ...RECORD, withheld: [], autoUpdate: true }))).not.toHaveProperty("withheld");
  const applet = {
    manifest: manifest({ commands: [{ id: "boost", title: "Boost", mode: "instant" }] }),
    record: { ...RECORD, consent: [...RECORD.consent, "launcher.commands"], withheld: ["hardware.fans", "launcher.commands"] },
  };
  expect(grantedNames(applet)).toEqual(["hardware.power", "hardware.tuning", "power.mode"]);
  const runs = grantedManifest(applet);
  expect(runs.permissions.map((each) => ("scope" in each ? `${each.kind}.${each.scope}` : each.kind))).not.toContain("hardware.fans");
  expect(runs.commands).toEqual([]);
});

test("an update keeps the person's choices, of what the new version still asks for", () => {
  const old: InstallRecord = { ...RECORD, withheld: ["hardware.fans", "power.mode"], autoUpdate: false, disabled: { reason: "off" } };
  expect(carriedChoices(old, ["hardware.power", "hardware.fans"])).toEqual({ withheld: ["hardware.fans"], autoUpdate: false, disabled: { reason: "off" } });
  // A pulled version's mark stays behind; a first install has nothing to keep.
  expect(carriedChoices({ ...RECORD, disabled: { reason: "pulled" } }, [])).toEqual({});
  expect(carriedChoices(null, ["hardware.power"])).toEqual({});
});

test("taking one back writes at once; giving it back asks first, and a no changes nothing", async () => {
  const applet = installed();
  const { store, asked } = managed([applet]);
  store.takeBack(ASUS.id, "hardware.fans");
  expect(onDisk(applet)?.withheld).toEqual(["hardware.fans"]);
  expect(store.getSnapshot()[0]?.record.withheld).toEqual(["hardware.fans"]);

  const refused = managed([{ ...applet, record: onDisk(applet) ?? RECORD }], false);
  expect(await refused.store.giveBack(ASUS.id, "hardware.fans")).toBe(false);
  expect(refused.asked).toEqual([["hardware.fans"]]);
  expect(onDisk(applet)?.withheld).toEqual(["hardware.fans"]);

  expect(await store.giveBack(ASUS.id, "hardware.fans")).toBe(true);
  expect(asked).toEqual([["hardware.fans"]]);
  expect(onDisk(applet)).not.toHaveProperty("withheld");
  // Nothing taken back: nothing to give, nothing asked.
  expect(await store.giveBack(ASUS.id, "hardware.fans")).toBe(false);
  expect(asked).toHaveLength(1);
});

test("off and on, updating by itself, and Remove: Dashi's own stays", () => {
  const applet = installed();
  const own = installed({ firstParty: true, catalog: undefined }, { id: "dev.dashi.github", name: "GitHub" });
  const { store } = managed([applet, own]);
  // Third-party first, then Dashi's own.
  expect(store.getSnapshot().map((each) => each.manifest.id)).toEqual([ASUS.id, "dev.dashi.github"]);
  store.setOn(ASUS.id, false);
  expect(onDisk(applet)?.disabled).toEqual({ reason: "off" });
  store.setOn(ASUS.id, true);
  expect(onDisk(applet)).not.toHaveProperty("disabled");
  store.setAutoUpdate(ASUS.id, false);
  expect(onDisk(applet)?.autoUpdate).toBe(false);
  store.setAutoUpdate(ASUS.id, true);
  expect(onDisk(applet)).not.toHaveProperty("autoUpdate");
  store.remove("dev.dashi.github");
  expect(store.getSnapshot()).toHaveLength(2);
});

test("the pane's words: kind and maker, where it came from, one row per permission, the password said", () => {
  const applet = installed({ withheld: ["hardware.tuning"] });
  expect(kindOf(applet.manifest)).toBe("menu-bar");
  expect(bylineOf(applet, "menu-bar")).toContain("Alex Kim");
  expect(bylineOf(applet, "menu-bar")).toContain("signed by its catalog");
  expect(bylineOf(installed({ source: "local", authorKey: "key" }), "menu-bar")).toContain("local update signed by its author");
  expect(bylineOf(installed({ source: "local", authorKey: null }), "menu-bar")).toContain("added by hand");
  const rows = reachRows(applet);
  expect(rows.map((row) => [row.name, row.on])).toEqual([
    ["hardware.power", true],
    ["hardware.fans", true],
    ["hardware.tuning", false],
    ["power.mode", true],
  ]);
  expect(rows.find((row) => row.name === "hardware.fans")?.detail).toContain("asks for your password");
  expect(rows.find((row) => row.name === "power.mode")?.detail).not.toContain("password");
  expect(tilesWords(["Lid light", "Fans", "CPU"], [true, false, true])).toEqual({ detail: "Lid light, CPU", count: "2 of 3" });
  expect(tilesWords(["Fans"], [])).toEqual({ detail: "None added", count: "0 of 1" });
});

test("local updates signed by the installed author stay pinned to the original catalog", () => {
  const local = { source: "local", authorKey: "author", catalog: "https://original.invalid/index.json" } as const;
  const first = "https://dashi.invalid/index.json";
  expect(installedFrom(local, first)).toBe(local.catalog);
  expect(installedFrom({ source: "local", authorKey: "author" }, first)).toBe(first);
  expect(installedFrom({ ...local, authorKey: null }, first)).toBeNull();
  expect(installedFrom({ source: "local" }, first)).toBeNull();
});
