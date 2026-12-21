/**
 * Text size reaches the widgets' words (TY-3, D1253): a label, a line, the body and a title grow with the person's
 * size inside a card that keeps its own.
 */

import { afterEach, expect, test } from "bun:test";
import { lightColors, setTextSizeSource, TYPE } from "@dashios/ui";
import { type NativeTransport, render } from "@mirinjs/metal";
import { widgetColours } from "../src/shared/inks/index.ts";
import { Card, Lab, Meta, Title, Words } from "../src/widgets/index.ts";
import { settle } from "./support/time.ts";

afterEach(() => setTextSizeSource({ subscribe: () => () => {}, textSize: () => 1 }));

async function tree(size: number): Promise<string> {
  setTextSizeSource({ subscribe: () => () => {}, textSize: () => size });
  const trees: string[] = [];
  const transport: NativeTransport = { send: (sent) => trees.push(sent), onEvent() {}, onClose() {}, simulate() {}, close() {} };
  const colours = widgetColours(false, lightColors.primary, lightColors.onPrimary);
  const root = render(
    <Card look={{ colours, colour: "green", air: false, houseDown: false, redact: false }} width={172} height={172} compact={false}>
      <Lab>Lisbon</Lab>
      <Meta>Partly cloudy</Meta>
      <Words>Rain later</Words>
      <Title>Standup</Title>
    </Card>,
    transport,
  );
  await settle();
  root.unmount();
  return trees.at(-1) ?? "";
}

const sizes = (json: string): number[] => [...json.matchAll(/"size":([\d.]+)/g)].map((match) => Number(match[1]));

test("at Default a widget's words are the type's; at Largest each is 1.5 times, in a card of the same size", async () => {
  const roles = [TYPE.widget.small.size, TYPE.panel.detail.size, TYPE.widget.body.size, TYPE.body.size];
  const standard = await tree(1);
  for (const size of roles) expect(sizes(standard)).toContain(size);
  const largest = await tree(1.5);
  for (const size of roles) expect(sizes(largest)).toContain(Math.round(size * 1.5 * 2) / 2);
  expect(largest).toContain('"width":172');
});
