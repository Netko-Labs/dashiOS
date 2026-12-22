/**
 * The widgets on mirin PR #55's host: Inter Display at the value's weight, rows
 * and the album print through `<Dots>`, the breathing "Now" tag, Reduce
 * Motion to every host; and today's look on a host that does not say so.
 */

import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { BREATH, lightColors, RISTRETTO, RISTRETTO_NEUTRALS, WEIGHT } from "@dashios/ui";
import { type NativeEvent, type NativeTransport, render } from "@mirinjs/metal";
import { followHostLook } from "../apps/kit/index.ts";
import { FlagsStore } from "../src/shared/control-center/index.ts";
import { DotRow, widgetColours } from "../src/shared/inks/index.ts";
import { HostRegistry, hostAbilities, NO_ABILITIES } from "../src/shared/metal/index.ts";
import { Card, NowTag, Num, previewSizes, SIZE_ORDER, widgetInfo } from "../src/widgets/index.ts";
import { numberFace, numberWeight } from "../src/widgets/lib/numerals.ts";
import { ART_GRID, halftoneLayers, stockPrint } from "../src/widgets/lib/sources/art.ts";
import { settle } from "./support/time.ts";

type Said = Partial<Record<"fontWeights" | "displayFont" | "dots" | "pulse" | "caretBlink", boolean>>;

/** The widgets' colours by day (CO-11). */
const LIGHT = widgetColours(false, lightColors.primary, lightColors.onPrimary);

/** A host that says `said` on its protocol line, and hears Reduce Motion and the caret's blink. */
function fakeHost(said: Said) {
  let listener: ((event: NativeEvent) => void) | null = null;
  let closer: (() => void) | null = null;
  const motion: boolean[] = [];
  const caret: boolean[] = [];
  return {
    motion,
    caret,
    host: {
      onEvent: (each: (event: NativeEvent) => void) => {
        listener = each;
      },
      onClose: (each: () => void) => {
        closer = each;
      },
      setReduceMotion: (on: boolean) => motion.push(on),
      setCaretBlink: (on: boolean) => caret.push(on),
    },
    speak: () => listener?.({ type: "protocol", nodeId: "root", patches: 1, ...said }),
    die: () => closer?.(),
  };
}

const NEW: Said = { fontWeights: true, displayFont: true, dots: true, pulse: true, caretBlink: true };
const alive: (() => void)[] = [];

/** The shell's registry hears a host that says `said`; it dies after the test. */
function sessionSays(said: Said): void {
  const fake = fakeHost(said);
  hostAbilities.note(fake.host);
  fake.speak();
  alive.push(fake.die);
}

// Other tests' hosts (warm hosts, the launcher's) may have spoken to the shell's record: start from none.
beforeEach(() => hostAbilities.forget());
afterEach(() => {
  for (const die of alive.splice(0)) die();
  hostAbilities.forget();
});

async function print(node: React.ReactNode): Promise<string> {
  const trees: string[] = [];
  const transport: NativeTransport = { send: (tree) => trees.push(tree), onEvent() {}, onClose() {}, simulate() {}, close() {} };
  const root = render(node, transport);
  await settle();
  root.unmount();
  return trees.at(-1) ?? "";
}

describe("what the hosts can draw", () => {
  test("nothing until a host says; what every live host says; back when the new one goes", () => {
    const registry = new HostRegistry();
    expect(registry.getSnapshot()).toEqual(NO_ABILITIES);
    const fresh = fakeHost(NEW);
    registry.note(fresh.host);
    fresh.speak();
    expect(registry.getSnapshot()).toEqual({ fontWeights: true, displayFont: true, dots: true, pulse: true, caretBlink: true });
    const old = fakeHost({});
    registry.note(old.host);
    old.speak();
    expect(registry.getSnapshot()).toEqual(NO_ABILITIES);
    old.die();
    expect(registry.getSnapshot().dots).toBe(true);
  });

  test("Reduce Motion reaches every host that takes it, on change and as it starts", () => {
    const registry = new HostRegistry();
    const first = fakeHost(NEW);
    const old = fakeHost({});
    registry.note(first.host);
    registry.note(old.host);
    first.speak();
    old.speak();
    registry.setReduceMotion(true);
    expect(first.motion).toEqual([false, true]);
    // An old host never gets the line: it would not know it.
    expect(old.motion).toEqual([]);
    const later = fakeHost(NEW);
    registry.note(later.host);
    later.speak();
    expect(later.motion).toEqual([true]);
    expect(registry.reducesMotion()).toBe(true);
  });

  test("Battery Saver stills every breath; lifted, Reduce Motion still has its say (D1343)", () => {
    const registry = new HostRegistry();
    const host = fakeHost(NEW);
    registry.note(host.host);
    host.speak();
    registry.setBatterySaver(true);
    registry.setReduceMotion(true);
    registry.setBatterySaver(false);
    expect(host.motion).toEqual([false, true]);
    registry.setReduceMotion(false);
    expect(host.motion).toEqual([false, true, false]);
    expect(registry.reducesMotion()).toBe(false);
  });
});

