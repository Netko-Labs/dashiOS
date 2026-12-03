// Control Center's tiles in the kit (UI-1, CC-1): each named for screen readers with its state; on, its knob
// wears its pane's colour under a white glyph and the tile stays glass (D841); the battery's bar is a reading,
// never on; a dimmed tile is an applet's not running.
import { expect, test } from "bun:test";
import { View } from "@mirinjs/metal";
import { SEARCH } from "../src/glyphs.ts";
import { BatteryTile } from "../src/panel/battery-tile.tsx";
import { KNOB_BUTTON, KnobButton } from "../src/panel/knob-button.tsx";
import { LimitBar } from "../src/panel/parts.tsx";
import { SliderTile } from "../src/panel/slider-tile.tsx";
import { RoundTile, TILE, WideTile } from "../src/panel/tiles.tsx";
import { Switch } from "../src/switch.tsx";
import { Appearance, setAppearanceSource } from "../src/theme/appearance.ts";
import { DARK_CONTROLS, LIGHT_CONTROLS } from "../src/theme/controls.ts";
import { ON_COLOUR, toneOf } from "../src/theme/tones.ts";
import { noop } from "./support/controls-view.ts";
import { fakeClockEachTest } from "./support/time.ts";
import { type SentNode, sent, words } from "./support/tree.ts";

fakeClockEachTest();

const look = (testID: string, on: boolean, dim = false) => ({ testID, title: "Wi-Fi", detail: "Home", glyph: SEARCH, on, dim, colour: "sapphire" as const });

test("a wide tile: a switch when its knob toggles, its knob on in its pane's colour, the tile glass", async () => {
  const { node, root } = await sent(
    <View>
      <WideTile look={look("wide-on", true)} onToggle={noop} onOpen={noop} />
      <WideTile look={look("wide-off", false)} onToggle={noop} />
      <WideTile look={{ ...look("applet", true), colour: null }} onToggle={noop} />
    </View>,
  );
  expect(node("wide-on")?.props).toMatchObject({ background: LIGHT_CONTROLS.off, access: { role: "button", label: "Wi-Fi" } });
  expect(node("wide-on-knob")?.props).toMatchObject({ background: toneOf("sapphire", false).knob, access: { role: "switch", label: "Wi-Fi", checked: true } });
  expect(JSON.stringify(node("wide-on-knob"))).toContain(`"color":"${ON_COLOUR}"`);
  // An applet's tile has no pane: its knob wears the accent.
  expect(node("applet-knob")?.props.background).toBe(LIGHT_CONTROLS.on);
  expect(node("wide-off")?.props).toMatchObject({ background: LIGHT_CONTROLS.off, access: { role: "switch", checked: false } });
  // The frames' knob: a 36 circle on or off (D1000); off, a well in the tile.
  expect(node("wide-off-knob")?.props).toMatchObject({ width: 36, cornerRadius: 18, background: LIGHT_CONTROLS.well });
  expect(node("wide-on-knob")?.props).toMatchObject({ width: 36, cornerRadius: 18 });
  expect(words(node("wide-on"))).toEqual(["Wi-Fi", "Home"]);
  root.unmount();
});

test("a round tile is a switch; a dimmed one is half there", async () => {
  const { node, root } = await sent(
    <View>
      <RoundTile look={look("round", false)} onToggle={noop} />
      <RoundTile look={look("dim", true, true)} onToggle={noop} />
    </View>,
  );
  expect(node("round")?.props).toMatchObject({ cornerRadius: TILE.radius, access: { role: "switch", label: "Wi-Fi", checked: false } });
  expect(node("dim")?.props).toMatchObject({ opacity: 0.5, background: LIGHT_CONTROLS.off });
  expect(node("dim-knob")?.props).toMatchObject({ width: TILE.roundKnob, background: toneOf("sapphire", false).knob });
  root.unmount();
});

