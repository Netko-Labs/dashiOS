import { expect, test } from "bun:test";
import type { InstalledApplet } from "@dashios/sdk";
import type { MenuEntry, MenuItem } from "@dashios/ui";
import { ItemRow } from "../apps/software/lib/item-row.tsx";
import type { AppState } from "../apps/software/lib/model.ts";
import type { Actions } from "../apps/software/lib/parts.tsx";
import { addOnMenuItems, appMenuItems, packageMenuItems, rowMenu } from "../apps/software/lib/row-menu.ts";
import type { CatalogEntry, InstalledApp, Offer } from "../src/shared/software/index.ts";
import { mount } from "./support/portal-sheets.ts";
import { settle } from "./support/time.ts";

const rows = (entries: MenuEntry[]): MenuItem[] => entries.filter((entry): entry is MenuItem => "label" in entry);
const shape = (entries: MenuEntry[]): string[] =>
  entries.map((entry) =>
    "label" in entry ? `${entry.label}${entry.disabled ? " (off)" : ""}${entry.destructive ? " (red)" : ""}${entry.detail ? ` [${entry.detail}]` : ""}` : "-",
  );

const app: InstalledApp = {
  id: "org.example.Tides",
  name: "Tides",
  version: "2.1.0",
  branch: "stable",
  arch: "x86_64",
  origin: "flathub",
  installation: "user",
  size: null,
  summary: "Tide tables",
};

function fakeActions(): { calls: string[]; actions: Actions } {
  const calls: string[] = [];
  const record =
    (name: string) =>
    (...args: unknown[]): void => {
      const first = args[0];
      calls.push(
        `${name} ${typeof first === "string" ? first : ((first as { id?: string; key?: string }).id ?? (first as { key?: string }).key ?? (first as { manifest: { id: string } }).manifest.id)}`,
      );
    };
  const actions = new Proxy({}, { get: (_, name: string) => record(name) }) as unknown as Actions;
  return { calls, actions };
}

test("an installed app's menu is the mockup's; Update only while one waits (D1757)", () => {
  const { calls, actions } = fakeActions();
  const copied: string[] = [];
  const waiting = { kind: "update", installed: app } as unknown as AppState;
  const menu = appMenuItems(app, waiting, actions, (text) => copied.push(text));
  expect(shape(menu)).toEqual(["Open", "Update", "-", "Show Details", "Copy App ID", "-", "Remove… (red)"]);
  expect(rows(menu)[0]?.keys).toBe("❖O");
  for (const row of rows(menu)) row.onPress?.();
  expect(calls).toEqual(["launch org.example.Tides", "update org.example.Tides", "openApp org.example.Tides", "remove org.example.Tides"]);
  expect(copied).toEqual(["org.example.Tides"]);
  expect(shape(appMenuItems(app, { kind: "open", installed: app }, actions, () => {}))[1]).toBe("Update (off)");
});

test("an add-on that comes with Dashi can't be removed from its menu; one from a catalog can", () => {
  const { calls, actions } = fakeActions();
  const settings: string[] = [];
  const copied: string[] = [];
  const builtIn = { manifest: { id: "dev.dashi.battery", name: "Battery" }, record: { firstParty: true }, dir: "/x" } as unknown as InstalledApplet;
  const menu = addOnMenuItems(
    builtIn,
    { opens: true, settings: true },
    actions,
    (id) => settings.push(id),
    (text) => copied.push(text),
  );
  expect(shape(menu)).toEqual(["Open", "Settings", "-", "Show Details", "Copy ID", "-", "Remove… (off) [Part of Dashi]"]);
  for (const row of rows(menu)) if (!row.disabled) row.onPress?.();
  expect(calls).toEqual(["openAppletItem dev.dashi.battery", "openApplet dev.dashi.battery"]);
  expect(settings).toEqual(["dev.dashi.battery"]);
  expect(copied).toEqual(["dev.dashi.battery"]);
  const theirs = { ...builtIn, record: {} } as InstalledApplet;
  expect(
    shape(
      addOnMenuItems(
        theirs,
        { opens: false, settings: false },
        actions,
        () => {},
        () => {},
      ),
    ),
  ).toEqual(["Open (off)", "Settings (off)", "-", "Show Details", "Copy ID", "-", "Remove… (red)"]);
});

test("a right-click on a row asks for its menu, and the window holds one menu at a time", async () => {
  const asked: string[] = [];
  const { root, node, send } = mount(
    <ItemRow testID="installed:org.example.Tides" icon={null} name="Tides" onMenu={(point) => asked.push(`${point.x},${point.y}`)} />,
  );
  await settle();
  send({ type: "contextmenu", nodeId: node("installed:org.example.Tides"), x: 240, y: 180 });
  await settle();
  expect(asked).toEqual(["240,180"]);
  root.unmount();
  rowMenu.open({ x: 1, y: 2 }, []);
  expect(rowMenu.current()).toEqual({ x: 1, y: 2, items: [] });
  rowMenu.close();
  expect(rowMenu.current()).toBeNull();
});

test("an app from a package has the same menu: its updates come with the system's, and Dashi's own can't be removed", () => {
  const { calls, actions } = fakeActions();
  const copied: string[] = [];
  const entry = { key: "app:characters", name: "Characters", desktopId: "org.gnome.Characters.desktop" } as unknown as CatalogEntry;
  const offer = { ref: "gnome-characters", source: "fedora" } as unknown as Offer;
  const menu = packageMenuItems(entry, offer, false, actions, (text) => copied.push(text));
  expect(shape(menu)).toEqual(["Open", "Update (off)", "-", "Show Details", "Copy App ID", "-", "Remove… (red)"]);
  for (const row of rows(menu)) if (!row.disabled) row.onPress?.();
  expect(calls).toEqual(["openPackage app:characters", "openEntry app:characters", "removePackage app:characters"]);
  expect(copied).toEqual(["org.gnome.Characters"]);
  expect(shape(packageMenuItems(entry, offer, true, actions, () => {})).at(-1)).toBe("Remove… (off) [Part of Dashi]");
});
