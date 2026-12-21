/**
 * Settings beside its Mochi frames (desktop-settings-*; design.html SE-18, decisions.md D1060 to D1063): every pane
 * in the sidebar sits on a tile of its own colour, white on the colour's Light tone by day and on its deep glyph tone
 * by night, chosen or not; the cards are the card's white by day and Ristretto's card by night, under the frames'
 * knob rest; and Network's VPNs and Ethernet ports wear mauve and blue the same way. Never black on colour (CO-14).
 */

import { afterAll, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Appearance, DARK_CONTROLS, LIGHT_CONTROLS, ON_COLOUR, RISTRETTO_NEUTRALS, toneOf } from "@dashios/ui";
import { type NativeTransport, render, View } from "@mirinjs/metal";
import type { ReactNode } from "react";
import type { PaneContext } from "../src/settings-app/context.ts";
import { Links } from "../src/settings-app/lib/panes/network-links.tsx";
import { SettingsStore } from "../src/settings-app/store.ts";
import { SettingsWindow } from "../src/settings-app/view.tsx";
import { FlagsStore } from "../src/shared/control-center/flags.ts";
import { Nav, PANES } from "../src/shared/settings/panes.ts";
import { settle } from "./support/time.ts";

const dir = mkdtempSync(join(tmpdir(), "dashi-settings-mochi-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

interface Node {
  type: string;
  props?: { id?: string; background?: string; color?: string; markup?: string };
  children?: unknown[];
}

const isNode = (value: unknown): value is Node => typeof value === "object" && value !== null && "type" in value;

function byId(tree: unknown, id: string): Node | null {
  if (!isNode(tree)) return null;
  if (tree.props?.id === id) return tree;
  for (const child of tree.children ?? []) {
    const found = byId(child, id);
    if (found) return found;
  }
  return null;
}

/** Every node under `tree`, itself first. */
const nodes = (tree: unknown): Node[] => (isNode(tree) ? [tree, ...(tree.children ?? []).flatMap(nodes)] : []);

/** The last frame `node` sent, and a part of it by its test id. */
async function drawn(node: ReactNode): Promise<{ find: (testID: string) => Node | null; unmount: () => void }> {
  let last = "";
  const transport: NativeTransport = { send: (tree) => void (last = tree), onEvent() {}, onClose() {}, simulate() {}, close() {} };
  const root = render(node, transport);
  await settle();
  return { find: (testID) => byId(JSON.parse(last), root.nodeId(testID) ?? ""), unmount: () => root.unmount() };
}

/** A row's tile: the node painted in `fill`, and the glyph's colour on it. */
function tileOf(row: Node | null, fill: string): { tile: boolean; glyph: string | undefined } {
  const tile = nodes(row).find((each) => each.props?.background === fill);
  return { tile: tile !== undefined, glyph: nodes(tile).find((each) => each.props?.markup !== undefined)?.props?.color };
}

const settingsWindow = (dark: boolean) => {
  const settings = new SettingsStore(join(dir, `settings-${Math.random()}.json`));
  const ctx = { settings, flags: new FlagsStore(null), services: {} } as unknown as PaneContext;
  return (
    <Appearance dark={dark}>
      <SettingsWindow ctx={ctx} nav={new Nav()} />
    </Appearance>
  );
};

test("every pane in the sidebar sits on its colour's tile under a white glyph, by day and by night (SE-18)", async () => {
  for (const dark of [false, true]) {
    const view = await drawn(settingsWindow(dark));
    const shown = PANES.filter((pane) => view.find(`sidebar:${pane.id}`) !== null);
    expect(shown.length).toBeGreaterThan(20);
    for (const pane of shown) {
      const fill = toneOf(pane.colour, dark).tile;
      expect([pane.id, dark, tileOf(view.find(`sidebar:${pane.id}`), fill)]).toEqual([pane.id, dark, { tile: true, glyph: ON_COLOUR }]);
    }
    view.unmount();
  }
});

test("Settings' cards: white by day, Ristretto's card by night; a knob rests on the frames' grey", () => {
  expect(LIGHT_CONTROLS.card).toBe(RISTRETTO_NEUTRALS.light.card);
  expect(DARK_CONTROLS.card).toBe(RISTRETTO_NEUTRALS.dark.card);
  // The text at 7 % over the white card (#F2F2F4) and white at 7.5 % over #0E0E13 (#202025), as the frames draw it.
  expect(LIGHT_CONTROLS.knobRest).toBe(`${RISTRETTO_NEUTRALS.light.text}11`);
  expect(DARK_CONTROLS.knobRest).toBe(`${ON_COLOUR}13`);
});

test("Network: a VPN on mauve, an Ethernet port on blue, white glyphs; a link that is up says so", async () => {
  const ethernet = [
    {
      name: "enp1s0",
      connected: true,
      connection: "Wired connection 1",
      address: "10.0.2.15",
      mask: "255.255.255.0",
      router: "10.0.2.2",
      dns: ["10.0.2.3"],
      mac: "52:54:00:12:34:56",
    },
  ];
  const vpns = [{ uuid: "v1", name: "Work VPN", kind: "vpn" as const, active: false }];
  for (const dark of [false, true]) {
    const view = await drawn(
      <Appearance dark={dark}>
        <View>
          <Links ethernet={ethernet} vpns={vpns} vpnsKnown busy={{}} failed={null} onSet={() => {}} />
        </View>
      </Appearance>,
    );
    expect(tileOf(view.find("net-vpn:Work VPN"), toneOf("mauve", dark).tile)).toEqual({ tile: true, glyph: ON_COLOUR });
    expect(tileOf(view.find("net-ethernet-row:enp1s0"), toneOf("blue", dark).tile)).toEqual({ tile: true, glyph: ON_COLOUR });
    expect(view.find("net-ethernet-status")).not.toBeNull();
    expect(view.find("net-ethernet-ip")).not.toBeNull();
    view.unmount();
  }
});
