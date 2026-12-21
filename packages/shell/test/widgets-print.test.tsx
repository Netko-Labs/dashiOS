/**
 * How a card is printed (round five, Frost; Mochi, CO-11): private nodes are blanks while locked; a card is
 * paper glass, radius 18 (14 one row); its number in its colour's ink by day and its Dark tone by night; the
 * card on air keeps its glass and glows in its own colour (CO-12, D844), the lock's too (D807); house lights
 * dim every colour but the holder's to 15 % chroma; a card whose agent asks is ringed pink; an extension's
 * widget wears no colour whatever its tree says.
 */

import { describe, expect, test } from "bun:test";
import type { ViewNode } from "@dashios/sdk";
import { contrastRatio, darkColors, GLASS, hexToOklch, lightColors, RISTRETTO, withAlpha } from "@dashios/ui";
import { type NativeTransport, render } from "@mirinjs/metal";
import { houseLights, widgetColours } from "../src/shared/inks/index.ts";
import { Card, type CardLook, Num, Private, Title } from "../src/widgets/index.ts";
import { ExtensionView } from "../src/widgets/lib/views/extension.tsx";
import { settle } from "./support/time.ts";

function host() {
  const trees: string[] = [];
  const transport: NativeTransport = { send: (tree) => trees.push(tree), onEvent() {}, onClose() {}, simulate() {}, close() {} };
  return { trees, transport };
}

const colours = widgetColours(false, lightColors.primary, lightColors.onPrimary);
const look = (extra: Partial<CardLook> = {}): CardLook => ({ colours, colour: "red", air: false, houseDown: false, redact: false, ...extra });
/** Calendar's red as its number prints by day: red's ink. */
const RED = RISTRETTO.red.ink.light.toLowerCase();

async function print(node: React.ReactNode): Promise<string> {
  const { trees, transport } = host();
  const root = render(node, transport);
  await settle();
  root.unmount();
  return trees.at(-1) ?? "";
}

