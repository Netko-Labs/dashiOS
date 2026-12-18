/** Words typed with a remote on an app's page (D1718): what each key does to them, and the keys drawn. */

import { expect, test } from "bun:test";
import { render } from "@mirinjs/metal";
import { TV_TYPING_START, type TvKey, TvPage, TvTyping, type TvTypingState, typingPress, typingStep } from "../src/tv/index.ts";
import { fakeHost, layOut } from "./host.ts";
import { settle } from "./support/time.ts";

const MOVE = (direction: "up" | "down" | "left" | "right"): TvKey => ({ kind: "move", direction });
const CENTER: TvKey = { kind: "choose", held: false };
const BACK: TvKey = { kind: "back", held: false };
const after = (state: TvTypingState, ...keys: TvKey[]): TvTypingState => keys.reduce((now, key) => typingStep(now, key).state, state);

test("Center types the key under the ring, and a real keyboard types too", () => {
  // The ring starts on "a"; one to the right is "b".
  expect(after(TV_TYPING_START, CENTER, MOVE("right"), CENTER, { kind: "text", text: "c" }).text).toBe("abc");
  // A held Center types nothing: it would fill the field with one letter.
  expect(typingStep(TV_TYPING_START, { kind: "choose", held: true }).state.text).toBe("");
});

test("Back takes a letter away, held it takes them all, and with nothing typed it leaves", () => {
  const typed = after(TV_TYPING_START, { kind: "text", text: "maps" });
  expect(typingStep(typed, BACK).state.text).toBe("map");
  expect(typingStep(typed, { kind: "backspace" }).state.text).toBe("map");
  expect(typingStep(typed, { kind: "back", held: true }).state.text).toBe("");
  expect([typingStep(typed, BACK).leaves, typingStep(TV_TYPING_START, BACK).leaves]).toEqual([undefined, true]);
  // Held with nothing typed stays: a Back kept down erases and stops there.
  expect(typingStep(TV_TYPING_START, { kind: "back", held: true }).leaves).toBeUndefined();
});

test("the last key submits what is typed, and nothing when nothing is", () => {
  const onLast = (state: TvTypingState): TvTypingState =>
    after(state, MOVE("down"), MOVE("down"), MOVE("down"), ...Array.from({ length: 9 }, () => MOVE("right")));
  expect(typingStep(onLast(TV_TYPING_START), CENTER).submits).toBeUndefined();
  expect(typingStep(onLast(after(TV_TYPING_START, { kind: "text", text: "  " })), CENTER).submits).toBeUndefined();
  const step = typingStep(onLast(after(TV_TYPING_START, { kind: "text", text: "vlc" })), CENTER);
  expect([step.submits, step.state.text]).toEqual([true, "vlc"]);
});

test("a pointer on a key moves the ring there and types it", () => {
  // Row 1 is the first letters: column 2 is "c".
  const step = typingPress(TV_TYPING_START, 1, 2);
  expect([step.state.text, step.state.keys.row, step.state.keys.column]).toEqual(["c", 1, 2]);
});

test("the page shows what is typed over the keys, the last saying what typing is for", async () => {
  const host = fakeHost();
  const root = render(
    <TvPage title="Search" where="Packages" time="9:41" hint="Center types" onKey={() => {}}>
      <TvTyping state={{ ...TV_TYPING_START, text: "vlc" }} placeholder="Search Flathub" submit="Search" onPress={() => {}} />
    </TvPage>,
    host.transport,
  );
  await settle();
  layOut(host, root.nodeId("tv-page"), 1920, 1080);
  await settle();
  const shows = (testID: string): boolean => root.nodeId(testID) !== undefined;
  expect([shows("tv-field"), shows("tv-keys"), shows("tv-key-submit"), shows("tv-ring"), host.last().includes('"vlc"')]).toEqual([
    true,
    true,
    true,
    true,
    true,
  ]);
  root.unmount();
});
