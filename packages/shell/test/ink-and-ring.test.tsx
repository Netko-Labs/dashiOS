import { expect, test } from "bun:test";
import { Appearance, Button, contrastRatio, DARK_CONTROLS, darkColors, LIGHT_CONTROLS, LOGIN_FOCUS_RING, lightColors } from "@dashi/ui";
import { type NativeEvent, type NativeTransport, render, View } from "@mirinjs/metal";
import { ConfirmSheet } from "../src/menus/lib/power-sheets.tsx";
import { settle } from "./support/time.ts";

// One lavender ring and the accent's primary buttons (docs/design.html KB-2,
// UI-8; decisions.md D833): the shell's own palette and its sheets take
// @dashi/ui's ring and its Button, and the one that goes ahead is the accent
// under white, by night its deep tone (CO-14).

function fakeHost(): { transport: NativeTransport; last: () => string } {
  const trees: string[] = [];
  const transport: NativeTransport = {
    send: (tree) => trees.push(tree),
    onEvent: (_listener: (event: NativeEvent) => void) => {},
    onClose() {},
    simulate() {},
    close() {},
  };
  return { transport, last: () => trees.at(-1) ?? "" };
}

test("Control Center's and Settings' ring is @dashi/ui's lavender, 3:1 on their grounds, Light and Dark", () => {
  expect(LIGHT_CONTROLS.focus).toBe(lightColors.focusRing);
  expect(DARK_CONTROLS.focus).toBe(darkColors.focusRing);
  expect(LOGIN_FOCUS_RING).toBe(darkColors.focusRing);
  expect([lightColors.focusRing, darkColors.focusRing]).toEqual(["#8079FF", "#B2BDFF"]);
  for (const palette of [LIGHT_CONTROLS, DARK_CONTROLS]) {
    const grounds = [palette.surface, palette.off, palette.window, palette.chip, ...(palette === DARK_CONTROLS ? [palette.sidebar] : [])];
    expect(grounds.filter((ground) => contrastRatio(palette.focus, ground) < 3)).toEqual([]);
  }
  // By day Settings' sidebar without glass is the thick glass's twin, where lavender's Light tone is 2.82:1 (D863).
  expect(contrastRatio(LIGHT_CONTROLS.focus, LIGHT_CONTROLS.sidebar)).toBeGreaterThan(2.8);
});

test("a pill's primary is the accent under white, AA at rest, under the pointer and held (D833)", () => {
  for (const colors of [lightColors, darkColors]) {
    for (const fill of [colors.primary, colors.primaryHover, colors.primaryPressed]) expect(contrastRatio(colors.onPrimary, fill)).toBeGreaterThanOrEqual(4.5);
  }
});

test("a shell sheet's go-ahead is the kit's accent Button, Light and Dark", async () => {
  for (const [dark, colors] of [
    [false, lightColors],
    [true, darkColors],
  ] as const) {
    const host = fakeHost();
    const root = render(
      <Appearance dark={dark}>
        <View>
          <ConfirmSheet what="restart" onConfirm={() => {}} onCancel={() => {}} />
          <Button look="panel" label="Continue" primary testID="pill" onPress={() => {}} />
        </View>
      </Appearance>,
      host.transport,
    );
    await settle();
    const frame = host.last();
    expect(frame.split(`"background":"${colors.primary}"`).length - 1).toBeGreaterThanOrEqual(1);
    expect(frame).toContain(`"hoverBackground":"${colors.primaryHover}"`);
    expect(frame).toContain(`"color":"${colors.onPrimary}"`);
    root.unmount();
  }
});
