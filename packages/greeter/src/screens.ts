/**
 * The screens, from dashi-comp's IPC ($DASHI_COMP_SOCKET, which the
 * compositor gives its session client): which there are, and which is the
 * main one (where the login form goes; the others show a backdrop). Follows
 * screens plugged in or out while the login screen shows. Each screen gets
 * the scale its density wants (`defaultScale`, as the desktop picks it), so a
 * HiDPI panel's login screen isn't tiny.
 */

import { isRecord } from "@dashi/shape";
import { defaultScale } from "@dashi/ui";
import { isTv, tvScale } from "./tv.ts";
import { loginLoop, loginWallpaper } from "./wallpaper.ts";

export interface Screen {
  name: string;
  primary: boolean;
}

/** The enabled screens in an `outputs` answer, malformed entries skipped. */
export function parseScreens(answer: unknown): Screen[] {
  const outputs = isRecord(answer) ? answer.outputs : undefined;
  if (!Array.isArray(outputs)) return [];
  return outputs.flatMap((output: unknown): Screen[] => {
    if (!isRecord(output)) return [];
    const { name, enabled, primary } = output;
    if (typeof name !== "string" || name === "" || name.length > 64 || enabled === false) return [];
    return [{ name, primary: primary === true }];
  });
}

/** The screens whose scale isn't the one their density wants (on a TV: its layout's, tv.ts): `{name, scale}` to ask for. */
export function scalesToSet(answer: unknown, tv = false): { name: string; scale: number }[] {
  const outputs = isRecord(answer) ? answer.outputs : undefined;
  if (!Array.isArray(outputs)) return [];
  const number = (value: unknown): number => (typeof value === "number" && Number.isFinite(value) ? value : 0);
  return outputs.flatMap((output: unknown) => {
    if (!isRecord(output)) return [];
    const { name, enabled, mode, physicalMm, scale, transform } = output;
    if (typeof name !== "string" || name === "" || name.length > 64 || enabled === false || typeof scale !== "number") return [];
    const pixels: Record<string, unknown> = isRecord(mode) ? mode : {};
    const size: Record<string, unknown> = isRecord(physicalMm) ? physicalMm : {};
    const turn = isRecord(transform) ? transform.rotation : 0;
    const sideways = turn === 90 || turn === 270;
    const [width, height] = sideways ? [number(pixels.height), number(pixels.width)] : [number(pixels.width), number(pixels.height)];
    const [widthMm, heightMm] = sideways ? [number(size.height), number(size.width)] : [number(size.width), number(size.height)];
    const wanted = tv && height > 0 ? tvScale(height) : defaultScale({ name, width, height, widthMm, heightMm });
    return wanted === scale ? [] : [{ name, scale: wanted }];
  });
}

/** Where the login form goes: the main screen, else the first. */
export function mainScreen(screens: readonly Screen[]): string | undefined {
  return (screens.find((screen) => screen.primary) ?? screens[0])?.name;
}

/**
 * What becomes of the login form when the screens are `screens`; `form` is where it is, or null. With no screen (a TV
 * turned off, a lid closed) it closes: the compositor takes its surface away with the screen, and a form kept for a
 * screen of the same name would never show again.
 */
export function formMove(form: { output: string | undefined } | null, screens: readonly Screen[]): "open" | "close" | "stay" {
  const main = mainScreen(screens);
  if (main === undefined) return form === null ? "stay" : "close";
  return form?.output === main ? "stay" : "open";
}

/**
 * Calls `onScreens` with the screens now and whenever they change; resolves to
 * a stop function. Without the socket (an older compositor, a test) it never calls.
 * The login screen's wallpaper (wallpaper.ts) goes with the first requests, on a TV its loop after it, and no pointer: a
 * remote has none.
 */
export async function watchScreens(
  onScreens: (screens: Screen[]) => void,
  path = process.env.DASHI_COMP_SOCKET,
  wallpaper: { path: string; mode: "fill" } | null = loginWallpaper(),
  loop: { video: string; mode: "fill" } | null = loginLoop(isTv()),
): Promise<() => void> {
  if (!path) return () => {};
  let buffered = "";
  let next = 1;
  const ask = (method: string, params: Record<string, unknown> = {}): string => `${JSON.stringify({ id: next++, method, params })}\n`;
  const socket = await Bun.connect({
    unix: path,
    socket: {
      data(socket, chunk) {
        buffered += chunk.toString();
        const lines = buffered.split("\n");
        buffered = lines.pop() ?? "";
        for (const line of lines) {
          let frame: unknown;
          try {
            frame = JSON.parse(line);
          } catch {
            continue;
          }
          if (!isRecord(frame)) continue;
          const { result, event } = frame;
          if (event === "outputs-changed") socket.write(ask("outputs"));
          else if (result !== undefined && isRecord(result) && "outputs" in result) {
            // A new scale changes the outputs, and the screens are read again then.
            for (const change of scalesToSet(result, isTv())) socket.write(ask("output", change));
            onScreens(parseScreens(result));
          }
        }
      },
    },
  });
  const prints = [wallpaper, loop].map((request) => (request ? ask("wallpaper", request) : "")).join("");
  socket.write(ask("subscribe") + ask("outputs") + prints + (isTv() ? ask("cursor-shown", { shown: false }) : ""));
  return () => socket.end();
}
