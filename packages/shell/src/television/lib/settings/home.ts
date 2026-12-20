/**
 * Home (docs/tv/design.md, "Settings"; decisions.md D1761): the Home Assistant hub the home's tiles come from, its
 * token, and which tiles show, written to the owner's file by `dashi-home-configure` (home-tool.ts), which polkit
 * runs once an administrator's PIN is given. The token is typed with the TV's keys, hidden as it is typed, sent down
 * the tool's stdin, and never shown again: the line says only that one is saved.
 */

import type { Entity, Home, HomeStatus } from "@dashi/home";
import type { TvSetting } from "@dashi/ui/tv";
import type { HomeTool } from "./home-tool.ts";
import type { NetworkNeeds } from "./network.ts";
import { followAll, type Part, Said } from "./part.ts";

export interface HomeNeeds {
  tool: HomeTool;
  home: Pick<Home, "subscribe" | "get">;
  askText: NetworkNeeds["askText"];
}

const TILE = "tile:";
/** The home shows the first five (packages/home/src/shown.ts). */
const SHOWN_MAX = 5;

const isHttp = (url: string): boolean => URL.canParse(url) && ["http:", "https:"].includes(new URL(url).protocol);
const hostOf = (url: string): string => (URL.canParse(url) ? new URL(url).host : url);

export class HomePart implements Part {
  private status: HomeStatus | null | "looking" = "looking";
  private entities: readonly Entity[] | null = null;
  private readonly said = new Said();

  constructor(private readonly needs: HomeNeeds) {}

  subscribe = (listener: () => void): (() => void) => followAll(this.said, this.needs.home)(listener);

  async refresh(): Promise<void> {
    this.said.clear();
    this.status = await this.needs.tool.status().catch(() => null);
    this.said.tell();
  }

  lines(): readonly TvSetting[] {
    const status = this.status;
    if (status === "looking") return [{ id: "home-hub", name: "Home Assistant", words: "Looking…", acts: false }];
    if (status === null) return [{ id: "home-hub", name: "Home Assistant", words: "Not on this TV", note: "It comes with dashi-tv", acts: false }];
    const online = this.needs.home.get().online;
    const hubNote = !status.configured ? "Center sets it up" : online ? "Connected" : "Not answering";
    const lines: TvSetting[] = [
      { id: "home-hub", name: "Home Assistant", words: status.url ? hostOf(status.url) : "Not set up", note: hubNote, acts: true, asks: true },
      {
        id: "home-token",
        name: "Access token",
        words: status.token ? "Saved" : "None",
        note: "Home Assistant: your profile, Security",
        acts: true,
        asks: true,
      },
    ];
    if (status.configured) {
      const words = `${status.show.length} chosen`;
      lines.push({ id: "home-tiles", name: "Tiles", words, note: `The home shows the first ${SHOWN_MAX}`, acts: true, asks: true }, ...this.tileLines(status));
    }
    return lines.map((line) => this.said.over(line));
  }

  step(id: string): boolean {
    if (id === "home-hub") this.askAddress();
    else if (id === "home-token") this.askToken(null);
    else if (id === "home-tiles") void this.list();
    else if (id.startsWith(TILE)) this.toggle(id.slice(TILE.length));
    else return false;
    return true;
  }

  /** The house's things, once listed: those chosen first, in their order, then the rest. */
  private tileLines(status: HomeStatus): TvSetting[] {
    if (!this.entities) return [];
    const chosen = status.show.map((shown) => shown.entity);
    const named = new Map(this.entities.map((entity) => [entity.entity, entity.name]));
    const order = [...chosen, ...this.entities.map((entity) => entity.entity).filter((entity) => !chosen.includes(entity))];
    return order.map((entity) => {
      const at = chosen.indexOf(entity);
      const words = at < 0 ? "Hidden" : at < SHOWN_MAX ? "Shown" : "Chosen, past the first five";
      return { id: `${TILE}${entity}`, name: named.get(entity) ?? entity, words, acts: true, steps: ["Shown", "Hidden"] };
    });
  }

  private askAddress(): void {
    const status = this.status;
    if (status === null || status === "looking") return;
    this.needs.askText({
      question: "Home Assistant's address",
      about: "Where the hub is, on this network",
      placeholder: "http://homeassistant.local:8123",
      secure: false,
      hint: (typed) => (typed === "" || isHttp(typed.trim()) ? "OK saves it" : "An address starting http:// or https://"),
      answer: (typed) => {
        const url = typed.trim();
        if (!isHttp(url)) return "An address starting http:// or https://";
        if (status.token) this.save("home-hub", { url });
        else this.askToken(url);
        return null;
      },
    });
  }

  /** `url`: the address typed just before, saved with it. */
  private askToken(url: string | null): void {
    this.needs.askText({
      question: "Home Assistant's access token",
      about: "A long-lived token: your profile in Home Assistant, Security",
      placeholder: "Token",
      secure: true,
      hint: () => "OK saves it; it isn't shown again",
      answer: (typed) => {
        const token = typed.trim();
        if (token === "") return "The token, from Home Assistant";
        const status = this.status;
        const hasUrl = url !== null || (status !== null && status !== "looking" && status.url !== null);
        if (!hasUrl) return "Set the address first";
        this.save("home-token", url === null ? { token } : { url, token });
        return null;
      },
    });
  }

  private async list(): Promise<void> {
    this.said.set("home-tiles", "Asking the hub…");
    const listed = await this.needs.tool.entities().catch(() => ({ message: "The hub didn't answer" }));
    if ("message" in listed) {
      this.said.set("home-tiles", listed.message);
      return;
    }
    this.entities = listed;
    this.said.set("home-tiles", null);
  }

  private toggle(entity: string): void {
    const status = this.status;
    if (status === null || status === "looking") return;
    const chosen = status.show.some((shown) => shown.entity === entity);
    const show = chosen ? status.show.filter((shown) => shown.entity !== entity) : [...status.show, { entity }];
    this.save(`${TILE}${entity}`, { show: show.map(({ entity: id, name }) => (name === undefined ? { entity: id } : { entity: id, name })) });
  }

  private save(line: string, change: Parameters<HomeTool["set"]>[0]): void {
    this.said.set(line, "Saving…");
    void this.needs.tool.set(change).then(async (result) => {
      this.status = (await this.needs.tool.status().catch(() => null)) ?? this.status;
      this.said.set(line, result.ok ? null : result.message);
    });
  }
}
