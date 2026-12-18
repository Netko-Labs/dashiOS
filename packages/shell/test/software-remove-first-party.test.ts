/**
 * Dashi's own extensions can't be removed: Settings never offered it, and now
 * Packages' File → Remove… doesn't either, nor does its removal go through if
 * asked (review 06, system.md).
 */

import { afterEach, beforeEach, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { consentNames, type InstalledApplet, type InstallRecord, isRefusal, readManifest, scanInstalled, writeRecord } from "@dashi/applet";
import { appletRemovable } from "../apps/software/lib/open-thing.ts";
import { AppletInstaller, InstallError } from "../src/shared/applet-store/installer.ts";

let root = "";
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "first-party-remove-"));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

/** Dashi's Emoji extension, installed as the shell installs it, and the installer Packages uses. */
function installed(firstParty: boolean): { installer: AppletInstaller; applet: InstalledApplet } {
  const text = readFileSync(join(import.meta.dir, "../extensions/emoji/applet.json"), "utf8");
  const manifest = readManifest(text);
  if (isRefusal(manifest)) throw new Error(manifest.error);
  const dir = join(root, "applets", manifest.id);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "applet.json"), text);
  writeFileSync(join(dir, "main.js"), "");
  // As the shell records Dashi's own (src/applets/first-party.ts), or as one the person installed by hand.
  const record: InstallRecord = { version: manifest.version, sha256: "0".repeat(64), authorKey: null, source: "local", consent: consentNames(manifest) };
  writeRecord(dir, firstParty ? { ...record, firstParty: true } : record);
  const applet = scanInstalled(join(root, "applets")).applets[0];
  if (!applet) throw new Error("not installed");
  const installer = new AppletInstaller({
    root: join(root, "applets"),
    dataRoot: join(root, "data"),
    dashiVersion: "0.10.0",
    dashiCatalog: "https://example.com/index.json",
    download: async () => new Uint8Array(),
  });
  return { installer, applet };
}

test("one of Dashi's own: Remove… is off, and a removal asked for anyway leaves it", () => {
  const { installer, applet } = installed(true);
  expect(appletRemovable(applet)).toBe(false);
  expect(() => installer.remove(applet.manifest.id)).toThrow(InstallError);
  expect(existsSync(applet.dir)).toBe(true);
});

test("one the person installed: Remove… is on, and it goes", () => {
  const { installer, applet } = installed(false);
  expect(appletRemovable(applet)).toBe(true);
  installer.remove(applet.manifest.id);
  expect(existsSync(applet.dir)).toBe(false);
});