test("a round tile is the 18 glyph on a 32 disc, its name and its state on two 12-point lines that fit the 62 row (D1251)", async () => {
  const { node, json, root } = await sent(<RoundTile look={{ ...look("focus", false), title: "Focus" }} onToggle={noop} />);
  expect(node("focus-knob")?.props).toMatchObject({ width: 32, height: 32 });
  expect(json()).toContain(`"size":${TILE.glyph}`);
  expect(TILE.glyph).toBe(18);
  // The disc, the room above it and two lines, inside the row less its hairlines.
  expect(TILE.round.top + TILE.roundKnob + 2 * TILE.round.line).toBeLessThanOrEqual(TILE.row - 2 * TILE.edge);
  expect(node("focus")?.props.paddingTop).toBe(TILE.round.top);
  root.unmount();
});

const states = (
  <View>
    <WideTile look={look("wide-on", true)} onToggle={noop} />
    <WideTile look={look("wide-off", false)} onToggle={noop} />
    <RoundTile look={{ ...look("focus", false), title: "Focus" }} onToggle={noop} />
    <RoundTile look={{ ...look("dark", true), title: "Dark" }} onToggle={noop} />
    <RoundTile look={{ ...look("ethernet", true), title: "Ethernet", state: "Connected" }} />
    <RoundTile look={{ ...look("lock", false), title: "Lock", state: null }} onToggle={noop} />
  </View>
);

test("state is said in words, never colour alone (D1160): On or Off under a round tile's name; no tick by default (D1251)", async () => {
  const { node, root } = await sent(states);
  expect([node("wide-on-knob-tick"), node("wide-off-knob-tick"), node("dark-knob-tick")]).toEqual([null, null, null]);
  expect([words(node("focus")), words(node("dark")), words(node("ethernet")), words(node("lock"))]).toEqual([
    ["Focus", "Off"],
    ["Dark", "On"],
    ["Ethernet", "Connected"],
    ["Lock"],
  ]);
  root.unmount();
});

test("with Add words and shapes a knob that is on wears a tick at its foot (D1160, D1251)", async () => {
  setAppearanceSource({ subscribe: () => () => {}, isDark: () => false, wordsAndShapes: () => true });
  try {
    const { node, root } = await sent(states);
    expect([node("wide-on-knob-tick") !== null, node("wide-off-knob-tick") !== null, node("dark-knob-tick") !== null]).toEqual([true, false, true]);
    // The tick: the text's disc under a white tick by day, ringed in white so it reads apart from the knob's colour.
    expect(node("wide-on-knob-tick")?.props).toMatchObject({ width: TILE.tick.size, background: LIGHT_CONTROLS.text, borderColor: ON_COLOUR });
    root.unmount();
  } finally {
    setAppearanceSource({ subscribe: () => () => {}, isDark: () => false });
  }
});

test("a knob holds its white glyph at 3:1 (CO-6): green's Light tone can't, so it takes its deep glyph tone by day; by night every knob is its deep glyph tone", () => {
  expect(toneOf("green", false).knob).toBe("#33AB00");
  expect(toneOf("sapphire", false).knob).toBe(toneOf("sapphire", false).tile);
  for (const name of ["green", "sapphire", "lavender", "pink"] as const) expect(toneOf(name, true).knob).toBe(toneOf(name, true).tile);
});

test("a slider tile names its level; the battery tile is a button that says its charge and time", async () => {
  const { node, root } = await sent(
    <View>
      <SliderTile look={{ testID: "volume", title: "Sound", glyph: SEARCH, level: 0.5, value: "50%", width: 74, height: 176 }} standing onLevel={noop} />
      <BatteryTile look={{ percent: 64, charging: false, limit: 80, time: "5 h", glyph: SEARCH }} onOpen={noop} />
    </View>,
  );
  expect(node("volume")?.props).toMatchObject({ access: { role: "group", label: "Sound, 50%" } });
  expect(node("cc-battery")?.props).toMatchObject({ access: { role: "button", label: "Battery 64%, 5 h" } });
  expect(words(node("cc-battery"))).toContain("64%");
  root.unmount();
});

