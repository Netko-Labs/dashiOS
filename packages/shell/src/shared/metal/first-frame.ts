/**
 * The log line that says when the menu bar and the Dock first drew, counted
 * from the shell's start: how long they are missing when the shell starts
 * again (`dashi-session reload-shell`, a restart after a crash). Once each per
 * shell; a second screen's bar or a Dock that moves says nothing more.
 */

import type { NativeTransport } from "@mirinjs/metal";

const said = new Set<string>();

/** Log `name`'s first frame on `host`, the first time any host of that name draws. */
export function sayFirstFrame(
  host: Pick<NativeTransport, "onEvent">,
  name: string,
  now: () => number = () => performance.now(),
  log: (line: string) => void = console.error,
): void {
  if (said.has(name)) return;
  host.onEvent((event) => {
    if (event.type === "frame") firstFrame(name, now, log);
  });
}

/** A resident host also calls this on its first visible frame, after any preparation. */
export function firstFrame(name: string, now: () => number = () => performance.now(), log: (line: string) => void = console.error): void {
  if (said.has(name)) return;
  said.add(name);
  log(`dashi-shell: the ${name} drew its first frame ${Math.round(now())} ms after the shell started`);
}
