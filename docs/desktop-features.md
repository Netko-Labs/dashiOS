# What DashiOs can do

**Yuzu is the codename for DashiOs 1.0.0.** This inventory covers [development build 60b15c1f](https://github.com/Netko-Labs/dashiOS/tree/60b15c1fd2bccec20061e25c665ed6628763c83f). The Voice section also covers [Edge light][edge] from a later development build. DashiOs is still in development and the site takes wishlist signups only.

**Evidence.** The desktop captures show the Dock, menu bar, Control Center, wallpapers, Notes, Launcher, Voice setup and agent permissions. The VM recordings show a browser task and an edited checklist. The rest comes from the source, app menus, service contracts and tests at that revision. Hardware, enabled extensions, downloaded models and connected accounts affect what appears.

## What to show first

| Show the user doing this | What makes it a Dashi feature | Evidence |
| --- | --- | --- |
| Ask Dashi a question in the Launcher | Type “What should I bring to Saturday’s print workshop?” and press Tab. With permission, Dashi can read your workshop note and answer in the Launcher. | [Launcher conversation][conversation] · [Notes tools][note-tools] |
| Dispatch an agent from the same conversation | Follow up with “Make a packing list in Notes. Include the studio address.” While the agent works, press Super + Enter. A notification tells you when the checklist is ready. | [Background work][conversation] · [Create a checklist][note-tools] |
| Turn a note into a calendar event | Ask Dashi to find the workshop in Notes, put it on Calendar and set a reminder 30 minutes before it starts. | [Notes tools][note-tools] · [Calendar tools][event-tools] |
| Pull an open Notes window from Desktop 2 onto the current desktop | Search for Notes and use Alt + Enter to bring the existing window here. Enter alone switches to it. | [Launcher actions test][verbs] |
| Say “First, sketch the moon. Second, mix the ink. Third, pull a print.” | Dictation places three numbered lines at the cursor. The speech model runs locally. | [List tests][lists] |
| Ask an agent to find Saturday’s print workshop and save it | Watch a page filter, open the right class and save it. The example uses a local gallery with fictional events. | [Browser tools][tools] |
| Turn a one-off command into a personal shortcut | Find New Note with Notes running, open Actions and assign a chord or an alias. | [Actions][actions] |

The web previews illustrate the Launcher conversation, background task and dictation with fictional examples. They send no requests to agents. The Toasti frame is a design preview around a recorded browser workflow. A native Toasti integration remains unverified. The separate Notes demo shows someone editing a checklist in a VM. The landing page uses the [rebuilt Yuzu wallpapers from b5755608](https://github.com/Netko-Labs/dashiOS/tree/b5755608c3f7118397eea9dc25321406992bc44c/art/yuzu). The screenshots and recordings show the earlier artwork.

## Launcher

Tap **Super** or **Super + Space**. The top result determines what Enter does. **Super + K** or a right-click shows the other actions for that result. Esc backs out of a scope.

| Result or command | What it does |
| --- | --- |
| Apps and windows | Find apps, open windows and running tasks. Switch to a window, bring it to this desktop, open a new window, minimize, copy its title, close, quit or keep an app in the Dock. |
| Files | Find local files by name, ranked by match and recency. Open a result, reveal it in Files, copy its path or address, or move it to Trash with confirmation. |
| App menus | Search commands a running app publishes, including commands below its top-level menus. Enabled commands reflect the current document or selection. |
| System controls | Find settings and panes, change switches inline, choose values, run arrangement and screen-capture commands, or jump to the relevant row in Settings. |
| Instant answers | Calculate a percentage, convert units, use dated exchange rates or compare time zones. Try `20% off 80`, `5 km in mi` or `3pm Lisbon in Tokyo`. Copy the answer. Exchange rates carry a date. |
| Clipboard and snippets | Open clipboard history with Alt + Super + V. Search, pin, paste, copy or remove entries. Manage reusable snippets, expand a keyword and place the cursor in the result. Choose retention and excluded apps. |
| Quicklinks and search | Give a website a query template, alias or key. Pick fallback searches for unmatched text. The launcher also supports search providers and custom script actions. |
| Personalization | Set or change an alias or shortcut, inspect conflicts, copy a command address or reset the learned ranking for one result or all results. |
| Extensions | Browse, filter and act on results in lists, grids, forms and detail views. The Emoji example copies or pastes a symbol. GitHub searches repositories, lists open pull requests, shows details and offers an issue form. |
| Ask Dashi | Choose a compatible model or agent in Settings. Type a question or task and press Tab, or press Enter when Ask Dashi is selected. Watch the answer appear in the Launcher. Ask a follow-up, approve a step or continue a conversation started by voice. |
| Keep working on it | Once Dashi starts a task, Super + Enter lets the agent finish in the background and Super + Esc stops it. Dashi notifies you when it finishes. Open the Agents panel with Alt + Super + A to review questions or stop a task. The empty Launcher puts pending questions first. You can also review recent activity and undo supported settings changes. |

**When the shortcut changes.** In the initial results, Super + Enter can search the web when the Launcher offers that option. Once Dashi is working in a conversation, the same shortcut sends the task to the background. [Search choices][ask-results] · [Conversation tests][conversation] · [Agents panel][agent-keys]

[Launcher sources][launcher] · [Verbs and key bindings][verbs] · [Answer tests][answers] · [Extensions][extensions] · [Action registry][actions]

## Voice and dictation

- **Talk to Dashi.** Enable Voice, then hold Super + Space to ask a question. Edge light highlights your words in gold and Dashi’s reply in blue. Your app stays usable. A hosted provider may process the text online.
- **Continue a conversation.** Interrupt a spoken answer, type a follow-up or review up to 20 recent entries. With Listen again enabled, you have six seconds to start a follow-up. Pause closes the mic and discards an unfinished question. Resume listens again in the same conversation.
- **Try the [Voice examples](https://dashios.dev/#voice).** Compare trains, approve or decline a saved login, fill a passenger form and pick a chess move. These interactive examples use scripted English and Spanish audio, a fictional site and two prerecorded chess continuations. They never access your microphone, password vault or accounts.
- **Write in the current app.** Hold the dictation key to speak into a text field. The automatic binding is right Alt, or Caps Lock on layouts that use AltGr. Double-tap to dictate hands-free, or use the pencil during a spoken reply to pause it while you dictate. A change of window or missing text field can leave the transcript available to copy.
- **Edit by voice.** Dictate punctuation, line breaks, bullet points or numbered lists. Say “scratch that” on its own to take back the previous dictation. Tidying can remove fillers, correct spacing, apply a change of mind or use a learned term.
- **Adjust for context.** Writing, Chat, Email, Developer and Verbatim profiles adapt formatting to the app or site. Configure terms, correction, languages, shortcuts and history.
- **Local speech.** Download recognition and speech models on demand. The voice service uses Parakeet or Whisper for recognition and Kokoro for speech. Pick voices by language. Local dictation does not require a connected agent.

[Edge light controls][edge] · [Voice service][voice] · [Dictation][dictation] · [Spoken list examples][lists] · [Keyboard choices][keys]

## First-party apps and utilities

| App | Capabilities |
| --- | --- |
| [Files][files] | Navigate favorites, paths and folders. Search, show hidden items, switch between icons and lists, sort, view details, open with another app, drag between windows, make archives, duplicate, rename, copy, move, undo and restore from Trash. |
| [Notes][notes] | Keep notes as Markdown files in Documents/Notes. Organize folders, pin notes, search and find within a note. Write Markdown headings, links, code and checklists. Undo edits, move notes, restore recently deleted items and handle external edits. |
| [Calendar][calendar] | Day, week and month views, multiple calendars, search, event reminders, recurrence, duplicate, undo and iCalendar import and export. Quick Add understands phrases like “Standup 9:30-9:45 weekdays”. |
| [Preview][preview] | Browse neighboring images and PDF pages, use thumbnails, select PDF text, inspect details, zoom, fit, rotate, export, print, reveal in Files or undo a move to Trash. |
| [Text Editor][editor] | Open several windows, retain unsaved drafts, autosave, return to earlier versions, undo, find and replace, jump to a line and adjust line numbers or font. |
| [Calculator][calculator] | Edit expressions, use percentages and localized numbers, copy results and revisit calculations on a persistent history tape. |
| [Terminal][terminal] | Open tabs or windows, navigate tabs by key, copy, paste, clear scrollback, resize text and move between prompts with Bash, Fish or Zsh integration. |
| [Activity Monitor][monitor] | Group by app or inspect processes. Filter, sort, pause sampling or change its interval. Review CPU, memory, energy, disk and network activity and quit a selected process. |
| [Packages][packages] | Search and compare software sources, inspect app pages and permissions, manage installed apps and add-ons, follow queued operations, and check for app or system updates. Supports Flatpak and system packages. |
| [System Settings][settings] | Search for a specific setting, follow a deep link, change appearance and devices, configure users, privacy, extensions, agents and speech. See the system section below. |
| [Install Dashi][installer] | In a live session, select a target disk, configure the first user, review hardware choices and confirm installation. The installer uses the entire selected disk. |
| [Setup Assistant][setup] | Choose language, region, keyboard, network, time zone, appearance, optional agents and extra software. The steps adapt to the machine and session. |
| [Components][components] | Developer gallery for the native controls and visual styles used by the apps and shell. |
| [Dialogs][dialogs] and [portal][portal] | Scriptable questions, entry fields, dates, file selection, lists and progress. Shared app and file choosers, print dialogs, notifications, account requests, settings and system integration for other apps. |

The browser is a separate app. Dashi’s extension and native host provide the integration. The app kit supplies common menus, appearance, visibility and window lifecycle to the first-party apps.

## Desktop and shell

| Area | What people can do |
| --- | --- |
| Menu bar and Dock | Use the active app’s menus and shortcuts, status items, tray and applets. Pin or rearrange apps, see open windows, use window previews, magnification and auto-hide. Choose the Dock or taskbar layout. |
| Spaces and Mission Control | See windows together with Ctrl + Up, drag a window onto a Space, switch by number or arrow key, use full screen or swipe with three or more fingers. |
| Window arrangement | Use Ctrl + Super + arrow keys to tile a half, turn it into a quarter, restore the window or move it to the neighboring display. Switch apps and windows from the keyboard. |
| Control Center | Arrange and resize controls. Manage networking, Bluetooth, brightness, audio, media, Focus, appearance, power, Keep Awake, keyboard lighting, Night Shift, graphics, hotspot, mirroring and lock where supported. |
| Notification area | Review or dismiss notifications, control previews and per-app behavior, schedule Focus, and see live timers, running agents and questions that need attention. |
| Widgets | Choose the Rundown, Clock, World Clocks, Calendar, Weather, Battery, System, Music, Timer, Notes or Agents. Arrange supported sizes, pin live cards and choose lock-screen widgets. Extensions can supply more. |
| Screenshots and recording | Capture a screen, window or area, select the save folder and use the capture card. Open the capture toolbar with Shift + Super + 5. Stop a recording from the menu bar. |
| Wallpapers and appearance | Choose Tidepool, Cloud Ferry, Orchard, Maple Current, Starfisher, Firefly Station or Saffron Bath. In the newer Yuzu build, choose Static or Live for all seven. The artwork keeps its colors across light and dark modes. Select a personal picture, accent, corner style and active-window highlight. |
| Accessibility and input | Adjust text and pointer size, caret blink, motion and transparency. Configure layouts, input methods, shortcuts, scrolling, mouse and trackpad behavior. |

[Shell modules][shell] · [Window tiling][tiling] · [Control Center][control] · [Widget catalog][widgets] · [Settings panes][panes]

## Systems and services

- **Display and graphics.** The Wayland compositor handles window surfaces, rendering, input, multiple outputs and Xwayland compatibility. Configure screen arrangement, primary display, scale, rotation, resolution, refresh, variable refresh, mirroring and Night Shift. Graphics choices depend on the GPU and drivers.
- **Network, Bluetooth and sound.** Manage wired and wireless networking, hotspot and Bluetooth devices. Choose sound devices, control output and per-app volume, and manage recording inputs.
- **Power and laptops.** Battery status, usage and health, power profiles, graphics modes, keyboard backlight, lid behavior, idle blanking, suspend and Keep Awake depend on hardware support.
- **Session.** Greeter, sign-in, account management, autostart, lock screen, suspend, logout, restart and shutdown. The session supervisor starts the shell and can restart it after a failure.
- **Locale and time.** Choose language, number and date formats, time zone, keyboard layout and 12- or 24-hour clock.
- **Privacy and permissions.** Review app grants and screen-sharing choices, notification previews, clipboard exclusions, agents, sites and time limits. Passwords, passkeys, tokens and payments have dedicated settings and approval flows.
- **Apps and developers.** Native apps use the shared UI kit. Desktop entries, MIME associations, system dialogs, portals and a share picker connect other Linux apps. Menu-bar applets, launcher extensions and widgets declare permissions and run outside the shell. Scripts and applications can expose commands through the action registry.

[Architecture][architecture] · [Compositor][comp] · [Hardware][hardware] · [Applets][applets] · [Settings][settings]

## Dashi in native apps and the browser

With permission, Dashi can work directly with your notes, events and files. It can also read a supported app’s window, press buttons, fill in fields, choose options and run enabled menu commands. The available controls depend on what each app exposes through its accessibility interface.

### Browser tasks by voice

- **Navigate and fill forms.** Ask the agent to open a site, filter a list, compare results and follow a link. It can type text and select options on supported pages. [Browser tools][web-tools]
- **Sign in with a saved password.** Choose a login and allow it once or for the task. Dashi checks the site and the focused field, then fills the password. The agent receives the outcome and never gets the password. You can deny the request. [Sign-in controls][sign-in]
- **Play a move.** An agent can inspect a picture of a browser board and click the source and destination squares. Results depend on the agent reading the board correctly and the site supporting clicks. The tour uses a scripted opponent. [Board controls][board-tools]

### Example requests for native apps

| Ask Dashi | How Dashi can do it |
| --- | --- |
| “Find the print workshop in Notes and add it to Calendar. Remind me 30 minutes before it starts.” | Search and read the [note][note-tools], then [create an event][event-tools] with its date, time, location and alert. |
| “Add two oranges to my sketch walk checklist.” | Find the matching note and [insert a checklist item][edit-tools] in the Notes app’s own store. |
| “Find the workshop handout in Downloads and open it in Preview.” | [Search by file name][file-tools] and [open the PDF in Preview][preview-tools]. |
| “Rotate the photo I have open in Preview to the left.” | Read the app’s [menus][menu-tools] and choose [Tools → Rotate Left][preview-menu] when enabled. |

The examples describe supported actions. The Notes recording on the site shows manual input in a virtual machine. The [native window tools][native-tools] also work with compatible GTK, Qt and Metal controls, including windows on other desktops.

### How actions connect

Dashi’s key design choice is a shared action registry. The Launcher, custom shortcuts, `dashi://` links and permitted agent tools can address the same underlying action. A result can carry its own arguments, validation, availability and confirmation rules.

- Choose no answerer, a local model, a configured model provider or an installed coding agent such as Codex, Claude Code or OpenCode. Availability depends on installation, sign-in and whether the request is spoken or typed. Check the [assistant implementation][assistant] for provider limits.
- Ask the browser to compare pages, navigate tabs, read a page, interact with a form, attach a file, check downloads or wait for a change. The agent can work in another Space while the person continues working.
- Review activity, answer a question, stop a run or grant time-limited independent work.
- The Yuzu [registry][registry] returns **112 distinct MCP tool names**. This counts tool definitions. A particular session’s access depends on permissions and connected services. A tool’s presence alone does not establish that a complete workflow succeeded on a real machine.

<details>
<summary>Browse all 112 tool names by area</summary>

- **Windows and apps** · `list_windows`, `list_apps`, `launch_app`, `focus_window`, `minimize_window`, `close_window`, `tile_window`, `force_quit_app`, `lock_screen`, `read_window`, `act_on_element`
- **Browser and waiting** · `open_url`, `read_page`, `click_element`, `fill_element`, `select_option`, `press`, `scroll_page`, `list_tabs`, `switch_tab`, `close_tab`, `reload_tab`, `go_back`, `go_forward`, `attach_file`, `list_downloads`, `screenshot_element`, `click_in_element`, `wait_for`
- **Spaces, input and menus** · `list_spaces`, `switch_space`, `work_in_space`, `move_window_to_space`, `click`, `scroll`, `drag`, `type_text`, `press_keys`, `list_menus`, `choose_menu_item`
- **Screens and captures** · `screenshot`, `record_screen`, `list_displays`, `set_display_scale`, `set_display_mode`, `set_display_rotation`, `set_primary_display`, `arrange_display`
- **Notifications, widgets and settings** · `list_notifications`, `dismiss_notification`, `clear_notifications`, `list_widgets`, `get_settings`, `set_setting`, `list_wifi_networks`, `join_wifi`
- **Time, region and setup** · `get_region_settings`, `set_time_zone`, `set_clock_24_hour`, `set_region_formats`, `open_setup_assistant`
- **Devices, sound, power and account** · `get_network`, `list_bluetooth_devices`, `set_bluetooth_connection`, `get_sound`, `set_sound_output`, `set_volume`, `set_app_volume`, `set_app_input`, `get_power`, `set_power_profile`, `keep_awake`, `get_account`
- **Notes and Calendar** · `list_notes`, `search_notes`, `read_note`, `create_note`, `append_to_note`, `list_calendars`, `list_events`, `create_event`, `edit_note`, `delete_note`, `edit_event`, `delete_event`
- **Preview and Packages** · `open_in_preview`, `search_software`, `get_software`, `list_installed_software`, `list_software_updates`, `request_software_install`, `request_software_update`
- **Files** · `list_folder`, `search_files`, `open_file`, `trash_file`, `read_text_file`, `write_text_file`, `move_file`, `copy_file`, `rename_file`
- **User approvals and handover** · `list_logins`, `sign_in`, `fill_code`, `pay`, `hand_over`
- **Clipboard, independent work and communication** · `read_clipboard_history`, `copy_to_clipboard`, `get_work_alone`, `ask_person`, `tell_person`, `notify_person`

</details>

[verbs]: https://github.com/Netko-Labs/dashiOS/blob/60b15c1fd2bccec20061e25c665ed6628763c83f/packages/shell/test/launcher-sources-actions.test.ts
[lists]: https://github.com/Netko-Labs/dashiOS/blob/60b15c1fd2bccec20061e25c665ed6628763c83f/packages/shell/test/dictation-lists.test.ts
[answers]: https://github.com/Netko-Labs/dashiOS/blob/60b15c1fd2bccec20061e25c665ed6628763c83f/packages/shell/test/launcher-answers.test.ts
[extensions]: https://github.com/Netko-Labs/dashiOS/tree/60b15c1fd2bccec20061e25c665ed6628763c83f/packages/shell/extensions
[launcher]: https://github.com/Netko-Labs/dashiOS/tree/60b15c1fd2bccec20061e25c665ed6628763c83f/packages/shell/src/launcher
[tools]: https://github.com/Netko-Labs/dashiOS/tree/60b15c1fd2bccec20061e25c665ed6628763c83f/packages/shell/src/agents/tools/lib
[registry]: https://github.com/Netko-Labs/dashiOS/blob/60b15c1fd2bccec20061e25c665ed6628763c83f/packages/shell/src/agents/tools/registry.ts
[ask-results]: https://github.com/Netko-Labs/dashiOS/blob/60b15c1fd2bccec20061e25c665ed6628763c83f/packages/shell/test/launcher-agents.test.tsx
[agent-keys]: https://github.com/Netko-Labs/dashiOS/blob/60b15c1fd2bccec20061e25c665ed6628763c83f/packages/shell/test/agents-panel-keys.test.tsx
[conversation]: https://github.com/Netko-Labs/dashiOS/blob/60b15c1fd2bccec20061e25c665ed6628763c83f/packages/shell/test/launcher-talk.test.tsx
[dictation]: https://github.com/Netko-Labs/dashiOS/tree/60b15c1fd2bccec20061e25c665ed6628763c83f/packages/shell/src/dictation
[keys]: https://github.com/Netko-Labs/dashiOS/blob/60b15c1fd2bccec20061e25c665ed6628763c83f/packages/shell/src/shared/pill/keys.ts
[settings]: https://github.com/Netko-Labs/dashiOS/tree/60b15c1fd2bccec20061e25c665ed6628763c83f/packages/shell/src/settings-app
[setup]: https://github.com/Netko-Labs/dashiOS/tree/60b15c1fd2bccec20061e25c665ed6628763c83f/packages/shell/src/setup
[shell]: https://github.com/Netko-Labs/dashiOS/tree/60b15c1fd2bccec20061e25c665ed6628763c83f/packages/shell/src
[tiling]: https://github.com/Netko-Labs/dashiOS/blob/60b15c1fd2bccec20061e25c665ed6628763c83f/packages/shell/src/arrange/tiling.ts
[control]: https://github.com/Netko-Labs/dashiOS/blob/60b15c1fd2bccec20061e25c665ed6628763c83f/packages/shell/src/control-center/catalog.ts
[widgets]: https://github.com/Netko-Labs/dashiOS/blob/60b15c1fd2bccec20061e25c665ed6628763c83f/packages/shell/src/widgets/catalog.ts
[panes]: https://github.com/Netko-Labs/dashiOS/tree/60b15c1fd2bccec20061e25c665ed6628763c83f/packages/shell/src/settings-app/lib/panes
[files]: https://github.com/Netko-Labs/dashiOS/tree/60b15c1fd2bccec20061e25c665ed6628763c83f/packages/shell/apps/files
[notes]: https://github.com/Netko-Labs/dashiOS/tree/60b15c1fd2bccec20061e25c665ed6628763c83f/packages/shell/apps/notes
[calendar]: https://github.com/Netko-Labs/dashiOS/tree/60b15c1fd2bccec20061e25c665ed6628763c83f/packages/shell/apps/calendar
[preview]: https://github.com/Netko-Labs/dashiOS/tree/60b15c1fd2bccec20061e25c665ed6628763c83f/packages/shell/apps/preview
[editor]: https://github.com/Netko-Labs/dashiOS/tree/60b15c1fd2bccec20061e25c665ed6628763c83f/packages/shell/apps/editor
[calculator]: https://github.com/Netko-Labs/dashiOS/tree/60b15c1fd2bccec20061e25c665ed6628763c83f/packages/shell/apps/calculator
[terminal]: https://github.com/Netko-Labs/dashiOS/tree/60b15c1fd2bccec20061e25c665ed6628763c83f/packages/shell/apps/terminal
[monitor]: https://github.com/Netko-Labs/dashiOS/tree/60b15c1fd2bccec20061e25c665ed6628763c83f/packages/shell/apps/activity-monitor
[installer]: https://github.com/Netko-Labs/dashiOS/tree/60b15c1fd2bccec20061e25c665ed6628763c83f/packages/shell/apps/installer
[components]: https://github.com/Netko-Labs/dashiOS/tree/60b15c1fd2bccec20061e25c665ed6628763c83f/packages/shell/apps/components
[dialogs]: https://github.com/Netko-Labs/dashiOS/tree/60b15c1fd2bccec20061e25c665ed6628763c83f/packages/shell/apps/dialog
[portal]: https://github.com/Netko-Labs/dashiOS/tree/60b15c1fd2bccec20061e25c665ed6628763c83f/packages/shell/apps/portal
[actions]: https://github.com/Netko-Labs/dashiOS/blob/60b15c1fd2bccec20061e25c665ed6628763c83f/docs/actions.md
[web-tools]: https://github.com/Netko-Labs/dashiOS/blob/edaa1b20caa03f9e8879f29accc61da5a6f8c2c9/docs/actions.md#L525-L540
[sign-in]: https://github.com/Netko-Labs/dashiOS/blob/edaa1b20caa03f9e8879f29accc61da5a6f8c2c9/docs/secrets.md#signing-in-codes-your-turn
[board-tools]: https://github.com/Netko-Labs/dashiOS/blob/edaa1b20caa03f9e8879f29accc61da5a6f8c2c9/packages/shell/src/agents/tools/lib/canvas.ts
[edge]: https://github.com/Netko-Labs/dashiOS/blob/4280c5d854f55760ff127ffa211252fc6745dd5d/docs/voice.md#edge-light-on-the-desktop
[voice]: https://github.com/Netko-Labs/dashiOS/blob/60b15c1fd2bccec20061e25c665ed6628763c83f/docs/voice.md
[packages]: https://github.com/Netko-Labs/dashiOS/blob/60b15c1fd2bccec20061e25c665ed6628763c83f/docs/store.md
[architecture]: https://github.com/Netko-Labs/dashiOS/blob/60b15c1fd2bccec20061e25c665ed6628763c83f/docs/architecture.md
[comp]: https://github.com/Netko-Labs/dashiOS/blob/60b15c1fd2bccec20061e25c665ed6628763c83f/docs/compositor.md
[hardware]: https://github.com/Netko-Labs/dashiOS/blob/60b15c1fd2bccec20061e25c665ed6628763c83f/docs/hardware.md
[applets]: https://github.com/Netko-Labs/dashiOS/blob/60b15c1fd2bccec20061e25c665ed6628763c83f/docs/applets.md
[assistant]: https://github.com/Netko-Labs/dashiOS/blob/60b15c1fd2bccec20061e25c665ed6628763c83f/packages/shell/src/agents/assistant/assistant.ts
[note-tools]: https://github.com/Netko-Labs/dashiOS/blob/60b15c1fd2bccec20061e25c665ed6628763c83f/packages/shell/src/agents/tools/lib/notes.ts
[event-tools]: https://github.com/Netko-Labs/dashiOS/blob/60b15c1fd2bccec20061e25c665ed6628763c83f/packages/shell/src/agents/tools/lib/calendar.ts
[edit-tools]: https://github.com/Netko-Labs/dashiOS/blob/60b15c1fd2bccec20061e25c665ed6628763c83f/packages/shell/src/agents/tools/lib/edits.ts
[file-tools]: https://github.com/Netko-Labs/dashiOS/blob/60b15c1fd2bccec20061e25c665ed6628763c83f/packages/shell/src/agents/tools/lib/files.ts
[preview-tools]: https://github.com/Netko-Labs/dashiOS/blob/60b15c1fd2bccec20061e25c665ed6628763c83f/packages/shell/src/agents/tools/lib/preview.ts
[menu-tools]: https://github.com/Netko-Labs/dashiOS/blob/60b15c1fd2bccec20061e25c665ed6628763c83f/packages/shell/src/agents/tools/lib/menus.ts
[native-tools]: https://github.com/Netko-Labs/dashiOS/blob/60b15c1fd2bccec20061e25c665ed6628763c83f/packages/shell/src/agents/tools/lib/window-tree.ts
[preview-menu]: https://github.com/Netko-Labs/dashiOS/blob/60b15c1fd2bccec20061e25c665ed6628763c83f/packages/shell/apps/preview/lib/menus.ts
