/**
 * The screens, from dashi-comp's IPC ($DASHI_COMP_SOCKET, which the
 * compositor gives its session client): which there are, and which one the
 * login form goes on (the others show a backdrop). Follows
 * screens plugged in or out while the login screen shows. Each screen gets
 * the scale its density wants (`defaultScale`, as the desktop picks it), so a
 * HiDPI panel's login screen isn't tiny. The wallpaper and how glass is drawn
 * go the same way: nobody else tells this compositor.
 */

import { isRecord } from "@dashios/schema";
import { defaultScale, type GlassStyle, isBuiltIn } from "@dashios/ui";
import { loginWallpaper } from "./wallpaper.ts";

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

/** The screens whose scale isn't the one their density wants: `{name, scale}` to ask for. */
export function scalesToSet(answer: unknown): { name: string; scale: number }[] {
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
    const wanted = defaultScale({ name, width, height, widthMm, heightMm });
    return wanted === scale ? [] : [{ name, scale: wanted }];
  });
}

/**
 * Where the login form goes (MS-6, decisions.md D1832): a connected screen before the computer's own panel, since that
 * is the one looked at; of several, the main one, else the first.
 */
export function mainScreen(screens: readonly Screen[]): string | undefined {
  const connected = screens.filter((screen) => !isBuiltIn(screen.name));
  const from = connected.length > 0 ? connected : screens;
  return (from.find((screen) => screen.primary) ?? from[0])?.name;
}

export interface ScreenWatch {
  /** Say again how glass is drawn. */
  glass(style: GlassStyle): void;
  stop(): void;
}

export interface ScreenWatchOptions {
  onScreens: (screens: Screen[]) => void;
  glass: GlassStyle;
  path?: string | undefined;
  wallpaper?: { path: string; mode: "fill" } | null;
}

/**
 * Calls `onScreens` with the screens now and whenever they change. Without the
 * socket (an older compositor, a test) it never calls.
 */
export async function watchScreens({
  onScreens,
  glass,
  path = process.env.DASHI_COMP_SOCKET,
  wallpaper = loginWallpaper(),
}: ScreenWatchOptions): Promise<ScreenWatch> {
  if (!path) return { glass: () => {}, stop: () => {} };
  let buffered = "";
  let next = 1;
  const ask = (method: string, params: object = {}): string => `${JSON.stringify({ id: next++, method, params })}\n`;
  const socket = await Bun.connect({
    unix: path,
    socket: {
      data(socket, chunk) {
        buffered += chunk.toString();
        const lines = buffered.split("\n");
        buffered = lines.pop() ?? "";
        for (const line of lines) {
          const frame = parseFrame(line);
          if (!frame) continue;
          const { result, event } = frame;
          if (event === "outputs-changed") socket.write(ask("outputs"));
          else if (isRecord(result) && "outputs" in result) {
            // A new scale changes the outputs, and the screens are read again then.
            for (const change of scalesToSet(result)) socket.write(ask("output", change));
            onScreens(parseScreens(result));
          }
        }
      },
    },
  });
  socket.write(ask("glass-style", glass) + ask("subscribe") + ask("outputs") + (wallpaper ? ask("wallpaper", wallpaper) : ""));
  return { glass: (style) => void socket.write(ask("glass-style", style)), stop: () => void socket.end() };
}

/** One line of the compositor's, or null for one that isn't a message. */
function parseFrame(line: string): Record<string, unknown> | null {
  try {
    const frame: unknown = JSON.parse(line);
    return isRecord(frame) ? frame : null;
  } catch {
    return null;
  }
}
