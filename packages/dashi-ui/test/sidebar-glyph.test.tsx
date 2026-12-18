// A sidebar's glyphs (design.html CO-2, the Files frames; decisions.md D1071): the accent's ink while the window has
// focus (by day its ink, by night its Dark tone), the sub without it, and the chosen row's words' colour on it.

import { expect, test } from "bun:test";
import { render } from "@mirinjs/metal";
import { SidebarItem } from "../src/sidebar.tsx";
import { Appearance, darkColors, lightColors, RISTRETTO, WindowFocusContext } from "../src/theme/index.ts";
import { fakeHost } from "./host.ts";
import { settle } from "./support/time.ts";

/** The colour the row's glyph is drawn in. */
async function glyphInk(dark: boolean, focused: boolean, selected = false): Promise<unknown> {
  const host = fakeHost();
  const root = render(
    <Appearance dark={dark}>
      <WindowFocusContext.Provider value={focused}>
        <SidebarItem testID="row" label="Documents" selected={selected} onPress={() => {}} glyph="<svg/>" />
      </WindowFocusContext.Provider>
    </Appearance>,
    host.transport,
  );
  await settle();
  const found = /"markup":"<svg\/>"[^}]*"color":"(#[0-9A-Fa-f]+)"|"color":"(#[0-9A-Fa-f]+)"[^}]*"markup":"<svg\/>"/.exec(host.last());
  root.unmount();
  return found?.[1] ?? found?.[2];
}

test("at rest a focused window's sidebar glyph is the accent's ink; without focus, the sub", async () => {
  expect(await glyphInk(false, true)).toBe(RISTRETTO.mauve.ink.light);
  expect(await glyphInk(true, true)).toBe(RISTRETTO.mauve.dark);
  expect(await glyphInk(false, false)).toBe(lightColors.textMuted);
  expect(await glyphInk(true, false)).toBe(darkColors.textMuted);
});

test("on the chosen row the glyph is its words' colour: the text on the wash by day, white on the deep tone by night", async () => {
  expect(await glyphInk(false, true, true)).toBe(lightColors.onSelection);
  expect(await glyphInk(true, true, true)).toBe(darkColors.onSelection);
});
