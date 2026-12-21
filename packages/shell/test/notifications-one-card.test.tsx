// One notification card (NO-1, NO-2; SH-34, CD-29): the banner is regular glass, radius 18, shadow xl; its lead is
// the app's symbolic glyph in the app's own colour on a quiet 34 disc (IC-7, CO-17, D1006), a quiet line's in the
// text, another maker's app its picture; its actions the kit's small Buttons, named for screen readers.
import { expect, test } from "bun:test";
import { Appearance, DARK_CONTROLS, darkColors, GLASS, LIGHT_CONTROLS, lightColors, toneOf } from "@dashios/ui";
import { type NativeTransport, render, View } from "@mirinjs/metal";
import { Banner } from "../src/notifications/lib/banner.tsx";
import { NOTE_CARD, NoteGlyph } from "../src/notifications/lib/card.tsx";
import { NotificationStore } from "../src/notifications/store.ts";
import { dashiconPath } from "../src/shared/icons/index.ts";
import { settle } from "./support/time.ts";

interface Node {
  props?: Record<string, unknown>;
  children?: Node[];
}

const all = (node: Node): Node[] => [node, ...(node.children ?? []).flatMap(all)];

test("a banner is the one card on regular glass: 356 wide, radius 18, shadow xl, its lead a 34 disc, its actions small kit Buttons (NO-5, NO-6)", async () => {
  const store = new NotificationStore({ schedule: () => () => {} });
  const id = store.notify({
    appName: "Mail",
    appIcon: "",
    summary: "Alex Kim",
    body: "Lunch at one?",
    actions: [
      { key: "default", label: "" },
      { key: "reply", label: "Reply" },
    ],
    urgency: "normal",
    expireTimeout: -1,
    imagePath: "",
    desktopEntry: "",
    category: "",
    transient: false,
    resident: false,
  });
  const trees: string[] = [];
  const transport: NativeTransport = { send: (tree) => trees.push(tree), onEvent() {}, onClose() {}, simulate() {}, close() {} };
  const root = render(<Banner store={store} id={id} />, transport);
  await settle();
  const nodes = all(JSON.parse(trees.at(-1) ?? "{}") as Node);
  const byTest = (testID: string) => nodes.find((node) => node.props?.id === root.nodeId(testID));
  expect(byTest("banner")?.props).toMatchObject({ width: 356, cornerRadius: 18, shadow: "xl", background: GLASS.levels.regular.light.solid });
  expect(NOTE_CARD).toMatchObject({ padding: 12, icon: 34, glyph: 18 });
  // Dashi's own icon (here the generic one) is its symbolic glyph on the quiet disc.
  expect(byTest("note-glyph")?.props).toMatchObject({ width: 34, height: 34, cornerRadius: 17, background: LIGHT_CONTROLS.well });
  expect(byTest("banner-action:reply")?.props).toMatchObject({ height: 24, focusable: true, access: { role: "button", label: "Reply" } });
  root.unmount();
});

test("the lead: Dashi's app in its own colour, by day and by night; a quiet line in the text; another app its picture", async () => {
  for (const dark of [false, true]) {
    const trees: string[] = [];
    const transport: NativeTransport = { send: (tree) => trees.push(tree), onEvent() {}, onClose() {}, simulate() {}, close() {} };
    const root = render(
      <Appearance dark={dark}>
        <View>
          <NoteGlyph source={dashiconPath("files")} />
          <NoteGlyph source={dashiconPath("keep-awake")} quiet />
          <NoteGlyph source="/usr/share/icons/hicolor/48x48/apps/firefox.png" />
        </View>
      </Appearance>,
      transport,
    );
    await settle();
    const nodes = all(JSON.parse(trees.at(-1) ?? "{}") as Node);
    const glyphs = nodes.filter((node) => typeof node.props?.markup === "string").map((node) => node.props?.color);
    expect([dark, glyphs]).toEqual([dark, [toneOf("blue", dark).glyph, (dark ? darkColors : lightColors).text]]);
    const discs = nodes.filter((node) => node.props?.background === (dark ? DARK_CONTROLS : LIGHT_CONTROLS).well);
    expect(discs).toHaveLength(2);
    root.unmount();
  }
  // By day a pale colour's glyph is walked to 3:1 on white; by night it is its Dark tone.
  expect(toneOf("sky", false).glyph).not.toBe(toneOf("sky", false).mark);
  expect(toneOf("blue", false).glyph).toBe(toneOf("blue", false).mark);
  expect(toneOf("sky", true).glyph).toBe(toneOf("sky", true).mark);
});
