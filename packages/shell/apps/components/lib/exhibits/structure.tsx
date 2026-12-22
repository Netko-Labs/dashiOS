/** The gallery's structure pages: rows and groups, sidebars and tables, shortcuts and glyphs. */

import {
  type Column,
  Group,
  Caption as GroupCaption,
  glyphs,
  Note,
  Row,
  Shortcut,
  SidebarItem,
  type SortState,
  SPACE,
  Switch,
  sortRows,
  Table,
  Tile,
  ToolbarButton,
  TYPE,
  toneOf,
  useDark,
} from "@dashios/ui";
import { Svg, Text, View } from "@mirinjs/metal";
import { useState } from "react";
import { Caption, Exhibit, Inked, PageBody, States } from "../specimen.tsx";

export function RowsPage() {
  const [on, setOn] = useState(true);
  const dark = useDark();
  const tile = (name: Parameters<typeof toneOf>[0]): string => toneOf(name, dark).tile;
  return (
    <PageBody>
      <Exhibit title="Group of rows" note="A card of rows with hairlines between, a caption over it and a sentence under it.">
        <GroupCaption above>Battery</GroupCaption>
        <Group testID="group:demo">
          <Row label="Low Power Mode" detail="Slows things down to last longer.">
            <Switch testID="group:switch" on={on} onChange={setOn} />
          </Row>
          <Row label="Charge limit">
            <Inked>{(colors) => <Text style={{ fontSize: TYPE.secondary.size, color: colors.textMuted }}>80%</Text>}</Inked>
          </Row>
        </Group>
        <GroupCaption>The battery lasts longest kept below full.</GroupCaption>
      </Exhibit>
      <Exhibit title="Note and tile" note="A line where there is nothing to show; a white glyph on a tile of its colour.">
        <Note testID="note:demo">No devices nearby.</Note>
        <View style={{ flexDirection: "row", alignItems: "center", gap: SPACE.m }}>
          <Tile glyph={glyphs.LOCK} tint={tile("blue")} />
          <Tile glyph={glyphs.INFO} tint={tile("peach")} />
          <Tile glyph={glyphs.SEARCH} tint={tile("overlay")} size={32} />
        </View>
      </Exhibit>
    </PageBody>
  );
}

interface Process {
  name: string;
  cpu: number;
}

const PROCESSES: readonly Process[] = [
  { name: "Terminal", cpu: 3.2 },
  { name: "Files", cpu: 0.4 },
  { name: "Text Editor", cpu: 1.1 },
  { name: "Helium", cpu: 12.8 },
];

const COLUMNS: ReadonlyArray<Column<Process>> = [
  { key: "name", title: "Name", text: (row) => row.name },
  { key: "cpu", title: "% CPU", width: 70, align: "right", text: (row) => row.cpu.toFixed(1), sortValue: (row) => row.cpu, descendingFirst: true },
];

export function ListsPage() {
  const dark = useDark();
  const [chosen, setChosen] = useState("files");
  const [selected, setSelected] = useState<string | null>("Files");
  const [sort, setSort] = useState<SortState | null>({ key: "cpu", ascending: false });
  return (
    <PageBody>
      <Exhibit title="Sidebar row" note="The chosen row is a wash of the accent by day and its deep tone under white by night, no bar (CO-9).">
        <States states={["enabled", "selected"]}>
          {({ state, selected }) => (
            <View style={{ width: 200, flexDirection: "column", gap: SPACE.xxs }}>
              <SidebarItem
                testID={`sidebar:${state}:glyph`}
                label="Documents"
                glyph={glyphs.SEARCH}
                tileColumn
                badge="12"
                selected={selected || chosen === "documents"}
                onPress={() => setChosen("documents")}
              />
              <SidebarItem
                testID={`sidebar:${state}:tile`}
                label="Battery"
                tile={{ glyph: glyphs.LOCK, tint: toneOf("green", dark).tile }}
                compact
                selected={selected || chosen === "battery"}
                onPress={() => setChosen("battery")}
              />
            </View>
          )}
        </States>
      </Exhibit>
      <Exhibit
        title="Sidebar rail and accessory"
        note="Folded to a 76 rail (the window controls' width), a row is its glyph, named “Name — count” in a tooltip; its own action shows only in the full sidebar (LA-5)."
      >
        <View style={{ flexDirection: "row", gap: SPACE.page, alignItems: "flex-start" }}>
          <View style={{ width: 56, flexDirection: "column", gap: SPACE.xxs }}>
            <SidebarItem
              testID="rail:inbox"
              label="Inbox"
              badge="3"
              glyph={glyphs.INFO}
              rail
              selected={chosen === "inbox"}
              onPress={() => setChosen("inbox")}
            />
            <SidebarItem testID="rail:drive" label="USB drive" glyph={glyphs.LOCK} rail selected={chosen === "drive"} onPress={() => setChosen("drive")} />
          </View>
          <View style={{ width: 200, flexDirection: "column", gap: SPACE.xxs }}>
            <SidebarItem
              testID="accessory:drive"
              label="USB drive"
              glyph={glyphs.LOCK}
              selected={chosen === "drive"}
              onPress={() => setChosen("drive")}
              accessory={<ToolbarButton testID="accessory:eject" glyph={glyphs.CHEVRON_UP} tooltip="Eject" onPress={() => {}} />}
            />
          </View>
        </View>
      </Exhibit>
      <Exhibit title="Table" note="Sortable columns, alternating rows, the one selection look.">
        <View style={{ height: 150, flexDirection: "column" }}>
          <Table
            testID="table:demo"
            columns={COLUMNS}
            rows={sortRows(PROCESSES, COLUMNS, sort)}
            rowKey={(row) => row.name}
            selected={selected}
            onSelect={setSelected}
            sort={sort}
            onSort={setSort}
          />
        </View>
      </Exhibit>
    </PageBody>
  );
}

const SHORTCUTS = ["❖N", "⇧❖Z", "⌃❖Q", "⌥❖Space", "❖⌫", "Esc"] as const;

export function ShortcutsPage() {
  return (
    <PageBody>
      <Exhibit title="Shortcut" note="Keys are drawn, never typed: fonts don't have ❖. Mac order: ⌃ ⌥ ⇧ ❖, then the key.">
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: SPACE.button }}>
          {SHORTCUTS.map((keys) => (
            <Inked key={keys}>{(colors) => <Shortcut keys={keys} color={colors.text} />}</Inked>
          ))}
        </View>
      </Exhibit>
      <Exhibit title="Glyphs" note="@dashios/ui's own, on a 16-unit grid, tinted by the ink they are drawn in.">
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: SPACE.inset }}>
          {Object.entries(glyphs).map(([name, markup]) => (
            // As wide as the longest name (CHEVRON_UP_DOWN), so no name runs past its cell into the card's edge.
            <View key={name} style={{ width: 124, flexDirection: "column", alignItems: "center", gap: SPACE.xs }}>
              <Inked>{(colors) => <Svg markup={markup} size={18} color={colors.text} />}</Inked>
              <Caption>{name}</Caption>
            </View>
          ))}
        </View>
      </Exhibit>
      <Exhibit title="Inline" note="A caption can end in a shortcut.">
        <GroupCaption keys="⌃❖Q">Lock the screen with</GroupCaption>
      </Exhibit>
    </PageBody>
  );
}
