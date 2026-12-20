/**
 * Carrying out tool calls: windows and apps through the compositor's IPC,
 * everything else through the desktop's own stores (desktop/). Window ids
 * are the compositor's numbers as "w3". A screenshot waits until no consent
 * sheet is on screen; a launch waits for the app's first new window. Each
 * kind of tool has its handlers in its own file (run-*.ts); this joins them,
 * and the compiler checks that every tool has one.
 */

import type { RunContext, ToolResult } from "../../context.ts";
import * as desktop from "../../desktop/index.ts";
import { browserCall, handOver, listLogins, payCall, signInCall, type ToastiCall, toastiCall } from "../../desktop/index.ts";
import type { Call, ToolName } from "../../tools/index.ts";
import { appHandlers } from "./run-apps.ts";
import { desktopHandlers } from "./run-desktop.ts";
import { documentHandlers } from "./run-documents.ts";
import { screenHandlers } from "./run-screen.ts";
import { systemHandlers } from "./run-system.ts";
import type { Handlers } from "./run-types.ts";
import { windowTreeCall } from "./run-window-tree.ts";
import { windowHandlers } from "./run-windows.ts";

/** A website tool: through Toasti on a TV (desktop/toasti.ts), else Dashi's extension in Helium. */
function web<C extends ToastiCall>(
  call: C,
  ctx: RunContext,
  helium: (call: C, ctx: RunContext) => Promise<ToolResult> | ToolResult,
): Promise<ToolResult> | ToolResult {
  return ctx.browser.toasti ? toastiCall(call, ctx) : helium(call, ctx);
}

/** Signing in and paying, the websites, and the agent's own pointer and keyboard. */
const personalHandlers = {
  list_logins: listLogins,
  sign_in: signInCall,
  fill_code: signInCall,
  pay: payCall,
  hand_over: handOver,
  read_window: windowTreeCall,
  act_on_element: windowTreeCall,
  open_url: (call, ctx) => web(call, ctx, browserCall),
  read_page: (call, ctx) => web(call, ctx, browserCall),
  click_element: (call, ctx) => (call.window !== null ? windowTreeCall(call, ctx) : web(call, ctx, browserCall)),
  fill_element: (call, ctx) => (call.window !== null ? windowTreeCall(call, ctx) : web(call, ctx, browserCall)),
  select_option: (call, ctx) => (call.window !== null ? windowTreeCall(call, ctx) : web(call, ctx, browserCall)),
  press: (call, ctx) => web(call, ctx, browserCall),
  scroll_page: (call, ctx) => (call.window !== null ? windowTreeCall(call, ctx) : web(call, ctx, browserCall)),
  list_tabs: (call, ctx) => web(call, ctx, desktop.tabsCall),
  switch_tab: (call, ctx) => web(call, ctx, desktop.tabsCall),
  close_tab: (call, ctx) => web(call, ctx, desktop.tabsCall),
  reload_tab: (call, ctx) => web(call, ctx, desktop.tabsCall),
  go_back: (call, ctx) => web(call, ctx, desktop.tabsCall),
  go_forward: (call, ctx) => web(call, ctx, desktop.tabsCall),
  wait_for: (call, ctx) => (call.window !== null ? windowTreeCall(call, ctx) : web(call, ctx, desktop.waitFor)),
  attach_file: (call, ctx) => web(call, ctx, desktop.attachFile),
  click_in_element: (call, ctx) => web(call, ctx, desktop.clickInElement),
  screenshot_element: (call, ctx) => web(call, ctx, desktop.screenshotElement),
  list_downloads: (call, ctx) => web(call, ctx, desktop.listDownloads),
  click: desktop.handsCall,
  scroll: desktop.handsCall,
  drag: desktop.handsCall,
  type_text: desktop.handsCall,
  press_keys: desktop.handsCall,
} satisfies Handlers<
  | "list_logins"
  | "sign_in"
  | "fill_code"
  | "pay"
  | "hand_over"
  | "read_window"
  | "act_on_element"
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
  | "list_downloads"
  | "click"
  | "scroll"
  | "drag"
  | "type_text"
  | "press_keys"
>;

const HANDLERS: Handlers<ToolName> = {
  ...appHandlers,
  ...windowHandlers,
  ...screenHandlers,
  ...desktopHandlers,
  ...documentHandlers,
  ...systemHandlers,
  ...personalHandlers,
};

export async function runCall(call: Call, ctx: RunContext): Promise<ToolResult> {
  // Each handler takes its own tool's call, and `call.name` picked it.
  const handler = HANDLERS[call.name] as (call: Call, ctx: RunContext) => Promise<ToolResult> | ToolResult;
  return handler(call, ctx);
}
