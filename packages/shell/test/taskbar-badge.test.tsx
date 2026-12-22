/**
 * What an app says on its taskbar key (design.html DK-3, AN-5; the Mochi set's `bar.js`; decisions.md D1031): a count
 * on the glyph's top right corner in the accent, and a progress in the marks' place, which it takes: the key says
 * one thing at its foot.
 */

import { afterEach, expect, test } from "bun:test";
import { lightColors, TYPE } from "@dashios/ui";
import { type NativeRoot, render, type Toplevel } from "@mirinjs/metal";
import { TaskbarKeyView } from "../src/dock/lib/taskbar-key.tsx";
import type { TaskbarKey } from "../src/dock/lib/taskbar-model.ts";
import { iconPath } from "../src/shared/apps/index.ts";
import { TASKBAR } from "../src/theme.ts";
import { fakeHost } from "./support/editor-view.ts";
import { settle } from "./support/time.ts";

let root: NativeRoot | null = null;
afterEach(() => {
  root?.unmount();
  root = null;
});

const window = (id: number): Toplevel => ({ id, appId: "dev.dashi.files", title: "", activated: false, minimized: false }) as Toplevel;
const key = (windows: Toplevel[]): TaskbarKey => ({
  key: "app:dev.dashi.files",
  entry: { key: "dev.dashi.files", app: { name: "Files", id: "dev.dashi.files", icon: iconPath("files"), exec: ["files"] }, windows } as never,
});

interface Node {
  type?: string;
  props?: Record<string, unknown>;
  children?: unknown[];
}

/** The key drawn on a stand-in host: its nodes by testID, and every node of its tree. */
async function drawn(badge: Parameters<typeof TaskbarKeyView>[0]["badge"], windows = [window(1)]) {
  const host = fakeHost();
  root = render(
    <TaskbarKeyView
      taskbarKey={key(windows)}
      rise={{ offset: 0, opacity: 1 }}
      starting={false}
      attention={false}
      dim={1}
      badge={badge}
      onPress={() => {}}
      onBringForward={() => {}}
      onPointer={() => {}}
      onLayout={() => {}}
      onMenu={() => {}}
    />,
    host.transport,
  );
  await settle();
  const tree = JSON.parse(host.trees.at(-1) ?? "{}") as Node;
  const all: Node[] = [];
  const walk = (node: unknown): void => {
    if (!node || typeof node !== "object") return;
    all.push(node as Node);
    for (const child of (node as Node).children ?? []) walk(child);
  };
  walk(tree);
  const byId = (testID: string): Node | undefined => {
    const id = root?.nodeId(testID);
    return id === undefined ? undefined : all.find((node) => node.props?.id === id);
  };
  return { byId, all };
}

/** The marks: views a mark tall, the text's colour. */
const marks = (all: Node[]) => all.filter((node) => node.props?.height === TASKBAR.mark.height && node.props?.background === lightColors.dot);

test("a count sits on the glyph's top right corner, the accent under white", async () => {
  const { byId, all } = await drawn({ count: 3 });
  const count = byId("taskbar-Files-count");
  expect(count?.props).toMatchObject({ background: lightColors.primary, height: TASKBAR.badge.height + 2 * TASKBAR.badge.ring });
  // Its left edge is 8 in from the glyph's right edge, less its ring.
  expect(count?.props?.left).toBe((TASKBAR.pitch + TASKBAR.glyph) / 2 - TASKBAR.badge.right - TASKBAR.badge.ring);
  const words = all.find((node) => node.type === "text" && JSON.stringify(node.children) === '["3"]');
  expect(words?.props).toMatchObject({ color: lightColors.onPrimary, size: TYPE.panel.micro.size, weight: "bold" });
  // A count leaves the marks as they are.
  expect(marks(all)).toHaveLength(1);
});

test("a progress takes the marks' place: 28 wide on the track, its share in the accent", async () => {
  const { byId, all } = await drawn({ progress: 0.62 }, [window(1), window(2)]);
  const bar = byId("taskbar-Files-progress");
  expect(bar?.props).toMatchObject({ width: TASKBAR.progress.width, height: TASKBAR.mark.height, background: lightColors.track });
  expect(marks(all)).toHaveLength(0);
  expect(all.some((node) => node.props?.background === lightColors.accentInk && node.props?.widthPercent === 0.62)).toBe(true);
});

test("nothing said, nothing drawn but the marks", async () => {
  const { byId, all } = await drawn(undefined, [window(1), window(2)]);
  expect(byId("taskbar-Files-count")).toBeUndefined();
  expect(byId("taskbar-Files-progress")).toBeUndefined();
  expect(marks(all)).toHaveLength(2);
});
