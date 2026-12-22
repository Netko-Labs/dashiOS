// Text size reaches Notes (TY-3, D1253): the body, its headings and a code block's label are laid out at the person's
// size, the field's runs and the page drawn under them alike, so what the page draws stays under its words.
import { expect, test } from "bun:test";
import { lightColors, TYPE, typeAt } from "@dashios/ui";
import { lookOf } from "../apps/notes/lib/look.ts";
import { project } from "../apps/notes/lib/project.ts";
import { bodySize, headingSize, titleSize } from "../apps/notes/lib/sizes.ts";

const NOTE = "# Plan\n\nWords here.\n\n```ts\nlet a = 1;\n```";

test("at Default the page's sizes are the type's: the body 13, the title 20, headings 20, 17, 15", () => {
  expect([bodySize(), titleSize(), headingSize(1), headingSize(2), headingSize(3)]).toEqual([
    TYPE.body.size,
    TYPE.title.size,
    TYPE.title.size,
    TYPE.field.size,
    TYPE.heading.size,
  ]);
  expect(project(NOTE, null).paras.map((para) => para.size)).toEqual([20, 13, 13, 13, 11, 13, 13]);
});

test("at Largest every paragraph is laid out at the kit's type at that size, and the field's runs agree", () => {
  const type = typeAt(1.5);
  const paras = project(NOTE, null, 1.5).paras;
  expect(paras[0]?.size).toBe(type.title.size);
  expect(paras[2]?.size).toBe(type.body.size);
  // The code block's label, on its panel, is the caption at that size.
  expect(paras[4]?.size).toBe(type.caption.size);
  const runs = lookOf(project(NOTE, null, 1.5).spans, lightColors, [], undefined, 1.5).runs;
  expect(runs.some((run) => run.fontSize === type.title.size)).toBe(true);
  expect(runs.some((run) => run.fontSize === type.caption.size)).toBe(true);
});
