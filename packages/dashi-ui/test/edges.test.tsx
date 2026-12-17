// Controls by default and under Increase contrast (D1161, D1162, D1250): by default the Mochi frames' look (an off
// switch a filled track under a white knob, a slider filled white by day, no outline on a slider, a segmented track or a
// search field); under Increase contrast every switch hollow when off, a slider's track outlined and filled with ink by
// day, a segmented track and a search field edged, and tiles a 3:1 edge.
import { afterEach, expect, test } from "bun:test";
import { View } from "@mirinjs/metal";
import { SEARCH } from "../src/glyphs.ts";
import { TRACK_EDGE } from "../src/panel/parts.tsx";
import { SliderTile } from "../src/panel/slider-tile.tsx";
import { WideTile } from "../src/panel/tiles.tsx";
import { SearchField } from "../src/search-field.tsx";
import { Segmented } from "../src/segmented.tsx";
import { INKS_SWITCH, PANEL_SWITCH, SWITCH, SWITCH_MARK, Switch } from "../src/switch.tsx";
import { Appearance, type AppearanceSource, setAppearanceSource } from "../src/theme/appearance.ts";
import { CLEAR, KNOB } from "../src/theme/colors.ts";
import { contrastRatio } from "../src/theme/contrast.ts";
import { DARK_CONTROLS, LIGHT_CONTROLS } from "../src/theme/controls.ts";
import { darkColors, lightColors } from "../src/theme/palette.ts";
import { RISTRETTO_NEUTRALS } from "../src/theme/ristretto.ts";
import { noop } from "./support/controls-view.ts";
import { fakeClockEachTest } from "./support/time.ts";
import { sent } from "./support/tree.ts";

fakeClockEachTest();

const PLAIN: AppearanceSource = { subscribe: () => () => {}, isDark: () => false };
const CONTRAST: AppearanceSource = { ...PLAIN, increaseContrast: () => true };

afterEach(() => setAppearanceSource(PLAIN));

const look = (testID: string, on: boolean) => ({ testID, title: "Wi-Fi", detail: "Home", glyph: SEARCH, on, colour: "sapphire" as const });

const switches = (dark: boolean) => (
  <Appearance dark={dark}>
    <View>
      <Switch testID="window" on label="Wi-Fi" onChange={noop} />
      <Switch testID="window-off" on={false} label="Wi-Fi" onChange={noop} />
      <Switch testID="panel-on" look="panel" on label="Bluetooth" onChange={noop} />
      <Switch testID="panel-off" look="panel" on={false} label="Night Shift" onChange={noop} />
    </View>
  </Appearance>
);

test("Switch: by default off is the frames' filled track under a white knob (D1076, D1250); on is the one on in both looks", async () => {
  for (const dark of [false, true]) {
    const colors = dark ? darkColors : lightColors;
    const { node, root } = await sent(switches(dark));
    expect(node("window")?.props).toMatchObject({ background: colors.selection, access: { role: "switch", label: "Wi-Fi", checked: true } });
    expect(node("panel-on")?.props).toMatchObject({ width: PANEL_SWITCH.width, height: PANEL_SWITCH.height, background: colors.selection });
    expect(node("panel-on")?.props.borderWidth).toBeUndefined();
    for (const id of ["panel-off", "window-off"]) {
      expect(node(id)?.props.background).toBe(colors.track);
      expect(node(id)?.props.borderWidth).toBeUndefined();
      expect(JSON.stringify(node(id))).toContain(`"background":"${KNOB}"`);
    }
    root.unmount();
  }
});

