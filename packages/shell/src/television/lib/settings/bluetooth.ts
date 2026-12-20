/**
 * Bluetooth (docs/tv/design.md, "Settings"; decisions.md D1760): the radio, the Siri Remote, the person's devices and
 * those in range, through the desktop's own store (bluetooth/). The remote is what the person holds, so nothing here
 * leaves them without it: the radio can't be turned off while it is connected, and a remote is forgotten only while
 * another is connected, on a second Center. Pairing's questions are lines (a code to compare, one to type on the
 * device) or the TV's keys (a code to type here).
 */

import type { TvSetting } from "@dashi/ui/tv";
import type { BluetoothDevice, BluetoothState, BluetoothStore } from "../../../bluetooth/index.ts";
import { deviceWords, failureNote, promptLines } from "./bluetooth-lines.ts";
import type { NetworkNeeds } from "./network.ts";
import { beside, followAll, type Part, Said, type Step } from "./part.ts";

export interface BluetoothNeeds {
  bluetooth: Pick<
    BluetoothStore,
    "subscribe" | "getSnapshot" | "open" | "refresh" | "connect" | "disconnect" | "forget" | "pair" | "answer" | "decline" | "searchAgain"
  >;
  /** The radio on or off. */
  power: (on: boolean) => Promise<void>;
  askText: NetworkNeeds["askText"];
}

const REMOTE = "bt-remote:";
const DEVICE = "bt-dev:";
const NEARBY = "bt-pair:";
/** The devices in range listed at most. */
const NEARBY_MAX = 8;
/** A device of the person's: the steps Left and Right go through. */
export const DEVICE_STEPS = ["Connected", "Not connected", "Forget"] as const;
const PAIR_HOW = "A new one pairs here: hold its Back and Volume Up near the TV for five seconds";

const isRemote = (device: BluetoothDevice): boolean => device.kind === "remote";

export class BluetoothPart implements Part {
  private readonly said = new Said();
  /** A device whose Forget is armed: the next step forgets it. */
  private forgetting: string | null = null;
  /** The pairing question the TV's keys were opened for. */
  private typing: string | null = null;
  private readonly stop: () => void;

  constructor(private readonly needs: BluetoothNeeds) {
    this.stop = needs.bluetooth.subscribe(() => this.typeIfAsked());
  }

  subscribe = (listener: () => void): (() => void) => followAll(this.said, this.needs.bluetooth)(listener);

  async refresh(): Promise<void> {
    this.forgetting = null;
    this.said.clear();
    await this.needs.bluetooth.refresh();
  }

  close(): void {
    this.stop();
  }

  lines(): readonly TvSetting[] {
    const state = this.needs.bluetooth.getSnapshot();
    if (state.available !== true) {
      return [{ id: "bt", name: "Bluetooth", words: state.available === false ? "Not on this TV" : "Looking…", acts: false }];
    }
    const remotes = state.mine.filter(isRemote);
    const remoteOn = remotes.some((remote) => remote.connected);
    const power: TvSetting = remoteOn
      ? { id: "bt", name: "Bluetooth", words: "On", note: "The remote needs it", acts: false }
      : { id: "bt", name: "Bluetooth", words: state.powered ? "On" : "Off", acts: true, steps: ["On", "Off"] };
    if (!state.powered) return [this.said.over(power)];
    return [
      this.said.over(power),
      ...this.remoteLines(state, remotes),
      ...promptLines(state.prompt),
      ...state.mine.filter((device) => !isRemote(device)).map((device) => this.deviceLine(state, device)),
      { id: "bt-look", name: "Look for devices", words: state.discovering ? "Looking…" : "", acts: true, asks: true },
      ...state.nearby.slice(0, NEARBY_MAX).map((device) => this.nearbyLine(state, device)),
    ].map((line) => this.said.over(line));
  }

  step(id: string, step: Step): boolean {
    const store = this.needs.bluetooth;
    const state = store.getSnapshot();
    const of = (prefix: string, list: readonly BluetoothDevice[]) => list.find((device) => `${prefix}${device.path}` === id);
    const [nearby, mine, remote] = [of(NEARBY, state.nearby), of(DEVICE, state.mine), of(REMOTE, state.mine)];
    if (id === "bt") void this.needs.power(!state.powered).then(() => store.refresh());
    else if (id === "bt-look") store.open();
    else if (id === "bt-yes") store.answer();
    else if (id === "bt-no") store.decline();
    else if (nearby) void store.pair(nearby);
    else if (mine) this.stepDevice(mine, step);
    else if (remote) this.forgetRemote(remote);
    else return false;
    return true;
  }

