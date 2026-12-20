/**
 * Network (decisions.md D1756): the cable, Wi-Fi on or off, the networks in range, and joining one with the TV's keys.
 * The networks are the desktop's Wi-Fi list (wifi/), read while the section is open. A password goes from the keys to
 * NetworkManager and nowhere else: it isn't kept, logged or shown.
 */

import type { TvSetting } from "@dashi/ui/tv";
import type { Radio } from "../../../control-center/index.ts";
import type { NetInfoStore } from "../../../network/index.ts";
import { joinMessage, type WifiNetwork, type WifiStore } from "../../../wifi/index.ts";
import { followAll, onOff, type Part, Said } from "./part.ts";

/** A question typed with the TV's keys: its answer, or null when it is put away. */
export type AskText = (ask: TextAsk) => void;
export interface TextAsk {
  question: string;
  about: string;
  placeholder: string;
  secure: boolean;
  /** Under the field, as it is typed. */
  hint: (typed: string) => string;
  /** The answer typed: null puts the question away, words keep it up and say why. */
  answer: (typed: string) => string | null;
  /** What is typed matches, listed under the field; choosing one answers as `answer` does. */
  matches?: { list: (typed: string) => readonly TextMatch[]; choose: (index: number, typed: string) => string | null };
}

export interface TextMatch {
  title: string;
  detail: string;
  trailing: string;
}

export interface NetworkNeeds {
  wifi: Pick<WifiStore, "subscribe" | "getSnapshot" | "open" | "close" | "join">;
  radio: Radio;
  netinfo: Pick<NetInfoStore, "subscribe" | "getSnapshot" | "refresh">;
  askText: AskText;
}

const STRENGTH = ["Weak", "Weak", "Good", "Strong"] as const;
const NETWORK = "network:";

export class NetworkPart implements Part {
  private radioOn: boolean | null = null;
  private readonly said = new Said();

  constructor(private readonly needs: NetworkNeeds) {}

  subscribe = (listener: () => void): (() => void) => followAll(this.said, this.needs.wifi, this.needs.netinfo)(listener);

  /** The home opened: the radio and the cable read, the networks scanned for and followed from then on. */
  async refresh(): Promise<void> {
    this.said.clear();
    this.needs.wifi.open();
    const [radio] = await Promise.all([this.needs.radio.read().catch(() => null), this.needs.netinfo.refresh()]);
    this.radioOn = radio;
    this.said.tell();
  }

  close(): void {
    this.needs.wifi.close();
  }

  lines(): readonly TvSetting[] {
    const wired: TvSetting[] = this.needs.netinfo.getSnapshot().ethernet.map((cable) => ({
      id: `wired:${cable.name}`,
      name: "Wired",
      words: cable.connected ? "Connected" : "Not connected",
      acts: false,
      ...(cable.connected ? { mark: "check" as const, ...(cable.address ? { note: cable.address } : {}) } : {}),
    }));
    return [...wired, ...this.wifiLines()].map((line) => this.said.over(line));
  }

  step(id: string): boolean {
    if (id === "wifi") {
      const on = !this.radioOn;
      this.radioOn = on;
      this.said.set(id, on ? "Turning on…" : "Turning off…");
      void this.needs.radio.set(on).then(() => this.refresh());
      return true;
    }
    if (!id.startsWith(NETWORK)) return false;
    const network = this.needs.wifi.getSnapshot().networks.find((each) => `${NETWORK}${each.key}` === id);
    if (network) this.join(network);
    return true;
  }

  private wifiLines(): TvSetting[] {
    if (this.radioOn === null) return [];
    const { current, networks, available } = this.needs.wifi.getSnapshot();
    const radio: TvSetting = { id: "wifi", name: "Wi-Fi", words: onOff(this.radioOn), acts: true, steps: ["On", "Off"] };
    if (!this.radioOn || available === false) return [radio];
    const inUse: TvSetting[] = current ? [{ id: `${NETWORK}${current.key}`, name: current.ssid, words: "Connected", acts: false, mark: "check" }] : [];
    const others = networks.map(
      (network): TvSetting => ({
        id: `${NETWORK}${network.key}`,
        name: network.ssid,
        words: STRENGTH[network.bars] ?? "Weak",
        acts: true,
        opens: true,
        ...(network.secured && !network.known ? { mark: "lock" as const } : {}),
      }),
    );
    return [radio, ...inUse, ...others];
  }

  /** A known network or an open one is joined at once; one that takes a password asks for it first. */
  private join(network: WifiNetwork): void {
    const id = `${NETWORK}${network.key}`;
    const go = (password: string | null): void => {
      this.said.set(id, "Joining…");
      void this.needs.wifi.join(network, password).then((result) => this.said.set(id, result.ok ? null : joinMessage(result.reason)));
    };
    if (network.known || !network.secured) return go(null);
    this.needs.askText({
      question: `Join “${network.ssid}”`,
      about: "Type its password with the remote",
      placeholder: "Password",
      secure: true,
      hint: () => "OK joins it",
      answer: (typed) => {
        if (typed === "") return "Type the password first";
        go(typed);
        return null;
      },
    });
  }
}
