/**
 * The taskbar's hover pictures as the bar runs them (design.html AN-5; decisions.md D1033; dock/lib/taskbar-hover.tsx):
 * a key rested on asks the compositor for its app's windows and shows a card for each; the cards' live pictures go to
 * the compositor once they hold still; resting on a picture peeks at a window that shows (never at one minimized);
 * a press on a card brings its window forward and the pictures go; the surface takes the pointer over them only while
 * they show.
 */

import { afterEach, expect, test } from "bun:test";
import { type Bounds, type NativeEvent, type NativeRoot, render, type Toplevel, View } from "@mirinjs/metal";
import { useRef } from "react";
import { PEEK_MS, PICTURES_HEADROOM, REST_MS } from "../src/dock/lib/pictures-model.ts";
import { SETTLE_MS, type TaskbarHover, useTaskbarHover } from "../src/dock/lib/taskbar-hover.tsx";
import type { TaskbarKey } from "../src/dock/lib/taskbar-model.ts";
import type { PictureHost, PicturePlace } from "../src/dock/types.ts";
import { iconPath } from "../src/shared/apps/index.ts";
import { fakeHost } from "./support/editor-view.ts";
import { fakeClockEachTest, settle } from "./support/time.ts";

const clock = fakeClockEachTest();

let root: NativeRoot | null = null;
afterEach(() => {
  root?.unmount();
  root = null;
});

const toplevel = (id: number): Toplevel => ({ id, appId: "dev.dashi.files", title: "", activated: false, minimized: false }) as Toplevel;
const FILES: TaskbarKey = {
  key: "app:dev.dashi.files",
  entry: {
    key: "dev.dashi.files",
    app: { name: "Files", id: "dev.dashi.files", icon: iconPath("files"), exec: ["files"] },
    windows: [toplevel(1), toplevel(2)],
  } as never,
};

/** A compositor that answers with two windows, one minimized, and writes down what it is asked. */
function host() {
  const asked = { windows: [] as string[], shown: [] as PicturePlace[][], peeks: [] as Array<number | null>, focused: [] as number[] };
  const answer: PictureHost = {
    windows: async (key) => {
      asked.windows.push(key);
      return [
        { id: 7, title: "Documents", shown: true },
        { id: 9, title: "Downloads", shown: false },
      ];
    },
    show: (places) => void asked.shown.push([...places]),
    peek: (window) => void asked.peeks.push(window),
    focus: (window) => void asked.focused.push(window),
    close: () => {},
  };
  return { answer, asked };
}

async function mount(pictures: PictureHost) {
  const surface = fakeHost();
  const regions: Bounds[][] = [];
  const hover: { current: TaskbarHover | null } = { current: null };
  function Bar() {
    const laid = useRef(new Map([[FILES.key, { x: 100, y: PICTURES_HEADROOM + 4, width: 44, height: 40 }]]));
    hover.current = useTaskbarHover({ host: pictures, keys: [FILES], laid, width: 1097, output: "eDP-1", onRegion: (rects) => void regions.push([...rects]) });
    return <View>{hover.current.panel}</View>;
  }
  root = render(<Bar />, surface.transport);
  await settle();
  const emit = (event: NativeEvent): void => surface.emit(event);
  const id = (testID: string): string | undefined => root?.nodeId(testID);
  return { hover, regions, emit, id };
}

test("resting on a key shows a card per window; their pictures go to the compositor once they hold still", async () => {
  const { answer, asked } = host();
  const bar = await mount(answer);
  bar.hover.current?.keyHover(FILES.key, true);
  await clock.advance(REST_MS);
  await settle();
  expect(asked.windows).toEqual(["dev.dashi.files"]);
  expect(bar.id("taskbar-pictures")).toBeDefined();
  expect(bar.id("taskbar-picture-7")).toBeDefined();
  expect(bar.id("taskbar-picture-9")).toBeDefined();
  // The surface takes the pointer over the pictures now.
  expect(bar.regions.at(-1)).toHaveLength(2);
  const live = bar.id("taskbar-picture-7-live");
  if (!live) throw new Error("no picture");
  bar.emit({ type: "resize", nodeId: live, bounds: { x: 40, y: 38, width: 180, height: 108 } } as NativeEvent);
  await clock.advance(SETTLE_MS - 10);
  expect(asked.shown).toEqual([]);
  await clock.advance(20);
  expect(asked.shown.at(-1)).toEqual([{ window: 7, x: 40, y: 38, w: 180, h: 108 }]);
});

test("resting on a picture peeks at a window that shows, never at a minimized one", async () => {
  const { answer, asked } = host();
  const bar = await mount(answer);
  bar.hover.current?.keyHover(FILES.key, true);
  await clock.advance(REST_MS);
  await settle();
  const panel = bar.id("taskbar-pictures");
  const shown = bar.id("taskbar-picture-7");
  const minimized = bar.id("taskbar-picture-9");
  if (!panel || !shown || !minimized) throw new Error("no pictures");
  bar.emit({ type: "hover", nodeId: panel, hovered: true } as NativeEvent);
  bar.emit({ type: "hover", nodeId: minimized, hovered: true } as NativeEvent);
  await clock.advance(PEEK_MS + 10);
  expect(asked.peeks.filter((peek) => peek !== null)).toEqual([]);
  bar.emit({ type: "hover", nodeId: minimized, hovered: false } as NativeEvent);
  bar.emit({ type: "hover", nodeId: shown, hovered: true } as NativeEvent);
  await clock.advance(PEEK_MS + 10);
  expect(asked.peeks.at(-1)).toBe(7);
  // Its close button shows while it is pointed at.
  expect(bar.id("taskbar-picture-7-close")).toBeDefined();
});

test("a press on a card brings its window forward; the pictures go and nothing is peeked", async () => {
  const { answer, asked } = host();
  const bar = await mount(answer);
  bar.hover.current?.keyHover(FILES.key, true);
  await clock.advance(REST_MS);
  await settle();
  const card = bar.id("taskbar-picture-7");
  if (!card) throw new Error("no card");
  bar.emit({ type: "press", nodeId: card } as NativeEvent);
  await settle();
  expect(asked.focused).toEqual([7]);
  expect(bar.id("taskbar-pictures")).toBeUndefined();
  expect(asked.peeks.at(-1) ?? null).toBeNull();
  expect(bar.regions.at(-1)).toHaveLength(1);
});

test("a bar that goes mid-peek ends the peek and takes its pictures back", async () => {
  const { answer, asked } = host();
  const bar = await mount(answer);
  bar.hover.current?.keyHover(FILES.key, true);
  await clock.advance(REST_MS);
  await settle();
  const panel = bar.id("taskbar-pictures");
  const card = bar.id("taskbar-picture-7");
  const live = bar.id("taskbar-picture-7-live");
  if (!panel || !card || !live) throw new Error("no pictures");
  bar.emit({ type: "resize", nodeId: live, bounds: { x: 40, y: 38, width: 180, height: 108 } } as NativeEvent);
  bar.emit({ type: "hover", nodeId: panel, hovered: true } as NativeEvent);
  bar.emit({ type: "hover", nodeId: card, hovered: true } as NativeEvent);
  await clock.advance(PEEK_MS + SETTLE_MS);
  expect(asked.peeks.at(-1)).toBe(7);
  expect(asked.shown.at(-1)).toHaveLength(1);
  root?.unmount();
  root = null;
  await settle();
  expect(asked.peeks.at(-1)).toBeNull();
  expect(asked.shown.at(-1)).toEqual([]);
});