test("Switch: under Increase contrast off is hollow in every look, an outline and a knob in the sub that hold 3:1 (D1161, D1250)", async () => {
  setAppearanceSource(CONTRAST);
  for (const dark of [false, true]) {
    const colors = dark ? darkColors : lightColors;
    const { node, root } = await sent(switches(dark));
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

test("Switch: the inks look is the widget area's, 36 × 20, on in the accent (CO-11); off on the line, hollow under Increase contrast", async () => {
  const inks = (
    <View>
      <Switch testID="inks-on" look="inks" on label="May go on air" onChange={noop} />
      <Switch testID="inks-off" look="inks" on={false} label="May go on air" onChange={noop} />
    </View>
  );
  const plain = await sent(inks);
  expect(plain.node("inks-on")?.props).toMatchObject({ width: INKS_SWITCH.width, height: INKS_SWITCH.height, background: lightColors.selection });
  expect(plain.node("inks-on")?.props).toMatchObject({ access: { role: "switch", label: "May go on air", checked: true }, focusable: true });
  expect(plain.node("inks-off")?.props.background).toBe(lightColors.separator);
  plain.root.unmount();
  setAppearanceSource(CONTRAST);
  const contrast = await sent(inks);
  expect(contrast.node("inks-off")?.props).toMatchObject({ background: CLEAR, borderWidth: INKS_SWITCH.edge, borderColor: lightColors.textMuted });
  contrast.root.unmount();
});

test("a segmented track and a search field keep a 3:1 control edge only under Increase contrast (D1161, D1250, CO-6)", async () => {
  const options = [
    { value: "a", label: "One" },
    { value: "b", label: "Two" },
  ];
  const fields = (
    <View>
      <Segmented testID="window-seg" options={options} value="a" onChange={noop} />
      <Segmented testID="panel-seg" look="panel" options={options} value="a" onChange={noop} />
      <SearchField testID="search" value="" onChangeText={noop} placeholder="Search" />
    </View>
  );
  const plain = await sent(fields);
  for (const id of ["window-seg", "panel-seg"]) expect(plain.node(id)?.props.borderWidth).toBeUndefined();
  expect(plain.node("search")?.props.borderColor).toBe(CLEAR);
  expect(plain.json()).toContain(`"focusBorderColor":"${lightColors.focusRing}"`);
  plain.root.unmount();
  setAppearanceSource(CONTRAST);
  const contrast = await sent(fields);
  for (const id of ["window-seg", "panel-seg"]) expect(contrast.node(id)?.props).toMatchObject({ borderWidth: 1, borderColor: lightColors.controlEdge });
  expect(contrast.node("search")?.props.borderColor).toBe(lightColors.controlEdge);
  expect(contrast.json()).toContain(`"focusBorderColor":"${lightColors.focusRing}"`);
  expect(contrastRatio(lightColors.controlEdge, RISTRETTO_NEUTRALS.light.card)).toBeGreaterThanOrEqual(3);
  contrast.root.unmount();
});

const slider = (dark: boolean) => (
  <Appearance dark={dark}>
    <View>
      <SliderTile look={{ testID: "flat", title: "Sound", glyph: SEARCH, level: 0.42, value: "42%", width: 320, height: 64 }} standing={false} onLevel={noop} />
    </View>
  </Appearance>
);

test("a slider by default: the frames' track, no outline, filled white by day and milk by night (D841, D1250)", async () => {
  for (const dark of [false, true]) {
    const { node, json, root } = await sent(slider(dark));
    expect(node("flat-fill")?.props.background).toBe((dark ? DARK_CONTROLS : LIGHT_CONTROLS).fill);
    expect(json()).not.toContain(`"borderWidth":${TRACK_EDGE},"borderColor"`);
    root.unmount();
  }
  expect(LIGHT_CONTROLS.fill).toBe(KNOB);
});

test("a slider under Increase contrast keeps a 3:1 edge round its whole track and fills with the text's ink by day (D1161, D1250)", async () => {
  setAppearanceSource(CONTRAST);
  for (const dark of [false, true]) {
    const { node, json, root } = await sent(slider(dark));
    expect(node("flat-fill")?.props.background).toBe(dark ? DARK_CONTROLS.fill : LIGHT_CONTROLS.text);
    // Off glass the edge is the control edge, which holds 3:1 on the panel's ground.
    const edge = (dark ? darkColors : lightColors).controlEdge;
    expect(json()).toContain(`"borderWidth":${TRACK_EDGE},"borderColor":"${edge}"`);
    root.unmount();
  }
  // By day the fill's words and glyph are white on the ink: 4.5:1 and more; by night the day's text on milk.
  expect(contrastRatio(KNOB, LIGHT_CONTROLS.text)).toBeGreaterThanOrEqual(4.5);
  expect(contrastRatio(DARK_CONTROLS.fillInk, DARK_CONTROLS.fill)).toBeGreaterThanOrEqual(4.5);
});

test("Increase contrast gives a tile a 3:1 edge: the control edge for its hairline (D1162)", async () => {
  setAppearanceSource(CONTRAST);
  const contrast = await sent(<WideTile look={look("contrast", true)} onToggle={noop} />);
  expect(contrast.node("contrast")?.props.borderColor).toBe(lightColors.controlEdge);
  expect(contrastRatio(lightColors.controlEdge, LIGHT_CONTROLS.surface)).toBeGreaterThanOrEqual(3);
  contrast.root.unmount();
  setAppearanceSource(PLAIN);
  const { node, root } = await sent(<WideTile look={look("plain", true)} onToggle={noop} />);
  expect(node("plain")?.props.borderColor).toBe(LIGHT_CONTROLS.tileEdge);
  root.unmount();
});

/** The marks a switch draws over its track: the views laid absolutely inside it. */
const marks = (children: readonly unknown[] | undefined) =>
  (children ?? [])
    .flatMap((child) => (typeof child === "object" && child !== null && "props" in child ? [child.props as Record<string, unknown>] : []))
    .filter((props) => props.absolute === true);

test("Add words and shapes: every switch shows its mark, a bar when on and a ring when off, inside whatever edge it wears (D1164, D1250)", async () => {
  setAppearanceSource({ ...PLAIN, wordsAndShapes: () => true });
  const { node, root } = await sent(
    <View>
      <Switch testID="on" on label="Wi-Fi" onChange={noop} />
      <Switch testID="off" look="panel" on={false} label="Wi-Fi" onChange={noop} />
    </View>,
  );
  // On, a bar 1.5 wide in the room left of the knob, in the on ink; off, a ring in the sub, on the frames' filled track.
  expect(marks(node("on")?.children)).toMatchObject([{ width: SWITCH_MARK.bar, background: "#FFFFFF" }]);
  const ring = PANEL_SWITCH.height * SWITCH_MARK.ring;
  const room = PANEL_SWITCH.width - 2 * PANEL_SWITCH.inset - PANEL_SWITCH.knob;
  const left = PANEL_SWITCH.inset + PANEL_SWITCH.knob + (room - ring) / 2;
  expect(marks(node("off")?.children)).toMatchObject([{ borderWidth: SWITCH_MARK.line, borderColor: LIGHT_CONTROLS.muted, left }]);
  root.unmount();
  // Hollow (Increase contrast), the ring sits inside the outline: the outline's width comes off its place.
  setAppearanceSource({ ...CONTRAST, wordsAndShapes: () => true });
  const hollow = await sent(<Switch testID="hollow" look="panel" on={false} label="Wi-Fi" onChange={noop} />);
  expect(marks(hollow.node("hollow")?.children)).toMatchObject([{ left: left - PANEL_SWITCH.edge }]);
  hollow.root.unmount();
  setAppearanceSource(PLAIN);
  const plain = await sent(<Switch testID="plain" on label="Wi-Fi" onChange={noop} />);
  expect((plain.node("plain")?.children ?? []).length).toBe(1);
  plain.root.unmount();
});