describe("a widget's print", () => {
  const event = (redact: boolean) => (
    <Card look={look({ redact })} width={172} height={172}>
      <Private what="Event" width={110}>
        <Title>Design review</Title>
      </Private>
      <Num value="15" size={76} />
    </Card>
  );

  test("private words are drawn unlocked, and a labelled blank on the lock screen", async () => {
    expect(await print(event(false))).toContain("Design review");
    const locked = await print(event(true));
    expect(locked).not.toContain("Design review");
    expect(locked).toContain("EVENT");
    // The number is not private: it stays.
    expect(locked).toContain('"15"');
  });

  test("at rest the number is printed in ink on paper; the colour is on the glyph, not the digits (CO-11, D1106)", async () => {
    const tree = (await print(event(false))).toLowerCase();
    expect(tree).toContain(`"color":"${colours.text.ink.toLowerCase()}"`);
    expect(tree).not.toContain(`"color":"${RED}"`);
    expect(tree).toContain(colours.paper.toLowerCase());
  });

  test("the number: each colour's ink by day (a yellow in the text), its Dark tone by night, 4.5:1 on paper", () => {
    const night = widgetColours(true, darkColors.primary, darkColors.onPrimary);
    expect(colours.value.sapphire).toBe(RISTRETTO.sapphire.ink.light);
    expect(colours.value.yellow).toBe(colours.text.ink);
    expect(night.value.sky).toBe(RISTRETTO.sky.dark);
    for (const name of ["red", "sky", "sapphire", "green", "pink", "yellow", "mauve", "blue"] as const) {
      expect(contrastRatio(colours.value[name], colours.paper)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(night.value[name], night.paper)).toBeGreaterThanOrEqual(4.5);
    }
    // Glyphs, bars and graphs are the colour's tone: Light by day, Dark by night.
    expect([colours.mark.green, night.mark.green]).toEqual([RISTRETTO.green.light, RISTRETTO.green.dark]);
  });

  test("a card is paper glass at radius 18, 14 for one row, with no shadow at rest (CO-11)", async () => {
    const card = (compact: boolean) => (
      <Card look={look()} width={172} height={80} compact={compact} testID="card">
        <Num value="3" size={34} />
      </Card>
    );
    const tall = await print(card(false));
    expect(tall).toContain(`"background":"${GLASS.levels.paper.light.solid}","cornerRadius":18`);
    expect(tall).not.toContain('"shadow"');
    expect(tall).not.toContain('"borderWidth"');
    expect(await print(card(true))).toContain('"cornerRadius":14');
  });

  test("on air it keeps its paper and words and glows in its own colour: no ring, no flood (CO-12, D844)", async () => {
    const tree = (
      await print(
        <Card look={look({ air: true })} width={172} height={172}>
          <Num value="3" size={64} />
        </Card>,
      )
    ).toLowerCase();
    // The glow is its colour's Light tone at 60 % by day.
    expect(tree).toContain(`"shadow":"0 0 30 3 ${withAlpha(RISTRETTO.red.light, GLASS.onAir.light).toLowerCase()}"`);
    expect(tree).toContain(`"background":"${colours.paper.toLowerCase()}"`);
    expect(tree).not.toContain(`"background":"${RED}"`);
    expect(tree).not.toContain(`"borderColor":"${RISTRETTO.pink.light.toLowerCase()}"`);
    // Its number keeps its ink on air.
    expect(tree).toContain(`"color":"${colours.text.ink.toLowerCase()}"`);
  });

  test("in Dark the glow is its colour's Dark tone at 55 %; a card with no colour glows in the text", async () => {
    const dark = widgetColours(true, darkColors.primary, darkColors.onPrimary);
    const glow = async (colour: CardLook["colour"]) =>
      (
        await print(
          <Card look={{ colours: dark, colour, air: true, houseDown: false, redact: false }} width={172} height={172}>
            <Num value="4" size={64} />
          </Card>,
        )
      ).toLowerCase();
    expect(await glow("sky")).toContain(`"shadow":"0 0 30 3 ${withAlpha(RISTRETTO.sky.dark, GLASS.onAir.dark).toLowerCase()}"`);
    expect(await glow(null)).toContain(`"shadow":"0 0 30 3 ${withAlpha(dark.text.ink, GLASS.onAir.dark).toLowerCase()}"`);
  });

  test("an agent that asks rings its card in attention's pink (CO-11, CO-15)", async () => {
    const tree = await print(
      <Card look={look({ colour: "mauve", asks: true })} width={172} height={172}>
        <Num value="1" size={64} />
      </Card>,
    );
    expect(tree).toContain(`"borderWidth":2,"borderColor":"${RISTRETTO.pink.light}"`);
  });

  test("on the lock a card on air glows as anywhere: no flood, no tally ring (CO-12, D807)", async () => {
    const tree = (
      await print(
        <Card look={look({ air: true, redact: true })} width={172} height={172}>
          <Num value="3" size={64} />
        </Card>,
      )
    ).toLowerCase();
    expect(tree).toContain('"shadow"');
    expect(tree).not.toContain('"tally-ring"');
    expect(tree).not.toContain(`"background":"${RED}`);
  });

  test("house lights dim the colours of every card but the holder's: 15 % of the chroma, the lightness kept (CO-12)", async () => {
    const tree = (
      await print(
        <Card look={look({ houseDown: true })} width={172} height={172}>
          <Num value="19" size={76} />
        </Card>,
      )
    ).toLowerCase();
    // The number is ink, lit or not (D1106); the house lights dim the colours, which are on its glyph and bars.
    expect(tree).toContain(`"color":"${colours.text.ink.toLowerCase()}"`);
    expect(tree).not.toContain(`"color":"${RED}"`);
    const [lit, dim] = [hexToOklch(colours.value.red), hexToOklch(houseLights(colours.value.red))];
    expect(dim.C).toBeCloseTo(lit.C * 0.15, 2);
    expect(dim.L).toBeCloseTo(lit.L, 2);
  });

  test("an extension wears no colour, and its private text is a blank while locked", async () => {
    const tree: ViewNode = {
      t: "Widget",
      i: "w",
      p: { title: "Lights" },
      c: [
        { t: "Value", i: "v", p: { text: "2", unit: "/3" }, c: [] },
        { t: "Text", i: "t", p: { text: "Kitchen is on", private: true }, c: [] },
      ],
    };
    const widget = {
      info: { kind: "ext:x/y" as const, name: "Lights", colour: null, glyph: "puzzle" as const, sizes: ["small" as const], holdsPrivate: true, blurb: "" },
      appletId: "x",
      widgetId: "y",
      tree,
    };
    const open = (
      await print(
        <Card look={look({ colour: null })} width={172} height={172}>
          <ExtensionView widget={widget} />
        </Card>,
      )
    ).toLowerCase();
    expect(open).toContain("kitchen is on");
    expect(open).not.toContain(RED);
    const locked = await print(
      <Card look={look({ colour: null, redact: true })} width={172} height={172}>
        <ExtensionView widget={widget} />
      </Card>,
    );
    expect(locked).not.toContain("Kitchen is on");
  });
});
