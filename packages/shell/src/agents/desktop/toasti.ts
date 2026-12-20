/**
 * The website tools through Toasti, the browser on a TV (browser/toasti.ts; decisions.md D1765). Each agent has
 * its own connection there, so its own Space and tabs; Dashi asks first, as with Helium: the site, for this agent
 * (sites.ts), and on a TV the person's "Use the web" (television/lib/agent/allows.ts). Toasti takes Dashi's word and
 * doesn't ask again. Toasti's tools have Dashi's names; what differs is carried here (`seconds` is its `timeout`).
 */

import type { ToastiLink } from "../../browser/toasti.ts";
import { launchEntry, loadEntries } from "../../entries.ts";
import { type RunContext, type ToolResult, toolError } from "../context.ts";
import { siteOf } from "../sites.ts";
import type { Call } from "../tools/index.ts";
import { allowedToastiSite, asToolResult, chooseToastiTab, refusedSite, tabName, tabNumber, tabsList, toastiTabs } from "./lib/toasti-tabs.ts";

type ToastiName =
  | "open_url"
  | "read_page"
  | "click_element"
  | "fill_element"
  | "select_option"
  | "press"
  | "scroll_page"
  | "list_tabs"
  | "switch_tab"
  | "close_tab"
  | "reload_tab"
  | "go_back"
  | "go_forward"
  | "wait_for"
  | "attach_file"
  | "click_in_element"
  | "screenshot_element"
  | "list_downloads";

export type ToastiCall = Extract<Call, { name: ToastiName }>;

const NOT_YET = "isn't in Toasti, the TV's browser, yet. Read the page with read_page and use its elements instead.";

/** Toasti's entry, to start it (its desktop file is dev.netko.toasti). */
export function startToasti(): boolean {
  const entry = loadEntries().find((each) => /toasti/i.test(each.id) || each.wmClass?.toLowerCase() === "toasti");
  return entry ? launchEntry(entry) !== null : false;
}

const failed = (error: unknown): ToolResult => toolError(error instanceof Error ? error.message : String(error));

/** The tool's work on the tab it is for, its site allowed: `args` go to Toasti's `tool` with the tab named. */
async function onTab(link: ToastiLink, ctx: RunContext, wanted: number | null, verb: string, tool: string, args: Record<string, unknown>): Promise<ToolResult> {
  const tab = await chooseToastiTab(link, wanted, ctx);
  if ("content" in tab) return tab;
  const site = await allowedToastiSite(tab, ctx);
  if (typeof site !== "string") return site;
  ctx.browser.tab = tab.id;
  ctx.status(`${verb} ${site}`);
  return asToolResult(await link.call(tool, { ...args, tab: tabName(tab.id) }), ctx);
}

async function openUrl(link: ToastiLink, call: Extract<Call, { name: "open_url" }>, ctx: RunContext): Promise<ToolResult> {
  const site = siteOf(call.url);
  if (!site) return toolError("`url` must be an http or https address.");
  if (!(await ctx.browser.allowSite(site))) return refusedSite(site);
  if (call.tab !== null) {
    const tab = await chooseToastiTab(link, call.tab, ctx);
    if ("content" in tab) return tab;
  }
  ctx.status(`Opening ${site}`);
  // Without a tab, a new one, as with Helium: it becomes the tab the other website tools use.
  const result = await (call.tab === null ? link.call("new_tab", { url: call.url }) : link.call("open_url", { url: call.url, tab: tabName(call.tab) }));
  const tab = tabNumber(result.data?.tab);
  if (call.tab === null && tab !== null && !result.isError) ctx.browser.opened?.add(tab);
  // A redirect to another site is that site's to allow, before the agent reads it.
  const landed = typeof result.data?.url === "string" ? siteOf(result.data.url) : null;
  if (landed && landed !== site && !result.isError && !(await ctx.browser.allowSite(landed))) {
    if (tab !== null) ctx.browser.tab = tab;
    return refusedSite(landed);
  }
  return asToolResult(result, ctx);
}

