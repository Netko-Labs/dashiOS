/** What a tool call comes to once its arguments are checked. */

import type { Arrange } from "../../layout.ts";
import type { PageId } from "../../setup/index.ts";
import type { ProfileId } from "../../system/profiles.ts";
import type { Chord } from "./keys.ts";

/** A rectangle in whole points of the global screen space (what `capture` takes). */
export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** A point in a window's content, in logical pixels from its top left. */
export interface Point {
  x: number;
  y: number;
}

export type Button = "left" | "right" | "middle";

export type Call =
  | { name: "list_windows" }
  | { name: "list_apps" }
  | { name: "screenshot"; window: number | null; rect?: Rect }
  | { name: "record_screen"; seconds: number; display: string | null; rect?: Rect; frames: number }
  | { name: "launch_app"; app: string }
  | { name: "open_in_preview"; path: string }
  | { name: "focus_window" | "minimize_window" | "close_window"; window: number }
  | { name: "tile_window"; window: number; tile: Arrange }
  | { name: "force_quit_app"; target: { window: number } | { pid: number } }
  | { name: "lock_screen" }
  | { name: "list_spaces" }
  | { name: "switch_space"; space: number }
  | { name: "move_window_to_space"; window: number; space: number }
  /** Work on Space `space` (from 0), a new one, or back on the one that shows. */
  | { name: "work_in_space"; space: number | "new" | "shown" }
  | { name: "list_notifications"; limit: number }
  | { name: "dismiss_notification"; id: number }
  | { name: "clear_notifications" }
  | { name: "list_widgets" }
  | { name: "get_settings" }
  /** A row of System Settings agents may change, by its registry name (settings-app/registry/), with a value its schema took. */
  | { name: "set_setting"; setting: string; value: boolean | string | number }
  | { name: "get_network" }
  | { name: "list_bluetooth_devices" }
  | { name: "set_bluetooth_connection"; device: string; connected: boolean }
  | { name: "get_sound" }
  | { name: "set_sound_output"; device: string }
  | { name: "set_volume"; target: "output" | "input"; level?: number; muted?: boolean }
  | { name: "set_app_volume"; app: string; level?: number; muted?: boolean; output?: string }
  | { name: "set_app_input"; app: string; level?: number; muted?: boolean; input?: string }
  | { name: "get_power" }
  | { name: "set_power_profile"; profile: ProfileId }
  /** Keep Awake for the agent's own work: on for `minutes`, or until its connection ends; off only what it turned on. */
  | { name: "keep_awake"; on: boolean; minutes?: number }
  | { name: "get_account" }
  | { name: "get_region_settings" }
  | { name: "set_time_zone"; timeZone: string }
  | { name: "set_clock_24_hour"; value: boolean }
  | { name: "set_region_formats"; locale: string | null }
  | { name: "open_setup_assistant"; page: PageId | null }
  | { name: "list_displays" }
  | { name: "set_display_scale"; display: string; scale: number }
  | { name: "list_folder"; path: string; hidden: boolean; limit: number }
  | { name: "search_files"; query: string; folder: string | null; limit: number }
  | { name: "open_file" | "trash_file"; path: string }
  | { name: "read_text_file"; path: string; from: number; count: number | null; maxChars: number }
  | { name: "write_text_file"; path: string; text: string; mode: "create" | "replace" | "append" }
  | { name: "move_file" | "copy_file"; path: string; to: string; replace: boolean }
  | { name: "rename_file"; path: string; newName: string; replace: boolean }
  | { name: "list_notes"; folder: string | null; limit: number }
  | { name: "search_notes"; query: string; limit: number }
  | { name: "read_note"; id: string }
  | { name: "create_note"; title: string; body: string; folder: string }
  | { name: "append_to_note"; id: string; text: string }
  /** A change to a note's text (or none: only `title`), and a new title. */
  | { name: "edit_note"; id: string; edit: NoteEdit | null; title: string | null }
  | { name: "delete_note"; id: string }
  | {
      name: "edit_event";
      uid: string;
      title: string | null;
      start: string | null;
      end: string | null;
      location: string | null;
      notes: string | null;
      calendar: string | null;
    }
  | { name: "delete_event"; uid: string }
  | { name: "list_calendars" }
  | { name: "list_events"; from: string; to: string; calendar: string | null; limit: number }
  | {
      name: "create_event";
      title: string;
      /** A day (all day) or a day and time, "2026-11-05T14:00". */
      start: string;
      end: string | null;
      calendar: string | null;
      location: string;
      notes: string;
      repeat: { freq: "daily" | "weekly" | "monthly" | "yearly"; interval: number; count?: number; until?: string } | null;
      alert: number | null;
    }
  | { name: "set_display_mode"; display: string; width: number; height: number; refreshMhz?: number }
  | { name: "set_display_rotation"; display: string; rotation: 0 | 90 | 180 | 270 }
  | { name: "set_primary_display"; display: string }
  | { name: "arrange_display"; display: string; x: number; y: number }
  | { name: "list_wifi_networks" }
  | { name: "join_wifi"; ssid: string }
  | { name: "search_software"; query: string; limit: number }
  | { name: "get_software"; app: string }
  | { name: "list_installed_software" }
  | { name: "list_software_updates" }
  | { name: "request_software_install"; app: string }
  | { name: "request_software_update"; target: "apps" | "system" | { app: string } }
  | { name: "click"; window: number; x: number; y: number; button: Button; count: number }
  | { name: "scroll"; window: number; x: number; y: number; dx: number; dy: number }
  | { name: "drag"; window: number; from: Point; to: Point }
  | { name: "type_text"; window: number; text: string }
  | { name: "press_keys"; window: number; keys: string; chords: Chord[] }
  | { name: "list_menus"; window: number | null }
  | { name: "choose_menu_item"; window: number; menu: string; item: string }
  | { name: "list_logins"; site: string | null }
  /** In a window (the field focused, checked through accessibility), or on a browser tab's element (`ref`, checked through Dashi's extension). */
  | { name: "sign_in" | "fill_code"; target: SecretTarget; site: string; account: string | null; submit: boolean }
  | { name: "hand_over"; window: number; reason: string }
  | { name: "pay"; target: SecretTarget; site: string; cents: number; card: string | null }
  | { name: "open_url"; url: string; tab: number | null }
  | { name: "read_page"; tab: number | null; mode: "all" | "main" | "find" | "items"; find: string | null; cursor: number; maxChars: number }
  /** With `window`, an element read_window numbered in a native window; else one read_page numbered in a tab. */
  | { name: "click_element"; ref: number; tab: number | null; window: number | null }
  | { name: "fill_element"; ref: number; text: string; tab: number | null; window: number | null }
  | { name: "select_option"; ref: number; value: string; tab: number | null; window: number | null }
  | { name: "press"; keys: string; chords: Chord[]; tab: number | null }
  | { name: "scroll_page"; direction: "down" | "up" | "top" | "bottom"; pages: number; ref: number | null; tab: number | null; window: number | null }
  /** A native window as numbered elements (window-tree/): a list's rows from `from` when `list` names one. */
  | { name: "read_window"; window: number; list: number | null; from: number }
  | {
      name: "act_on_element";
      window: number | null;
      ref: number;
      action: "press" | "focus" | "toggle" | "expand" | "collapse" | "increment" | "decrement" | "scroll_into_view";
    }
  /** With `window`, `text`, `textGone`, `ref` and `page: "quiet"` are the native window's (window-tree/wait.ts). */
  | { name: "wait_for"; until: WaitUntil; seconds: number; tab: number | null; window: number | null }
  | { name: "screenshot_element"; ref: number; tab: number | null }
  | { name: "click_in_element"; ref: number; x: number; y: number; tab: number | null }
  | { name: "attach_file"; ref: number; path: string; tab: number | null }
  | { name: "list_downloads"; limit: number }
  | { name: "list_tabs" }
  | { name: "switch_tab"; tab: number }
  | { name: "close_tab" | "reload_tab" | "go_back" | "go_forward"; tab: number | null }
  | { name: "read_clipboard_history"; limit: number }
  | { name: "copy_to_clipboard"; text: string }
  | { name: "get_work_alone" }
  | { name: "ask_person"; question: string; seconds: number }
  | { name: "tell_person"; text: string }
  | { name: "notify_person"; title: string; text: string };

/** edit_note's change: replace the text that is there once, replace lines (from 1), or insert before a line. */
export type NoteEdit = { find: string; text: string } | { from: number; to: number; text: string } | { at: number; text: string };

/** What wait_for waits for: one thing on a page, a window, or a file. */
export type WaitUntil =
  | { text: string }
  | { textGone: string }
  | { ref: number; state: "present" | "enabled" | "gone" }
  | { page: "loaded" | "quiet" }
  | { window: string }
  | { file: string };

/** Where Dashi types a secret: the focused field of a window, or an element of a browser tab. */
export type SecretTarget = { window: number } | { ref: number; tab: number | null };

export type ToolName = Call["name"];

/** An unknown tool (a protocol error), or arguments that don't fit (a tool error the agent can read). */
export type CallError = { unknown: string } | { arguments: string };
