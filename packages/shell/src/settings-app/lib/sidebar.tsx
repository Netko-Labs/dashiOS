/**
 * The sidebar (docs/design.html, "Settings"): its top row is the window's
 * one chrome row on this side, the compositor's window lights and the
 * search field beside them; under it the panes as pills, each with its
 * glyph on a round knob, in the look group and then three plain labels
 * (Connect, This laptop, You). Each pane's glyph sits on a tile of its own
 * colour (SE-18); the chosen pane is the chosen row (CO-9), its tile as it
 * is; Agents shows how many agents wait for you.
 * While the search holds text, the sidebar lists what was found instead
 * (find.ts): each setting once, with its own glyph and its pane's name at
 * the end, the one ↑ and ↓ are on chosen.
 *
 * The panes fit a tall window; a shorter one scrolls the list, and the
 * chosen pane is scrolled into view when it changes (from a link, an agent,
 * or the arrows).
 */

import { Frosted, noResultsMessage, SPACE, TYPE, useControlColors, WindowFocusContext } from "@dashios/ui";
import { type Bounds, ScrollView, Text, useWindowActive, useWindowChrome, View } from "@mirinjs/metal";
import { useContext, useEffect, useRef } from "react";
import { type PaneId, paneColour, paneGroups, SIDEBAR_PANES } from "../../shared/settings/index.ts";
import { SpotContext, scrollFor } from "../spot.tsx";
import type { Found } from "./find.ts";
import { SIDEBAR, topBand } from "./sidebar-measures.ts";
import { GroupLabel, PaneRow } from "./sidebar-pill.tsx";
import { type SearchProps, SidebarSearch } from "./sidebar-search.tsx";

/** What the search found, for the sidebar to list. */
export interface SidebarResults {
  query: string;
  found: readonly Found[];
  /** The result ↑ and ↓ are on. */
  chosen: number;
  onChoose(index: number): void;
}

/** What was found, or that nothing was. */
function Results({ results }: { results: SidebarResults }) {
  const colors = useControlColors();
  if (results.found.length === 0) {
    return (
      <View testID="settings-search-none" style={{ flexShrink: 0, padding: SPACE.inset }}>
        {/* One line: a long query is cut, never its closing quote left alone on a second line (PA-17's words). */}
        <Text numberOfLines={1} style={{ fontSize: TYPE.secondary.size, color: colors.muted }}>
          {noResultsMessage(results.query)}
        </Text>
      </View>
    );
  }
  return (
    <View testID="settings-search-results" accessibilityRole="listbox" style={{ flexDirection: "column", gap: SIDEBAR.rowGap, flexShrink: 0 }}>
      {results.found.map((found, index) => (
        <PaneRow
          key={found.id}
          testID={`found:${found.id}`}
          label={found.label}
          glyph={found.glyph}
          colour={paneColour(found.pane)}
          {...(found.where !== undefined ? { where: found.where } : {})}
          selected={index === results.chosen}
          onPress={() => results.onChoose(index)}
        />
      ))}
    </View>
  );
}

const LIST_ID = "settings-sidebar-list";

interface SidebarProps {
  current: PaneId;
  onSelect: (pane: PaneId) => void;
  shown?: ReadonlySet<PaneId>;
  results?: SidebarResults;
  search: SearchProps;
  /** Agents waiting for you: Agents' count. */
  waiting?: number;
}

/** Keeps the chosen pane in view: scrolled once each time it changes, as soon as it and the list are laid out. */
function useReveal(current: PaneId): { list: { current: Bounds | null }; rows: { current: Map<PaneId, Bounds> }; reveal: () => void } {
  const host = useContext(SpotContext);
  const list = useRef<Bounds | null>(null);
  const rows = useRef(new Map<PaneId, Bounds>());
  const revealed = useRef<PaneId | null>(null);
  const reveal = (): void => {
    const row = rows.current.get(current);
    if (revealed.current === current || !row || !list.current) return;
    revealed.current = current;
    const dy = scrollFor(row, list.current);
    if (dy !== 0) host?.scroll?.(LIST_ID, dy);
  };
  useEffect(reveal);
  return { list, rows, reveal };
}

