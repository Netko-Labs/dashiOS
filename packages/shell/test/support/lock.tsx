/** The lock on one screen, rendered on a fake host, for the lock's tests. */

import { Appearance } from "@dashi/ui";
import { type NativeEvent, type NativeRoot, type NativeTransport, render } from "@mirinjs/metal";
import { ClockColours } from "../../src/lock/lib/colours.ts";
import { LockScene } from "../../src/lock/lib/scene.ts";
import { type LockLookState, LockScreen } from "../../src/lock/lib/screen.tsx";
import { setWidgetHub, WidgetHub } from "../../src/widgets/index.ts";
import { settle } from "./time.ts";

export const LOOK: LockLookState = {
  lockScreen: undefined,
  reduceMotion: false,
  reduceTransparency: false,
  photo: false,
  status: { layout: "EN", network: null },
  access: { textSize: 1, increaseContrast: false, reduceTransparency: false, reduceMotion: false },
};

export interface LockRun {
  root: NativeRoot;
  trees: string[];
  scene: LockScene;
  areas: { count: number };
  emit(event: NativeEvent): Promise<void>;
  node(testID: string): string;
  /** The last tree the host was sent, parsed. */
  last(): string;
  unmount(): void;
}

/** A laptop's lock (1097 × 686) in `dark` or Light, with an 86 % battery, laid out by the host. */
export async function renderLock(
  options: {
    dark?: boolean;
    look?: Partial<LockLookState>;
    submit?: (password: string) => Promise<"right" | "wrong">;
    access?: (change: Partial<LockLookState["access"]>) => void;
    /** The clock's colours; by default a wallpaper that can't be read (mauve's glass, no plate). */
    colours?: ClockColours;
    /** On a TV: the keys a remote unlocks with. */
    keys?: boolean;
  } = {},
): Promise<LockRun> {
  const areas = { count: 0 };
  const system = { battery: { percent: 86, state: "discharging" as const, minutesLeft: 190 } };
  setWidgetHub(new WidgetHub({ notify() {}, live: false, openArea: () => areas.count++, system: { subscribe: () => () => {}, getSnapshot: () => system } }));
  const trees: string[] = [];
  const listeners: ((event: NativeEvent) => void)[] = [];
  const transport: NativeTransport = {
    send: (tree) => trees.push(tree),
    onEvent: (listener) => listeners.push(listener),
    onClose() {},
    simulate() {},
    close() {},
  };
  const scene = new LockScene();
  const state = { ...LOOK, ...options.look };
  const look = { subscribe: () => () => {}, getSnapshot: () => state };
  const colours =
    options.colours ??
    new ClockColours(
      () => ({ still: { image: "/nowhere.png" }, photo: false }),
      async () => null,
    );
  const root = render(
    <Appearance dark={options.dark ?? false}>
      <LockScreen
        host="main"
        main
        scene={scene}
        look={look}
        colours={colours}
        name="Alex Kim"
        onSubmit={options.submit ?? (async () => "wrong")}
        waitMs={() => 0}
        onPower={() => {}}
        {...(options.keys ? { keys: true } : {})}
        {...(options.access ? { onAccess: options.access } : {})}
      />
    </Appearance>,
    transport,
  );
  const emit = async (event: NativeEvent): Promise<void> => {
    for (const listener of listeners) listener(event);
    await settle();
  };
  const node = (testID: string): string => {
    const found = root.nodeId(testID);
    if (!found) throw new Error(`no node ${testID}`);
    return found;
  };
  await settle();
  await emit({ type: "resize", nodeId: node("lock-screen"), bounds: { x: 0, y: 0, width: 1097, height: 686 } });
  return {
    root,
    trees,
    scene,
    areas,
    emit,
    node,
    last: () => trees.at(-1) ?? "",
    unmount: () => {
      root.unmount();
      setWidgetHub(null);
    },
  };
}

/** A key on the lock with nothing focused (the host's `windowkey`). */
export const key = (nodeId: string, name: string, text?: string): NativeEvent =>
  ({
    type: "windowkey",
    nodeId,
    key: name,
    ...(text === undefined ? {} : { text }),
    ctrl: false,
    alt: false,
    shift: false,
    meta: false,
    repeat: false,
  }) as NativeEvent;
