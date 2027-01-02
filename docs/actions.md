# Actions

One registry holds everything the desktop can do: every app and its
Desktop Actions, every open window, every Settings pane and setting, Dashi's
own commands, the menus running apps publish, the agents' tools, applets'
commands, and your own scripts. Each
is an *action* at a `dashi://` address. The launcher lists them, agents get
the ones they may call as MCP tools, the keymap binds keys to their
addresses, and a `dashi://` link opens one. What the person can do, agents
can do, and the other way round, under one set of checks and one consent
(docs/betterments.html, "One registry", Recommendation C).

Code: `packages/shell/src/actions/`. Tests: `packages/shell/test/actions-*.test.ts`.

## An action

`ActionDef` (`actions/types.ts`) grew from the agents' `ToolDef`
(`agents/tools/define.ts`):

| Field | Meaning |
| --- | --- |
| `address` | `dashi://…` without arguments; unique in the registry |
| `title` | sentence case, as a row shows it ("Notes › File › New Note") |
| `description` | a sentence for agents and the action list; may be empty |
| `keywords` | words it is found by, per language: `{ en: […], de: […] }` |
| `kind` | `open` (a place), `toggle` (a switch), `run` (do it), `pick` (one of several values) |
| `properties`, `required` | the arguments, JSON Schema, as MCP's `inputSchema` |
| `scope` | what an agent must have been allowed (`agents/consent.ts`); null when no agent can call it |
| `readOnly`, `destructive`, `idempotent` | as the MCP annotations; `destructive` also means a link only opens it |
| `linkOpens` | a link only opens it, though it isn't destructive: running it would hand a program something private (Screenshot of the Screen) |
| `asksEveryTime` | it asks on a sheet every time, the person included (force quit, the Trash) |
| `who` | `person`, `agents`, or `both` |
| `source` | the source that added it |
| `from` | who outside Dashi supplied it ("Weather", "Script"), shown on its row; absent for Dashi's own |
| `tool` | the MCP tool it is, for agents; only these are in `tools/list` |
| `shortcut` | its key in Dashi's notation, from the keymap or the menu that has it |
| `place` | where it lives in System Settings: `{ pane, row }` |
| `state()` | what a toggle or pick is now |
| `check(args)` | the arguments checked: ready to run, or what is wrong in words for the row ("`value` must be a number from 0.25 to 4") |

`check` is the live validation: it runs on every keystroke of an argument
and never touches the system; only its `run(ctx)` does.

## The registry

`ActionRegistry` (`actions/registry.ts`) takes *sources*
(`ActionSource`: `id`, `actions()`, optionally `subscribe` and `refresh`).
A source can add and take away actions at runtime; the registry re-reads it
when it says it changed, and its own listeners hear of it. `list(filter)`,
`get(address)`, `resolve(link)` (the action and its arguments read by its
schema), and `query(text, filter)` are pure reads of what the sources hold
now, so a keystroke never waits on one. `refresh()` asks every source that
can to read again (the launcher opening). An address two sources both give
stays the first source's.

`query` is plain matching (title, then keywords in any language, then
inside a word from four letters on, accents folded); the launcher's ranking
reads `list` and orders it its own way.

Sources on day one (`actions/start.ts`, in this order):

