/**
 * The type pass (decisions.md D1101): figures of one width where the host draws them, and one sidebar, its rows 32
 * apart and each head 16 under the rows above and 2 over its own.
 */

import { expect, test } from "bun:test";
import { render } from "@mirinjs/metal";
import { figuresFor } from "../src/figures.tsx";
import { SIDEBAR_ROW_HEIGHT, SidebarItem } from "../src/sidebar.tsx";
import { SIDEBAR_SECTION, SidebarSection } from "../src/window.tsx";
import { fakeHost } from "./host.ts";
import { settle } from "./support/time.ts";

interface Node {
  type: string;
  props: Record<string, unknown>;
  children?: (Node | string)[];
}

test("tabular figures only for a host that draws them: an older one refuses a tree with them", () => {
  expect(figuresFor(true)).toEqual({ fontVariant: ["tabular-nums"] });
  expect(figuresFor(false)).toEqual({});
});

test("one sidebar: rows touch, 32 apart; a head is 2 over its rows and its section ends 14 (the list's 2 makes 16)", async () => {
  const host = fakeHost();
  const root = render(
    <SidebarSection title="Locations">
      <SidebarItem label="Computer" selected={false} onPress={() => {}} testID="computer" />
      <SidebarItem label="Trash" selected={false} onPress={() => {}} testID="trash" />
    </SidebarSection>,
    host.transport,
  );
  await settle();
  const section = JSON.parse(host.last()) as Node;
  root.unmount();
  expect(section.props.gap).toBeUndefined();
  expect(section.props.marginBottom).toBe(SIDEBAR_SECTION.after);
  const [head, ...rows] = (section.children ?? []).filter((child): child is Node => typeof child !== "string");
  expect(head?.props.paddingBottom).toBe(SIDEBAR_SECTION.under);
  expect(rows.map((row) => row.props.height)).toEqual([SIDEBAR_ROW_HEIGHT, SIDEBAR_ROW_HEIGHT]);
  expect(SIDEBAR_SECTION.after + 2).toBe(16);
  expect(JSON.stringify(head)).toContain('"Locations"');
  // Its voice: as written, never capitals.
  expect(JSON.stringify(head)).not.toContain("LOCATIONS");
});