/** The search field's row: room for the lights before the field; all of it but the field is where the window is grabbed. */
function TopBand({ search }: { search: SearchProps }) {
  const { controls } = useWindowChrome();
  const lights = controls ? Math.max(Math.ceil(controls.x + controls.width) - SIDEBAR.paddingX + 8, 0) : 0;
  const band = topBand(controls);
  return (
    <View
      testID="settings-sidebar-top"
      dragRegion
      style={{
        height: band.row,
        flexShrink: 0,
        flexDirection: "row",
        alignItems: "center",
        paddingLeft: SIDEBAR.paddingX + lights,
        paddingRight: SIDEBAR.paddingX + SPACE.xs,
        marginBottom: SPACE.xxs + band.below,
      }}
    >
      {/* The field is as wide as the row (its box stretches across a column) and on the lights' line at every text size:
          straight in the row its stretch would hold it to the top of a row grown taller than it (D1165). */}
      <View style={{ flex: 1, flexDirection: "column", justifyContent: "center" }}>
        <SidebarSearch search={search} />
      </View>
    </View>
  );
}

/** The sidebar: thick glass while the window has focus, thick's twin without it (GL-2, decisions.md D813). */
export function Sidebar(props: SidebarProps) {
  const focused = useWindowActive();
  return (
    <WindowFocusContext.Provider value={focused}>
      <Frosted
        level="thick"
        solid={!focused}
        testID="settings-sidebar"
        style={{ width: SIDEBAR.width, flexShrink: 0, flexDirection: "column", paddingTop: SIDEBAR.top }}
      >
        <SidebarRows {...props} />
      </Frosted>
    </WindowFocusContext.Provider>
  );
}

function SidebarRows({ current, onSelect, shown, results, search, waiting = 0 }: SidebarProps) {
  const colors = useControlColors();
  const { list, rows, reveal } = useReveal(current);
  return (
    <>
      <TopBand search={search} />
      <ScrollView
        testID={LIST_ID}
        onLayout={(laid) => {
          list.current = laid;
          reveal();
        }}
        style={{ flex: 1, flexDirection: "column", paddingLeft: SIDEBAR.paddingX, paddingRight: SIDEBAR.paddingX, paddingBottom: SIDEBAR.paddingBottom }}
      >
        {results && <Results results={results} />}
        {/* One Tab stop for every pane, entered at the chosen one; ↑ and ↓ choose the pane above or below, across the groups (KB-1). */}
        {!results && (
          <View
            testID="settings-sidebar-panes"
            focusGroup
            selectsOnFocus
            accessibilityRole="listbox"
            style={{ flexDirection: "column", gap: SIDEBAR.rowGap, flexShrink: 0, focusRingColor: colors.focus }}
          >
            {paneGroups(SIDEBAR_PANES.filter((pane) => !pane.optional || shown?.has(pane.id))).flatMap((group) => [
              ...(group.label ? [<GroupLabel key={`label:${group.group}`}>{group.label}</GroupLabel>] : []),
              ...group.panes.map((pane) => (
                <PaneRow
                  key={pane.id}
                  testID={`sidebar:${pane.id}`}
                  label={pane.title}
                  glyph={pane.glyph}
                  colour={pane.colour}
                  selected={pane.id === current}
                  {...(pane.id === "agents" ? { badge: waiting } : {})}
                  onPress={() => onSelect(pane.id)}
                  onLayout={(laid) => {
                    rows.current.set(pane.id, laid);
                    if (pane.id === current) reveal();
                  }}
                />
              )),
            ])}
          </View>
        )}
      </ScrollView>
    </>
  );
}
