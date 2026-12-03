/**
 * The kit on glass (theme/on-glass.ts, frosted.tsx; design.html GL-1 to GL-6, CO-6, CO-9, KB-2): a surface
 * wears a level only on a host that takes it, with its solid twin as its fill; everything under it paints
 * with the glass palettes; a third layer and glass turned off are the twin; a tooltip never is glass.
 */

import { describe, expect, test } from "bun:test";
import { Text, View } from "@mirinjs/metal";
import { type ReactNode, useContext } from "react";
import { Frosted, OffGlass, useFocusGap, useGlassTone } from "../src/frosted.tsx";
import { Switch } from "../src/switch.tsx";
import { Appearance, setAppearanceSource, useColors } from "../src/theme/appearance.ts";
import { contrastRatio } from "../src/theme/contrast.ts";
import { controlPalette } from "../src/theme/controls.ts";
import { GLASS } from "../src/theme/glass.ts";
import { glassControls, glassEdge, glassWords, paintedPalette, WindowFocusContext } from "../src/theme/on-glass.ts";
import { darkColors, lightColors } from "../src/theme/palette.ts";
import { RISTRETTO_NEUTRALS } from "../src/theme/ristretto.ts";
import { settle } from "./support/time.ts";
import { sent } from "./support/tree.ts";

/** The host says it takes glass and the ring's gap (patches 0: the fake host keeps getting whole trees). */
const SAYS_GLASS = { type: "protocol", nodeId: "root", patches: 0, glass: true, focusGap: true } as const;
const REGULAR = { level: "regular", tone: null } as const;

