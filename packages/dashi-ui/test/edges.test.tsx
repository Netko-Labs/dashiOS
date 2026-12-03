// Controls keep a 3:1 edge (D1161, CO-6): every switch hollow when off, a slider's track outlined and filled with
// ink by day, a segmented track and a search field edged; and Increase contrast gives tiles one too (D1162).
import { expect, test } from "bun:test";
import { View } from "@mirinjs/metal";
import { SEARCH } from "../src/glyphs.ts";
import { TRACK_EDGE } from "../src/panel/parts.tsx";
import { SliderTile } from "../src/panel/slider-tile.tsx";
import { WideTile } from "../src/panel/tiles.tsx";
import { SearchField } from "../src/search-field.tsx";
import { Segmented } from "../src/segmented.tsx";
import { INKS_SWITCH, PANEL_SWITCH, SWITCH, SWITCH_MARK, Switch } from "../src/switch.tsx";
import { Appearance, setAppearanceSource } from "../src/theme/appearance.ts";
import { CLEAR } from "../src/theme/colors.ts";
import { contrastRatio } from "../src/theme/contrast.ts";
import { DARK_CONTROLS, LIGHT_CONTROLS } from "../src/theme/controls.ts";
import { darkColors, lightColors } from "../src/theme/palette.ts";
import { RISTRETTO_NEUTRALS } from "../src/theme/ristretto.ts";
import { noop } from "./support/controls-view.ts";
import { fakeClockEachTest } from "./support/time.ts";
import { sent } from "./support/tree.ts";

fakeClockEachTest();

const look = (testID: string, on: boolean) => ({ testID, title: "Wi-Fi", detail: "Home", glyph: SEARCH, on, colour: "sapphire" as const });

test("Switch: the panel look is 46 × 28; off, every look is hollow, an outline and a knob in the sub (D1161); on is the one on in both looks", async () => {
  for (const dark of [false, true]) {
    const colors = dark ? darkColors : lightColors;
    const { node, root } = await sent(
      <Appearance dark={dark}>
        <View>
          <Switch testID="window" on label="Wi-Fi" onChange={noop} />
          <Switch testID="window-off" on={false} label="Wi-Fi" onChange={noop} />
          <Switch testID="panel-on" look="panel" on label="Bluetooth" onChange={noop} />
          <Switch testID="panel-off" look="panel" on={false} label="Night Shift" onChange={noop} />
        </View>
      </Appearance>,
    );
    expect(node("window")?.props).toMatchObject({ background: colors.selection, access: { role: "switch", label: "Wi-Fi", checked: true } });
    expect(node("panel-on")?.props).toMatchObject({ width: PANEL_SWITCH.width, height: PANEL_SWITCH.height, background: colors.selection });
    expect(node("panel-on")?.props.borderWidth).toBeUndefined();
    for (const [id, edge] of [
      ["panel-off", PANEL_SWITCH.edge],
      ["window-off", SWITCH.edge],
    ] as const) {
      expect(node(id)?.props).toMatchObject({ background: CLEAR, borderWidth: edge, borderColor: colors.textMuted });
      // The knob takes the outline's colour, and holds 3:1 on the card and on the window, by day and by night.
      expect(JSON.stringify(node(id))).toContain(`"background":"${colors.textMuted}"`);
      const grounds = RISTRETTO_NEUTRALS[dark ? "dark" : "light"];
      for (const ground of [grounds.card, grounds.window]) expect(contrastRatio(colors.textMuted, ground)).toBeGreaterThanOrEqual(3);
    }
    root.unmount();
  }
});

test("Switch: the inks look is the widget area's, 36 × 20, on in the accent as every kit control (CO-11), off hollow (D1161)", async () => {
  const { node, root } = await sent(
    <View>
      <Switch testID="inks-on" look="inks" on label="May go on air" onChange={noop} />
      <Switch testID="inks-off" look="inks" on={false} label="May go on air" onChange={noop} />
    </View>,
  );
  expect(node("inks-on")?.props).toMatchObject({ width: INKS_SWITCH.width, height: INKS_SWITCH.height, background: lightColors.selection });
  expect(node("inks-on")?.props).toMatchObject({ access: { role: "switch", label: "May go on air", checked: true }, focusable: true });
  expect(node("inks-off")?.props).toMatchObject({ background: CLEAR, borderWidth: INKS_SWITCH.edge, borderColor: lightColors.textMuted });
  root.unmount();
});

