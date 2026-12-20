/**
 * Accessibility before anyone signs in (LK-4, LK-5; D1164): the password's reveal, and the Accessibility bead beside
 * power on the lock and the login screen, which steps Text size and flips the switches the host says act there.
 */

import { expect, test } from "bun:test";
import { render } from "@mirinjs/metal";
import { type AccessChoices, LoginScreen, nextTextSize } from "../src/sign-in/index.ts";
import { fakeHost, layOut } from "./host.ts";
import { settle } from "./support/time.ts";

const CHOICES: AccessChoices = { textSize: 1, increaseContrast: false, reduceTransparency: false, reduceMotion: false };

function screen(changes: Partial<AccessChoices>[], switches?: readonly ("increaseContrast" | "reduceTransparency" | "reduceMotion")[]) {
  const host = fakeHost();
  const root = render(
    <LoginScreen
      day="Tuesday, December 1"
      time="9:41"
      display={false}
      name="Alex Kim"
      value="hunter2"
      onChangeText={() => {}}
      onSubmit={() => {}}
      hint=""
      onPower={() => {}}
      access={{ choices: CHOICES, onChange: (change) => changes.push(change), ...(switches ? { switches } : {}) }}
    />,
    host.transport,
  );
  return { host, root };
}

/** The props of the node `nodeId` in the last sent tree. */
function propsOf(tree: string, nodeId: string | undefined): Record<string, unknown> | undefined {
  const find = (node: unknown): Record<string, unknown> | undefined => {
    if (typeof node !== "object" || node === null || !("props" in node)) return undefined;
    const props = (node as { props: Record<string, unknown> }).props;
    if (props.id === nodeId) return props;
    for (const child of (node as { children?: unknown[] }).children ?? []) {
      const found = find(child);
      if (found) return found;
    }
    return undefined;
  };
  return find(JSON.parse(tree));
}

test("the password's reveal shows what was typed and hides it again", async () => {
  const { host, root } = screen([]);
  await settle();
  layOut(host, root.nodeId("login-screen"), 1097, 686);
  await settle();
  const field = () => JSON.stringify(propsOf(host.last(), root.nodeId("login-field")));
  expect(field()).toContain('"secure":true');
  host.emit({ type: "press", nodeId: root.nodeId("login-reveal") ?? "" });
  await settle();
  expect(field()).not.toContain('"secure":true');
  expect(host.last()).toContain("Hide password");
  host.emit({ type: "press", nodeId: root.nodeId("login-reveal") ?? "" });
  await settle();
  expect(field()).toContain('"secure":true');
  root.unmount();
});

test("the bead sits before power in Tab's order, and its rows step Text size and flip the switches", async () => {
  const changes: Partial<AccessChoices>[] = [];
  const { host, root } = screen(changes);
  await settle();
  layOut(host, root.nodeId("login-screen"), 1097, 686);
  await settle();
  const tree = host.last();
  expect(tree.indexOf(root.nodeId("login-access") ?? "?")).toBeLessThan(tree.indexOf(root.nodeId("login-power") ?? "?"));
  host.emit({ type: "press", nodeId: root.nodeId("login-access") ?? "" });
  await settle();
  for (const row of ["text-size", "increaseContrast", "reduceTransparency", "reduceMotion"]) expect(root.nodeId(`login-access-${row}`)).toBeDefined();
  host.emit({ type: "press", nodeId: root.nodeId("login-access-text-size") ?? "" });
  host.emit({ type: "press", nodeId: root.nodeId("login-access-increaseContrast") ?? "" });
  await settle();
  expect(changes).toEqual([{ textSize: 1.15 }, { increaseContrast: true }]);
  root.unmount();
});

test("the login screen's bead shows only the switches that act there", async () => {
  const { host, root } = screen([], ["increaseContrast", "reduceTransparency"]);
  await settle();
  layOut(host, root.nodeId("login-screen"), 1097, 686);
  await settle();
  host.emit({ type: "press", nodeId: root.nodeId("login-access") ?? "" });
  await settle();
  expect([root.nodeId("login-access-reduceTransparency") !== undefined, root.nodeId("login-access-reduceMotion")]).toEqual([true, undefined]);
  root.unmount();
});

test("Text size steps Default, Large, Larger, Largest, and round again", () => {
  expect([nextTextSize(1), nextTextSize(1.15), nextTextSize(1.3), nextTextSize(1.5)]).toEqual([1.15, 1.3, 1.5, 1]);
});
