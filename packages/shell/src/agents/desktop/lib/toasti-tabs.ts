/**
 * Toasti's tabs as the website tools see them (desktop/toasti.ts): its ids are Dashi's ("t3"), its answers carry the
 * tab they used, and a site the person hasn't let this agent use is named, never shown (its address and title stay
 * Toasti's), as with Helium (desktop/browser.ts `about`).
 */

import { isRecord } from "@dashi/shape";
import type { ToastiLink, ToastiResult } from "../../../browser/toasti.ts";
import { type RunContext, type ToolResult, toolError } from "../../context.ts";
import { siteOf } from "../../sites.ts";

export interface ToastiTab {
  id: number;
  url: string;
  title: string;
  /** This agent opened it. */
  yours: boolean;
  /** It is the tab on the screen. */
  front: boolean;
}

export const tabName = (id: number): string => `t${id}`;

export function tabNumber(value: unknown): number | null {
  const match = typeof value === "string" ? /^t(\d{1,9})$/.exec(value) : null;
  return match ? Number(match[1]) : null;
}

function parseTab(value: unknown): ToastiTab | null {
  if (!isRecord(value)) return null;
  const id = tabNumber(value.id);
  if (id === null || typeof value.url !== "string") return null;
  return { id, url: value.url, title: typeof value.title === "string" ? value.title : "", yours: value.yours === true, front: value.front === true };
}

export async function toastiTabs(link: ToastiLink): Promise<ToastiTab[]> {
  const result = await link.call("list_tabs", {});
  if (result.isError) throw new Error(textOf(result) || "Toasti didn't list its tabs.");
  const tabs = isRecord(result.data) && Array.isArray(result.data.tabs) ? result.data.tabs : [];
  return tabs.map(parseTab).filter((tab): tab is ToastiTab => tab !== null);
}

/** The tab named, else the agent's last, else its newest, else the one on the screen. */
export async function chooseToastiTab(link: ToastiLink, wanted: number | null, ctx: RunContext): Promise<ToastiTab | ToolResult> {
  const tabs = await toastiTabs(link);
  if (wanted !== null) return tabs.find((tab) => tab.id === wanted) ?? toolError(`There is no tab ${tabName(wanted)}; list_tabs shows them.`);
  const chosen = tabs.find((tab) => tab.id === ctx.browser.tab) ?? tabs.filter((tab) => tab.yours).at(-1) ?? tabs.find((tab) => tab.front);
  return chosen ?? toolError("Toasti has no tab open; open_url opens one.");
}

export const refusedSite = (site: string): ToolResult => toolError(`The person did not allow you to use ${site}. Don't try again unless they ask you to.`);

/** The tab's site, once the person allowed it for this agent; else why not. */
export async function allowedToastiSite(tab: ToastiTab, ctx: RunContext): Promise<string | ToolResult> {
  const site = siteOf(tab.url);
  if (!site) return toolError(`Tab ${tabName(tab.id)} shows ${tab.url ? "a browser page" : "nothing yet"}, not a website: open_url a site first.`);
  return (await ctx.browser.allowSite(site)) ? site : refusedSite(site);
}

const textOf = (result: ToastiResult): string =>
  result.content
    .flatMap((part) => (part.type === "text" ? [part.text] : []))
    .join("\n")
    .trim();

/** Toasti's answer as the agent's: the tab it used becomes the agent's; a page now on a site not allowed is only named. */
export function asToolResult(result: ToastiResult, ctx: RunContext): ToolResult {
  const tab = tabNumber(result.data?.tab);
  if (tab !== null && !result.isError) ctx.browser.tab = tab;
  const url = typeof result.data?.url === "string" ? result.data.url : null;
  const site = url ? siteOf(url) : null;
  if (url && site && !ctx.browser.mayUse(site)) {
    const where = tab === null ? "The tab" : `Tab ${tabName(tab)}`;
    const words = `Done. ${where} is now on ${site}, which you haven't been allowed to use: the next website tool there asks the person.`;
    return { content: [{ type: "text", text: words }], structuredContent: { ...(tab === null ? {} : { tab: tabName(tab) }), site }, isError: result.isError };
  }
  return { content: result.content, ...(result.data ? { structuredContent: result.data } : {}), ...(result.isError ? { isError: true } : {}) };
}

/** list_tabs: Toasti's tabs; a site not allowed is named and nothing more, unless the agent may see windows (as with Helium). */
export function tabsList(tabs: ToastiTab[], ctx: RunContext): ToolResult {
  if (tabs.length === 0) return { content: [{ type: "text", text: "Toasti has no tabs open." }], structuredContent: { tabs: [] } };
  const shown = tabs.map((tab) => {
    const site = siteOf(tab.url);
    const allowed = ctx.mayName() || (site !== null && ctx.browser.mayUse(site));
    return { tab: tabName(tab.id), ...(allowed ? { url: tab.url, title: tab.title } : { site: site ?? "a browser page" }), yours: tab.yours, front: tab.front };
  });
  const lines = shown.map((tab) => {
    const flags = [tab.yours ? "yours" : null, tab.front ? "on screen" : null].filter(Boolean);
    const what = "url" in tab ? `${JSON.stringify(tab.title || "Untitled")} ${tab.url}` : `${tab.site} (not allowed yet: no title or address)`;
    return `${tab.tab} ${what}${flags.length ? ` (${flags.join(", ")})` : ""}`;
  });
  return { content: [{ type: "text", text: lines.join("\n") }], structuredContent: { tabs: shown } };
}
