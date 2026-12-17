// Text size reaches Dashi's own windows (TY-3, D1165): one reader, useTextScale, gives a control its words at the
// person's size and grows the rows that hold them by the same factor, so nothing is clipped at Largest.
import { afterEach, expect, test } from "bun:test";
import { View } from "@mirinjs/metal";
import { BAR_ITEM, BarItem } from "../src/bar-item.tsx";
import { Button } from "../src/button.tsx";
import { BUTTON } from "../src/button-measures.ts";
import { MENU } from "../src/menu-place.ts";
import { MenuRow } from "../src/menu-row.tsx";
import { SEARCH_FIELD, SearchField } from "../src/search-field.tsx";
import { SIDEBAR_ROW_HEIGHT, SidebarItem } from "../src/sidebar.tsx";
import { Table } from "../src/table.tsx";
import { TABLE_HEAD } from "../src/table-parts.tsx";
import { TEXT_FIELD, TextField } from "../src/text-field.tsx";
import { TYPE } from "../src/theme/measures.ts";
import { currentTextSize, setTextSizeSource } from "../src/theme/text-size.ts";
import { noop } from "./support/controls-view.ts";
import { fakeClockEachTest } from "./support/time.ts";
import { sent } from "./support/tree.ts";

fakeClockEachTest();

const at = (size: number) => setTextSizeSource({ subscribe: () => () => {}, textSize: () => size });

afterEach(() => at(1));

test("at Largest a control's words are 1.5 times and its row grows with them; at Default nothing moves", async () => {
  for (const size of [1, 1.5]) {
    at(size);
    expect(currentTextSize()).toBe(size);
    const { node, json, root } = await sent(
      <View>
        <Button testID="button" label="Open" onPress={noop} />
        <SidebarItem testID="row" label="Documents" selected={false} onPress={noop} />
        <MenuRow testID="menu" label="New Window" onPress={noop} ticks={false} lit={false} />
        <TextField testID="field" value="" onChangeText={noop} />
        <SearchField testID="search" value="" onChangeText={noop} />
        <BarItem testID="bar" label="Wi-Fi" onPress={noop} tone="neutral">
          <View />
        </BarItem>
      </View>,
    );
    expect(node("button")?.props.height).toBe(Math.round(BUTTON.window.height * size));
    expect(node("row")?.props.height).toBe(Math.round(SIDEBAR_ROW_HEIGHT * size));
    expect(node("menu")?.props.height).toBe(Math.round(MENU.row * size));
    expect(node("bar")?.props.height).toBe(Math.round(BAR_ITEM.height * size));
    expect(json()).toContain(`"height":${Math.round(TEXT_FIELD.height * size)}`);
    expect(json()).toContain(`"height":${Math.round(SEARCH_FIELD.height * size)}`);
    expect(json()).toContain(`"size":${Math.round(TYPE.body.size * size * 2) / 2},`);
    root.unmount();
  }
});

test("a table's rows, its header and their words grow with the text size, and so do its columns (D1253)", async () => {
  const columns = [
    { key: "name", title: "Name", text: (row: { name: string }) => row.name, compare: () => 0 },
    { key: "size", title: "Size", width: 80, align: "right" as const, text: () => "4 KB", compare: () => 0 },
  ];
  for (const size of [1, 1.5]) {
    at(size);
    const { node, json, root } = await sent(
      <View style={{ width: 400, height: 300 }}>
        <Table
          testID="table"
          columns={columns}
          rows={[{ name: "Notes.txt" }]}
          rowKey={(row) => row.name}
          selected={null}
          onSelect={noop}
          sort={null}
          onSort={noop}
        />
      </View>,
    );
    expect(node("table:row:Notes.txt")?.props.height).toBe(Math.round(24 * size));
    expect(json()).toContain(`"height":${Math.round(TABLE_HEAD * size)}`);
    expect(json()).toContain(`"width":${Math.round(80 * size)}`);
    expect(json()).toContain(`"size":${Math.round(TYPE.secondary.size * size * 2) / 2},`);
    root.unmount();
  }
});