test("a segmented track and a search field keep a 3:1 control edge, in both looks (D1161, CO-6)", async () => {
  const options = [
    { value: "a", label: "One" },
    { value: "b", label: "Two" },
  ];
  const { node, json, root } = await sent(
    <View>
      <Segmented testID="window-seg" options={options} value="a" onChange={noop} />
      <Segmented testID="panel-seg" look="panel" options={options} value="a" onChange={noop} />
      <SearchField testID="search" value="" onChangeText={noop} placeholder="Search" />
    </View>,
  );
  for (const id of ["window-seg", "panel-seg"]) expect(node(id)?.props).toMatchObject({ borderWidth: 1, borderColor: lightColors.controlEdge });
  expect(node("search")?.props.borderColor).toBe(lightColors.controlEdge);
  expect(json()).toContain(`"focusBorderColor":"${lightColors.focusRing}"`);
  expect(contrastRatio(lightColors.controlEdge, RISTRETTO_NEUTRALS.light.card)).toBeGreaterThanOrEqual(3);
  root.unmount();
});

test("a slider keeps a 3:1 edge round its whole track and fills with the text's ink by day, milk by night (D1161)", async () => {
  for (const dark of [false, true]) {
    const { node, json, root } = await sent(
      <Appearance dark={dark}>
        <View>
          <SliderTile
            look={{ testID: "flat", title: "Sound", glyph: SEARCH, level: 0.42, value: "42%", width: 320, height: 64 }}
            standing={false}
            onLevel={noop}
          />
        </View>
      </Appearance>,
    );
    const colors = dark ? DARK_CONTROLS : LIGHT_CONTROLS;
    expect(node("flat-fill")?.props.background).toBe(dark ? colors.fill : LIGHT_CONTROLS.text);
    // Off glass the edge is the control edge, which holds 3:1 on the panel's ground.
    const edge = (dark ? darkColors : lightColors).controlEdge;
    expect(json()).toContain(`"borderWidth":${TRACK_EDGE},"borderColor":"${edge}"`);
    root.unmount();
  }
  // By day the fill's words and glyph are white on the ink: 4.5:1 and more.
  expect(contrastRatio(LIGHT_CONTROLS.fillInk, LIGHT_CONTROLS.fill)).toBeGreaterThanOrEqual(4.5);
  expect(contrastRatio(DARK_CONTROLS.fillInk, DARK_CONTROLS.fill)).toBeGreaterThanOrEqual(4.5);
});

test("Increase contrast gives a tile a 3:1 edge: the control edge for its hairline (D1162)", async () => {
  setAppearanceSource({ subscribe: () => () => {}, isDark: () => false, increaseContrast: () => true });
  try {
    const { node, root } = await sent(<WideTile look={look("contrast", true)} onToggle={noop} />);
    expect(node("contrast")?.props.borderColor).toBe(lightColors.controlEdge);
    expect(contrastRatio(lightColors.controlEdge, LIGHT_CONTROLS.surface)).toBeGreaterThanOrEqual(3);
    root.unmount();
  } finally {
    setAppearanceSource({ subscribe: () => () => {}, isDark: () => false });
  }
  const { node, root } = await sent(<WideTile look={look("plain", true)} onToggle={noop} />);
  expect(node("plain")?.props.borderColor).toBe(LIGHT_CONTROLS.tileEdge);
  root.unmount();
});

test("Add words and shapes: every switch shows its mark, a bar when on and a ring when off (D1164)", async () => {
  setAppearanceSource({ subscribe: () => () => {}, isDark: () => false, wordsAndShapes: () => true });
  try {
    const { node, root } = await sent(
      <View>
        <Switch testID="on" on label="Wi-Fi" onChange={noop} />
        <Switch testID="off" look="panel" on={false} label="Wi-Fi" onChange={noop} />
      </View>,
    );
    // On, a bar 1.5 wide in the room left of the knob, in the on ink; off, a ring in the outline's colour.
    const on = (node("on")?.children ?? []).filter((child) => typeof child !== "string" && child.props.absolute === true);
    expect(on.map((child) => (typeof child === "string" ? null : child.props))).toMatchObject([{ width: SWITCH_MARK.bar, background: "#FFFFFF" }]);
    const off = (node("off")?.children ?? []).filter((child) => typeof child !== "string" && child.props.absolute === true);
    expect(off.map((child) => (typeof child === "string" ? null : child.props))).toMatchObject([
      { borderWidth: SWITCH_MARK.line, borderColor: LIGHT_CONTROLS.muted },
    ]);
    root.unmount();
  } finally {
    setAppearanceSource({ subscribe: () => () => {}, isDark: () => false });
  }
  const { node, root } = await sent(<Switch testID="plain" on label="Wi-Fi" onChange={noop} />);
  expect((node("plain")?.children ?? []).length).toBe(1);
  root.unmount();
});
