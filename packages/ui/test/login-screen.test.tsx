/** The login screen's two steps (LK-3, LK-13): rest and its cards, the picker over the field, Back, power tucked away. */

import { expect, test } from "bun:test";
import { render } from "@mirinjs/metal";
import { useState } from "react";
import { initialsOf, LoginBackdrop, LoginScreen, type LoginScreenProps, type PowerAction } from "../src/sign-in/index.ts";
import { inkGlyph, SKY_PATHS } from "../src/sky.ts";
import { fakeHost, layOut } from "./host.ts";
import { loginProps, nodeOf, type SentNode, stops } from "./support/login.ts";
import { settle } from "./support/time.ts";

async function screen(changes: Partial<LoginScreenProps> = {}) {
  const host = fakeHost();
  const props = loginProps(changes);
  let change = (_next: Partial<LoginScreenProps>): void => {};
  function Shown() {
    const [now, setNow] = useState(props);
    change = (next) => setNow({ ...props, ...next });
    return <LoginScreen {...now} />;
  }
  const root = render(<Shown />, host.transport);
  await settle();
  layOut(host, root.nodeId("login-screen"), 1097, 686);
  await settle();
  const press = async (testID: string): Promise<void> => {
    host.emit({ type: "press", nodeId: root.nodeId(testID) ?? "" });
    await settle();
  };
  const show = async (next: Partial<LoginScreenProps>): Promise<void> => {
    change(next);
    await settle();
  };
  return { host, root, press, show, tree: () => JSON.parse(host.last()) as SentNode };
}

test("at rest: the date, the clock and the cards, nobody's name and nothing Tab stops at; a press goes on", async () => {
  let woken = 0;
  const cards = [
    { key: "weather", label: "Bogotá", glyph: inkGlyph(SKY_PATHS.rain), colour: "sky", figure: "14°", line: "Rain", spoken: "Bogotá, 14 degrees, rain" },
  ] as const;
  const { host, root, press, tree } = await screen({ step: "rest", cards, onWake: () => woken++, onPower: () => {} });
  const sent = host.last();
  expect([root.nodeId("login-rest"), root.nodeId("login-card-weather")]).not.toContain(undefined);
  expect([root.nodeId("login-ask"), root.nodeId("login-people"), root.nodeId("login-field")]).toEqual([undefined, undefined, undefined]);
  expect(sent).toContain("Press any key");
  expect(sent).toContain("Bogotá, 14 degrees, rain");
  expect(sent).not.toContain("Alex Kim");
  expect(stops(tree())).toEqual([]);
  await press("login-screen");
  expect(woken).toBe(1);
  root.unmount();
});

test("asked: the rest is gone, the field over the sheet; Back is the host's", async () => {
  let back = 0;
  const { root, press, show } = await screen({ step: "rest", onBack: () => back++ });
  await show({ step: "sign-in", onBack: () => back++ });
  expect(root.nodeId("login-rest")).toBeUndefined();
  expect(root.nodeId("login-field")).toBeDefined();
  await press("login-back");
  expect(back).toBe(1);
  root.unmount();
});

test("nothing typed: the field only looks like one, so the arrows stay the window's; the first character makes it a field that hides it", async () => {
  const { root, show, tree } = await screen();
  expect(nodeOf(tree(), root.nodeId("login-field"))?.type).not.toBe("input");
  expect(stops(tree()).some((stop) => stop.type === "input")).toBe(false);
  // The ring is there either way: what is typed always goes to the field.
  expect(root.nodeId("login-ring")).toBeDefined();
  await show({ value: "h" });
  expect(root.nodeId("login-ring")).toBeDefined();
  const field = nodeOf(tree(), root.nodeId("login-field"));
  expect(field?.type).toBe("input");
  expect(field?.props.secure).toBe(true);
  expect(field?.props.autofocus).toBe(true);
  root.unmount();
});

