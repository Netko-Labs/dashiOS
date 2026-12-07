/**
 * What a Dock or taskbar key says, with no light behind it (design.html AN-2, AN-3; decisions.md D1390): its marks (a
 * long one in front, a pink one asking, the dot alone minimized, the glyph at 55 %), and nothing drawn behind its glyph
 * in any state. And the taskbar's keys: one per app, Windows' click rule (AN-5, D938).
 */

import { afterEach, describe, expect, test } from "bun:test";
import { lightColors } from "@dashi/ui";
import { type NativeRoot, render, type Toplevel } from "@mirinjs/metal";
import { AT_REST, isLit, keyMark, keyState } from "../src/dock/lib/key-state.ts";
import { TaskbarKeyView } from "../src/dock/lib/taskbar-key.tsx";
import { taskbarCenters, taskbarClick, taskbarKeys } from "../src/dock/lib/taskbar-model.ts";
import { iconPath } from "../src/shared/apps/index.ts";
import { fakeHost } from "./support/editor-view.ts";
import { settle } from "./support/time.ts";

const window = (id: number, over: Partial<Toplevel> = {}): Toplevel =>
  ({ id, appId: "dev.dashi.files", title: "", activated: false, minimized: false, ...over }) as Toplevel;
const files = { name: "Files", id: "dev.dashi.files", icon: iconPath("files"), exec: ["files"] };

let root: NativeRoot | null = null;
afterEach(() => {
  root?.unmount();
  root = null;
});

describe("a key's state and its mark (AN-2, AN-3)", () => {
  test("in front, minimized, lit while the app runs and shows (Hotaru)", () => {
    const front = keyState({ windows: [window(1, { activated: true })] }, false);
    expect(front).toEqual({ front: true, attention: false, minimized: false });
    const hidden = keyState({ windows: [window(1, { minimized: true })] }, false);
    expect(hidden.minimized).toBe(true);
    expect(isLit(true, front)).toBe(true);
    expect(isLit(true, hidden)).toBe(false);
  });

  test("the Dock's dot is long in front and pink when a window asks; the taskbar's dash the same, long while it asks", () => {
    expect(keyMark({ ...AT_REST, attention: true }, "dock")).toEqual({ width: 4, pink: true, strong: true });
    expect(keyMark({ ...AT_REST, front: true }, "dock").width).toBe(10);
    expect(keyMark({ ...AT_REST, front: true, minimized: true }, "dock").width).toBe(4);
    expect(keyMark({ ...AT_REST, front: true }, "bar")).toEqual({ width: 16, pink: false, strong: true });
    expect(keyMark({ ...AT_REST, attention: true }, "bar")).toEqual({ width: 16, pink: true, strong: true });
    expect(keyMark(AT_REST, "bar")).toEqual({ width: 6, pink: false, strong: false });
  });

  test("a taskbar key in front that asks draws its glyph and a pink mark, and no picture behind the glyph", async () => {
    const host = fakeHost();
    root = render(
      <TaskbarKeyView
        taskbarKey={{ key: "app:dev.dashi.files", entry: { key: "dev.dashi.files", app: files, windows: [window(1, { activated: true })] } as never }}
        rise={{ offset: 0, opacity: 1 }}
        starting={false}
        attention
        dim={1}
        onPress={() => {}}
        onBringForward={() => {}}
        onPointer={() => {}}
        onLayout={() => {}}
        onMenu={() => {}}
      />,
      host.transport,
    );
    await settle();
    const tree = host.trees.at(-1) ?? "";
    expect(root.nodeId("taskbar-Files-attention")).toBeDefined();
    expect(tree).toContain(lightColors.attentionMark);
    // One picture: the glyph (its own reflection, Hotaru, is inside it); no light lies under it.
    expect(tree.match(/"type":"image"/g) ?? []).toHaveLength(1);
  });
});

describe("the taskbar: icons only, one key per app (AN-5)", () => {
  const entry = (key: string, windows: Toplevel[]) => ({ key, app: { ...files, id: key }, windows, pinned: true });

  test("one key per app, the kept first, whatever its windows", () => {
    const layout = { pinned: [entry("a", [window(1), window(2)])], running: [entry("b", [window(3)])] };
    expect(taskbarKeys(layout).map((key) => key.key)).toEqual(["app:a", "app:b"]);
    expect(taskbarCenters(["a"], new Map([["app:a", { x: 10, width: 44 }]]))).toEqual([32]);
    expect(taskbarCenters(["a"], new Map())).toBeNull();
  });

  test("Windows' rule: start it; restore it; minimize the only window in front; with more, bring the next forward", () => {
    expect(taskbarClick(entry("a", []))).toEqual({ kind: "launch" });
    expect(taskbarClick(entry("a", [window(1, { minimized: true })]))).toEqual({ kind: "activate", window: 1 });
    expect(taskbarClick(entry("a", [window(1, { activated: true })]))).toEqual({ kind: "minimize", window: 1 });
    expect(taskbarClick(entry("a", [window(1, { activated: true }), window(2)]))).toEqual({ kind: "activate", window: 2 });
    expect(taskbarClick(entry("a", [window(1), window(2)]))).toEqual({ kind: "activate", window: 2 });
  });
});
