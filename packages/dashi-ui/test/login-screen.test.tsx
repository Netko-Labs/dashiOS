/** The login screen and the lock's sign-in (LK-3, LK-4): the field, power tucked away, the people at the bottom left. */

import { expect, test } from "bun:test";
import { render } from "@mirinjs/metal";
import { initialsOf, LoginScreen, type PowerAction } from "../src/sign-in/index.ts";
import { fakeHost, layOut } from "./host.ts";
import { settle } from "./support/time.ts";

interface Node {
  type: string;
  props: Record<string, unknown>;
  children?: unknown[];
}

const isNode = (child: unknown): child is Node => typeof child === "object" && child !== null && "props" in child;

/** The keyboard's stops in a sent tree, in Tab's order: fields and focusable views. */
function stops(tree: Node, out: Node[] = []): Node[] {
  if (tree.type === "input" || tree.props.focusable === true) out.push(tree);
  for (const child of tree.children ?? []) if (isNode(child)) stops(child, out);
  return out;
}

const PEOPLE = [
  { key: "alexk", name: "Alex Kim" },
  { key: "sam", name: "Sam Park" },
];

function screen(onPower: (what: PowerAction) => void, chosen: string[] = []) {
  const host = fakeHost();
  const root = render(
    <LoginScreen
      day="Tuesday, December 1"
      time="9:41"
      display={false}
      name="Alex Kim"
      value=""
      onChangeText={() => {}}
      onSubmit={() => {}}
      hint=""
      people={PEOPLE}
      chosen="alexk"
      onChoose={(key) => chosen.push(key)}
      onPower={onPower}
    />,
    host.transport,
  );
  return { host, root };
}

test("Tab goes from the field to its reveal, power, then the people; power opens Sleep, Restart… and Shut Down…, the last two asking first", async () => {
  const asked: PowerAction[] = [];
  const { host, root } = screen((what) => asked.push(what));
  await settle();
  layOut(host, root.nodeId("login-screen"), 1097, 686);
  await settle();
  const order = stops(JSON.parse(host.last()) as Node);
  expect(order[0]?.type).toBe("input");
  expect(order[1]?.props.id).toBe(root.nodeId("login-reveal"));
  expect(order[2]?.props.id).toBe(root.nodeId("login-power"));
  expect(order.at(-1)?.props.id).toBe(root.nodeId("login-person-sam"));
  host.emit({ type: "press", nodeId: root.nodeId("login-power") ?? "" });
  await settle();
  const shutDown = root.nodeId("login-shutdown") ?? "";
  host.emit({ type: "press", nodeId: shutDown });
  await settle();
  expect(asked).toEqual([]);
  expect(host.last()).toContain("Click again to Shut Down");
  host.emit({ type: "press", nodeId: shutDown });
  await settle();
  expect(asked).toEqual(["shutdown"]);
  // Sleep goes at once.
  host.emit({ type: "press", nodeId: root.nodeId("login-sleep") ?? "" });
  await settle();
  expect(asked).toEqual(["shutdown", "sleep"]);
  root.unmount();
});

test("everyone at the bottom left, the one signing in marked; choosing another is the host's", async () => {
  const chosen: string[] = [];
  const { host, root } = screen(() => {}, chosen);
  await settle();
  layOut(host, root.nodeId("login-screen"), 1097, 686);
  await settle();
  expect(root.nodeId("login-person-alexk")).toBeDefined();
  host.emit({ type: "press", nodeId: root.nodeId("login-person-sam") ?? "" });
  await settle();
  expect(chosen).toEqual(["sam"]);
  root.unmount();
});

test("a person's initials: the first letters of their first two words", () => {
  expect([initialsOf("Alex Kim"), initialsOf("alex"), initialsOf("  "), initialsOf("Ana María López")]).toEqual(["AK", "A", "?", "AM"]);
});
