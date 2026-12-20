/** Bluetooth's lines that say what is going on (bluetooth.ts): a device's state, its failure, a pairing's question. */

import type { TvSetting } from "@dashi/ui/tv";
import { type BluetoothDevice, type BluetoothState, failureLine } from "../../../bluetooth/index.ts";

const BUSY_WORDS = { connecting: "Connecting…", disconnecting: "Disconnecting…", pairing: "Pairing…", forgetting: "Forgetting…" } as const;

/** A device of the person's: what it is doing, else its step (Connected, Not connected, Forget). */
export function deviceWords(state: BluetoothState, device: BluetoothDevice, armed: boolean): string {
  const busy = state.busy[device.path];
  if (busy) return BUSY_WORDS[busy];
  if (armed) return "Forget";
  return device.connected ? "Connected" : "Not connected";
}

/** Why the last try on this device didn't work, in the desktop's words. */
export function failureNote(state: BluetoothState, device: BluetoothDevice): string | null {
  const failure = state.failure;
  return failure?.path === device.path ? failureLine(failure.action, failure.reason, failure.paired) : null;
}

const NO: TvSetting = { id: "bt-no", name: "Stop pairing", words: "", acts: true, asks: true };

/** A pairing's question: a code to compare and a yes, a yes alone, a code to type on the device; and the way out. */
export function promptLines(prompt: BluetoothState["prompt"]): TvSetting[] {
  if (!prompt) return [];
  switch (prompt.kind) {
    case "confirm":
      return [
        { id: "bt-yes", name: `Pair ${prompt.name}?`, words: prompt.passkey, note: "Center pairs it, if it shows the same code", acts: true, asks: true },
        NO,
      ];
    case "authorize":
      return [{ id: "bt-yes", name: `Pair ${prompt.name}?`, words: "", note: "Center pairs it", acts: true, asks: true }, NO];
    case "show-passkey":
      return [{ id: "bt-code", name: `Type on ${prompt.name}`, words: prompt.passkey, note: `Then its Enter · ${prompt.entered} of 6 typed`, acts: false }, NO];
    case "show-pin":
      return [{ id: "bt-code", name: `Type on ${prompt.name}`, words: prompt.pin, note: "Then its Enter", acts: false }, NO];
    default:
      return [{ id: "bt-code", name: `Pairing ${prompt.name}`, words: "Type its code", acts: false }, NO];
  }
}
