import { expect, test } from "bun:test";
import { render, Text } from "@mirinjs/metal";
import type { ReactElement } from "react";
import { MENU } from "../src/menu-place.ts";
import { MenuIcons } from "../src/menu-row.tsx";
import { type MenuEntry, type MenuItem, MenuList } from "../src/popup-menu.tsx";
import { lightColors } from "../src/theme/palette.ts";
import { fakeHost } from "./host.ts";
import { settle } from "./support/time.ts";

// v10 menus, mockup 4 and 5: Open With's rows lead with each app's icon as the Dock draws it (the kit's
// `Image` can't read a `.dashicon`, so the window gives the drawing, MenuIcons; D1790), and a disabled
// Remove… says "Part of Dashi" where a key hint goes, in its ink (D1791).

/** The tree the host was sent, and the testIDs drawn among `asked`. */
async function drawn(element: ReactElement, asked: string[] = []): Promise<{ tree: string; shown: string[] }> {
  const host = fakeHost();
  const root = render(element, host.transport);
  await settle();
  const tree = host.last();
  const shown = asked.filter((testID) => root.nodeId(testID) !== undefined);
  root.unmount();
  return { tree, shown };
}

const openWith: MenuEntry[] = [
  { label: "Preview (default)", icon: "/icons/preview.dashicon", onPress: () => {} },
  { label: "Helium", icon: "/i/helium.png", onPress: () => {} },
  { type: "separator" },
  { label: "Other…", onPress: () => {} },
];

test("a row's icon is drawn by the window's MenuIcons at the glyph's 16; every row keeps the column", async () => {
  const asked: Array<[string, number]> = [];
  const drawIcon = (path: string, size: number) => {
    asked.push([path, size]);
    return <Text>{`icon:${path}`}</Text>;
  };
  const { tree, shown } = await drawn(
    <MenuIcons.Provider value={drawIcon}>
      <MenuList testID="m" items={openWith} />
    </MenuIcons.Provider>,
    ["m:Other…:glyph"],
  );
  expect(asked).toContainEqual(["/icons/preview.dashicon", MENU.glyph]);
  expect(asked).toContainEqual(["/i/helium.png", MENU.glyph]);
  expect(tree).toContain("icon:/icons/preview.dashicon");
  // Other… has no icon, but keeps the column, so its label lines up.
  expect(shown).toEqual(["m:Other…:glyph"]);
});

test("without MenuIcons the row draws the file as a picture, as before", async () => {
  const { tree } = await drawn(<MenuList testID="m" items={openWith} />);
  expect(tree).toContain("/i/helium.png");
});

test("a disabled row's detail sits at its right in the key hint's ink; never lit", async () => {
  const items: MenuEntry[] = [
    { label: "Copy ID", keys: "❖C", onPress: () => {} },
    { label: "Remove…", onPress: () => {}, disabled: true, detail: "Part of Dashi" },
  ];
  const { tree, shown } = await drawn(<MenuList testID="m" items={items} lit={1} />, ["m:Remove…:detail"]);
  expect(shown).toEqual(["m:Remove…:detail"]);
  expect(tree).toContain(`{"color":"${lightColors.textDisabled}","size":13,"truncate":true},"children":["Part of Dashi"]`);
  expect(tree).not.toContain(`"background":"${lightColors.selection}"`);
});

test("the type takes keys or a detail, never both", () => {
  const keys: MenuItem = { label: "Copy", keys: "❖C", onPress: () => {} };
  const detail: MenuItem = { label: "Remove…", detail: "Part of Dashi", disabled: true, onPress: () => {} };
  // @ts-expect-error: a row says one thing at its right.
  const both: MenuItem = { label: "Remove…", keys: "⌫", detail: "Part of Dashi", onPress: () => {} };
  expect([keys, detail, both].length).toBe(3);
});
