/**
 * The kit's keycap (UI-19): the keys drawn with the shortcut's glyphs on a small key, quiet at a row's end, lit on the
 * chosen row, raised over something else (regular glass's solid twin under it, the sm shadow); it grows with its keys.
 */

import { expect, test } from "bun:test";
import { render } from "@mirinjs/metal";
import type { ReactElement } from "react";
import { KEYCAP, Keycap } from "../src/keycap.tsx";
import { Appearance } from "../src/theme/appearance.ts";
import { darkColors, lightColors } from "../src/theme/palette.ts";
import { fakeHost } from "./host.ts";
import { settle } from "./support/time.ts";

interface Node {
  props?: Record<string, unknown>;
  children?: Node[];
}
const all = (node: Node): Node[] => [node, ...(node.children ?? []).flatMap(all)];

async function drawn(element: ReactElement) {
  const host = fakeHost();
  const root = render(element, host.transport);
  await settle();
  const nodes = all(JSON.parse(host.last()) as Node);
  const cap = nodes.find((node) => node.props?.id === root.nodeId("cap"));
  root.unmount();
  return { cap, tree: host.last() };
}

test("quiet: the sub's glyphs on no fill, a hairline of the separator, 18 tall, radius 5", async () => {
  const { cap, tree } = await drawn(<Keycap testID="cap" keys="⌥2" />);
  expect(cap?.props).toMatchObject({ height: KEYCAP.height, cornerRadius: KEYCAP.radius, borderWidth: 1, borderColor: lightColors.separator });
  expect(cap?.props?.background).toBeUndefined();
  // ⌥ is a glyph, never the font's; the 2 is words.
  expect(tree).toContain('"2"');
  expect(tree).toContain(lightColors.textMuted);
});

test("raised: regular glass's twin under the text's words, with the sm shadow, in both modes", async () => {
  for (const dark of [false, true]) {
    const { cap, tree } = await drawn(
      <Appearance dark={dark}>
        <Keycap testID="cap" keys="⇧❖N" tone="raised" />
      </Appearance>,
    );
    expect(cap?.props?.background).toBeDefined();
    expect(cap?.props?.shadow).toBeDefined();
    expect(tree).toContain((dark ? darkColors : lightColors).text);
  }
});

test("lit: the chosen row's words; a bigger key grows its cap", async () => {
  const { tree } = await drawn(<Keycap testID="cap" keys="↩" tone="lit" />);
  expect(tree).toContain(lightColors.onSelection);
  const { cap } = await drawn(<Keycap testID="cap" keys="⌥1" size={KEYCAP.size * 2} />);
  expect(cap?.props?.height).toBe(KEYCAP.height * 2);
});