describe("the caret's blink (D1532)", () => {
  test("a host that takes it hears it off as it speaks, and each change; an old host never does", () => {
    const registry = new HostRegistry();
    const first = fakeHost(NEW);
    const old = fakeHost({ pulse: true });
    registry.note(first.host);
    registry.note(old.host);
    first.speak();
    old.speak();
    // On is every host's own default: nothing is said.
    expect(first.caret).toEqual([]);
    registry.setCaretBlink(false);
    registry.setCaretBlink(false);
    expect(first.caret).toEqual([false]);
    expect(old.caret).toEqual([]);
    expect(registry.blinksCaret()).toBe(false);
    const later = fakeHost(NEW);
    registry.note(later.host);
    later.speak();
    expect(later.caret).toEqual([false]);
    registry.setCaretBlink(true);
    expect(first.caret).toEqual([false, true]);
  });

  test("an app's process follows the shell's word in Control Center's file", () => {
    const store = new FlagsStore(null);
    const registry = new HostRegistry();
    const host = fakeHost(NEW);
    registry.note(host.host);
    host.speak();
    const stop = followHostLook(store, registry);
    store.adopt({ dnd: false, dark: false, night: false, reduceMotion: true, steadyCaret: true });
    expect(host.motion).toEqual([false, true]);
    expect(host.caret).toEqual([false]);
    stop();
    store.adopt({ dnd: false, dark: false, night: false });
    expect(host.caret).toEqual([false]);
  });
});

describe("numbers", () => {
  test("300 to 500 with the value, never under 400 below 40 points", () => {
    expect(numberWeight(76, 0)).toBe("300");
    expect(numberWeight(76, 0.15)).toBe("300");
    expect(numberWeight(76, 0.5)).toBe("400");
    expect(numberWeight(76, 0.72)).toBe("400");
    expect(numberWeight(76, 0.8)).toBe("500");
    expect(numberWeight(28, 0)).toBe("400");
    expect(numberWeight(28, 1)).toBe("500");
  });

  test("Inter Display on a new host, Regular or Medium as before on an older one", async () => {
    // Display Medium by its token (TY-2: a display weight is WEIGHT.display.*, never a literal).
    expect(numberFace(NO_ABILITIES, 76, 1)).toEqual({ fontWeight: WEIGHT.display.medium });
    expect(numberFace(NO_ABILITIES, 76, 0)).toEqual({});
    const card = (node: React.ReactNode) => (
      <Card look={{ colours: LIGHT, colour: "green", air: false, houseDown: false, redact: false }} width={172} height={172}>
        {node}
      </Card>
    );
    const before = await print(card(<Num value="72" unit="%" size={76} />));
    expect(before).toContain('"72"');
    expect(before).not.toContain('"display"');
    sessionSays(NEW);
    const tree = await print(card(<Num value="72" unit="%" size={76} weight={0.2} />));
    expect(tree).toContain('"weight":"light","display":true');
  });
});

describe("dots", () => {
  test("a row is one <Dots> padded to Dashi's box on a new host, two masks on an older one", async () => {
    const row = <DotRow count={20} value={0.5} pitch={8} radius={0.3} lit="#112233" unlit="#445566" />;
    const before = await print(row);
    expect(before).not.toContain('"dots"');
    expect(before).toContain("svg");
    sessionSays(NEW);
    const after = await print(row);
    expect(after).toContain('"type":"dots"');
    expect(after).not.toContain("<circle");
    expect(after).toContain('"lit":10');
    // pitch/2 − r = 4 − 2.4.
    expect(after).toMatch(/"padding":1\.6/);
  });

  test("the album print is a few layers of rows × cells, every cell drawn once", () => {
    const layers = halftoneLayers(stockPrint("A song"));
    expect(layers.length).toBeLessThanOrEqual(10);
    let drawn = 0;
    for (const layer of layers) {
      expect(layer.cells.length).toBe(ART_GRID * ART_GRID);
      drawn += [...layer.cells].filter((cell) => cell === "1").length;
    }
    expect(drawn).toBe(ART_GRID * ART_GRID);
  });
});

describe("the Now tag", () => {
  const tag = (colour: "sky" | null = "sky") => (
    <Card look={{ colours: LIGHT, colour, air: true, houseDown: false, redact: false }} width={172}>
      <NowTag />
    </Card>
  );
  test("breathes only where the host takes pulse, on the one heartbeat (BREATH, M3)", async () => {
    expect(await print(tag())).not.toContain("pulse");
    sessionSays(NEW);
    const tree = await print(tag());
    expect(tree).toContain('"pulse"');
    expect(tree).toContain(`"periodMs":${BREATH.periodMs}`);
  });

  test("is a 7-point dot in the holder's own colour beside “Now” in the text, 11 SemiBold: no vermilion (CO-12, D844)", async () => {
    const tree = await print(tag());
    expect(tree).toContain(`"width":7,"height":7,"background":"${RISTRETTO.sky.light}"`);
    expect(tree).toContain(`{"type":"text","props":{"color":"${RISTRETTO_NEUTRALS.light.text}","size":11,"weight":"semibold"},"children":["Now"]}`);
    expect(tree).not.toContain('"NOW"');
    // A holder with no colour of its own carries a dot of the text.
    expect(await print(tag(null))).toContain(`"width":7,"height":7,"background":"${RISTRETTO_NEUTRALS.light.text}"`);
  });
});

describe("pass 52", () => {
  test("the gallery's previews read as the list does: Music is Small first", () => {
    const music = widgetInfo("media");
    expect(music).toBeDefined();
    const sizes = previewSizes(music ?? { kind: "media", name: "", colour: null, glyph: "spark", sizes: [], holdsPrivate: false, blurb: "" });
    expect(sizes[0]).toBe("small");
    expect([...sizes].sort((a, b) => SIZE_ORDER.indexOf(a) - SIZE_ORDER.indexOf(b))).toEqual(sizes);
  });
});
