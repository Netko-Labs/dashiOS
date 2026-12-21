import { expect, test } from "bun:test";
import { CAPSULE, RISTRETTO } from "@dashios/ui";
import { type Bounds, type NativeEvent, type NativeTransport, render } from "@mirinjs/metal";
import { cue } from "../src/capsule/lib/edge-caption.tsx";
import { FakeVoice } from "../src/capsule/lib/fake.ts";
import { CapsuleView, type ViewState } from "../src/capsule/lib/view.tsx";
import { cell, createPillHub } from "../src/shared/pill/index.ts";
import { settle, until } from "./support/time.ts";

const listen = { phase: "listening", text: "When is the last train?", answering: false } as const;
const full = "The last train leaves at ten.";
const reply = { phase: "answer", words: full.split(" "), at: 4, full } as const;

test("partial, spoken and follow-up captions highlight the right word, even on a narrow screen", () => {
  expect(cue(listen, "", 16).at(-1)).toEqual({ word: "train?", color: RISTRETTO.yellow.dark });
  expect(cue(reply, "", 11).at(-1)).toEqual({ word: "at", color: RISTRETTO.sky.dark });
  const spoken = cue(reply, "", 16);
  expect(spoken.find((part) => part.word === "at")?.color).toBe(RISTRETTO.sky.dark);
  expect(spoken.at(-1)?.color).toBe(CAPSULE.softOnInk);
  const waiting = cue({ ...listen, text: "", until: 1000 }, full, 60);
  expect(waiting.map((part) => part.word).join(" ")).toBe(full);
  expect(waiting.every((part) => part.color === CAPSULE.white)).toBe(true);
  expect(cue({ ...listen, text: "" }, "old answer", 60)).toEqual([]);
});

test("only controls claim pointer bounds, and a reply can hand off to dictation", async () => {
  const hub = createPillHub();
  const voice = new FakeVoice();
  const state = cell<ViewState>({
    shown: { kind: "voice", state: listen },
    place: { seat: "home", bottom: 80, at: { centre: true }, maxWidth: 700, tail: 400 },
    cardBottom: 60,
  });
  const trees: string[] = [];
  const bounds: Bounds[] = [];
  const actions: unknown[] = [];
  const events: ((event: NativeEvent) => void)[] = [];
  const host: NativeTransport = { send: (tree) => trees.push(tree), onEvent: (fn) => events.push(fn), onClose() {}, simulate() {}, close() {} };
  const root = render(
    <CapsuleView
      voice={voice}
      state={state}
      level={hub.level}
      persona={hub.persona}
      now={Date.now}
      still={() => true}
      onVoice={(c) => actions.push(c)}
      onDictation={(c) => actions.push(c)}
      talkKey={() => "Dashi"}
      onCard={() => {}}
      onGo={() => {}}
      onBounds={(b) => bounds.push(b)}
    />,
    host,
  );
  try {
    await until(() => !!root.nodeId("edge-frame"), "edge layout");
    const send = (event: NativeEvent) => {
      for (const fn of events) fn(event);
    };
    send({ type: "resize", nodeId: root.nodeId("edge-frame") ?? "", bounds: { x: 0, y: 0, width: 1280, height: 800 } });
    await until(() => !!root.nodeId("edge-actions"), "the voice controls");
    expect(bounds).toEqual([]);
    const controls = { x: 540, y: 710, width: 200, height: 42 };
    send({ type: "resize", nodeId: root.nodeId("edge-actions") ?? "", bounds: controls });
    expect(bounds).toEqual([controls]);
    expect(root.nodeId("edge-glow:listen")).toBeDefined();
    const count = trees.length;
    hub.level.set(0.8);
    await settle();
    expect(trees).toHaveLength(count);
    send({ type: "press", nodeId: root.nodeId("edge:Pause") ?? "" });
    expect(voice.getSnapshot()).toEqual({ kind: "open", mode: "paused" });
    state.set({ ...state.getSnapshot(), shown: { kind: "voice", state: { phase: "open", mode: "paused" } } });
    await until(() => !!root.nodeId("edge:Resume"), "paused");
    expect(root.nodeId("edge-glow:listen")).toBeUndefined();
    send({ type: "press", nodeId: root.nodeId("edge:Type a message") ?? "" });
    expect(voice.getSnapshot()).toEqual({ kind: "open", mode: "typing" });
    state.set({ ...state.getSnapshot(), working: true, shown: { kind: "voice", state: reply } });
    await until(() => !!root.nodeId("edge:Dictate"), "reply over an app");
    expect(root.nodeId("edge-glow:speak")).toBeDefined();
    send({ type: "press", nodeId: root.nodeId("edge:Dictate") ?? "" });
    expect(actions).toEqual([{ do: "start" }]);
  } finally {
    root.unmount();
  }
});