test("one ring: the field's goes while another control shows it, comes back when that one lets go or is gone, and stays while red", async () => {
  const { host, root, show } = await screen({ session: { name: "GNOME", onNext: () => {} }, onPower: () => {} });
  const ringed = () => root.nodeId("login-ring") !== undefined;
  const focus = async (id: string, focused: boolean, visible = focused): Promise<void> => {
    host.emit({ type: "focus", nodeId: root.nodeId(id) ?? "", focused, visible });
    await settle();
  };
  for (const id of ["login-back", "login-power", "login-session", "login-person-sam"]) {
    await focus(id, true);
    expect([id, ringed()]).toEqual([id, false]);
    await focus(id, false);
    expect([id, ringed()]).toEqual([id, true]);
  }
  // A press gives it the keyboard, not the ring.
  await focus("login-back", true, false);
  expect(ringed()).toBe(true);
  await show({ value: "h" });
  await focus("login-reveal", true);
  expect(ringed()).toBe(false);
  // A wrong password empties the field: the eye goes, the ring with it.
  await show({ value: "" });
  expect(ringed()).toBe(true);
  await focus("login-power", true);
  await show({ error: true });
  expect(ringed()).toBe(true);
  root.unmount();
});

test("Tab goes from the field to its reveal, power, Back, then the people; power opens Sleep, Restart… and Shut Down…, the last two asking first", async () => {
  const asked: PowerAction[] = [];
  const { host, root, press, tree } = await screen({ value: "hunter2", onPower: (what) => asked.push(what) });
  const order = stops(tree()).map((stop) => stop.props.id);
  expect(order).toEqual(["login-field", "login-reveal", "login-power", "login-back", "login-person-sam"].map((id) => root.nodeId(id)));
  await press("login-power");
  await press("login-shutdown");
  expect(asked).toEqual([]);
  expect(host.last()).toContain("Click again to Shut Down");
  await press("login-shutdown");
  expect(asked).toEqual(["shutdown"]);
  // Sleep goes at once.
  await press("login-sleep");
  expect(asked).toEqual(["shutdown", "sleep"]);
  root.unmount();
});

test("one menu at a time, over its bead; a press elsewhere closes it, and Esc closes it before it goes back", async () => {
  let back = 0;
  const heard: string[] = [];
  const { host, root, press } = await screen({
    onPower: () => {},
    access: { choices: { textSize: 1, increaseContrast: false, reduceTransparency: false, reduceMotion: false }, onChange: () => {} },
    onBack: () => back++,
    onKey: ({ key }) => heard.push(key),
  });
  const open = () => ["access", "power"].filter((menu) => root.nodeId(`login-${menu}-menu`) !== undefined);
  await press("login-access");
  expect(open()).toEqual(["access"]);
  await press("login-power");
  expect(open()).toEqual(["power"]);
  await press("login-menu-away");
  expect(open()).toEqual([]);
  const escape = async (): Promise<void> => {
    host.emit({
      type: "windowkey",
      nodeId: root.nodeId("login-screen") ?? "",
      key: "escape",
      ctrl: false,
      alt: false,
      shift: false,
      meta: false,
      repeat: false,
    });
    await settle();
  };
  await press("login-power");
  await escape();
  expect([open(), heard]).toEqual([[], []]);
  await escape();
  expect(heard).toEqual(["escape"]);
  await press("login-power");
  await press("login-back");
  expect([open(), back]).toEqual([[], 1]);
  root.unmount();
});

test("the one signing in is marked and isn't pressed; choosing another is the host's", async () => {
  const chosen: string[] = [];
  const { root, press, tree } = await screen({ onChoose: (key) => chosen.push(key) });
  const one = nodeOf(tree(), root.nodeId("login-person-alexk"));
  expect(one?.props.access).toMatchObject({ selected: true });
  expect(one?.props.focusable).not.toBe(true);
  await press("login-person-sam");
  expect(chosen).toEqual(["sam"]);
  root.unmount();
});

test("the session to start is under the line where there are several; a press asks for the next", async () => {
  let next = 0;
  const { root, press, show } = await screen({ session: { name: "GNOME", onNext: () => next++ } });
  await press("login-session");
  expect(next).toBe(1);
  await show({ session: undefined });
  expect(root.nodeId("login-session")).toBeUndefined();
  root.unmount();
});

test("another screen shows its wallpaper alone, no clock; a press on it goes on until it is asked", async () => {
  let woken = 0;
  const host = fakeHost();
  const root = render(<LoginBackdrop frosted={false} onWake={() => woken++} />, host.transport);
  await settle();
  expect(host.last()).not.toContain('"type":"text"');
  host.emit({ type: "press", nodeId: root.nodeId("login-backdrop") ?? "" });
  await settle();
  expect(woken).toBe(1);
  root.unmount();
});

test("a person's initials: the first letters of their first two words", () => {
  expect([initialsOf("Alex Kim"), initialsOf("alex"), initialsOf("  "), initialsOf("Ana María López")]).toEqual(["AK", "A", "?", "AM"]);
});