/** The colour of the glyph drawn under `node` (a slider's, on its disc). */
const glyphInk = (node: SentNode | null): unknown => {
  const all = (each: SentNode): SentNode[] => [each, ...(each.children ?? []).flatMap((child) => (typeof child === "string" ? [] : all(child)))];
  return node ? all(node).find((each) => each.props.markup === SEARCH)?.props.color : undefined;
};

test("a slider's glyph takes the fill's ink once the fill reaches it, standing or lying, by day and by night (D923)", async () => {
  for (const dark of [false, true]) {
    const slider = (testID: string, level: number, standing: boolean) => (
      <SliderTile
        look={{ testID, title: "Sound", glyph: SEARCH, level, value: "50%", width: standing ? 74 : 320, height: standing ? 176 : 56 }}
        standing={standing}
        onLevel={noop}
      />
    );
    const { node, root } = await sent(
      <Appearance dark={dark}>
        <View>
          {slider("standing-full", 0.5, true)}
          {slider("standing-empty", 0, true)}
          {slider("lying-full", 0.5, false)}
        </View>
      </Appearance>,
    );
    const colors = dark ? DARK_CONTROLS : LIGHT_CONTROLS;
    expect([dark, glyphInk(node("standing-full")), glyphInk(node("standing-empty")), glyphInk(node("lying-full"))]).toEqual([
      dark,
      colors.fillInk,
      colors.text,
      colors.fillInk,
    ]);
    root.unmount();
  }
});

test("a reading's bar is the battery's green, peach under 20 % and red under 10 % (CO-13), never the accent", async () => {
  const { json, root } = await sent(
    <View>
      <LimitBar percent={64} limit={null} height={8} />
      <LimitBar percent={15} limit={null} height={8} />
      <LimitBar percent={5} limit={null} height={8} />
    </View>,
  );
  for (const name of ["green", "peach", "red"] as const) expect(json()).toContain(`"background":"${toneOf(name, false).mark}"`);
  expect(json()).not.toContain(`"background":"${LIGHT_CONTROLS.on}"`);
  root.unmount();
});

test("a knob button: a named button, a switch while it says checked (inked then), lit on a lit tile", async () => {
  const { node, root } = await sent(
    <View>
      <KnobButton testID="back" glyph={SEARCH} label="Back" onPress={noop} />
      <KnobButton testID="mute" glyph={SEARCH} label="Mute Helium" checked onPress={noop} />
      <KnobButton testID="lit" glyph={SEARCH} label="Back" lit focusable={false} onPress={noop} />
    </View>,
  );
  expect(node("back")?.props).toMatchObject({
    width: KNOB_BUTTON.size,
    cornerRadius: KNOB_BUTTON.size / 2,
    focusable: true,
    access: { role: "button", label: "Back" },
  });
  expect(node("back")?.props.background).toBe(LIGHT_CONTROLS.knobOff);
  expect(node("mute")?.props).toMatchObject({ background: LIGHT_CONTROLS.fill, access: { role: "switch", label: "Mute Helium", checked: true } });
  expect(node("lit")?.props.background).toBe(LIGHT_CONTROLS.knobOn);
  expect(node("lit")?.props.focusable).toBeUndefined();
  root.unmount();
});

test("a panel switch on a lit tile: on, its track the on ink under a knob in the on colour", async () => {
  const { node, root } = await sent(<Switch testID="lit" look="panel" lit on label="Wi-Fi" onChange={noop} />);
  expect(node("lit")?.props).toMatchObject({ background: LIGHT_CONTROLS.onInk, access: { role: "switch", checked: true } });
  root.unmount();
});

test("a lying slider tile less tall than the panel's corner is a pill, and takes a lead in its glyph's place", async () => {
  const { node, root } = await sent(
    <View>
      <SliderTile
        look={{ testID: "app", title: "Helium", glyph: SEARCH, level: 0.3, value: "30%", width: 266, height: 48 }}
        standing={false}
        onLevel={noop}
        lead={<View testID="lead" />}
      />
    </View>,
  );
  expect(node("app")?.props.cornerRadius).toBe(24);
  expect(node("lead")).not.toBeNull();
  root.unmount();
});