describe("words on glass (GL-1, D838)", () => {
  test("are Ristretto's text and sub, whatever the backdrop", () => {
    for (const dark of [false, true]) {
      const words = RISTRETTO_NEUTRALS[dark ? "dark" : "light"];
      expect(glassWords(dark)).toEqual({ primary: words.text, secondary: words.sub });
    }
  });

  test("keep 4.5:1 on each level's solid twin, the floor's own target where glass gives way", () => {
    for (const dark of [false, true]) {
      const { primary, secondary } = glassWords(dark);
      for (const level of ["thin", "regular", "thick", "paper"] as const) {
        const twin = GLASS.levels[level][dark ? "dark" : "light"].solid;
        expect(contrastRatio(primary, twin)).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(secondary, twin)).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});

describe("the palettes on glass", () => {
  test("the window look: Ristretto's words, the glass edge, white fills; colours keep their inks (GL-5), links blue", () => {
    const light = paintedPalette(lightColors, false, REGULAR, true);
    expect(light.text).toBe(glassWords(false).primary);
    expect(light.textMuted).toBe(glassWords(false).secondary);
    expect(light.controlEdge).toBe(glassEdge(false));
    expect(light.error).toBe(lightColors.error);
    expect(light.microphone).toBe(lightColors.microphone);
    expect(light.link).toBe(lightColors.link);
    expect(light.selectionWash).toBe(lightColors.selectionWash);
    expect(light.onSelection).toBe(lightColors.text);
    const dark = paintedPalette(darkColors, true, REGULAR, true);
    expect(dark.selectionWash).toBe(darkColors.selectionWash);
    expect(dark.onSelection).toBe("#FFFFFF");
    // The same call gives the same palette back (no repaint for nothing).
    expect(paintedPalette(lightColors, false, REGULAR, true)).toBe(light);
    expect(paintedPalette(lightColors, false, null, true)).toBe(lightColors);
  });

  test("the glass edge keeps 3:1 on every level's twin, both modes (CO-6)", () => {
    for (const dark of [false, true]) {
      for (const level of ["thin", "regular", "thick", "paper"] as const) {
        expect(contrastRatio(glassEdge(dark), GLASS.levels[level][dark ? "dark" : "light"].solid)).toBeGreaterThanOrEqual(3);
      }
    }
  });

  test("a window without focus turns its selection neutral, on glass or not, its words unchanged (CO-9)", () => {
    const off = paintedPalette(lightColors, false, null, false);
    expect(off.selectionWash).toBe(`${lightColors.text}1a`);
    expect(off.onSelection).toBe(lightColors.text);
    const darkOff = paintedPalette(darkColors, true, REGULAR, false);
    expect(darkOff.selectionWash).toBe("#FFFFFF1a");
    expect(darkOff.onSelection).toBe(darkColors.text);
  });

  test("the panel look: fills for off tiles, the glass edge as its outline", () => {
    const panel = glassControls(controlPalette(false), false);
    expect(panel.edge).toBe(glassEdge(false));
    expect(panel.text).toBe(glassWords(false).primary);
    expect(controlPalette(false).edge).toBeUndefined();
  });
});

/** What a probe under `wrap` reads: its words' colour and the tone. */
function Probe({ id }: { id: string }) {
  const colors = useColors();
  const tone = useGlassTone();
  const focused = useContext(WindowFocusContext);
  return (
    <View testID={id}>
      <Text>{`${colors.text}|${tone ?? "none"}|${focused}`}</Text>
    </View>
  );
}

const tree = (children: ReactNode) => <Appearance dark={false}>{children}</Appearance>;

describe("Frosted", () => {
  test("its solid twin only, until the host says it takes glass; then the material too", async () => {
    const { node, host } = await sent(
      tree(
        <Frosted level="regular" testID="panel">
          <Probe id="probe" />
        </Frosted>,
      ),
    );
    expect(node("panel")?.props.material).toBeUndefined();
    expect(node("panel")?.props.background).toBe(GLASS.levels.regular.light.solid);
    host.emit(SAYS_GLASS);
    await settle();
    expect(node("panel")?.props.material).toBe("regular");
    host.emit({ type: "glass", nodeId: "root", drawing: true, tone: "#336699" });
    await settle();
    const words = JSON.stringify(node("probe"));
    expect(words).toContain("#336699");
    expect(words).toContain(glassWords(false).primary);
  });

  test("a third layer and glass turned off are the twin, with Ristretto's words (GL-2, GL-3)", async () => {
    const { node, host } = await sent(
      tree(
        <Frosted level="regular" testID="one">
          <Frosted level="paper" testID="two">
            <Frosted level="regular" testID="three" />
          </Frosted>
          <Frosted level="regular" solid testID="off">
            <Probe id="probe" />
          </Frosted>
        </Frosted>,
      ),
    );
    host.emit(SAYS_GLASS);
    host.emit({ type: "glass", nodeId: "root", drawing: true, tone: "#336699" });
    await settle();
    expect(node("two")?.props.material).toBe("paper");
    expect(node("three")?.props.material).toBeUndefined();
    expect(node("off")?.props.material).toBeUndefined();
    expect(JSON.stringify(node("probe"))).toContain(`${glassWords(false).primary}|none`);
  });

  test("a subtree painted in the other mode than the session's is its twin: the compositor draws the session's", async () => {
    const { node, host } = await sent(
      <Appearance dark>
        <Frosted level="regular" testID="other" />
      </Appearance>,
    );
    host.emit(SAYS_GLASS);
    await settle();
    expect(node("other")?.props.material).toBeUndefined();
    expect(node("other")?.props.background).toBe(GLASS.levels.regular.dark.solid);
  });

  test("off glass, a window's inks again (GL-6: a tooltip)", async () => {
    const { node } = await sent(
      tree(
        <Frosted level="regular">
          <OffGlass>
            <Probe id="probe" />
          </OffGlass>
        </Frosted>,
      ),
    );
    expect(JSON.stringify(node("probe"))).toContain(`${lightColors.text}|none|true`);
  });

  test("an off switch on glass is the glass edge only (CO-6); hollow in the glass twin's sub under Increase contrast (D1161, D1250)", async () => {
    const offSwitch = async (): Promise<Record<string, unknown>> => {
      const { node, host, root } = await sent(
        tree(
          <Frosted level="regular">
            <Switch testID="switch" on={false} onChange={() => {}} />
          </Frosted>,
        ),
      );
      host.emit(SAYS_GLASS);
      await settle();
      const props = node("switch")?.props ?? {};
      root.unmount();
      return props;
    };
    const plain = await offSwitch();
    expect(plain.borderColor).toBe(glassEdge(false));
    expect(plain.background ?? "transparent").not.toBe(lightColors.track);
    setAppearanceSource({ subscribe: () => () => {}, isDark: () => false, increaseContrast: () => true });
    try {
      const contrast = await offSwitch();
      expect(contrast.borderColor).toBe(glassWords(false).secondary);
    } finally {
      setAppearanceSource({ subscribe: () => () => {}, isDark: () => false });
    }
  });
});

describe("the ring's gap on the accent (KB-2)", () => {
  function Lit({ lit }: { lit: boolean }) {
    return <View testID="lit" style={{ ...useFocusGap(lit, "#ffffff") }} />;
  }

  test("sent only when lit, and only to a host that draws it", async () => {
    const { node, host } = await sent(<Lit lit />);
    expect(node("lit")?.props.focusRingGapColor).toBeUndefined();
    host.emit(SAYS_GLASS);
    await settle();
    expect(node("lit")?.props.focusRingGapColor).toBe("#ffffff");
    const plain = await sent(<Lit lit={false} />);
    plain.host.emit(SAYS_GLASS);
    await settle();
    expect(plain.node("lit")?.props.focusRingGapColor).toBeUndefined();
  });
});
