import { expect, test } from "bun:test";
import {
  AppletsClient,
  isRange,
  type Manifest,
  type Monitor,
  monitorName,
  PROTOCOL,
  parseAppletShellMessage,
  parseDisplays,
  parseManifest,
  parseMonitor,
  SCREENS_PROTOCOL,
  type ScreenMode,
  type SocketHandlers,
  wholeHertz,
} from "../src/index.ts";
import { ASUS } from "./fixtures.ts";

const line = (value: unknown): string => JSON.stringify(value);

/** The XG27JCEG as dashi-hardware's fake reads it (data/fixtures/xg27jceg). */
const XG27: Monitor = {
  connector: "DP-2",
  card: "card1",
  make: "ASUS",
  model: "XG27JCEG",
  ddc: "ready",
  controls: {
    brightness: { value: 100, min: 0, max: 100 },
    input: { value: 26, choices: [17, 18, 15, 26] },
  },
};

test("Displays(): read whole; a bad monitor left out, anything else refused", () => {
  const monitors = parseDisplays(line({ displays: [XG27] }));
  expect(monitors).toEqual([XG27]);
  const [monitor] = monitors ?? [];
  expect(monitor && isRange(monitor.controls.brightness ?? { value: 0, choices: [] })).toBe(true);
  expect(monitor && isRange(monitor.controls.input ?? { value: 0, min: 0, max: 1 })).toBe(false);
  expect(parseDisplays(line({ displays: [{ ...XG27, connector: "../x" }, XG27] }))).toHaveLength(1);
  expect(parseDisplays("not json")).toBeNull();
  expect(parseDisplays(line({ displays: "DP-2" }))).toBeNull();
  expect(parseDisplays(42)).toBeNull();
  // A newer service's field is skipped, not trusted.
  expect(parseDisplays(line({ displays: [{ ...XG27, serial: "x" }], newer: true }))?.[0]).not.toHaveProperty("serial");
});

test("SetDisplay's answer and a monitor's name", () => {
  expect(parseMonitor(line({ ...XG27, ddc: "probing" }))).toMatchObject({ connector: "DP-2", ddc: "probing" });
  expect(parseMonitor(line({ ...XG27, ddc: "maybe" }))).toBeNull();
  expect(monitorName(XG27)).toBe("ASUS XG27JCEG");
  expect(monitorName({ ...XG27, make: null, model: null })).toBe("DP-2");
});

const PANEL: ScreenMode = { output: "eDP-1", width: 2880, height: 1800, refreshHz: 120, scale: 1.75, builtIn: true };
const SCREENS: ScreenMode[] = [{ output: "DP-2", width: 5120, height: 2880, refreshHz: 74.97, scale: 2, builtIn: false }, PANEL];

test("the screens message: read whole, a bad screen left out, the hertz people say", () => {
  expect(parseAppletShellMessage(line({ type: "screens", screens: SCREENS }))).toEqual({ type: "screens", screens: SCREENS });
  expect(parseAppletShellMessage(line({ type: "screens", screens: [{ output: "DP-2" }, PANEL] }))).toEqual({ type: "screens", screens: [PANEL] });
  expect(parseAppletShellMessage(line({ type: "screens", screens: "DP-2" }))).toBeNull();
  expect(SCREENS.map(wholeHertz)).toEqual([75, 120]);
  expect(SCREENS_PROTOCOL).toBe(7);
  expect(PROTOCOL).toBeGreaterThanOrEqual(SCREENS_PROTOCOL);
});

function fakeShell() {
  let handlers: SocketHandlers | null = null;
  const later: Array<() => void> = [];
  const connect = (_path: string, given: SocketHandlers): void => {
    handlers = given;
    given.open({ write: (data) => data.byteLength, end: () => {} });
  };
  const reply = (message: unknown): void => handlers?.data(new TextEncoder().encode(`${JSON.stringify(message)}\n`));
  return { connect, reply, drop: () => handlers?.close(), later };
}

test("the client: the screens only from a shell that speaks 7, and null again when it goes", () => {
  const shell = fakeShell();
  const manifest = parseManifest({ ...ASUS, permissions: ["hardware.displays"] }) as Manifest;
  const applets = new AppletsClient({
    path: "/run/x.sock",
    manifest,
    connect: shell.connect,
    exists: () => true,
    later: (fn) => {
      shell.later.push(fn);
      return () => {};
    },
  });
  applets.show({ id: "display", title: "ASUS Display", label: "75 Hz" });
  const heard: Array<ScreenMode[] | null> = [];
  applets.screenModes.subscribe((modes) => heard.push(modes));
  // An older Dashi: a stray line isn't believed.
  shell.reply({ type: "welcome", protocol: 6 });
  shell.reply({ type: "screens", screens: SCREENS });
  expect(applets.screenModes.current).toBeNull();
  shell.drop();
  shell.later.shift()?.();
  shell.reply({ type: "welcome", protocol: 7 });
  shell.reply({ type: "screens", screens: SCREENS });
  shell.reply({ type: "screens", screens: SCREENS });
  expect(applets.screenModes.current).toEqual(SCREENS);
  expect(heard).toEqual([SCREENS]);
  shell.drop();
  expect(applets.screenModes.current).toBeNull();
  expect(heard.at(-1)).toBeNull();
});
