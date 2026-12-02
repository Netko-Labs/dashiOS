/**
 * The agents' overlay that is not a queued sheet (../agent-sheets.tsx): the
 * note after a stop, a Metal surface in the shell's process. "Your turn" is
 * no overlay: the menu bar and the window's ring say it (turns.ts).
 */

import { type NativeHostTransport, type NativeRoot, render } from "@mirinjs/metal";
import { STOPPED, StoppedNote } from "../../consent.tsx";
import { spawnShellHost } from "../../shared/metal/index.ts";

/** How long the note after a stop stays. */
const NOTE_MS = 2_500;

export interface Overlay {
  host: NativeHostTransport;
  root: NativeRoot;
}

export function closeOverlay(overlay: Overlay | null): void {
  overlay?.root.unmount();
  overlay?.host.close();
}

export interface StoppedNotes {
  show(names: readonly string[]): void;
  close(): void;
}

/** The note after a stop: one at a time, gone after a moment. */
export function createStoppedNotes(): StoppedNotes {
  let note: (Overlay & { timer: ReturnType<typeof setTimeout> }) | null = null;
  const close = () => {
    if (note) clearTimeout(note.timer);
    closeOverlay(note);
    note = null;
  };
  return {
    show(names) {
      if (note) {
        clearTimeout(note.timer);
        closeOverlay(note);
      }
      const host = spawnShellHost({
        title: "Agents stopped",
        appId: "dev.dashi.shell",
        width: STOPPED.width,
        height: STOPPED.height,
        surface: { layer: "overlay", anchor: ["top"], margin: { top: 90 }, namespace: "dashi.agent-stopped" },
      });
      const root = render(<StoppedNote names={names} />, host);
      const timer = setTimeout(() => {
        closeOverlay(note);
        note = null;
      }, NOTE_MS);
      note = { host, root, timer };
    },
    close,
  };
}