async function waitFor(link: ToastiLink, call: Extract<Call, { name: "wait_for" }>, ctx: RunContext): Promise<ToolResult> {
  const until = call.until;
  const text = "text" in until ? { text: until.text } : "textGone" in until ? { text_gone: until.textGone } : null;
  if (!text) return toolError(`wait_for ${Object.keys(until)[0] ?? ""} ${NOT_YET} Wait for text, or textGone.`);
  return onTab(link, ctx, call.tab, "Waiting on", "wait_for", { ...text, timeout: call.seconds });
}

/** Closing a tab just closes it, whatever its site: nothing is lost for good (decisions.md D274). */
async function closeTab(link: ToastiLink, wanted: number | null, ctx: RunContext): Promise<ToolResult> {
  const tab = await chooseToastiTab(link, wanted, ctx);
  if ("content" in tab) return tab;
  ctx.status("Closing a tab");
  const result = await link.call("close_tab", { tab: tabName(tab.id) });
  if (result.isError) return asToolResult(result, ctx);
  ctx.browser.opened?.delete(tab.id);
  if (ctx.browser.tab === tab.id) ctx.browser.tab = null;
  return { content: result.content, ...(result.data ? { structuredContent: result.data } : {}) };
}

/** A tool on a page: Dashi's arguments as Toasti's. */
function pageCall(link: ToastiLink, call: ToastiCall, ctx: RunContext): Promise<ToolResult> | ToolResult {
  switch (call.name) {
    case "read_page": {
      const mode = call.mode === "find" ? "find" : call.mode === "main" ? "main" : "all";
      return onTab(link, ctx, call.tab, "Reading", "read_page", {
        mode,
        ...(call.find ? { text: call.find } : {}),
        cursor: call.cursor,
        max_chars: call.maxChars,
      });
    }
    case "click_element":
      return onTab(link, ctx, call.tab, "Clicking on", "click_element", { ref: call.ref });
    case "fill_element":
      return onTab(link, ctx, call.tab, "Filling in", "fill_element", { ref: call.ref, text: call.text });
    case "select_option":
      return onTab(link, ctx, call.tab, "Choosing on", "select_option", { ref: call.ref, value: call.value });
    case "press":
      return onTab(link, ctx, call.tab, "Typing on", "press", { keys: call.keys });
    case "scroll_page":
      return onTab(link, ctx, call.tab, "Scrolling", "scroll_page", {
        direction: call.direction,
        pages: call.pages,
        ...(call.ref === null ? {} : { ref: call.ref }),
      });
    case "wait_for":
      return waitFor(link, call, ctx);
    default:
      return tabCall(link, call, ctx);
  }
}

/** The tabs themselves, and what Toasti can't do yet. */
async function tabCall(link: ToastiLink, call: ToastiCall, ctx: RunContext): Promise<ToolResult> {
  switch (call.name) {
    case "open_url":
      return openUrl(link, call, ctx);
    case "list_tabs":
      ctx.status("Looking at Toasti's tabs");
      return tabsList(await toastiTabs(link), ctx);
    case "switch_tab":
      return onTab(link, ctx, call.tab, "Showing", "switch_tab", {});
    case "close_tab":
      return closeTab(link, call.tab, ctx);
    case "reload_tab":
      return onTab(link, ctx, call.tab, "Reloading", "reload_tab", {});
    case "go_back":
    case "go_forward":
      return onTab(link, ctx, call.tab, call.name === "go_back" ? "Going back on" : "Going forward on", call.name, {});
    default:
      return toolError(`${call.name} ${NOT_YET}`);
  }
}

/** A website tool on a TV: through this agent's connection to Toasti. */
export async function toastiCall(call: ToastiCall, ctx: RunContext): Promise<ToolResult> {
  const join = ctx.browser.toasti;
  if (!join) return toolError("Toasti isn't this computer's browser.");
  // Opening a page starts Toasti; anything else needs it open already.
  const link = await join(call.name === "open_url");
  if (typeof link === "string") return toolError(link);
  try {
    return await pageCall(link, call, ctx);
  } catch (error) {
    return failed(error);
  }
}
