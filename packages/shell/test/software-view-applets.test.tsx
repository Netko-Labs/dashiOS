// Packages' window on a stand-in for the Metal host: Flathub from fixtures, flatpak and pkcon faked
// (nothing is installed anywhere), and the applets from a test catalog signed with throwaway keys.

import { expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { generateKeys, readInstalled } from "@dashi/applet";
import { followFolder, SETTLE_MS } from "../apps/software/lib/applets/follow.ts";
import { harness, isolateRuntime } from "./support/software-view.tsx";
import { settle } from "./support/time.ts";

isolateRuntime();

test("applets are a section of Packages: one search, the trust card, and the consent sheet on a Sheet", async () => {
  const { view, press, root } = harness();
  await settle(150);
  expect(view.nodeId("nav:applets")).toBeDefined();
  // Discover shows a few, this computer's first.
  expect(view.nodeId("section:applets")).toBeDefined();
  expect(view.lastTree()).toContain("For this computer");

  await press("applet:dev.netko.asus-control:open");
  const page = view.lastTree() ?? "";
  expect(view.nodeId("trust-card")).toBeDefined();
  expect(page).toContain("Reviewed by Dashi");
  expect(page).toContain("Signed by its author");
  expect(page).toContain("Power mode · Switch the power mode, the charge limit and processor boost");
  expect(page).toContain("Lights follow the power mode.");
  expect(view.nodeId("mark:verified")).toBeUndefined();
  expect(view.nodeId("mark:reviewed")).toBeDefined();

  // Get… shows the consent sheet; nothing is installed until it says yes.
  await press("get");
  expect(view.nodeId("applet-consent")).toBeDefined();
  expect(view.lastTree()).toContain("Get “ASUS Control”?");
  expect(readInstalled(root)).toEqual([]);
  await press("consent-add");
  await settle(150);
  expect(view.nodeId("applet-consent")).toBeUndefined();
  expect(readInstalled(root)[0]?.record.consent).toEqual(["hardware.power", "notifications"]);
  // Installed, it is managed in Settings › Extensions: one row that opens the pane on it.
  expect(view.nodeId("manage")).toBeDefined();
  expect(view.nodeId("manage:settings")).toBeDefined();
  expect(view.lastTree()).toContain("Manage in Settings › Extensions");
  expect(view.nodeId("manage:on")).toBeUndefined();
  view.unmount();
});

test("without a key for Dashi's catalog, the applets' place is where another catalog is added", async () => {
  const { view, press } = harness({ key: false });
  await settle(120);
  expect(view.nodeId("section:applets")).toBeUndefined();
  await press("nav:applets");
  expect(view.nodeId("applets-coming")).toBeDefined();
  await press("catalogs");
  expect(view.nodeId("catalogs")).toBeDefined();
  expect(view.lastTree()).toContain("Built in · not set up in this Dashi yet");
  expect(view.nodeId("catalog:Dashi:remove")).toBeUndefined();
  view.unmount();
});

test("an applet this Dashi can't read is left out and counted under the list; one installed that no longer reads needs an update", async () => {
  const newer = {
    manifest: {
      id: "dev.example.lights",
      name: "Lights",
      version: "0.1.0",
      dashi: ">=0.9",
      entry: "src/main.tsx",
      summary: "x",
      author: { name: "Alex Kim" },
      permissions: ["lights.everywhere"],
    },
    authorKey: generateKeys().publicKey.split("\n")[1],
    source: { url: "https://github.com/x/lights", commit: "abcdef0" },
    versions: [{ version: "0.1.0", dashi: ">=0.9", url: "https://github.com/x", sha256: "0".repeat(64), size: 1, signature: "x", released: "2026-11-04" }],
  };
  // Installed before, from a catalog this list no longer has: its applet.json names a permission this Dashi doesn't know.
  const root = mkdtempSync(join(tmpdir(), "dashi-software-root-"));
  mkdirSync(join(root, "dev.example.clock"));
  writeFileSync(join(root, "dev.example.clock", "applet.json"), JSON.stringify({ ...newer.manifest, id: "dev.example.clock", name: "Clock" }));
  writeFileSync(
    join(root, "dev.example.clock", "install.json"),
    JSON.stringify({ version: "0.1.0", sha256: "0".repeat(64), authorKey: null, source: "local", consent: [] }),
  );
  const { view, press } = harness({ extra: [newer], root });
  await settle(150);
  await press("nav:applets");
  expect(view.nodeId("applet:dev.netko.asus-control")).toBeDefined();
  expect(view.nodeId("applet:dev.example.lights")).toBeUndefined();
  expect(view.nodeId("applets-skipped")).toBeDefined();
  expect(view.lastTree()).toContain("1 applet needs a newer Dashi");
  await press("nav:installed");
  expect(view.nodeId("installed:dev.example.clock")).toBeDefined();
  expect(view.lastTree()).toContain("0.1.0 · Needs an update");
  await press("installed:dev.example.clock:open");
  expect(view.nodeId("mend")).toBeDefined();
  await press("remove");
  expect(view.nodeId("remove-sheet")).toBeDefined();
  await press("remove-sheet:confirm");
  await settle(150);
  expect(existsSync(join(root, "dev.example.clock"))).toBe(false);
  view.unmount();
});

test("the open Packages window follows the applets folder: one got or removed elsewhere shows on Installed without reopening (pass 37)", async () => {
  const { view, press, root, appletsChanged } = harness();
  await settle(150);
  await press("nav:installed");
  expect(view.nodeId("installed:dev.example.clock")).toBeUndefined();
  // The launcher's Get (another process) writes the folder; the watcher says so.
  mkdirSync(join(root, "dev.example.clock"));
  writeFileSync(
    join(root, "dev.example.clock", "applet.json"),
    JSON.stringify({
      id: "dev.example.clock",
      name: "Clock",
      version: "0.1.0",
      dashi: ">=0.4",
      entry: "src/main.tsx",
      summary: "x",
      author: { name: "Alex Kim" },
    }),
  );
  writeFileSync(
    join(root, "dev.example.clock", "install.json"),
    JSON.stringify({ version: "0.1.0", sha256: "0".repeat(64), authorKey: null, source: "local", consent: [] }),
  );
  await appletsChanged();
  expect(view.nodeId("installed:dev.example.clock")).toBeDefined();
  rmSync(join(root, "dev.example.clock"), { recursive: true });
  await appletsChanged();
  expect(view.nodeId("installed:dev.example.clock")).toBeUndefined();
  view.unmount();
});

test("a burst of writes in the applets folder is one look, after it settles; stopping ends it", () => {
  let changed: () => void = () => {};
  let closed = false;
  const pending: { run: () => void; ms: number; cancelled: boolean }[] = [];
  let looks = 0;
  const stop = followFolder("/nowhere", () => looks++, {
    watch: (_root, onChange) => {
      changed = onChange;
      return { close: () => (closed = true) };
    },
    later: (run, ms) => {
      const timer = { run, ms, cancelled: false };
      pending.push(timer);
      return () => (timer.cancelled = true);
    },
  });
  changed();
  changed();
  changed();
  expect(pending.filter((each) => !each.cancelled)).toHaveLength(1);
  expect(pending[2]?.ms).toBe(SETTLE_MS);
  for (const each of pending) if (!each.cancelled) each.run();
  expect(looks).toBe(1);
  changed();
  stop();
  for (const each of pending) if (!each.cancelled) each.run();
  expect(looks).toBe(1);
  expect(closed).toBe(true);
});

test("Installed files each add-on under what it is: launcher extensions and menu bar applets apart (pass 49)", async () => {
  const { view, press, root, appletsChanged } = harness();
  await settle(150);
  const add = (id: string, name: string, extra: Record<string, unknown>) => {
    mkdirSync(join(root, id));
    const manifest = { id, name, version: "0.1.0", dashi: ">=0.4", entry: "src/main.tsx", summary: "x", author: { name: "Alex Kim" }, ...extra };
    writeFileSync(join(root, id, "applet.json"), JSON.stringify(manifest));
    writeFileSync(join(root, id, "install.json"), JSON.stringify({ version: "0.1.0", sha256: "0".repeat(64), authorKey: null, source: "local", consent: [] }));
  };
  add("dev.example.github", "GitHub", { shows: ["launcher"] });
  add("dev.example.clock", "Clock", {});
  await appletsChanged();
  await press("nav:installed");
  const tree = view.lastTree() ?? "";
  expect(tree).toContain("Launcher extensions");
  expect(tree).toContain("Menu bar applets");
  const extensions = view.nodeId("installed-extensions");
  const applets = view.nodeId("installed-applets");
  expect(extensions).toBeDefined();
  expect(applets).toBeDefined();
  // GitHub sits under Launcher extensions, before the applets' heading; Clock after it (the sidebar names both first).
  const page = tree.slice(tree.indexOf('"Installed"', tree.indexOf("Menu bar applets")));
  const heading = (words: string) => page.lastIndexOf(`"${words}"`);
  expect(heading("Launcher extensions")).toBeLessThan(page.indexOf('"GitHub"'));
  expect(page.indexOf('"GitHub"')).toBeLessThan(heading("Menu bar applets"));
  expect(heading("Menu bar applets")).toBeLessThan(page.indexOf('"Clock"'));
  view.unmount();
});
