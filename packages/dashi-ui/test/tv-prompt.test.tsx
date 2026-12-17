/** A prompt over a whole TV, worked with a remote's keys alone (D1712). */

import { expect, test } from "bun:test";
import { render } from "@mirinjs/metal";
import { useState } from "react";
import { TvPrompt } from "../src/tv/index.ts";
import { fakeHost } from "./host.ts";
import { windowKey } from "./support/controls-view.ts";
import { fakeClockEachTest, settle } from "./support/time.ts";

fakeClockEachTest();

function prompt(ways: { pin: boolean; password: boolean }) {
  const host = fakeHost();
  const seen = { value: "", submitted: 0, cancelled: 0 };
  function Prompt() {
    const [value, setValue] = useState("");
    seen.value = value;
    return (
      <TvPrompt
        size={{ width: 1920, height: 1080 }}
        textSize={1}
        print={null}
        question="An app wants to install software"
        about="Signing in as Alex Kim"
        ways={ways}
        value={value}
        onChangeText={setValue}
        onSubmit={() => seen.submitted++}
        onCancel={() => seen.cancelled++}
        placeholder="Password"
        secure
        hint={(by) => `Your ${by}`}
        error={false}
        busy={false}
      />
    );
  }
  const root = render(<Prompt />, host.transport);
  const press = async (...keys: string[]): Promise<void> => {
    await settle();
    for (const key of keys) host.emit(windowKey(root.nodeId("tv-prompt") ?? "", key));
    await settle();
  };
  return { host, root, press, seen };
}

test("a PIN answers it, and Back with nothing typed cancels", async () => {
  const { host, root, press, seen } = prompt({ pin: true, password: true });
  await press("enter", "enter", "enter", "enter", "down", "down", "right", "enter");
  expect([seen.value, seen.submitted]).toEqual(["5555", 1]);
  expect(host.last()).toContain("Your pin");
  await press("escape", "escape", "escape", "escape");
  expect([seen.value, seen.cancelled]).toEqual(["", 0]);
  await press("escape");
  expect(seen.cancelled).toBe(1);
  root.unmount();
});

test("without a PIN the password's keys show; without a password there is no way to them", async () => {
  const password = prompt({ pin: false, password: true });
  await password.press("enter");
  expect([password.seen.value, password.root.nodeId("tv-pin-5")]).toEqual(["a", undefined]);
  password.root.unmount();
  const pin = prompt({ pin: true, password: false });
  await settle();
  expect([pin.root.nodeId("tv-pin-password"), pin.root.nodeId("tv-pin-5") !== undefined]).toEqual([undefined, true]);
  pin.root.unmount();
});
