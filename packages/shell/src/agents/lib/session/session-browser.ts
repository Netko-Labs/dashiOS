/** The website tools' side of one connection: the extension, its sites, its tab; on a TV, its own connection to Toasti. */

import type { BrowserBridge } from "../../../browser/bridge.ts";
import type { ToastiLink, ToastiPlace } from "../../../browser/toasti.ts";
import type { RunContext } from "../../context.ts";
import type { SiteConsent } from "../../sites.ts";

/** What Toasti calls an agent: a name of its own (`dashi:` is put before it there), and the person's. */
export function toastiName(agent: string): { name: string; title: string } {
  const title =
    agent
      .replace(/\p{Cc}/gu, "")
      .trim()
      .slice(0, 64) || "Agent";
  const name =
    title
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 32) || "agent";
  return { name, title };
}

export class SessionBrowser {
  /** The browser tab the website tools use when none is named: the agent's last. */
  tab: number | null = null;
  /** The tabs this connection opened: list_tabs marks them. */
  readonly opened = new Set<number>();
  private joined: ToastiLink | null = null;
  private joining: Promise<ToastiLink | string> | null = null;
  private ended = false;

  constructor(
    private readonly bridge: BrowserBridge,
    private readonly sites: SiteConsent,
    /** On a TV: Toasti, and the agent's name for it. */
    private readonly toasti?: { place: ToastiPlace; agent: () => string },
  ) {}

  /** `touched` hears each site the call was let use. */
  run(touched: (site: string) => void = () => {}): RunContext["browser"] {
    const session = this;
    return {
      link: () => this.bridge.current(),
      whenConnected: (ms) => this.bridge.whenConnected(ms),
      allowSite: async (site) => {
        const allowed = await this.sites.allow(site);
        if (allowed) touched(site);
        return allowed;
      },
      mayUse: (site) => this.sites.has(site),
      opened: this.opened,
      get tab() {
        return session.tab;
      },
      set tab(tab: number | null) {
        session.tab = tab;
      },
      ...(this.toasti ? { toasti: (start: boolean) => this.joinToasti(start) } : {}),
    };
  }

  /** The connection to Toasti, joined on first use and again after Toasti restarts. */
  private joinToasti(start: boolean): Promise<ToastiLink | string> {
    const toasti = this.toasti;
    if (!toasti || this.ended) return Promise.resolve("This agent has stopped.");
    if (this.joined && !this.joined.closed) return Promise.resolve(this.joined);
    this.joining ??= toasti.place.join(toastiName(toasti.agent()), start).then((link) => {
      this.joining = null;
      if (typeof link === "string") return link;
      if (this.ended) {
        link.close();
        return "This agent has stopped.";
      }
      this.joined = link;
      return link;
    });
    return this.joining;
  }

  /** The agent left: its connection to Toasti goes with it. */
  close(): void {
    this.ended = true;
    this.joined?.close();
    this.joined = null;
  }
}
