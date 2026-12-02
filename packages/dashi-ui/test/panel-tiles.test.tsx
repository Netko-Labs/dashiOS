// Control Center's tiles in the kit (UI-1, CC-1): each named for screen readers with its state; on, its knob
// wears its pane's colour under a white glyph and the tile stays glass (D841); the battery's bar is a reading,
// never on; a dimmed tile is an applet's not running.
import { expect, test } from "bun:test";
import { View } from "@mirinjs/metal";
import { SEARCH } from "../src/glyphs.ts";
import { BatteryTile } from "../src/panel/battery-tile.tsx";
import { KNOB_BUTTON, KnobButton } from "../src/panel/knob-button.tsx";
import { LimitBar } from "../src/panel/parts.tsx";
import { RoundTile, SliderTile, TILE, WideTile } from "../src/panel/tiles.tsx";
import { Switch } from "../src/switch.tsx";
import { Appearance } from "../src/theme/appearance.ts";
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
  expect(node("wide-on-knob")?.props).toMatchObject({ background: toneOf("sapphire", false).tile, access: { role: "switch", label: "Wi-Fi", checked: true } });
  expect(JSON.stringify(node("wide-on-knob"))).toContain(`"color":"${ON_COLOUR}"`);
  // An applet's tile has no pane: its knob wears the accent.
  expect(node("applet-knob")?.props.background).toBe(LIGHT_CONTROLS.on);
  expect(node("wide-off")?.props).toMatchObject({ background: LIGHT_CONTROLS.off, access: { role: "switch", checked: false } });
  expect(node("wide-off-knob")?.props).toMatchObject({ width: TILE.knob, cornerRadius: TILE.knob / 2 });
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
  expect(node("round")?.props).toMatchObject({ cornerRadius: TILE.radius.off, access: { role: "switch", label: "Wi-Fi", checked: false } });
  expect(node("dim")?.props).toMatchObject({ opacity: 0.5, background: LIGHT_CONTROLS.off });
  expect(node("dim-knob")?.props).toMatchObject({ width: TILE.roundKnob, background: toneOf("sapphire", false).tile });
  root.unmount();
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