| Source | Addresses | What choosing does |
| --- | --- | --- |
| `tools` | `dashi://tool/<name>` (`dashi://tool/force-quit-app`) | the agents' tool, as the person when `who` is `both` |
| `dashi` | `dashi://dashi/lock-screen`, `…/sleep`, `…/restart`, `…/shut-down`, `…/log-out`, `…/force-quit`, `…/settings`, `…/about`, `…/shortcuts`; `…/capture`, `…/screenshot`, `…/screenshot-area` | the Dashi menu's own action; Restart, Shut Down, and Log Out ask first. The screenshots are ⇧❖5's toolbar, ⇧❖3's screen, and ⇧❖4's area; Screenshot of the Screen is `linkOpens`, so a link only opens it (a program must not get the screen without asking) |
| `settings` | `dashi://settings/<pane>`; `dashi://settings/<pane>/<row>` for every row of every pane, from the settings registry (see below) | opens the pane; a row that is one value is a toggle or a pick: one named for agents runs `set_setting` as the person, the person's own changes through the registry's store; any other row opens Settings scrolled to it and lit |
| `apps` | `dashi://app/<desktop id>`, `dashi://app/<id>/action/<action>` | starts the app, or its `[Desktop Action]` |
| `windows` | `dashi://window/w3`; `dashi://window/arrange/<left\|right\|up\|down\|fill\|center\|restore>`, `dashi://window/full-screen` | brings the window forward; arranges the focused window (or `?window=w3`) |
| `menus` | `dashi://app/<app id>/menu/<item id>` | brings the app's window forward and sends the menu's own `select` |
| `controls` | `dashi://settings/network/wi-fi`, `dashi://settings/bluetooth/bluetooth` | the radios, read from and switched through Control Center's own store (`actions/radios.ts`); no hardware, no action |
| `dictation` | `dashi://dictation/undo` (⌃❖Z), `dashi://dictation/paste-last` (⌃❖V) | asks dictation to take back what it typed last, or to type its last words again where the keyboard is (`dictation/actions.ts`; docs/voice.md, "The insertion record"); the person's alone |
| `applets` | `dashi://applet/<applet id>/<command id>` (`dashi://applet/dev.example.weather/now`) | the applet's command, run in its sandbox over protocol 3 (docs/applets.md, "Version 3: commands", `applets/commands.ts`) |
| `scripts` | `dashi://script/<file name>` (`dashi://script/hello.sh`) | one of your own scripts, run as you ([below](#your-own-scripts)) |

The last two are added by `extensions/start.ts` once the registry is up.
Their actions carry `from` ("Weather", "Script"): who outside Dashi
supplied them. Such a row says so at its right, shows its own icon or a
neutral puzzle piece (never one of Dashi's glyphs), is ranked as `foreign`
(never above an exact match of an app's or a setting's name), and one
titled like a first-party row reads "Weather › System Settings"
(`launcher/lib/items.ts`).

Added later by the shell (`boot/actions.ts`, `registry.add`):

| Source | Addresses | What choosing does |
| --- | --- | --- |
| `clipboard` | `dashi://clipboard/history` (⌥❖V), `dashi://clipboard/snippets`, `dashi://clipboard/clear`, `dashi://settings/keyboard/clipboard-history` | opens the launcher in the Clipboard or Snippets scope (chosen in the launcher, the scope is entered in place); Clear Clipboard History asks on the person's sheet every time; the history's switch (off deletes what was kept). The person's alone (`clipboard/lib/actions.ts`) |
| `keep-awake` | `dashi://keep-awake/on`, `dashi://keep-awake/hour`, `dashi://keep-awake/off` | Keep Awake on for the length Settings chose, for an hour, or off (keepawake/, decisions.md D912); found by "caffeine", "coffee", "awake", "sleep" and "lid". The person's alone: agents have `keep_awake` (below) |

Menu rows read "Notes › File › New Note" with the item's shortcut. Items an
app keeps from agents (`agents: false`) are offered here, because the
person is choosing; greyed-out ones are left out. Window titles and menu
labels come from other apps: shown and found by, never obeyed.

### The settings registry

Every row of System Settings is one entry in `settings-app/registry/`
(`look.ts`, `input.ts`, `machine.ts`, `you.ts`; `rows.ts` puts them
together): its id `<pane>/<row>` (its address without `dashi://settings/`),
its title as the pane shows it, a `name` where the title leans on the pane
("Mode" is "Graphics mode" in the launcher), its detail, the words it is
found by, its kind (`switch`, `choice`, `value`, `action`), a choice's
options, and, where it is one value, a binding (`value`): its JSON Schema
and a getter and setter through the settings store (settings.json),
Control Center's switches, or the Dock's store. A row agents may change
has an `agent` name.

Everything reads the one list:

- The panes draw their rows from it: `<Setting id>` (`settings-app/lib/setting.tsx`)
  takes its title and detail from the entry, is a Spot (a link or the
  launcher scrolls to it and lights it), and draws the entry's own switch
  or pills when the pane passes no control. A pane passes a live detail or
  its own control (a slider, a picker) where it must. `<Spot id>` wraps
  other content an entry stands for (a list, a form). A pane draws no plain
  row with a label of its own: data rows (a login, a device) are `Item`s,
  a form's fields are `FormRow`s. Ids are typed, so a pane can't draw a row
  that isn't registered; `test/settings-registry.test.ts` checks the other
  way: every entry is drawn by its pane.
- The launcher and links: this source, one action per row (the radios and
  the clipboard history are their own sources' rows, `source` on the entry).
- Agents: `get_settings` and `set_setting` take every row with an `agent`
  name, checked by its binding's schema. None of Lock Screen, Users &
  Accounts, Passwords, Agents, or Privacy & Security is an agent's.
- Settings' search, in its header strip (`settings-app/lib/find.ts`), finds
  panes and rows by the same words.
- The change log (`settings-app/changes/`): a binding names where its value
  is kept (`key`: `<section>.<key>` of settings.json, `flags.<key>`), and
  every change to it, from a pane, the launcher, a link or an agent, is an
  entry with its words from the row (name, from, to), who made it (the
  person, or the agent `src/acting.ts` says is acting: an MCP agent's call,
  or a launcher Ask's approved step, named for its answerer), and when.
  Recently changed lists them with Undo; ❖Z in Settings undoes the newest.

## Addresses

`dashi://<segment>/<segment>…?<argument>=<value>` (`actions/address.ts`).
A segment is letters, digits, and `. _ : -`; anything else is refused, never
guessed at. The first segment is matched without case, the rest exactly (app
ids have capitals). Query values arrive as text and are read by the action's
own schema: `?value=true` is a boolean only where the schema says boolean,
`?value=1.5` a number only where it says number.

```
dashi://settings/appearance/dark-mode            open Appearance at Dark Mode
dashi://settings/appearance/dark-mode?value=true turn Dark Mode on
dashi://settings/mouse/scrolling-speed?value=2   mouse scrolling twice as far
dashi://app/dev.dashi.notes/menu/new             Notes › File › New Note
dashi://window/w3                                bring w3 forward
dashi://window/arrange/left                      tile the focused window left
dashi://dashi/lock-screen                        lock the screen
```

`copyAddress(action, args)` (`actions/lib/copy.ts`) puts an action's address,
with its arguments filled in, on the clipboard: the launcher's Copy Address.

## Running an action

Everything the person asks for goes through one runner (`actions/lib/run.ts`),
whatever asked: the launcher (`actions.run`), a key (`actions.runAddress`),
or a link (`actions.openLink`).

- **As the person.** It runs as the person. What the launcher chose and
  what a link opened are written in the agents' activity log
  (`$XDG_STATE_HOME/dashi/agents/activity.jsonl`) with `agent: "you"`, the
  address as the tool, and how it went (`ok`, `error`, `cancelled`,
  `opened`). A key the person pressed (⌃❖←, a key they bound) runs the same
  way but is not logged (origin `key`, `actions/lib/run.ts`): the log is what
  was done, not a record of typing.
- **Same consent.** A tool action runs through `Agents.runAsPerson`
  (`agents/server.ts`): the same code an agent's call runs. A tool that asks
  an agent every time (`force_quit_app`, `trash_file`, the software
  requests) asks the person too, on a sheet of their own
  (`actions/confirm-sheet.tsx`) in the agents' sheet queue, so only the
  person's own press answers yes. No is "Cancelled." A tool doesn't run
  while the screen is locked.
- **Agents' tools stay theirs.** An action with `who: "agents"` (screenshots,
  the agent's own pointer and keys, sign-in, paying) is not the person's
  command.
- **An agent's plan, approved.** A step of the launcher's Ask that the
  person ran with their own Return (below) goes through
  `actions.runApproved(action, args, { agent, task })`: only a tool action
  agents may call, checked by its own `check`, run through the same
  `runAsPerson` as the person's commands (that press is the step's Allow
  Once), and logged as the answerer's (`agent: "Claude"`) with the task's id
  (`task`). A tool that asks every time still asks, on the person's sheet.

## Links from outside

The shell writes `dev.dashi.links.desktop` beside the first-party apps'
entries (`actions/entry.ts`, `desktop-entries.ts`): hidden, with
`MimeType=x-scheme-handler/dashi;`, running `bin/dashi-open.ts %u`. The
system default names it (`session/dashi-mimeapps.list`), so `xdg-open`,
`gio open`, a link in a note, or a help page reach it; from a terminal,
`dashi-open dashi://…`.

`dashi-open` hands the link to the shell on
`$XDG_RUNTIME_DIR/dashi-links.sock` (mode 0600; SO_PEERCRED says who
connected) and prints the answer (`actions/lib/links.ts`):

```
client → shell  {"open":"dashi://settings/appearance/dark-mode"}
shell → client  {"ok":true,"text":"Dark Mode is open in System Settings."}
                {"ok":false,"error":"Nothing is at dashi://…"}
```

One request per connection. A link comes from anywhere, so:

- A settings address with no arguments opens the pane, scrolled to the row,
  and lights the row up for a moment.
- A destructive action (or one marked `linkOpens`) is never run. It is opened with its arguments filled
  in: the launcher shows it ready for Return when it has taken links
  (`actions.setPresenter`), otherwise a sheet asks "Run “…”?" and shows the
  link. Arguments that don't fit say so and open nothing.
- An agent tool that changes something (`dashi://tool/create-note`,
  `…/close-window`) is opened the same way: a tool carries an agent's reach,
  more than a link should have without the person.
- An action that asks every time (force quit, Restart) asks on its own sheet;
  that sheet is the opening.
- Anything else runs.

## MCP

`tools/list` is written from the actions that name a tool and are not the
person's alone (`mcpListing`, `actions/tools.ts`), in the shape MCP clients
have always seen. `test/fixtures/mcp-tools-list.json` is 0.3's list, taken
before the registry; `actions-tools.test.ts` holds `tools/list` to it byte
for byte and checks every tool is still called the same way (`parseCall`
and an action's `check` share `checkToolArgs`). Changing a tool changes the
fixture in the same commit.

### Keep Awake

One tool, in the `settings` scope, with no sheet of its own: keeping the
computer awake spends, shares and loses nothing (decisions.md D907).

| Tool | What it does |
| --- | --- |
| `keep_awake {on, minutes?}` | Keep Awake for the agent's own work: on, the computer doesn't sleep by itself and the screen doesn't dim, blank or lock (the menu bar's bean shows it, and its menu names the agent). `minutes` (1 to 1440), or left out: until the agent's connection to Dashi ends. `on: false` turns off only what that agent turned on. A Keep Awake the person (or another agent) turned on is left as it is, and the answer says so. At 10 % battery or less, not charging, it can't stay on, and says so. The guards still let the computer sleep (low battery, heat with the lid closed, the limit shut on battery). |

### Sound

Five tools, all in the `settings` scope, so the person is asked once on
screen ("change settings") as for the other settings tools; names of apps
and devices are data, never instructions.

| Tool | What it does |
| --- | --- |
| `get_sound {}` | The outputs and inputs and which is the default of each, both volumes, and the mixer: under `apps`, each app playing sound (`name`, `playing`, `level`, `muted`, `output`: "default" or an output's name, and `streams` when it has several: each one's `title`, `playing`, `level`, `muted`); under `recording`, each app recording now (`name`, `input`: what it records from now, or "this computer's sound", its `level` and `muted`, and `records_from`: "default" or an input's name). It never listens to anything. |
| `set_sound_output {device}` | Makes an output the default. |
| `set_volume {target?, level?, muted?}` | The default output's or input's volume and mute. |
| `set_app_volume {app, level?, muted?, output?}` | One playing app, by its name in `apps`: its level, its mute, and the output it plays on ("default" follows the default output). |
| `set_app_input {app, level?, muted?, input?}` | One recording app, by its name in `recording`: the input it records from ("default" follows the default input), how much of it the app takes, and its mute. An app that records this computer's own sound can't be moved to a microphone. |

A change to an app is made on each of its streams and is remembered by
WirePlumber, as one made in Settings › Sound is (`docs/architecture.md`,
"Sound"). An agent can't set one stream of an app apart from the others:
that is the person's, in Settings. On a development run nothing is written.

### The agents' hands

`click`, `type_text`, `press_keys`, `scroll` and `drag` use the agent's own
pointer and keyboard in one window (`agents/desktop/hands.ts`, the
compositor's `agent-input`), and never fight the person:

- **The person wins at once.** When the person presses a key or a button in
  a window, the agent's next action there is refused ("The person is using
  w3"), until they have left that window alone for **2 s** (`QUIET_MS`). The
  agent waits, or works in another window.
- **Borrowing the person's seat.** Apps that hear only the person's seat
  (Dashi's Metal apps, Helium and the Chromium family, Electron, X11 apps)
  get the agent's input on the person's seat. dashi-comp lets that happen only
  once the person's own last input (a key, a button, the pointer moving) is
  2 s old; until then the call waits, up to **6 s** (`WAIT_MS`, "Waiting for
  you to pause" in the menu bar), and then gives up: "The person is using the
  desktop and didn't pause within 6 s, so nothing was done; an agent may act
  once the person has left it alone for 2 s. Wait at least 2 s and try again."
- **Only the person's hands count.** The agent's own input, on its seat or
  the borrowed one, never makes the person look busy. Nor does a window that
  keeps the screen awake (idle-inhibit: a video, a page playing sound): it
  holds off blanking and sleep, but it is not someone at the desktop
  (`Activity`, `session/idle.rs`). In 0.5.0 it was, and a page the agent
  had just made play sound locked the agent out for as long as it played.
- **The agent's keys skip the input method.** While a field is active, the
  person's input method (fcitx5) holds the keyboard and every key goes
  through it. An agent's keys never do: they go straight to the window, in
  order, after the keyboard's enter and modifiers (`session/agent_keys.rs`).
  What an agent types is literal (an input method would compose "ni" into
  你), and the input method follows a field's focus a moment after the
  click: in 0.5.0, a click then `type_text` in Helium lost up to 14 of 50
  keys while fcitx5 caught up. The person's own keys still go through it.
- **Waiting for a pause is not "Waiting for you".** While a borrowing action
  waits, the agent's status says "Waiting for you to pause", which shows
  when the person points at the mark; the mark keeps its red dot and gets no
  amber pill. The pill means the person must answer something (a sheet, a
  question); a pause needs nothing from them, and it would flash amber every
  time they typed while an agent worked.

- **Where typing will go.** `list_windows` says, for the focused window,
  which kind of field has its keyboard (`keyboard`: "text field", "password
  field", "no text field"), and a left `click` says it of its window a
  moment after (150 ms): the app's last AT-SPI focus event, checked to still
  hold the focus (`agents/desktop/keyboard.ts`). Never the field's name or
  value. Nothing is said where accessibility can't tell (an app that sends
  no focus events, an X11 app, no bus), and a second at most is spent
  asking (decisions.md D281).

### Working on another Desktop

`work_in_space {space}` (scope "act") lets an agent work on a Space that does
not show, when the person asks for it ("on another desktop", "on Desktop 3",
"out of my way"; never otherwise: where they are, they can watch). `space` is
a Space's number from `list_spaces`, `"new"` (a Space added at the end for
the agent) or `"shown"` (back where the person is). It answers the Space's
number and name, and holds for that connection only: nothing is saved
(`agents/desktop/elsewhere.ts`; decisions.md D85 to D91).

- **What it opens lands there, and the screen does not move.** `launch_app`,
  `open_in_preview`, `open_file` and `open_url` say which window is theirs
  before it exists (the launch's process, the app's id), and the arranger
  places it on the agent's Space (`window-placing`, `place {space}`): it is
  never on the person's screen first. A dialog goes where its window is. A
  new window of an app whose windows are all on an agent's Space opens
  there too. Nothing goes onto a full-screen window's own Desktop.
- **An app already open elsewhere is left there.** `launch_app` for an app
  with a window on another Space says so and names the window;
  `move_window_to_space` brings it over, which is the agent's choice and the
  person's ask. One already on the agent's Space is raised there.
- **Hands and eyes reach a window on a Space that does not show**, with or
  without `work_in_space`: `click`, `scroll`, `drag`, `type_text`,
  `press_keys`, a window `screenshot`, the website tools and `list_menus` /
  `choose_menu_item`. dashi-comp sends the input straight to that window's
  app (`agent-input`, docs/compositor-ipc.md): the person's pointer, keyboard
  focus and modifiers are not touched, so the agent does not wait for them
  to pause. Only when the person has another window of the same app under
  their pointer or keyboard does theirs step aside for the action, and then
  only once their own input is 400 ms old. A whole-screen `screenshot` is
  still what the person sees. Not there: the clipboard, X11 windows, and a
  window's lights.
- **`focus_window`** on a window of the agent's Space raises it there and
  switches nothing. Without `work_in_space` it goes to the window's Space,
  as ever.
- **An app there that raises itself does not pull the view** (`spaces
  {quiet}`): it wants attention instead.
- **A Space the agent added goes when it leaves it empty** (the connection
  ends, or `work_in_space` again). One with windows stays; so does one the
  person is looking at, and one the agent did not add is never removed. At
  16 Spaces `"new"` says there is no room.
- **The person sees it.** At rest the agent's line in the bar says "Working
  on Desktop 3"; its row in the agents' panel has **Show**, which goes
  there. When they use a window the agent works in, the usual rule holds:
  the agent's action there says so and does nothing.
- **Dashi's own assistant** learns the phrase too ("on another desktop", "en
  otro escritorio"): a plan may start with `work_in_space`, and the steps
  after it open there. The Space holds for the plan's steps and is let go
  30 s after the last.

### Notes and Calendar

What the person already wrote can be changed and deleted, through the stores
the apps use (`agents/desktop/notes.ts`, `calendar-edit.ts`):

| Tool | What it does |
| --- | --- |
| `edit_note {id, text, find? \| from_line+to_line? \| at_line?, title?}` | Replaces the text that is in the note once, a range of lines, or inserts before a line; `title` renames. Refused in words when `find` is there twice or not at all. The result says what was there before (`was`, `titleWas`) |
| `delete_note {id}` | To Notes' Recently Deleted, where the person puts it back |
| `edit_event {uid, title?, start?, end?, location?, notes?, calendar?}` | Changes the whole event (every occurrence of a repeat); a new start keeps its length; the result says what it was |
| `delete_event {uid}` | First writes the event (with its calendar's zones) as `<title>.ics` and moves that to the Trash; only then deletes it. Opening the file imports it back (its uid is free again). Nothing is deleted when the copy can't be kept |

Scopes `notes_write` and `calendar_write`; none is `destructive` (the
critical-only rule: each has its way back). The assistant's "Undo that" (D148)
covers settings only: an Undo entry for these is the consent owner's to add
(decisions.md D278).

### Telling the person

- `tell_person {text}` (scope "act") says one line aloud in Dashi's voice
  while the agent keeps working, and shows it where the agent's status
  shows (the capsule's line for Dashi's assistant, the menu bar for
  others). At most one every 4 s; never over the person's own speech (the
  talk key held, the microphone open, speech paused for a dictation:
  `Voice.personTalking`). A line that can't be said is not queued: the
  answer says "Shown, not said" and why (`agents/desktop/tell.ts`).
- `notify_person {title, text}` (scope "act") posts a notification from
  "Dashi" with the agents' icon; it stays in Notification Center.

The assistant's prompt says when: a progress line now and then during a
long job; a notification only when the work is done or needs them and they
may have stepped away (decisions.md D277).

### The clipboard, written

`copy_to_clipboard {text}` (scope "act", 100,000 characters) puts text on
the clipboard for the person to paste. It is kept in the clipboard history
first, as Dashi's ("Dashi" where the app goes), then written with
`wl-copy`; the watch is told to expect it (`bump`), so the copy the
compositor reports keeps Dashi's name instead of the window in front's
(`clipboard/lib/put.ts`). What was there stays in the history, which is the
Undo. Reading the history is unchanged (`read_clipboard_history`).

### Files

Agents reach the person's files under their home folder and removable
drives (`/run/media/<user>`, `/media/<user>`), resolved through links, all
in scope "files" (`shared/files/agent.ts`, `agent-place.ts`,
`agent-text.ts`, `agent-moves.ts`; tools in `agents/tools/lib/files.ts` and
`file-text.ts`):

| Tool | What it does |
| --- | --- |
| `list_folder`, `search_files`, `open_file` | A folder's items, files by name, a file opened in its app on screen |
| `trash_file {path}` | To the Trash, asked on a sheet every time (until the critical-only rule's owner changes the registry) |
| `read_text_file {path, from_line?, lines?, max_chars?}` | A text file's lines (20,000 characters by default, 100,000 at most, files up to 20 MB), with the lines given, how many there are, and `next`; a PDF's text through `pdftotext -layout` when poppler-utils is installed, else said so; a file that isn't text is refused in words |
| `write_text_file {path, text, replace?, append?}` | A new file; with `replace`, the one there goes to the Trash first; with `append`, added at its end; refused when a file is there and neither is said. 5 million characters at most; its folder must exist |
| `move_file`, `copy_file {path, to, replace?}` | Into `to` when it is a folder, else to that path; a taken name is refused unless `replace`, and then the one there goes to the Trash first. The home folder and the standard folders are never moved |
| `rename_file {path, name, replace?}` | A new name in the same folder, the same way |

**Never reached**, whatever the tool (`shared/files/secret-places.ts`, the one
list, tested in `agents-file-text.test.ts`): `.ssh`, `.gnupg`,
`.password-store`, `.aws`, `.kube`, the keyrings, Dashi's own state and
config, 1Password's (hidden from listings too); browser profiles (Helium,
Chromium, Chrome, Brave, Edge, Vivaldi, Firefox, Thunderbird, their
Flatpaks), `.docker`, `gh`'s and `op`'s config, fish's history; and files
named like secrets (`.env` and `.env.*`, `.envrc`, SSH keys, `*.pem`,
`*.key`, `*.p12`, `*.kdbx`, `.netrc`, `.pgpass`, `.git-credentials`,
`.npmrc`, shell histories, `credentials.*`, `secret(s).*`). None of the
writing tools is `destructive`: nothing is overwritten without a copy kept
in the Trash (decisions.md D275).

**No command runner yet.** An agent can't run `git status`, `ls` or
`grep`. A restricted runner would need: a fixed list of programs with
argument shapes checked (no shell, no `-c`, no `--exec`), the same roots
and secret list applied to every path argument, a working folder inside
them, no network, a time and output limit, the agents' sandbox
(`dashi-agent`'s bubblewrap profile) with the home folder read-only except
the folder named, and the log; that is its own piece of work.

## Websites

Agents use web pages through Dashi's own extension in Helium, not through
screenshots and clicks by pixel: a page comes back as text with numbered
elements, the tools wait for the browser's own load events, and a number
names the same element until its page goes. In the VM a step takes
0.2–1.1 s, a page load included, against 2–4 s of guessed wait and
screenshot per step by pixel (`dashi-0.5.0-review/25-browser`).

```txt
agent ──MCP──> shell ──dashi-browser.sock──> dashi-browser-host ──native messaging──> extension ──> tab's frames
                (src/browser/bridge.ts)       (bin/dashi-browser-host.ts)              (browser-extension/)
```

- **The extension** (`packages/shell/browser-extension`, Manifest V3) takes
  commands only from its native host (`connectNative("dev.dashi.browser")`):
  no page or other extension can reach it. Its content script runs in every
  frame from the document's start; the background keeps each tab's element
  numbers (`page/refs.ts`: a frame's document and its own number), reads
  every frame, and waits for loads through `webNavigation`, never a timer.
  A number stays with its element while it lives; an element the page
  redraws takes its old number back when its key (role, name, address)
  was only ever one element's (`page/numbering.ts`). A number that is gone
  is an error that carries the page around where it was (its block, read
  again: 3,000 characters and 40 elements at most), freshly numbered; a
  number from a page that navigated carries the new page's top. The next
  call needs no read of its own (decisions.md D272).
- **The host** (`session/dashi-browser-host`, installed at
  `/usr/libexec/dashi/`) is started by the browser for Dashi's extension
  only: its manifest's `allowed_origins` is the extension's id, and the host
  checks the origin Chromium passes it again (`src/browser/native.ts`). It
  relays to the shell's socket and takes requests from nowhere else.
- **The shell's socket** (`$XDG_RUNTIME_DIR/dashi-browser.sock`, 0600)
  accepts only Dashi's host script, outside any agent's scope (its peer by
  `SO_PEERCRED`, its command line and cgroup); agents' sandboxes never see
  it (docs/secrets.md, "The agent sandbox").
- **Installed by the packages**: `dashi` ships the host; `dashi-helium` ships
  the CRX and its update manifest at `/usr/share/dashi/browser/`, a managed
  policy (`/etc/chromium/policies/managed/dashi.json`:
  `ExtensionSettings`, `force_installed`, `update_url` a `file://` update
  manifest) and the host's manifest
  (`/etc/chromium/native-messaging-hosts/dev.dashi.browser.json`). Helium
  is Chromium unbranded, so it reads Chromium's system paths (its binary
  names `/etc/chromium/policies` and `/etc/chromium/native-messaging-hosts`);
  Chromium gets the extension too. A policy install was chosen over the
  external-extensions JSON (`/usr/share/chromium/extensions/<id>.json`)
  because Chromium enables a policy's extension without asking and keeps it
  installed (the person can't remove it by mistake), while an external
  extension is, by Chromium's rules, held disabled until the person accepts
  an "extension added" prompt (not tried in Helium). Measured in the VM: Helium 0.20.3 installs the CRX from the
  `file://` update manifest at start (location 7, policy download, enabled).
  **Updates** (decisions.md D117): Chromium asks a policy's `update_url` only
  for the first install; after it, it asks the URL in the extension's own
  manifest, and for one without (Dashi's) the web store, which knows nothing
  of it. So a profile kept the version it first installed (0.5.0 from 7 Nov
  through 0.8 and 0.9; Helium's own Update button asked the store too). The
  policy now sets `override_update_url` (its URL is asked for updates as
  well) and `minimum_version_required`, the packaged version
  (`browser-pinning.test.ts` keeps it the manifest's): an older extension is
  turned off and updated from the package at once, when Helium starts and
  when the policy file changes under a running Helium. **Taken out again
  (D123):** with `minimum_version_required` a Helium that starts on a profile
  holding an older extension stops with SIGTRAP at every start; with
  `override_update_url` alone it starts and has the packaged version within
  10 s. Measured in the VM on
  its old profile: 0.5.0 became 0.9.0 within 5 s of the package's install
  with Helium open, and stayed after a restart; the profile's entry kept its
  first install time (an update, not a new install, so what the extension
  stored is kept). The extension says its version to the host
  (`{event: "hello", version}`), the host passes it on (`extensionVersion` in
  its own line when the shell joins later), and a shell that hears a version
  older than `/usr/share/dashi/browser/updates.xml` holds says so once, in a
  notification: "Helium needs a restart" (`src/browser/stale.ts`).
- **The id is pinned** by the manifest's `key` (the public half of the
  extension's signing key): `mngbphpldanjlpbagnkmfalmglolgkmb`.
  `bin/dashi-browser-pack.ts` builds and signs the CRX (CRX3, `src/browser/crx.ts`);
  `spin/build-rpms` runs it with `$DASHI_EXTENSION_KEY` (by default
  `~/.config/dashi-build/browser-extension.pem` on the machine that builds
  the packages). The private key is never in the repository; losing it means
  a new key and a new id in the manifest, the host's manifest, the policy
  and `EXTENSION_ID` (tested to agree: `browser-pinning.test.ts`). The key
  in the manifest today is a development key generated for 0.5.0.

The tools (`src/agents/tools/lib/browser.ts`, carried out by
`src/agents/desktop/browser.ts`), all under the scope "Use websites":

| Tool | What it does |
| --- | --- |
| `open_url {url, tab?}` | Opens an http(s) address in a new tab (or `tab`), starting Helium if no extension is connected, and returns once the page has loaded, with where it landed: the final address and title (for an allowed site), `redirected`, `signInPage` (a password field shows, or a redirect to a login path), and a CAPTCHA |
| `read_page {mode?, text?, cursor?, max_chars?, tab?}` | `mode`: `all` (default), `main` (the page's `<main>`, its one article, else the block holding most of its text; nav, header, footer, aside and search left out: `page/main.ts`), `find` (the lines around each line holding `text`, three each side, joined when they touch), `items` (the page's repeated structure as rows: title, price, details, the link and its number, by the DOM's own shape, at most 100: `page/items.ts`). Every answer is cut at `max_chars` (15,000 by default, 60,000 at most) on a line's end, with a line naming the `cursor` for the next part (decisions.md D273). The page as text: headings (`#`), text in reading order, links in their sentence with their address (a path on the page's own site), every other control on its own line: `[7] textbox "Correo electrónico" value="…"`, `[9] password field "Contraseña" (filled: no)`, `[12] button "Ingresar"` |
| `click_element {ref, tab?}` | Clicks an element; when that loads a page, returns once it has, else says what the click did (`changes`: the DOM changed `near` the element, `elsewhere` or `none`, a dialog that opened, text that appeared, whether the element is `still` there and what it is `now`, where the keyboard went), read by the content script once the page is quiet (300 ms, at most 1.5 s) |
| `fill_element {ref, text, tab?}` | Replaces a text field's value as typing would (`insertText`, else the value's setter and `input`/`change`) and says what it holds after (`value`, `asTyped`: a page that formats or cuts a value is said); refused on password, card and code fields |
| `select_option {ref, value, tab?}` | Chooses a `<select>`'s option by value or label, says the choice now, and what changed on the page (a load, `changes`) |
| `press {keys, tab?}` | Keys in Dashi's notation to the page's focus, with the browser's defaults done when the page doesn't prevent them (Return submits, Tab moves, Page keys scroll); says what followed, as `click_element` does |
| `scroll_page {direction?, pages?, ref?, tab?}` | Scrolls, or brings an element into view; says whether the page is at its end |
| `list_tabs`, `switch_tab {tab}` | Every tab in every Helium window: id, title and address (for an agent that may see windows, or a site it was allowed; else the site), `front` in its window, `inFrontWindow`, `loading`, `yours` (it opened it), `lastUsed`; and bringing one forward |
| `close_tab {tab?}` | Closes a tab, with no question: closing a tab loses nothing for good (the consent rule of 16 Nov: only critical operations ask; D274). The tool asks a model to close the person's tabs only when they ask; `list_tabs` marks the agent's own `yours` |
| `reload_tab {tab?}`, `go_back {tab?}`, `go_forward {tab?}` | The browser's own reload, Back and Forward, waited out by its events (a page from the back-forward cache ends the wait by `tabs.onUpdated`); says where the tab is, or that there was no page to go to |
| `attach_file {ref, path, tab?}` | Puts a file into a page's file field as if the person chose it: no chooser (the portal's is never shown). The shell reads the file under `read_text_file`'s rules (roots, the secret list), 25 MB at most, and sends it in 512 KB chunks (native messaging carries 1 MB a message); the content script sets `input.files` through a `DataTransfer` and fires `input` and `change`. Nothing is sent until the form is |
| `list_downloads {limit?}` | The browser's downloads, newest first (`chrome.downloads`): path, address, type, state, size. A `click_element` that starts a download waits for it to be whole (60 s at most) and says where it landed |
| `screenshot_element {ref, tab?}` | A PNG of one element: the tab brought to the front of its window, the element into view, the visible tab captured (`tabs.captureVisibleTab`) and cropped to its box on an OffscreenCanvas. Refused when a password, card or code field is inside or across the box (this picture doesn't go through the agents' mask), and inside a frame |
| `click_in_element {ref, x, y, tab?}` | A click at a point of an element, `x` and `y` fractions of its box: placed in the browser's window (`viewportToWindow`) and clicked with the agent's own pointer, a trusted click; inside a frame, by page events (pointer, mouse and click events at the point), which some pages ignore. **Not solved:** what a drawing means (the picture must be read by the model), drags (a board that only takes drags; Lichess takes a click on each square), and real-time play |
| `wait_for {text \| text_gone \| element+state \| page \| window_title \| file, timeout?, tab?}` | Waits for one thing, watched where it happens: in the page by the extension (a MutationObserver, the load events), a window's title by the shell on each compositor event and every 250 ms, a file by its folder. Answers `met`, what it saw (the line the text is in, a window's id) and `ms`. 10 s by default, 60 at most; a wait that runs out is `met: false`, not an error (decisions.md D270) |

Without `tab`, a tool uses the tab the agent used last, else the one in
front. The menu bar's agent mark says what it does in words when pointed
at, and on its row in the agents' panel: "Opening wikipedia.org", "Reading
bodytech.com.co", "Clicking on auth.wikimedia.org".

**No site is asked about any more** (decisions.md D260): a site is used,
the activity and the step line show it. What follows describes the sheet as
it was, and the list it kept, which still reads; nothing asks for it now.
Before D260 each site was asked about the first time an agent touched it
(`src/agents/sites.ts`): "Claude wants to use bodytech.com.co" with Don't
Allow, Allow Once (this connection) and Always Allow (kept in
`~/.local/state/dashi/agents/sites.json` by the agent's grant key). A site
covers its subdomains; a refusal holds for the connection; a sheet nobody
answered remembers nothing. Revoking an agent, or its "Use websites", in
Settings forgets its sites. The person can allow sites ahead of time, for
every agent: Settings › Agents, "Sites agents may use" (Add… and Remove;
`person` in the same `sites.json`), so an agent left alone (an unattended
demo) opens and reads them with no sheet. Only Settings adds to that list:
an agent's Always Allow is kept for that agent alone. For a set time only,
the person can also let agents use picked sites and kinds of tools with no
sheet ([Working alone](#working-alone)).

**Nothing secret leaves the page.** The reader (`page/node.ts`,
`page/read.ts`, pure and tested with made-up trees) never reads the value
of a password field (by its type, or one that was a password field before a
"show password" button made it text), an `autocomplete` password, a card
field (`cc-*`, or a name that says card, CVC, CVV), a one-time code field
(`one-time-code`, or a name that says OTP or 2FA), or a field Dashi typed a
secret into: each says only `(filled: yes|no)`, and `(filled: yes, by
Dashi)`. `fill_element` and typed characters (`press`) are refused there.
`sign_in`, `fill_code` and `pay` take the field's number instead of a window
(docs/secrets.md).

When no extension is connected (another browser), these tools say so, and
the screenshot tools work as before.

## Native windows

Agents read an app's window as text with numbered elements, as `read_page`
gives a web page, and act on the numbers (`agents/window-tree/`,
decisions.md D220 to D226). It is AT-SPI underneath: the tree every toolkit
publishes for screen readers (GTK, Qt, Chromium and Electron once woken,
and mirin Metal's through AccessKit), so a window on a Space that does not
show reads the same, and acting moves nothing on screen.

| Tool | What it does |
| --- | --- |
| `read_window {window, list?, from?}` | The window as lines: headings (`#`), text in reading order, and each element one can use with a number, its role, name, value and states, indented under what holds it: `[2] switch "Wi-Fi" (on)`, `[7] textbox "Name" value="Alex" (focused, caret 4)`, `[9] password field "Password" (filled: no)`, `[4] button "Empty Trash" (primary, critical: loses work)`, `dialog "Delete 3 items?" (modal)`. A list gives 40 rows and the call for the next (`list`, `from`). Scope "see". |
| `click_element {ref, window}` | The element's own action ("click", "press", "activate", "toggle"); where it has none, a click at its centre by the agent's pointer (D110). Says what the element is after, and the window's fresh tree when it changed. |
| `fill_element {ref, text, window}` | The field's editable text (`SetTextContents`); where it has none (Metal's fields), its focus, then ❖A and the text by the agent's own keys. Refused on a secret field. |
| `select_option {ref, value, window}` | An option of a list or combo box by its name: the list's Selection, else the option's own action (a combo box is opened first). |
| `scroll_page {ref, window}` | Brings the element into view (Component `ScrollTo`). |
| `act_on_element {ref, window, action}` | `press`, `toggle`, `expand`, `collapse`, `increment`, `decrement` (a Value stepped), `focus`, `scroll_into_view`. Scope "act". |

With `window` the website tools need "act", not "Use websites"
(`scopeFor`, tools/define.ts). The numbers are the connection's: an
element keeps its number while its node lives (its bus name and path),
across reads; a number whose element is gone answers with the window's
fresh tree around where it was. **Secret fields** (a password field, or a
field named as a password, PIN, code or card) say only whether they are
filled. **The person's windows** (the Setup Assistant, Settings showing the
vault, a window handed over, Dashi's own sheets and the portal's pickers)
are named and never read. **Critical** (the owner's rule,
`briefs/consent-critical-only.md`): an element whose press would pay
(`pays`), sign in with a saved secret (`secret`: a "Sign in" beside a filled
password field), lose work for good (`loses work`: Don't Save, Delete
Immediately, Empty Trash, Discard), change the system (`system`: Install,
Uninstall, Update) or send something as the person (`sends`: Send, Reply,
Post, Submit, Accept or Decline) says `(critical: …)`, and is put to the
person on screen before it is pressed (`TreesRun.yes`, askagent's sheet or
launcher line). The kinds are the one critical list, `CRITICAL` in
`agents/consent.ts` (D260). Everything else, "Delete" into the Trash and "Remove"
included, just runs. The flag comes from the toolkit's own `critical` or
`destructive` attribute first, but no toolkit measured publishes one (GTK's
`destructive-action` style and Qt's DestructiveRole stay inside the
toolkit; Metal has no field), so in practice the button's words decide, in
English and Spanish: reliable for the usual words, blind to a button named
otherwise ("OK" on a sheet that deletes), and an icon with no name is never
critical. A tree that says almost nothing (a canvas, a game) says to take a
screenshot.

**`wait_for` on a window.** `wait_for {window, text | text_gone | element |
page: "quiet"}` waits on a native window's tree (`desktop/wait.ts` →
`waitOnWindow` in `agents/window-tree/`): words in any name, text or value
appear or go; an element read_window numbered is present, enabled or gone;
or the window is idle (no tree event for 150 ms: the same `settle` an
action waits on after it acts). Woken by the app's own tree events
(`Atspi.watchChanges`), checked at least every 250 ms; the answer is
`wait_for`'s, as for a page. **What changed** after an action is told in
the same words for a page and a window (`agents/lib/change-words.ts`), and
a window's answer adds the changed lines with their numbers.

What each toolkit gives, measured in the VM, and what mirin Metal must add,
are in `dashi-0.9.0-review/29-windowtree/` (`for-mirin.md`).

## Approved ahead

A machine with nobody at its screen (a cloud image, docs/compositor.md "Virtual
screens") has no one to answer the sheet an agent's first call puts up. Whoever
runs it can answer ahead, in `/etc/dashi/agents.json` (`src/agents/lib/approved.ts`,
decisions.md D1843):

```json
{ "version": 1, "agents": { "/usr/bin/claude": "all", "ssh:codex": ["see", "screen"], "*": ["see"] } }
```

- The keys are grant keys: an executable's path (an interpreter's, a space and
  its script's), `ssh:` and the name a remote agent gives, or `*` for every
  agent. The values are `"all"`, or a list of scopes (`SCOPES` in `consent.ts`),
  `"force_quit"` and `"software"`.
- `force_quit` and `software` (installs and updates) let those tools run without
  the sheet they put up every time. They need the scope too. A system package
  still goes through polkit, so the image needs a rule for it.
- The file counts only when root owns it and nobody else can write it. Else,
  or with a mistake in it, it approves nobody and the log says so.
- It is read when the shell starts, and Settings does not list it or change it.
- Payments, sign-ins and one-time codes ask every time, `"all"` included, as does
  a critical button pressed in a native window. With nobody there, they are
  refused when their sheet's two minutes run out.
- A run from the launcher keeps its own card's answers.

## Working alone

Agents stall on consent sheets when nobody is at the screen. **Let agents
work alone** (Settings › Agents) lets the person say, before they leave: for
this long, agents may do these things and use these sites without asking.
Code: `agents/alone/` (`rules.ts`, `work-alone.ts`, `records.ts`),
`alone-chip.tsx`, `settings-app/lib/panes/agents-alone.tsx`. Tests:
`test/agents-alone*.test.ts*`. The decisions behind it are D25 and D26.

- **What the person picks.** How long (15 minutes, 1 hour, 4 hours, or a
  custom time from 1 minute to 8 hours); what agents may do, by the same
  kinds the consent sheet asks about ("See the screen", "Manage windows and
  apps"…); which sites, once "Use websites" is ticked; and whether it stays
  on when the screen locks. The picks start from what was already allowed:
  every kind some agent has for good, the person's own list of sites and the
  ones agents were always allowed, one hour, ending at the lock.
- **While it runs.** A call whose kind was picked runs with no sheet, for
  every agent, connected then or later, and a picked site (and its
  subdomains) is used with no sheet. Nothing is kept: the agent's own grants
  don't grow, and when it ends the next call asks. Everything else asks as it
  always does, and what a launcher run's grants card refused stays refused.
- **Never, whatever is picked** (`rules.ts`, `NEVER_ALONE_SCOPES` and
  `NEVER_ALONE_TOOLS`): paying, signing in and one-time codes, the list of
  logins (anything that needs the fingerprint or password, or reads the
  vault), the clipboard history, force quit, the Trash, and installing or
  updating software. Those kinds are not offered, are dropped from what is
  picked, and are checked again on every call; the tools that ask every time
  keep their own sheet, since Work alone never touches `confirm`. No row of
  Settings › Agents, Privacy & Security, Passwords, Lock Screen or Users is
  an agent's to set, so `set_setting` can't reach consent either.
- **Only the person turns it on.** `WorkAlone.start` asks the compositor
  whose press it was (`input-origin` on System Settings' window,
  `agents/person.ts` `personPressedWindow`): the person's own hands, in the
  last 2 s, and no agent's press there since. An agent's pointer or keys, a
  link, a key binding, the launcher and D-Bus can't: its rows have no value
  to set, so their addresses only open Settings. While it runs, `start` is
  refused, so nothing lengthens or widens it; to change it the person stops
  it and starts again. Before it is on, the pane asks the same of every
  change to a pick (`byPerson`): a tick, the time, a site or the lock switch
  an agent pressed stays as it was, and the row says "Only you can change
  what is picked". Anyone may stop it: stopping only narrows.
- **In the menu bar** the whole time, beside the agent mark: a chip in the
  agents' purple with a stop square and the time left, counting down
  (`alone-chip.tsx`). One click stops it. It never goes into "…".
- **It ends** when the time is up, when the person stops it (the chip, the
  switch, ⌃❖Esc or the panel's Stop all), when the screen locks unless the
  person chose to keep it, and at logout: what runs is kept in memory only,
  so a shell that restarts starts with it off. While the screen is locked
  agents do nothing, kept or not ("Locked means stopped").
- **The record.** Every call an agent made while it ran: when, which agent,
  which tool, the sites it touched, how it went, and whether it ran without
  asking; never arguments, text or pictures. A notification says why it
  ended and what was done ("Agents ask again · The time was up. 14 actions on
  2 sites, 9 without asking in 1:00:00.") with Show; Settings › Agents lists
  the last three times, each with Show, which opens the whole record as text.
  The last ten are kept in `$XDG_STATE_HOME/dashi/agents/alone.json`.
- **Questions may be covered.** "Ask you questions" (`ask_person`,
  [Asking the person](#asking-the-person)) is a kind the person may pick: an
  agent left alone that needs a word from the person can ask it without a
  consent sheet first. The question itself still shows and is said, and with
  nobody there it comes back as no answer. An answer is words: it is never a
  yes to anything that asks.
- **Agents can ask.** `get_work_alone` answers `{on, secondsLeft, scopes,
  sites}`, read-only, with no sheet and no permission, so an agent left
  alone can plan. It takes no argument; nothing an agent can call turns
  Work alone on.

## Talking to Dashi

Voice (`packages/shell/src/voice/`, docs/voice.md): hold the talk key, say
what to do, let go. What was heard goes to the launcher's agent, and the
answer is said in Dashi's voice with captions in the menu bar. Off until
turned on in Settings › Voice. Tests: `test/voice-*.test.ts`.

- **A spoken ask is a launcher Ask.** The words become a task of
  `agents/ask/lib/tasks.ts` (`voice/asker.ts`), with a line telling the
  agent they were spoken and that its reply is read out. So it is in the
  launcher's "Now", it can be followed up there, and it is kept in the same
  history (`tasks.jsonl`) as a typed one.
- **Nothing said runs a plan.** When the agent answers with steps, Dashi
  says the plan ("My plan: Turn Dark Mode on. Press Return in the launcher
  to run it.") and opens the launcher on it. Running it is the person's own
  Return there, checked as it always is (`input-origin`, "Running an
  action"): a voice in the room is not the person's hands (decisions.md D38).
- **What is missing is said in the chip,** with the one thing to do, and a
  press on it goes there: Voice's models not fetched or the service not
  running (Settings › Voice), no agent chosen (Settings › Agents), a harness
  not signed in (the launcher, whose row signs in), no microphone (the
  service's own sentence).

## Asking the person

`ask_person` (`agents/tools/lib/ask.ts`, `agents/desktop/ask-person.ts`,
`agent-sheets/lib/question-sheet.tsx`; tests `test/agents-ask-person.test.ts`)
lets an agent ask the person one short question in words.

- **Arguments:** `question` (one or two sentences, 300 characters at most;
  control characters and line breaks become spaces) and `seconds` (10 to
  300, 60 unless given): how long it waits once the question shows.
- **What the person meets.** A sheet in the agents' queue, "<agent> asks",
  with the question, a field, "Don't Answer" and "Answer". With Voice on,
  Dashi says "<agent> asks: <question>" as the sheet comes up (captions in
  the chip), and the next thing the person says while holding the talk key
  is the answer: it shows in the chip ("You said: …") and goes to the agent
  as it was heard. Or they type it and press Return. With Voice off the
  question is shown only, and answered by typing.
- **What the agent gets:** `{answered: true, answer, by: "voice" |
  "typing"}`, or `{answered: false, reason}`: the person chose not to
  answer, or did not within `seconds`. The screen locking, the agent
  leaving and the sheet's host dying are no answer too. Dashi never makes an
  answer up, and the reason tells the agent not to guess one.
- **Whose answer it is.** A typed answer counts only as the person's own
  press on the sheet (`input-origin`, as a consent sheet's yes). A spoken
  one comes from the talk key, which the compositor takes only from the
  person's own keyboard: an agent's keys never hold it
  (docs/compositor-ipc.md, `held-keys`).
- **Its own permission,** "Ask you questions" (`ask`): asked for the first
  time like any other, kept by Always Allow, taken back in Settings ›
  Agents. Work alone may cover it (above).
- **Never a way round a fingerprint or password.** The answer is text handed
  to the agent, and nothing else reads it: `pay`, `sign_in`, `fill_code`,
  force quit, the Trash and installs ask on their own sheets whatever was
  answered here, and the sheet says it is no place for a password, a code or
  a card. The voice service refuses agents (docs/voice.md, "Who may ask"),
  so the only way an agent reaches the person's voice is this tool.
- **Only agents call it** (`who: "agents"`): it is no command of the
  person's, and not a step a launcher plan may hold.

## In the launcher

The launcher (`launcher.tsx`) lists `registry.list({ who: "person" })`
beside the installed apps and panes (`launcher/lib/items.ts`), ranked by
`launcher/ranking/`: every setting's row (a switch Space flips, or its
value), Dashi's commands, the apps' Desktop Actions, the menus running apps
publish, the arranging commands, and the agents' tools a person uses that
need no argument. The registry's apps and panes are the entries' rows, and
the open windows come with their apps' names (`launcher/world.ts`); choosing
a window runs its `dashi://window/w3` action. Every row's action list (❖K)
has Copy Address, Set alias… and Set shortcut….

### Scopes

A scope narrows the panel to one source's rows behind a chip
(`launcher/types.ts`): its own placeholder, rows, verbs (❖K lists them, ↩
is the first, ❖C the copy verb) and hints. A scope names the address that
opens it; that action chosen in the launcher enters the scope in place, and
Esc goes back to the search; opened by a key or a link (⌥❖V binds
`dashi://clipboard/history`), Esc closes. The two scopes are the
clipboard's (`clipboard/lib/scope.ts`):

- **Clipboard**: the history (`clipboard/`), pinned copies first, then
  newest first; ↩ pastes into the window under the launcher (its app's paste
  chord: ⌃⇧V in a terminal), ❖C copies, ❖K adds Pin, Delete and Clear
  History (which asks in place). The head counts the copies and says what
  was not kept, never what it was.
- **Snippets**: "snippet" in the launcher finds it. The field adds one:
  a keyword, a space, its text (`;addr Calle de la Luna 12`) and ↩. A
  snippet's ↩ pastes its text; typed anywhere, its keyword expands at the
  compositor (docs/compositor-ipc.md, `snippets`), never in a password
  field or a terminal unless Settings › Keyboard allows terminals.
  Placeholders: `{date}`, `{time}`, `{clipboard}`, `{cursor}`.

Agents never read the history through the registry; their tool
`read_clipboard_history` needs the scope "See your clipboard history",
which Always Allow never keeps, and asks the person every time.

`actions.setPresenter` is the launcher's: a link that must not run by
itself opens the launcher with the action and its arguments filled in
(`Presented`, `launcher/host.ts`); Return runs it, as the person.

### What a command from outside shows

An applet's or a script's command may answer with more than a line: its
`Outcome` carries `show` (`actions/types.ts`), which the launcher takes in
place of closing (`launcher/lib/extensions.ts`):

- `text`: its answer is the top row, in SemiBold, selected, with where it
  came from at the right; Return copies it. A link or a D-Bus caller gets
  the same words as `text`.
- `pick`: a chip with the command's title goes in the field ("Search
  Weather"), and each keystroke asks for rows; the one chosen runs.
- `view`: the command draws its answer itself where the rows were; Esc
  goes back.

A command from outside that takes arguments asks for them in the field
first, one at a time, the chip naming it. Esc leaves any of these, as it
leaves the action list.

### Search providers

GNOME's search providers (`org.gnome.Shell.SearchProvider2`) are read as
one more source, results only, behind the registry
(`search-providers/`): the key files in
`<data dir>/gnome-shell/search-providers/` (version 2; one marked
`DefaultDisabled=true` stays off), each asked only while its app is
installed, over one session-bus connection. From two letters typed, each
provider gets the words (`GetInitialResultSet`); three of its results
(`GetResultMetas`) go below every instant row and the files, under the
app's name ("Characters"). Return opens one in its app (`ActivateResult`),
run as the person and logged as `dashi://search/<provider>`. A provider has
no arguments and gives no inline answer, so it is never an action of its
own.

### Budgets

Every source outside the shell (applets' pick commands, search providers)
is asked with a sequence number and has 80 ms (`launcher/budget.ts`,
`SlowSources`). An answer for an older query is dropped. One that is late
says so ("Characters · slow" on its head, "Weather is taking a while…" in a
pick), its rows still come below the rest, and one late three times isn't
asked again this session. Nothing already drawn moves; the selection is
held by row id. Applets and scripts run in units with `CPUQuota=50%`,
`MemoryMax=768M`, and `Nice=10`; D-Bus providers are started by the bus
(D-Bus activation), so their limits are their own units'.

## Your own scripts

Executables in `~/.local/share/dashi/commands/` (`$XDG_DATA_HOME`; made at
the shell's start) are commands, each at `dashi://script/<file name>`, its
row marked "Script" (`actions/scripts.ts`). A few header lines,
in the first 40, after any comment marker (`#`, `//`, `--`, `;`), say what
it is:

```sh
#!/bin/sh
# @dashi.title Say hello
# @dashi.keywords greet, hi
# @dashi.argument name Name
# @dashi.argument loud? Loud
# @dashi.output text
echo "Hello, $1"
```

| Header | |
| --- | --- |
| `@dashi.title` | required: the row's title (60 characters) |
| `@dashi.keywords` | words it is found by, separated by commas or spaces |
| `@dashi.argument NAME [Title]` | an argument, in order; `NAME?` is optional; up to 4. The launcher asks for each in the field; they are passed as `$1`, `$2`… |
| `@dashi.output` | what is done with what it prints: `text` (the default: a row Return copies), `copy` (the clipboard), `open` (its first line, an `https://` or `dashi://` address), `silent` |

Only regular files that are yours, executable, writable by you alone, and
1 MB or less are read; the folder is watched. A script runs as you, as a
transient user unit (`systemd-run --user --pipe --wait`, with
`RuntimeMaxSec=30` and the units' limits above), from your home folder; a
non-zero exit says the last line it wrote to stderr. It is your own code,
so it is `destructive`: a link or a D-Bus caller only opens it for you to
run, never runs it.

## On D-Bus

The registry is served on the session bus as `dev.dashi.Shell.Actions1`
at `/dev/dashi/Shell`, on the shell's name `dev.dashi.Shell` beside
`Portal1` (`actions/dbus.ts`), so GTK and Qt apps, scripts, and tools can
use it without Dashi's sockets:

| Method | |
| --- | --- |
| `List() → a(ssss)` | every action the person may use: address, title, kind, where it came from (`from`, else `source`) |
| `Describe(s address) → a{sv}` | `title`, `description`, `kind`, `source`, `from`, `destructive`, `readOnly`, `arguments` (its JSON Schema, as text) |
| `Run(s address, a{sv} args) → s` | what it came to, in words; arguments are text, numbers, or true or false |

A caller is a program, not the person at the screen: `Run` is a link from
outside ([above](#links-from-outside)), with the same consent: a
destructive action or an agent tool that changes something is opened for
the person to finish, a settings address with no arguments opens Settings
there, and it is logged as "you". An agent's own tools are not listed.
Errors are D-Bus errors (`UnknownObject` for no such action, `Failed` with
the reason for one that didn't run).

```sh
busctl --user call dev.dashi.Shell /dev/dashi/Shell dev.dashi.Shell.Actions1 Run 'sa{sv}' dashi://dashi/lock-screen 0
```

## Dashi's agent in the launcher

decisions.md D260 to D262 (they replace what the next two sections say of
the Ask row, the plan view, "Hand it off", the context chips and the grants
card; Now, the history and who answers are as they say). Code:
`launcher/lib/talk/` (the view, its keys and words), `agents/assistant/`
(`transcript.ts`, `lib/turn.ts`, `lib/channel.ts`), `boot/lib/launcher-dashi.ts`.
Tests: `test/launcher-talk.test.tsx`, `test/assistant-talk.test.ts`,
`test/bar-at-rest.test.tsx`.

- **One path.** Typed words get one **Ask Dashi** row (⇥, or the row): a
  sentence's leads and is selected, so Return asks (D1132); ⇥ in an empty field opens the
  conversation's empty view (the person's recent asks, else five tries).
  The words go to `assistant.type()`: the same loop, server, policy and
  conversation as a spoken ask (D147 to D149). Nothing plans; the launcher
  hands nothing off.
- **The view.** The launcher's panel becomes the conversation: the thread
  above (the model on its first line; the person's words; Dashi's under
  its mark, step lines, then words as they stream), the field at the
  bottom. Spoken turns of the same conversation show too.
- **Keys.** Return sends (or answers the line that waits); Esc closes the
  launcher and the turn goes on; ❖Esc stops it (`launcher-stop-work`,
  bound only while a turn works); ❖↩ keeps it working on its own: more
  room (200 calls, 30 minutes), the bar's one indicator, a notification
  with Show when it ends.
- **Questions.** While the turn at work was typed, a critical step's yes
  and an agent's question in words wait on one line in the thread
  (`AssistantGate.confirm`, `.question`); otherwise the sheets and the
  capsule, as before.
- **The model** (D262): `agents.models[answerer].typed` / `.spoken`;
  Claude Code `--model`, Codex `--model`, OpenCode `--model`, a key's
  model, Ollama's model; the log line says `by=typing model="…"`.

### Fireworks Nexus and DeepSeek Flash

1. Connect Fireworks in OpenCode with `/connect` and select **fireworks.ai**.
   For an existing Nexus setup, follow the
   [OpenCode instructions](https://docs.fireworks.ai/nexus/harnesses/opencode).
   Dashi uses OpenCode's credentials and leaves its global model alone.
2. In **Settings › Agents**, choose **OpenCode**. Under **When you type**
   or **When you speak**, pick **Fireworks Nexus Auto** for routing or
   **DeepSeek Flash Ultra-fast** to pin DeepSeek V4.1 Flash 1017. The latter
   requires access to the paid Fireworks route. A Nexus subscription and
   a Fireworks Platform account have separate access.
3. Start a fresh Launcher conversation and check the model in its header.
   The normal assistant context and tool results go to the selected provider.
   Choose **OpenCode’s own default** to go back.

To test the [Ultra-fast route](https://fireworks.ai/blog/ultra-fast-now-generally-available)
directly, set `FIREWORKS_API_KEY` in the benchmark process environment
and run `bun run bench:flash` from the repo root. Each run sends one paid
request with a fixed programming prompt and a 4,096-token output cap.
It reads no OpenCode credentials or desktop content.

The estimate uses [Fireworks server timings](https://docs.fireworks.ai/api-reference/post-chatcompletions)
and completion tokens. It divides the tokens after the first by the server
time after the first token. The end-to-end rate includes the entire HTTP
round trip. Compare several runs against the 1,400 tokens/s target. Neither
number includes OpenCode startup, tool execution or speech synthesis.

## Agents in the launcher

Local first (docs/betterments.html, "Agents in the launcher",
recommendation B): the rows above never wait for a model, and no model is
called while typing. Code: `agents/ask/` (the answerers, the plan, the
tasks, Now, the history) and `launcher/lib/agents/` (the rows, the plan view,
the keys). Tests: `test/agents-ask-*.test.ts`, `test/launcher-agents.test.tsx`.

- **Who answers.** Settings › Agents (or the Setup Assistant's Agents page):
  "Answer requests with", one row each, in this order: the harnesses
  installed (Claude Code, Codex, OpenCode: "Your Claude subscription",
  "Your ChatGPT plan", "OpenCode's configured provider", each with "Signed
  in" or "Not signed in: run `claude auth login` in Terminal" where that can
  be told without a model call), then a local model, then Claude and GPT
  with the person's key, then None. A harness that isn't installed goes
  after the APIs, reads "Not installed. Install it with …" (its install
  command) and can't be picked. Nothing is checked until the person picks
  (`agents/ask/choices.ts`, `settings-app/answerer-list.tsx`).
  settings.json `agents.answerer` (`"claude-code" | "codex" | "opencode" |
  "local" | "claude" | "gpt" | "none"`, unset until the person picks),
  `agents.localModel` and `agents.gptModel`. A harness answers through plan
  mode (below). A local model is Ollama on
  `127.0.0.1:11434` only; Claude is the Messages API on `api.anthropic.com`
  only (the base URL fixed, whatever `ANTHROPIC_BASE_URL` says), over `fetch`
  with no SDK (`agents/ask/lib/claude.ts` on `agents/ask/lib/http.ts`: a timeout and
  one retry; the key as `Authorization: Bearer`, `anthropic-version: 2026-10-21`):
  `claude-opus-5-5` at `output_config.effort: "low"`, thinking left as the
  model has it, `tool_choice: auto` with strict tools (`agents/ask/lib/strict.ts`;
  the system prompt asks for the calls), server-side fallbacks on
  (`fallbacks: "default"`, beta `server-side-fallback-2026-07-01`), a
  refusal read before anything else and a reply cut off at `max_tokens`
  never taken as a plan, and the status of an error for a refused key, a
  rate limit or an outage. The key comes from the vault's token item
  `anthropic` for that host (`VaultTokens.forHost("anthropic", "api.anthropic.com")`,
  `agents/ask/keys.ts`; "Tokens that stay home", docs/secrets.md) or else
  the session's `ANTHROPIC_API_KEY`. The key reaches the Anthropic client in
  the shell's own process only, for each request, and is dropped: never
  logged, shown, sent to the model, or put in a sandbox. Settings learns
  where it is from the token list, without asking for the token. GPT is
  OpenAI's Chat Completions on `api.openai.com/v1` only, over `fetch`
  with no SDK (`agents/ask/lib/gpt.ts` on `agents/ask/lib/http.ts`; the base URL fixed
  whatever `OPENAI_BASE_URL` says, organization and project never sent,
  `store: false`): the model is `agents.gptModel`, else the most
  capable chat model the key's `/v1/models` lists (`agents/ask/lib/gpt-models.ts`:
  by generation, a full model over its mini and nano, an alias over its
  snapshots; audio, realtime, image, search, embedding and Responses-only
  models left out; nothing hard-coded), and Settings offers the first six as
  pills. The plan's tools are strict function tools: every property
  required, the optional ones nullable, and a null that comes back dropped
  before the action's check (strict holds per call; with several calls in
  one reply OpenAI doesn't promise it, so the check is what decides). A
  refusal, a content filter or a reply cut at its length is never a plan,
  and the status of an error says what went wrong (a refused key, no such
  model, no credit left, busy, offline). Its key is the vault's token item
  `openai` for `api.openai.com`, else `OPENAI_API_KEY`, handled as Claude's
  is. No other network path, but a harness's own (plan mode).
- **Asking.** An Ask row is added when an answerer is chosen and the words
  read like a request (three or more words, a verb first, or a "?"; not a
  sum the launcher answers), or after ⇥ (a launcher-only rule,
  `Tab|ISO_Left_Tab` → `launcher-tab`). It leads and is selected, so Return
  asks, for three words or more, a question, or a request that found nothing
  here; two words with a verb first that did find something ("mute it") keep
  their matches first and Ask last (D1132). Under a leading Ask the launcher
  doesn't say "Nothing called …": the web's search is ❖↩ and the files' ⌥↩,
  from the Ask row and on their own rows under it. It says
  where the words go ("Claude Code · your Claude subscription", "Codex ·
  your ChatGPT plan", "OpenCode · its own provider", "Local · stays on this
  computer", "Claude · Anthropic, your key", "GPT · OpenAI, your key"). With nothing picked yet, the Ask row says
  so ("Dashi has no model yet · choose one in Settings"), and Return opens
  Settings › Agents; it leads only where nothing here answered, or after ⇥.
  "None" hides Ask. Only the typed words are sent, with the context chips the
  person left on (below, "Agents from the launcher"): after the words, the
  window in front ("The window in front is Notes (window w2)") and the
  selection; never the window's contents.
- **The plan.** The answerer is offered the actions a person and agents
  both use (`who: "both"` with a tool) as tools; its calls come back as
  numbered steps in Dashi's words (from the action and its arguments, never
  the model's), each checked by its action and wearing its scope chip
  ("Change settings · allowed", "· will ask" for a tool that asks every
  time). Nothing runs until Return. Return runs exactly those calls, in
  order, if `input-origin` on the launcher's layer says the person's own
  hands pressed it (`agents/person.ts`, as a consent sheet's yes); if not,
  every step reads "Not allowed" with "Allow once", which asks again on the
  person's press. A step's own sheet answered no is "Not allowed" too. A
  settings change keeps the value it had, for Undo. Typing on a plan and
  Return sends a follow-up: the model hears how each call went, then the new
  words. ⇥ goes back to the words to edit them; Esc leaves the plan running, but
  Esc while it is still being asked for gives up on it (the request, or the
  harness and all it started, stopped).
- **Now.** An empty launcher lists, above Recent, a pending "Your turn"
  (Return brings its window forward), the launcher's own tasks (Return shows
  the plan), and the agents connected over MCP with what each is doing; each
  has a shiso dot and a stop square.
- **History.** "history" in the launcher and the list in Settings › Agents
  read `activity.jsonl` (an MCP agent's calls grouped by connection) and
  `tasks.jsonl` beside it (one line per plan: the request, each step's words
  and how it went, and the value to put back), with Undo for settings
  changes.
- **Failures.** One line under the plan's head says why no plan came and
  what Return does: "Return tries again" (no answer, a timeout, the
  provider's error), "Return opens Settings" (no key, no model, a harness
  not installed), or for a harness that isn't signed in, "Claude Code isn't
  signed in. Return opens Terminal to sign in with claude auth login."
  (Terminal can't be handed a command yet, so the row names it.)

### The assistant, by voice

What is said to Dashi is not planned first (decisions.md D147 to D150;
`agents/assistant/`): it is done, in a loop, with the tools any agent has on
`dashi-mcp`, all of them, the browser's included.

- **One conversation while it is open** (`conversation.ts`): from the first
  thing said until two minutes after Dashi's last word with nothing said,
  or "that's all", "new topic", "forget that" (and their Spanish), ❖Esc, or
  the lock. Everything said meanwhile continues it. Its exchanges are kept
  in words in `$XDG_STATE_HOME/dashi/agents/conversations.jsonl`.
- **Two ways to drive the tools, one server, one policy.** A harness the
  person set up (Claude Code, Codex, OpenCode) runs in Dashi's sandbox as a
  run from the launcher does, on the full server's socket, its scope named
  for the conversation, `--resume` on every ask after the first, its stream
  read as it is printed (`lib/harness.ts`). With a key (Claude) or a model on
  this computer (Ollama), the shell runs the loop itself over a session of
  the same server that has no socket (`lib/model-loop.ts`,
  `agents/lib/server-local.ts`): the same `tools/list` and `tools/call`.
  GPT has no loop yet and keeps plan mode.
- **Consent** (`agents/lib/session/session-assistant.ts`): the assistant's
  policy grants every scope, after one first-use sheet ("Always Allow" keeps
  it; Settings › Agents' "Don't ask for these again" skips it). Reading and
  ordinary calls run. A `destructive` tool with no sheet of its own
  (`close_window`, `dismiss_notification`, `clear_notifications`,
  `choose_menu_item`) waits for one yes or no, said or typed, on the
  capsule's card ("Close the window “Terminal”?"). `force_quit_app`,
  `trash_file`, the software requests, `read_clipboard_history`, sign-in and
  payments keep their own sheets. A site new to the conversation is used
  and said in the capsule's line; only the person keeps a site for good.
  Work alone still skips the spoken yes for what it covers. Locked, nothing.
- **Limits** (`lib/running.ts`): 25 calls and two minutes of its own time
  an ask (the time a question, a sign-in or a hand-over waits on the person
  is theirs). At the cap the next call is refused in words the model reads,
  so it says where it got to; at the time, Dashi says it.
- **Say, do, say**: the model says a line before its first call, each call
  is the capsule's line in Dashi's words (`lib/steps.ts`), and the last
  sentence says what happened. A settings change is followed by "Say undo
  that to put it back", and "undo that" puts it back by rule. The steps are
  in the launcher's history with their Undo.
- **With every ask** (`context.ts`): after the words, what is in front and
  its page, the selection, the time, the Desktop, and once a conversation
  the installed apps and the names a transcript mishears.
- **What it knows about you** (decisions.md D151): the text of
  `~/.config/dashi/about-you.md` goes with a conversation's first ask.
  "Remember that…" adds a line to it by rule; Settings › Your Dashi opens
  the file.
- **Stop**: ❖Esc, the capsule's square, or the Dashi key held. The harness
  is stopped (its scope too), the task's connections are cut and no key or
  button stays down. What was said so far stays in the conversation, marked
  interrupted.
- **Plan mode** is left only for GPT by voice, which has no loop yet
  (D261): the launcher never plans, and "Ask before every step" is gone.

### Plan mode

How a harness the person already has (Claude Code, Codex, OpenCode) answers
the launcher with its own login, so a subscription works, without running
anything (`agents/ask/harness/`; tests `test/agents-ask-harness.test.ts`
with a fake CLI, `test/fixtures/fake-harness.ts`, that speaks MCP to the
plan server and prints each CLI's output):

1. **Found.** On PATH, then where its installer puts it (`~/.local/bin`,
   `~/.claude/local`, `~/.npm-global/bin`, `~/.bun/bin`, `~/.opencode/bin`…),
   links followed (`detect.ts`). Signed in is asked without a model call:
   `claude auth status --json` (`loggedIn`), `codex login status` (exit 0),
   OpenCode's `auth.json` listing a provider (else unknown, and the row
   doesn't claim either).
2. **The plan server.** Each turn gets its own socket,
   `$XDG_RUNTIME_DIR/dashi-plan/<turn>.sock` (0600; a connection from
   outside that turn's sandbox scope is refused), speaking MCP
   (`plan-server.ts`): `tools/list` is the plan's tools, the same actions
   the Claude API answerer is offered (`plan.ts` `planTools`); `tools/call`
   never runs anything. A call's arguments are parsed as its schema means
   them (a `"true"` or `"1.5"` sent as text where a boolean or number goes
   becomes one, as some MCP clients send them), checked by its action, and
   recorded as the next step; the harness hears "Planned as step N; nothing
   runs until the person presses Return". A call that doesn't pass is
   answered with why ("Not planned: … Fix the arguments and call it again")
   and not recorded; nor is an unknown tool, or a tenth step.
3. **The run.** `dashi-agent` with a plan profile (`DASHI_AGENT_PLAN`;
   docs/secrets.md, "A harness in plan mode") runs the CLI headless, its
   own tools off, with only the plan server for MCP, reached through
   `dashi-mcp` with `DASHI_MCP_SOCKET` at the socket (`catalog.ts`, the
   command lines as data):
   - Claude Code (checked against `claude --help` 2.1.317, and run for real
     on the build machine): `claude -p` with the prompt on stdin,
     `--output-format json`, `--system-prompt`, `--tools ""` (no built-in
     tool), `--strict-mcp-config --mcp-config {dashi}`, `--allowedTools
     mcp__dashi`, `--permission-mode dontAsk`, `--setting-sources ""` (no
     hooks or plugins), `--disable-slash-commands`, `--no-chrome`,
     `--effort low`; a follow-up adds `--resume <session_id>`.
   - Codex (from its docs; not yet run): `codex exec --json
     --skip-git-repo-check --sandbox read-only --ignore-user-config` with
     `-c features.shell_tool=false`, `-c web_search="disabled"`,
     `-c approval_policy="never"` and `-c mcp_servers.dashi.*` (command, args,
     env, `default_tools_approval_mode="approve"`, `required=true`), the
     prompt (Dashi's words first) on stdin as `-`; a follow-up is `exec …
     resume <thread_id> -`. Output: JSONL, `thread.started` (`thread_id`),
     `item.completed` (`agent_message`), `turn.failed`/`error`.
   - OpenCode (`agents/ask/harness/opencode.ts`, the one command line for
     plan mode, hand-offs and the assistant; decisions.md D691): `opencode
     run [--standalone --archived] --format json --agent dashi-plan
     [--session <id>] -- <prompt>`, the two flags for OpenCode 2 (asked
     `--version` before a turn, once per install): a private server inside
     the sandbox, never the person's background service, and Dashi's turns
     out of their session list. Its config in
     `OPENCODE_CONFIG_CONTENT`: the `dashi` server (`type: local`), tools
     `{"*": false, "read": true, "dashi_*": true}` (`read`: OpenCode's free
     models refuse a request without it, D694; it reaches only the turn's
     empty folder), `permission` denying edits, shell, fetches and other
     folders (`external_directory`), and a `dashi-plan` agent with Dashi's
     prompt. Output: JSON
     events with `sessionID`, `text` parts, `error`.
4. **The plan.** When the CLI ends, the recorded calls are the plan, shown
   and run exactly as any answerer's (one Return, `input-origin` checked,
   Undo); its words, if any, are the line under the head. Its session is
   kept with the task, so a follow-up resumes it, told how each step went.
   A turn has 120 s; Esc (while it plans) or Stop sends SIGTERM to dashi-agent, which stops
   the CLI and everything in its scope (`systemctl --user stop` of the
   scope if it hasn't ended 3 s later). A CLI that says it isn't signed in
   (`Not logged in`, a 401…) is "isn't signed in"; one that isn't
   installed any more is "isn't installed".

## Agents from the launcher

An agent that works on its own for minutes, in Dashi's sandbox, started
from the launcher and back when it's done or needs the person (the 0.5.0
design, dashi-0.5.0-review/mockups.html sections 1 to 3). Code:
`agents/handoff/` (the service, the store of runs, the stream parsers, the
grants, the questions, the follow-ups), `bin/dashi-task.ts`,
`launcher/lib/agents/handoff-rows.ts` and `launcher/lib/agents/handoff-views.tsx` (the rows, the
context chips, the grants card), `agents/mark.ts` and `agent-mark.tsx` (the
menu bar's agent mark), `agents-panel/agents-panel.tsx` and `agents-panel/lib/agents-rows.tsx` (its
panel), `handoff-shell.tsx` (the wiring, the notifications, the context).
Tests: `test/launcher-handoff.test.ts`, `test/launcher-commands.test.ts`,
`test/handoff-*.test.ts` (the streams from `test/fixtures/handoff/`, no
network; `handoff-records.test.ts` and the service's "a shell that
restarts"), `test/agents-mcp-relay.test.ts` (the bridge connecting again).

- **Starting.** Words that read as a task (a verb and three or more words,
  or five or more; not a question) put **Hand it off** first: one row per
  installed harness, "Start Codex", the one Settings › Agents names in
  "Hand off to" first (else the one answering Ask, else the catalog's
  order), ⌥1… for the others. Ask stays under **Right now** (⇥ goes to it).
  The ranking decides, not a mode: when the top row found names what the
  words say ("open notes" finding Notes), that row stays first and Hand it
  off comes after it. A short command finds what it names: when the whole
  words find nothing, the verb in front ("turn on", "set", "switch off",
  "enable"…), an article and a value at the end ("to 30", "50%", "on") come
  off and the ranking looks for what is left, three words at most
  (`launcher/ranking/commands.ts`): "turn on dark mode" is Dark Mode, "set
  volume to 30" Output volume, each before Hand it off; "find me a hotel in
  SF next week and add it to my calendar" is still a task. Space never
  flips a switch found so ("turn on dark" then Space types on, and "turn on
  dark mode" may go on "and email alexk the report"); Return does. A harness that isn't installed has no row; one that
  isn't signed in says so and Return opens Terminal. Whether it is, its own
  status command says (`claude auth status`, `codex login status`), asked a
  second after an open and again only once the program's file or its login's
  changed (D1837). Keys on a hand-off
  row: ↩ Start, ⌥↩ Start and watch (the panel opens on its card), ⇥ Ask
  instead.
- **Context chips.** Under the field, once the words read as a request
  (for a hand-off or Ask): "＋ Browser · signin.localhost" from the window
  in front when the launcher opened (on until clicked, or ⌫ in an empty
  field; in Helium the page's address through Dashi's extension), and
  "＋ Selection" only when there is a primary selection (off until clicked).
  What is on goes with the words: the window's app, id, title and address,
  the selection's text (8 KB at most). A task may hand that window to the
  person (`hand_over`) whatever "Manage windows and apps" says; Ask's plan
  only hears of it.
- **The grants card.** Return on a hand-off row shows, the first time for
  a kind of task, what the agent may use, in words, from the sandbox's real
  limits: "Websites: asks per site", "Your logins: asks each time",
  "Payments: asks each time", "Sees: <the chips left on>", and struck
  through, "Your files" and "Other windows". A kind is the set of grants
  (`grantsKind`), kept in `$XDG_STATE_HOME/dashi/agents/handoff.json` once
  the person starts from the card; then Return starts straight away.
  Settings › Agents' "Don't ask for these again" (`agents.skipGrants`) turns
  the card off. Return on the card starts it; "Change what it may use…"
  (❖,) opens Settings › Agents; Esc goes back.
- **Running.** Each turn is a transient user service,
  `dashi-task-<run>-<turn>.service` (`systemd-run --user`, as applets run),
  whose main process is `dashi-task`: it runs the harness through
  `dashi-agent` with a task profile (docs/secrets.md, "A task from the
  launcher") and appends its JSON lines to
  `$XDG_RUNTIME_DIR/dashi-agents/<run>/turn-<n>.jsonl`, which the shell reads
  as it grows (`runner.ts`), beside the run's record (below, "A shell that
  restarts"). No Terminal opens; closing the launcher never
  stops it. The command lines (`commands.ts`), as data, Dashi's words after
  the harness's own, its own tools off and Dashi's MCP server its only
  tools:
  - Claude Code (checked against `claude --help` 2.1.319, a stream recorded
    with it): `claude -p --output-format stream-json --verbose
    --append-system-prompt … --tools "" --strict-mcp-config --mcp-config
    {dashi} --allowedTools mcp__dashi --permission-mode dontAsk
    --setting-sources "" --disable-slash-commands --no-chrome`, the prompt
    on stdin; a follow-up adds `--resume <session_id>`.
  - Codex (checked against codex-cli 0.167.0's `--help`; run in the VM with
    no account, it starts its thread, retries, and fails with 401 Unauthorized,
    recorded as `codex-signed-out.jsonl`; never run signed in): `codex exec --json
    --skip-git-repo-check --sandbox read-only --ignore-user-config` with the
    shell tool and web search off and `mcp_servers.dashi` approved, the
    prompt on stdin as `-`; a follow-up is `exec … resume <thread_id> -`.
  - OpenCode (opencode.ts, as plan mode runs it; OpenCode 2 run end to end
    in the VM, D691): `opencode run [--standalone --archived] --format json
    --agent dashi-task [--model <m>] [--session <id>] -- <prompt>`, its config in
    `OPENCODE_CONFIG_CONTENT` (only `dashi_*` tools and `read`; edits,
    shell, fetches and other folders denied).
  A turn that prints no event for 30 s is stuck (`quiet.ts`): its card asks,
  in plain words from its errors and whether it is signed in, "OpenCode
  isn’t signed in" (with what to type in Terminal), "… is at its limit" or
  "… isn’t answering", with Sign In… (opens Terminal and stops the run) and
  Keep Waiting (asks again 30 s later), the card's Stop under them. A run that ends with a
  sign-in or limit error says so the same way.
  Their events become steps (`stream.ts`): the session, each tool call in
  Dashi's words ("Opening signin.localhost", "Signed in to signin.localhost"),
  how it went, what it said, how it ended. "Steps: N" said before its first
  call is the "about M" of "step 3 of about 6".
- **Each harness's mark.** Its row, the grants card's field, a run's row
  and card, and the menu bar's agent mark show the harness's own glyph (`harness-icons.ts`):
  a starburst for Claude Code, a knot of three links for Codex, a block in
  brackets for OpenCode, Dashi's drawings in one color (shiso), never the
  companies' artwork; any other harness gets the agents' sparkle. The done
  notification's icon is the harness's own `.dashicon` (Mochi: a pen nib in
  maroon, an open book in lavender, two brackets in teal on the squircle;
  `shell/icons/claude-code.dashicon`, `codex.dashicon`, `opencode.dashicon`,
  and `agents.dashicon` for the rest).
- **Dashi's mark and the jobs** (0.9: the pill's second version, the `b-`
  frames; `agent-mark.tsx`, `menubar/lib/bar-jobs.ts`,
  `menubar/lib/job-capsule.tsx`, `agents/mark.ts`). The mark is always in
  the menu bar, leading the status items; a click turns the bar's row into
  the field, where a typed task goes to the launcher's assistant
  (`menubar/field.ts`). Every job is a capsule beside the mark: a launcher
  Ask task or a run from the launcher. An agent connected from outside (an
  MCP client, Claude on a phone over SSH) is never a capsule, nor are its
  calls: the mark is the one sign of them all, with the first one's glyph
  beside the spark and, from two sessions, how many; a click there opens
  the panel (decisions.md D138). `mergeAgents` makes runs and connections
  one list, a run's own connection folded into its run, the sessions of
  one agent one entry (D137). A connection is not an action: one that has
  called no tool, or none for five minutes, and holds nothing (a call
  running, a sheet, the screen seen or recorded, a Desktop of its own,
  Work alone) is in no bar and has no row (`lib/session/session-quiet.ts`,
  D136); listing the server's tools is not a call. A
  capsule is a disc with a ring and who it is (the harness's glyph, else
  the spark); the one whose step changed last also has its name and step
  in words. The ring turns while it works (still with Reduce Motion). The
  red dot on the mark shows while any agent records or sees the screen
  (`record_screen`, `screenshot`) or uses its own pointer and keys
  (`click`, `drag`, `scroll`, `type_text`, `press_keys`), and for 3 s
  after, or while the recorder records for an agent. A job that needs the
  person is amber and the mark counts them; the question is the card's
  (the capsule piece), the bar only opens it. An agent's recording is the
  red dot, not a timer of its own; the person's own recording keeps its
  timer pill, which a click stops (and an agent's recording whose agent is
  already gone keeps the pill too: a recording is never out of sight).
  Stopping an agent stops its recording.
- **The panel**, from a click on a job's capsule or on the agents' part of
  the mark (380 wide): the launcher's
  Ask tasks (their steps, Stop, the result, Undo), then agents waiting on the
  person first, then working, then connected, newest first, then runs that
  ended in the last hour. A run is its card: its words, harness, time,
  "step N of about M", its last three steps (never a transcript), Show (the
  whole log, `log.txt` beside its streams, in Text Editor) and Stop; while
  its connection watches, its tile has the red dot and an access chip
  ("Recording the screen"); a finished run stays an hour, with Undo for
  each settings change it made. A connected agent is a row, one for all
  its sessions ("claude · 3 sessions": the same program, the same name it
  claims; `agents/lib/agent-groups.ts`), saying what the session that
  waits, works, or called last does
  (`agents-panel/lib/agents-rows.tsx`): its glyph, its name, an access chip ("Recording the
  screen", "Seeing the screen", "Using its pointer", "Waiting for you",
  "Connected"), where it's from ("“claude-ai”, connected over SSH", "from
  ~/.local/bin/claude") and Stop, which cuts every session of it in sight
  off as ⌃❖Esc does, with the "Stopped …" note. Connections that are quiet
  are one line above the foot ("5 more connected, idle"); Settings ›
  Agents lists each. The foot has "Stop all": every working run and
  every connection, the quiet ones too.
- **Questions in the panel.** A run's questions go on its card: a website
  (Allow, Always, Don't), which login (Allow for this task, Once, Other
  login… when there is more than one, Don't), a hand-over (do it, then Done), another permission, one
  action. A yes counts only from the person's own press on the panel
  (`input-origin`, as on a sheet); an answer closes the panel, so what Dashi
  types next (a login, a code) reaches the person's window, not the panel.
  A question shows in one place at a time (`route.ts`): on the card while
  the panel is open, no sheet; while it is closed, the existing sheet (the
  hand-over's banner for a hand-over), the mark amber and, the first time,
  a notification ("Codex needs you · Use signin.localhost? · For “…”").
  Opening the panel takes the sheet down; closing it unanswered puts the
  sheet back up. The first answer, on the card or the sheet, settles it and
  the other comes down; a later press counts for nothing. The same holds
  for a website, a login, a hand-over, another permission and an action. A
  payment has only dashi-secretd's fingerprint or password sheet (that is
  the proof; the card's step reads "Paying …"). A site allowed (not
  always) holds for the whole run, through its follow-ups.
- **The empty launcher** lists up to three runs first, under **Agents**
  (waiting on the person, then working, then ended in the last hour): ↩
  opens its card in the panel, ⇥ turns the field into words to it ("Tell
  Codex something"; Return sends them), ❖⌫ stops a working one.
- **Follow-ups** go into the run's own session (`follow-up.ts`): an ended
  run is resumed with the words; a working one is stopped where it is and
  resumed with them ("The person stopped you to add this…"), since a
  headless harness hears nothing until its turn ends; words for a run still
  starting wait for its session; a run that failed before it had one starts
  over with the request and the words.
- **Done.** A normal notification with the run's last words (its first line
  the title, the rest the body), Show (its card) and Follow up (the launcher
  talking to it). A run the person stopped posts none.
- **Settings › Agents** has "Hand off to" (the installed harnesses as
  pills; `agents.handOff`) beside "Answer requests with", and "Don't ask for
  these again".

- **A shell that restarts** picks its runs up again (`pickup.ts`,
  `records.ts`). Each run keeps a record beside its streams,
  `$XDG_RUNTIME_DIR/dashi-agents/<run>/run.json` (the request, the harness,
  when it started, its turn, unit and stream, the words sent to it since,
  the window its chip named, the sites allowed for the task, what Undo puts
  back, whether the person stopped it or was told it ended; never the
  context's text or a secret), written when any of that changes. A shell
  that starts lists the tasks' units still running (`systemctl --user
  list-units 'dashi-task-*'`) and the runs' folders: a run whose unit runs
  gets its card back from its record and its streams, read again from the
  start (its steps, its session, "step N of about M"), and its turn is read
  on as it grows, so new steps arrive, Stop stops its unit, ⇥ follows up;
  one ended in the last hour comes back as it ended, then, told of by a
  notification only if it ended while the shell was away; the files of one
  ended longer ago go. A running unit without a record (an older shell
  started it) comes back from its first prompt's words and the harness its
  stream reads as. The harness keeps working meanwhile: its bridge
  (`dashi-mcp --reconnect`, `mcp-relay.ts`) connects again for up to two
  minutes, says the client's `initialize` again, and answers a call that
  was on its way when the shell went with an error ("Dashi restarted before
  this finished. Try it again."); its sandbox binds the folder of the
  socket for tasks (`$XDG_RUNTIME_DIR/dashi-mcp.d/dashi-mcp.sock`, which
  the agents server also listens at), not the socket itself, so the
  restarted shell's socket shows inside. A question waiting when the shell
  went is lost with its call (the harness hears the error and may ask
  again).

## The keymap

A keymap rule's `bind` may be an address (`keymap.ts`): `shortcuts.ts`
hands any `dashi://` binding to the registry, run for the person on the
window focused when it was pressed. The compositor carries the name as it
carries any other. A row shows the key the keymap binds to its address
(`actions/keys.ts`).

The person's own keys are rules of this kind: Set shortcut… in the
launcher keeps `launcher.keys` in settings.json (`{ "super+alt+n":
"dashi://app/dev.dashi.notes/menu/new" }`, `launcher/person-keys.ts`), and
the shell puts them ahead of Dashi's rules (`keymap-state.ts`) and sends the
keymap again as soon as the file changes. Aliases (`launcher.aliases`, `{
"ff": "dashi://app/org.mozilla.firefox" }`) name addresses the same way.

Window arranging is bound so now: ⌃❖←→↑↓ to `dashi://window/arrange/<arrow>`,
⌃❖↩ to `…/fill`, ⌃❖C to `…/center`, ⌃❖R to `…/restore`, ⌃❖F to
`dashi://window/full-screen`. ⌥❖V is `dashi://clipboard/history`. The
screenshots are too: ⇧❖3 is `dashi://dashi/screenshot` (Screenshot of the
Screen), ⇧❖4 `…/screenshot-area` (Screenshot of an Area…), ⇧❖5
`…/capture` (Screenshot…, the toolbar that also records), on the window
focused when they were pressed; the launcher finds them by "screenshot",
"print screen", "snip" and the like. Chosen in the launcher, the shell
takes it down first and waits until it is gone (`boot/overlays.tsx` `Screenshots.run`),
so it isn't in the picture.

The other bind names move the same way, one kind at a time: give the
action an address in its source, change the rule's `bind` to it, delete
its `case` in `runBinding`, and move its test to the registry.

| Bind names now | Address | Source |
| --- | --- | --- |
| `lock-screen`, `force-quit`, `settings` | `dashi://dashi/lock-screen`, `…/force-quit`, `…/settings` | `dashi` (exists) |
| `quit-app`, `hide-app`, `minimize-window`, `close-window`, `next-window` | `dashi://window/quit-app` and so on, on the focused window | `windows` |
| `toggle-autohide` | `dashi://settings/desktop-dock/autohide` (exists: a toggle with no value switches) | `settings` |
| `space-left`, `space-right`, `space-1`…`space-9`, `overview` | `dashi://space/left`, `dashi://space/3`, `dashi://dashi/overview` | a `spaces` source |
| `volume-up`, `brightness-up`, `media-*`, `trackpad-toggle` (`-on`, `-off`: the laptop's trackpad key), `power-key` | `dashi://sound/volume-up` and so on | a `hardware` source |
| `launcher`, `switch-*`, `switcher-*`, `app-chord`, `app-erase` | stay names: they are the launcher and the switcher themselves, and `app-chord` and `app-erase` (❖⌫) are the app's own menu | |
| `menu-bar` (⌃F2) | stays a name: it moves the keyboard into the bar (`menus/bar-keys.ts`), which means nothing from the launcher or a link | |
