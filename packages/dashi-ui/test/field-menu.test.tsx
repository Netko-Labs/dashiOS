import { expect, test } from "bun:test";
import { render } from "@mirinjs/metal";
import { useState } from "react";
import { TextField } from "../src/text-field.tsx";
import { fakeHost } from "./host.ts";
import { settle } from "./support/time.ts";

// A right click on a text field opens its editing menu (D1702): Cut, Copy, Paste and Select All, each sent to the
// field as its keys are (mirin's `TextInputHandle.edit`). Cut and Copy wait for a selection; a secure field never
// gives its words away.

const modifiers = { shift: false, control: false, alt: false, super: false };

function Field({ secure }: { secure?: boolean }) {
  const [value, setValue] = useState("Alex Kim");
  return <TextField testID="name" value={value} onChangeText={setValue} {...(secure ? { secure } : {})} />;
}

async function openMenu(secure: boolean, selection: { start: number; end: number }) {
  const host = fakeHost();
  const root = render(<Field secure={secure} />, host.transport);
  await settle();
  host.emit({ type: "protocol", nodeId: "root", patches: 1, fieldEdits: true });
  const input = root.nodeId("name");
  const area = root.nodeId("name:area");
  if (input === undefined || area === undefined) throw new Error("no field");
  host.emit({ type: "selection", nodeId: input, ...selection });
  host.emit({ type: "contextmenu", nodeId: area, x: 30, y: 12, modifiers });
  await settle();
  const row = (label: string) => root.nodeId(`name:edit-menu:${label}`);
  const edits = () => host.trees.filter((line) => line.startsWith('{"edit"')).map((line) => JSON.parse(line).edit);
  return { host, root, input, row, edits };
}

test("a right click on a field opens its editing menu, and a row edits the field", async () => {
  const { host, root, input, row, edits } = await openMenu(false, { start: 0, end: 4 });
  expect(["Cut", "Copy", "Paste", "Select All"].map((label) => row(label) !== undefined)).toEqual([true, true, true, true]);
  const copy = row("Copy");
  if (copy === undefined) throw new Error("no Copy");
  host.emit({ type: "press", nodeId: copy });
  await settle();
  expect(edits()).toEqual([{ id: input, command: "copy" }]);
  expect(root.nodeId("name:edit-menu")).toBeUndefined();
  root.unmount();
});

test("with nothing selected, or in a secure field, Cut and Copy are off", async () => {
  for (const [secure, selection] of [
    [false, { start: 3, end: 3 }],
    [true, { start: 0, end: 4 }],
  ] as const) {
    const { host, root, row, edits } = await openMenu(secure, selection);
    const ids = ["Cut", "Copy"].map(row);
    expect(ids.every((id) => id !== undefined)).toBe(true);
    for (const id of ids) if (id !== undefined) host.emit({ type: "press", nodeId: id });
    await settle();
    expect(edits()).toEqual([]);
    root.unmount();
  }
});
