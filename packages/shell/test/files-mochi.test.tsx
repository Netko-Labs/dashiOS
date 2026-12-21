// Files beside its Mochi frames (desktop-files-*; decisions.md D1071, D1072, D1073): the status line in the frame's
// words, and the path suggestions lit as a menu's row (LA-4: the accent under white), not a list's wash.

import { expect, test } from "bun:test";
import { Appearance, darkColors, lightColors } from "@dashios/ui";
import { type NativeTransport, render } from "@mirinjs/metal";
import { formatSize, statusLine } from "../src/shared/file-browser/format.ts";
import { SuggestionList } from "../src/shared/file-browser/omnibox-view.tsx";
import { settle } from "./support/time.ts";

test("the status line says the items, what is selected and what is free, as the frame does", () => {
  const free = 212e9;
  expect(statusLine(15, [{}], free)).toBe(`15 items, 1 selected · ${formatSize(free)} free`);
  expect(statusLine(15, [], free)).toBe(`15 items · ${formatSize(free)} free`);
  expect(statusLine(1, [], null)).toBe("1 item");
  expect(statusLine(3, [{}, {}], null)).toBe("3 items, 2 selected");
});

test("a picked suggestion is the menu's lit row: the accent under white, by day and by night", async () => {
  for (const [dark, colors] of [
    [false, lightColors],
    [true, darkColors],
  ] as const) {
    let last = "";
    const transport: NativeTransport = { send: (sent) => void (last = sent), onEvent() {}, onClose() {}, simulate() {}, close() {} };
    const suggestions = {
      bounds: { x: 0, y: 0, width: 300, height: 28 },
      items: ["/home/alexk/Documents/", "/home/alexk/Downloads/"],
      highlighted: 1,
      pick() {},
    };
    const root = render(
      <Appearance dark={dark}>
        <SuggestionList suggestions={suggestions} home="/home/alexk" />
      </Appearance>,
      transport,
    );
    await settle();
    const picked = JSON.stringify(findById(JSON.parse(last), root.nodeId("omnibox:suggestion:1") ?? ""));
    expect(picked).toContain(`"background":"${colors.selection}"`);
    expect(picked).toContain(`"color":"${colors.onAccent}"`);
    const other = JSON.stringify(findById(JSON.parse(last), root.nodeId("omnibox:suggestion:0") ?? ""));
    expect(other).not.toContain(`"background":"${colors.selection}"`);
    root.unmount();
  }
});

function findById(node: unknown, id: string): unknown {
  if (typeof node !== "object" || node === null) return null;
  const { props, children } = node as { props?: { id?: string }; children?: unknown[] };
  if (props?.id === id) return node;
  for (const child of children ?? []) {
    const found = findById(child, id);
    if (found) return found;
  }
  return null;
}