/** Every node under `node`, itself first. */
const allOf = (node: SentNode | null): SentNode[] =>
  node ? [node, ...(node.children ?? []).flatMap((child) => (typeof child === "string" ? [] : allOf(child)))] : [];

test("the frames' tiles (D1000): one corner on or off, a hairline, the detail in the sub at full strength", async () => {
  for (const dark of [false, true]) {
    const { node, root } = await sent(
      <Appearance dark={dark}>
        <View>
          <WideTile look={look("on", true)} onToggle={noop} onOpen={noop} />
          <WideTile look={look("off", false)} onToggle={noop} />
          <RoundTile look={look("round", true)} onToggle={noop} />
        </View>
      </Appearance>,
    );
    const colors = dark ? DARK_CONTROLS : LIGHT_CONTROLS;
    for (const id of ["on", "off", "round"]) expect(node(id)?.props).toMatchObject({ cornerRadius: 18, borderWidth: 1, borderColor: colors.tileEdge });
    const detail = allOf(node("off")).find((each) => each.children?.includes("Home"));
    expect(detail?.props).toMatchObject({ color: colors.muted });
    expect(detail?.props.opacity).toBeUndefined();
    // A round tile's word is the text, never the text at 85 %.
    const word = allOf(node("round")).find((each) => each.children?.includes("Wi-Fi"));
    expect(word?.props).toMatchObject({ color: colors.text });
    expect(word?.props.opacity).toBeUndefined();
    root.unmount();
  }
});

test("a flat slider is the frames' (D1001): its name a heading over a 36 pill, the glyph and level on the fill in its ink", async () => {
  for (const dark of [false, true]) {
    const flat = (testID: string, level: number) => (
      <SliderTile look={{ testID, title: "Display", glyph: SEARCH, level, value: "68%", width: 320, height: 62 }} standing={false} onLevel={noop} />
    );
    const { node, root } = await sent(
      <Appearance dark={dark}>
        <View>
          {flat("full", 0.68)}
          {flat("empty", 0)}
        </View>
      </Appearance>,
    );
    const colors = dark ? DARK_CONTROLS : LIGHT_CONTROLS;
    expect(words(node("full"))).toEqual(["Display", "68%"]);
    expect(node("full-bar")?.props).toMatchObject({ height: 36, cornerRadius: 18, background: colors.well });
    const heading = allOf(node("full")).find((each) => each.children?.includes("Display"));
    expect(heading?.props).toMatchObject({ color: colors.muted });
    expect([dark, glyphInk(node("full")), glyphInk(node("empty"))]).toEqual([dark, colors.fillInk, colors.text]);
    root.unmount();
  }
});

test("a lying slider's name chip turns to the fill's paper once the fill reaches it, so its words show by night (D1001)", async () => {
  const { node, root } = await sent(
    <Appearance dark>
      <View>
        <SliderTile
          look={{ testID: "loud", title: "Helium", glyph: SEARCH, level: 0.9, value: "90%", width: 266, height: 48 }}
          standing={false}
          onLevel={noop}
          lead={<View />}
        />
        <SliderTile
          look={{ testID: "quiet", title: "Helium", glyph: SEARCH, level: 0, value: "0%", width: 266, height: 48 }}
          standing={false}
          onLevel={noop}
          lead={<View />}
        />
      </View>
    </Appearance>,
  );
  const name = (id: string) => allOf(node(`${id}-name`)).find((each) => each.children?.includes("Helium"));
  expect(node("loud-name")?.props.background).toBe(DARK_CONTROLS.fill);
  expect(name("loud")?.props.color).toBe(DARK_CONTROLS.fillInk);
  expect(node("quiet-name")?.props.background).toBe(DARK_CONTROLS.chip);
  expect(name("quiet")?.props.color).toBe(DARK_CONTROLS.text);
  root.unmount();
});