  /** The remote held: its state and battery; forgotten only while another is connected, on a second Center. */
  private remoteLines(state: BluetoothState, remotes: readonly BluetoothDevice[]): TvSetting[] {
    if (remotes.length === 0) return [{ id: "bt-remote", name: "Siri Remote", words: "None paired", note: PAIR_HOW, acts: false }];
    return remotes.map((remote) => {
      const another = remotes.some((other) => other !== remote && other.connected);
      const words = `${remote.connected ? "Connected" : "Not connected"}${remote.battery === null ? "" : ` · ${remote.battery}%`}`;
      const note = failureNote(state, remote) ?? (another ? "Center twice forgets it" : PAIR_HOW);
      return { id: `${REMOTE}${remote.path}`, name: remote.name, words, note, acts: another, ...(another ? { asks: true } : {}) };
    });
  }

  private deviceLine(state: BluetoothState, device: BluetoothDevice): TvSetting {
    const armed = this.forgetting === device.path;
    const words = deviceWords(state, device, armed);
    const note = failureNote(state, device) ?? (armed ? "Right again forgets it" : device.battery === null ? undefined : `Battery ${device.battery}%`);
    return { id: `${DEVICE}${device.path}`, name: device.name, words, ...(note ? { note } : {}), acts: true, steps: DEVICE_STEPS };
  }

  private nearbyLine(state: BluetoothState, device: BluetoothDevice): TvSetting {
    const pairing = state.busy[device.path] === "pairing";
    const note = failureNote(state, device) ?? (pairing ? undefined : "Center pairs it");
    return { id: `${NEARBY}${device.path}`, name: device.name, words: pairing ? "Pairing…" : "", ...(note ? { note } : {}), acts: true, asks: true };
  }

  /** Right: Connected, Not connected, Forget (armed), forgotten; Left goes back. */
  private stepDevice(device: BluetoothDevice, step: Step): void {
    const store = this.needs.bluetooth;
    const at = this.forgetting === device.path ? 2 : device.connected ? 0 : 1;
    if (at === 2 && step === 1) {
      this.forgetting = null;
      void store.forget(device);
      return;
    }
    const next = DEVICE_STEPS.indexOf(beside(DEVICE_STEPS, at, step) ?? DEVICE_STEPS[at]);
    this.forgetting = next === 2 ? device.path : null;
    if (next === 0 && at !== 0) void store.connect(device);
    else if (next === 1 && at === 0) void store.disconnect(device);
    this.said.tell();
  }

  private forgetRemote(remote: BluetoothDevice): void {
    const others = this.needs.bluetooth.getSnapshot().mine.filter((device) => isRemote(device) && device !== remote && device.connected);
    if (others.length === 0) return;
    const id = `${REMOTE}${remote.path}`;
    if (this.forgetting !== remote.path) {
      this.forgetting = remote.path;
      this.said.set(id, "Center again forgets it");
      return;
    }
    this.forgetting = null;
    this.said.set(id, null);
    void this.needs.bluetooth.forget(remote);
  }

  /** A device asked for a code typed here: the TV's keys, once per question. */
  private typeIfAsked(): void {
    const prompt = this.needs.bluetooth.getSnapshot().prompt;
    const asks = prompt?.kind === "enter-pin" || prompt?.kind === "enter-passkey" ? prompt : null;
    if (!asks) {
      this.typing = null;
      return;
    }
    if (this.typing === asks.path) return;
    this.typing = asks.path;
    const passkey = asks.kind === "enter-passkey";
    this.needs.askText({
      question: `The code for ${asks.name}`,
      about: passkey ? "The six digits it shows" : "Its PIN, often 0000 or 1234, from its box",
      placeholder: passkey ? "123456" : "0000",
      secure: false,
      hint: () => "OK pairs it",
      answer: (typed) => {
        const code = typed.trim();
        if (passkey && !/^\d{6}$/.test(code)) return "Six digits";
        if (!passkey && !/^[\x20-\x7e]{1,16}$/.test(code)) return "1 to 16 letters or digits";
        this.needs.bluetooth.answer(code);
        return null;
      },
    });
  }
}
