# Dashi on the TV · architecture

**Assumed — recommendation.** Ship a selectable **Dashi TV session** with its own
`packages/shell/src/tv/main.tsx`. Keep the desktop entry intact. Use the same supervisor, compositor
and services. Prove remote-only recovery and decoded video on this mini before investing in the Home
catalogue.

**Observed.** Paths below are relative to Dashi `9986b09e`. S = `packages/shell/src`, U =
`packages/dashi-ui/src`, G = `packages/greeter/src`, C = `crates/dashi-comp/src`. In ../mirin
`21418ad7`, M = `packages/mirin-metal/src`, R = `crates/mirin-metal/src`. Both trees are MIT
(`LICENSE:1`, `../mirin/LICENSE:1`). O marks **observed** code or brief evidence. A marks **assumed**
design, including proposed APIs and tests. Each mark applies to its paragraph, bullet or table column.

**O** · The brief reports no display or paired remote, a C920 and a loaded decoder (`docs/tv/design.md`, "The machine").
**A** · Pairing from cold, input timing, microphone quality, aarch64 playback, direct scanout and
legibility remain unverified.

## 1 · One session, one shell

**O** · The greeter reads Wayland session entries and passes their command to greetd
(`G/sessions.ts:62-81,96-102`). `session/dashi-session:174-175` builds the supervisor command. Its essential
service hardcodes `src/main.tsx` (`S/session/run.ts:1-30`). IPC authority follows the session process
tree. Launched apps have their own session (`docs/compositor-ipc.md:52-66`).

**A** · Install a second session entry invoking `dashi-session --tv`. Pass a closed desktop/TV choice
to `sessionServices`, never an arbitrary command. Restart the same entry on crash. Keep the existing
environment, target, portal, keyring, process isolation and shutdown path. No live session switch.
Runner-up is a lazy desktop profile, but every boot change would need both modes tested for accidental
bars, keymaps and Spaces. A separate `packages/tv` would first need public package APIs for most shell
services.

**O** · Desktop startup ties settings to Dock preferences, the window feed to the primary bar, full
screen to Spaces, notifications to banners, and actions to menus and the launcher
(`S/boot/session.ts:102-121`, `S/boot/bars.tsx:266-284`, `S/boot/desktop.ts:45-68`,
`S/notifications/service.ts:28-40`, `S/boot/actions.ts:71-124`). `S/main.tsx:76-125,161-196` wires them
together.

| O · Existing pieces to keep unchanged | A · TV wiring |
| --- | --- |
| SettingsStore and watch, WallpaperSync, persona source (`S/boot/session.ts:107-112`, `S/boot/look.ts:117-127`, `S/boot/persona.ts:23-27`) | Extract narrow boot functions. Keep persona and prompt style, wallpaper and reduced motion. Omit Dock, laptop, bars and overview. |
| Network, Wi-Fi, Bluetooth and PipeWire stores/backends (`S/network/index.ts:1-3`, `S/boot/system.ts:50-68`, `S/bluetooth/index.ts:3-7`, `S/sound/index.ts:11-22`) | New remote settings views over the same stores. Reuse pairing prompts after login. Bootstrap the remote earlier. |
| NotificationStore and D-Bus server, ToplevelStore (citations above) | Inject a banner presenter. Keep a resident Metal host for `shell.toplevels`, reattach on restart, reconcile window IDs with `windows`. Test the feed while hidden. |
| Lock, power, privacy, capture and polkit (`S/boot/system.ts:98-138`, `S/lock/controller.tsx:1-9,80-83`, `S/lock/lib/auth.ts:1-8`) | Restore lock before showing Home. Adapt forms for directional input. Keep guard checks. |
| Voice, assistant, agent store, vault client, token proxy and registry (`S/boot/voice.ts:71-116`, `S/boot/agents.ts:72-99`, `S/actions/registry.ts:51-66`) | Supply TV presenters and allowed action sources. Replace launcher callbacks. Never pass dummy desktop dependencies to start the whole server. |

**O** · H4, H6, H16 and H18–20 constrain imports and startup
(`docs/conventions.md:48-50,60-64,308-316,351-368`). The boot check names one entry, ceiling 10. Entry
discovery misses nested TV main (`scripts/boot-weight.ts:29-34,94-113`,
`scripts/lists/boot-weight.txt:5`, `scripts/entry-weight.ts:29,112,154-156`).

**A** · Keep TV policy in `tv/lib/`, public exports in `tv/index.ts`, startup in `tv/main.tsx`. Import
only public module surfaces, using narrow files re-exported by their index to avoid the whole
`S/boot/index.ts:1-25` graph. Keep common boot pieces in boot. Promote to a named shared concern only
with two sibling consumers. Launch apps by action, never import apps from src. Check both startup
graphs separately under the same ceiling and bans. Record the new entry baseline with rationale and
lazy-load optional features.

**O** · The shell RPM copies the whole shell and requires dashi-term, which is x86_64 only
(`spin/rpm/dashi.spec:27-30,101-104`, `spin/rpm/dashi-term.spec:16`). The Helium integration requires
helium-bin (`spin/rpm/dashi-helium.spec:9-13`).

**A** · Before the first installed test, split Terminal and its dependency out of the common runtime
RPM. Keep it in the desktop install. Hiding the tile alone leaves the ARM dependency unresolved.

## 2 · Directional focus

**O** · Metal exposes focusable views, groups, selection on focus, Tab traps, manual ring visibility
and unconsumed keys (`M/types.ts:621-666`, `M/lib/view-props.ts:601-608`). The host leaves editing keys
to fields, maps Left/Up to previous, Right/Down to next, even consuming group edges, and presses once
on Enter/Space. A window handler cannot repair that ordering (`R/focus/keys.rs:48-85,108-140`). Tab
remembers a member, then falls back to selected or first. The last trap wins
(`R/focus/order.rs:148-151,190-251`, `R/focus/state.rs:130-142`). The host draws the active keyboard
ring (`R/focus/ring.rs:10-37,65-86`). Kit buttons exclude disabled stops and sheets trap Tab
(`U/button.tsx:54-75`, `U/sheet.tsx:122-129`).

**O** · Metal already has nearest-edge reveal, including an unmeasured row by index. Eligible vertical
lists virtualize from 64 rows (`M/types.ts:385-399`, `R/scroll.rs:346-390`, `R/list.rs:1-28,177-184`).

**A** · Add opt-in spatial navigation to mirin, negotiated with the host. Leave desktop groups
unchanged. The proposed kit API adds these props.

```tsx
<FocusScope spatial restoreKey="home" initialKey={resumeId}>
  {shelves.map(s => <FocusRow key={s.id} focusKey={s.id} remember>
    {s.items.map(i => <Poster key={i.id} focusKey={i.id}
      title={i.title} onPress={() => open(i.id)} />)}
  </FocusRow>)}
</FocusScope>
```

- **A · mirin** translates props in TS. The Rust host uses current layout bounds inside the active
  trap. After editing and explicit control bindings, select enabled candidates ahead of the origin.
  Prefer perpendicular overlap, then shortest edge distance, cross-axis offset, then stable tree order.
  Horizontal moves stay in a row. Vertical moves pick the adjacent row, then its last valid item or the
  nearest aligned one. Stop at edges. Never activate as a side effect of traversing posters.
- **A · mirin** reveals through each scroll ancestor with ring clearance. For unmeasured destinations,
  seek by row/index, measure and settle before accepting Select. Keep one pending destination. Window
  long horizontal rows with overscan and stable item keys. Expose a range request for unmounted items.
  Restore the invoking stop on pop or its nearest survivor.
- **A · @dashi/ui** owns scope, row, poster, keyboard and sheet controls, accessibility labels and
  tokenized states. Keep the lavender ring and accent gap (`docs/design.html:457,753`). The TV shell
  stores route/row/item IDs across unmounts, chooses first focus and Back, and sets swipe thresholds. A
  swipe locks to the dominant axis, advances by distance and coasts a bounded number of steps with
  decaying velocity. Cancel on reversal, press, trap or focus change. Skip coast and animated reveal
  under Reduce Motion.

## 3 · Remote to foreground

**O** · Input enters through `C/input/events.rs:11-45`. Held keys precede lock routing, shortcut
inhibition and the normal keymap. Forwarded presses count against the receiving surface. Held and bound
keys do not (`C/keys/handler.rs:58-108,132-158`). Held keys are global evdev codes, at most 16,
replaced as a set and inactive under lock (`C/keys/held.rs:19-23`, `docs/compositor-ipc.md:152,314`).
`S/boot/voice.ts:24-47` merges owners, deduplicates codes and logs rejections.

**A** · Require one trusted remote input path before greetd and across session changes. Prefer native
input events. For raw reports, a restricted device helper translates only the enrolled remote into one
seat keyboard and relative pointer. Suppress duplicates. No arbitrary event injection endpoint. Bind
the helper to the active seat, reset on disconnect/session change and release held buttons. Validate
provenance before enabling approval. Do not put phone, network, voice or MCP input through this device.

**A** · The greeter must start first-pair guidance without a button press. Test a bounded enrollment
window with a physical challenge on the candidate remote before trusting it. Reconnect only known
devices. If first pairing needs input from an already paired device, the remote-only goal fails.

**A** · Send arrows and Return directly via libinput → dashi-comp → focused Wayland client (or
Xwayland). Let physical holds use one repeat source. Swipe reports may go to a TS recognizer in the
input service, with the active shell’s mode and thresholds. Only the active greeter or shell can set
mode. Keep raw motion off the compositor control socket. Emit brief directional pairs or coalesced
pointer deltas, never both. Navigation needs no Bun IPC round trip per button, no `agent-input` and no
new compositor request.

**A** · Give Home, Back and Talk distinct reserved codes after checking for collisions. Register in the
same HeldKeyList without modifier conditions. Expose a registration acknowledgement to TV boot, since
the current setter logs rejection. Use ordinary mapped keysyms for greeter and lock-local cancellation.
Check registration success before handing off to a game. Reapply on restart. An ordinary `keymap`
binding alone loses to inhibited shortcuts.

- **A** · Home cancels transient modes and shows the resident keyboard-exclusive overlay above full
  screen. Close or deny pending consent first. Back pops keyboard, sheet, pointer mode or route in
  order. At Home root stay put. In an app, short Back sends one `send-keys` Escape or Helium Alt+Left
  to the still-current window on release. A long Back press opens the shell task switcher even if the
  app ignores Escape. Suppress the short action. No generic client acknowledgement. Do not infer
  failure from elapsed time.
- **A** · Drop pending sends and momentum on focus change. While locked or greeting, route only within
  that surface. Back clears/cancels, Home returns to its start. Neither exposes a session. Test
  disconnect mid-hold, ignored keys, game pointer lock and inhibitors, and simultaneous sheets. If
  exclusive overlay focus fails under a grab, add only a shell-authorized grab-release mechanism after
  reproducing it. No TV policy in Rust.

**O** · Exclusive layers take and return focus, except during lock
(`C/handlers/layer_shell.rs:124-134,173-184`). Overlay survives hidden Top layers
(`C/render/scene.rs:95-99,122-145`). The launcher already keeps a warm host
(`S/launcher/resident.tsx:1-15`). Locked input rules exclude remote injection
(`docs/compositor-ipc.md:251-264`).

## 4 · Windows, pointer and scale

**O** · Window requests and events are specified in `docs/compositor-ipc.md:83-98,275-285`. Coordinates
are logical, scale 0.5–4 (`docs/compositor-ipc.md:50,128-134`, `C/outputs/report.rs:22,135-139`).
Visibility hints are shell policy (`S/suspend.ts:1-9`).

**A** · One output and one foreground app group initially. Subscribe then reconcile `windows` on boot.
Answer `window-placing` with `frame` for the output. On map, `focus` before `fullscreen(on)`. Keep
transient dialogs centered above their parent. Fit fixed-size windows as far as they permit. Hide and
suspend the previous group, reverse on resume, and return to Home after the last close. Cover switches
with Home until the foreground is ready. Treat unsolicited windows as background unless expected or a
required dialog. Keep media alive only when playing in PiP or explicitly allowed audio.

**O** · `window-thumbnails` includes chrome and scales down. Offscreen pictured windows get frame
callbacks at output pace. Copies sit above panels and never scan out separately
(`docs/compositor-ipc.md:175-186`, `C/frames.rs:23-31`, `C/render/thumbnails/requests.rs:102-113`,
`C/render/scene.rs:122-143`, `C/render/thumbnails/element.rs:95-99`).

**A** · First PiP is one passive corner preview of a playing window. Hide the original, exempt it from
`suspend`, verify the player keeps producing. Use one thumbnail owner. Clear and await `rects: []`
before sensitive UI, capture, profile change or teardown. Restore via Home controls. Reserve its hit
area with a non-keyboard overlay so clicks never reach the app beneath it. If playback stalls, limit
PiP to the native player using a small Metal Embed overlay. Defer interactive pinning.

**A** · Run ordinary apps and Helium in their own windows. Offer pointer mode from Home over the
active app. Touch moves a relative cursor, Select clicks, held Select drags, a separate scroll mode
emits wheel deltas. Bound acceleration, release before exiting, restore arrows on return. Respect game
locks until focus leaves. Verify native Helium availability separately.

**O** · The existing extension serves agents (`docs/actions.md:440-448`).

**O** · The kit defines TYPE.title as 20 logical px (`U/theme/measures.ts:29-36`).

**A** · Start 3840×2160 at `output` scale 3 (1280×720 logical), align `xwayland-scale` and tune
`cursor-size`. Try TYPE.title for primary labels (60 physical px). Calibrate at 3 m using actual panel
size, edge clipping, captions, ring visibility and the smallest consent sheet. Offer larger text and a
denser desktop-app setting. Keep video at source resolution where possible.

## 5 · Who is watching

**O** · The shipped greetd configuration starts the greeter. Its Metal overlay owns the keyboard and
answers login locally (`spin/dashi-greeter/etc/greetd/config.toml:4-9`, `G/main.tsx:44-78`).
AccountsService has a separate toggle (`S/shared/accounts/backend.ts:119-120`). PAM uses the login
password to open or create the vault and locks it on session close. Existing vaults support throttled
`unlock-self` (`docs/secrets.md:43-60,77-81,110-113`).

**A** · Default to an account picker with a local masked keyboard. Offer opt-in greetd initial
autologin only for a dedicated low-privilege TV user, with logout returning to the greeter. Test this
independently of the toggle. Assume no PAM password on autologin. Query vault status, leave it closed,
offer explicit password unlock for an existing vault and full password login for provisioning. Screen
unlock and a profile PIN grant no vault rights.

**A** · Profiles within that user separate recommendations and history only. Use separate OS accounts
and logout for private data, adult sessions and enforced child limits. Apply guardian-controlled app,
time and content limits at launch, resume and dispatch (links, voice, agents too). Restrict browser,
arbitrary programs and system settings at the account boundary. Until that is enforced, describe limits
as advisory. Never carry grants across users.

**A** · Build the keyboard in U and mount it inside the greeter, lock or secret sheet. No password
via shell IPC, phone, clipboard, dictation or logs (`docs/conventions.md:518-521`). For ordinary fields
commit locally or dismiss the overlay, revalidate the target and use `type-text`. Optional phone entry
needs explicit one-time pairing, an authenticated expiring field session and local confirmation.
Disable for unknown or sensitive fields. No phone needed to recover, pair the remote or enter Wi-Fi
credentials.

## 6 · Voice and agents

**O** · Local PipeWire speech recognition and synthesis, opt-in model fetch, captions and automatic
follow-up exist. The voice contract warns of no echo cancellation (`docs/voice.md:3-22,30-49,68-77`).
Talk can reach the assistant, lock stops it and MCP shares desktop services (`S/boot/voice.ts:88-116`,
`S/boot/agents.ts:198-213`). Actions carry caller, scope and confirmation metadata
(`docs/actions.md:22-35`). Grants persist per executable or SSH identity (`S/agents/consent.ts:1-8`).

**A** · Hold Talk for the configured microphone (try the C920 without assuming remote audio). Duck
playback, show mic status and captions, release to submit, Back to cancel. Disable automatic listening
on TV, including after questions. Cancel on disconnect and lock. Route explicit search, playback and
settings commands locally. Dictate into known ordinary fields. Disclose any configured external
assistant before sending a transcript. Keep the same tool scopes, vault approvals, activity mark and
reachable Stop All. A spoken answer to a question cannot approve a permission.

**O** · Agent captures mask consent and vault surfaces. Yes needs a person's press on the sheet within
2 s with no subsequent agent press. A refusal always counts. Errors fail closed
(`docs/secrets.md:240-253,307-330`, `S/agents/person.ts:9-28`).

**A** · Keep the masked consent namespace, trap focus and default to Deny. Require a fresh physical Select
delivered to the sheet. Never treat a held-key event as consent. Verify helper isolation and real
input-origin attribution before enabling grants. If the helper cannot distinguish the paired device
from software input, keep grants disabled.

## 7 · Playback and scanout

**O** · No dedicated Video node (`M/index.ts:17-27`, `R/tree.rs:19-49`). Linux Embed already accepts
producer frames via Unix socket and FD, reports ARGB/ABGR8888 modifiers and paints a DMA-BUF or
software image (`M/types.ts:1077-1101`, `R/embed/protocol.rs:1-27`, `R/embed/linux.rs:332-345,399-408`,
`R/embed.rs:14-18`). The compositor's wallpaper player is silent looping RGBA capped at 1920 wide
(`C/wallpaper/video.rs:1-18,40-45`). Its Rust GStreamer bindings are MIT or Apache-2.0, sys crates MIT
(`spin/dashi-comp/usr/share/licenses/dashi-comp/LICENSE.dependencies:85-92`).

**A** · The smallest addition is a separate unprivileged GStreamer producer plus a Metal player view
using Embed. No new mirin node. Producer owns demux, decode, A/V clock, PipeWire output and seek. Use
private per-playback sockets, bounded buffers, release acknowledgements and a separate typed control
channel. Convert YUV on GPU to an agreed RGB modifier when needed. Start with a known SDR clip. Keep
software frames as a diagnostic fallback. Metal draws video, captions and controls. Bun handles state
only. Check every system library, codec and plugin against H15 before shipping
(`docs/conventions.md:533-546`).

**O** · dashi-comp passes scene elements and plane flags to Smithay, provides per-surface feedback and
retries with fewer planes after rejection (`C/backend/udev/frame.rs:126-138`,
`C/backend/udev/feedback.rs:1-4`, `C/backend/udev/planes.rs:1-12,45-49`).

**A** · The candidate for direct scanout is the final opaque Metal Wayland surface. Embed's texture is
inside it. Otherwise the composed output uses the primary plane. Measure actual presentation with and
without overlays. Never promise a decoder plane or zero-copy 4K. If conversion dominates, prototype a
mirin-host-owned Wayland subsurface for compatible decoder buffers, with composition fallback. Keep
codec work out of dashi-comp.

## 8 · Demonstrations in order

**A** · M means a contained feature across modules. L involves hardware, renderer or session
integration. Use VM checks first, then an installed test image on the target with owner approval. No
host-session experiments (`docs/conventions.md:660-663`). Each row is a proposed gate.

| A · Size and TV demonstration | Proposed changes and checks |
| --- | --- |
| 1 · L · From cold, pair or reconnect with only the remote. Reach a test grid in the greeter. Disconnect mid-press and recover. | Input helper, G/main, U. Verify unique input, origin and reconnect before login. H7/H14/H17, RPM split, document trust and recovery in architecture and secrets. |
| 2 · L · Play a timed clip at 1080p then 4K. Toggle subtitles and overlay. Record dropped frames, sync drift, format conversions, CPU and actual plane use. | Producer, Metal test app, R/embed if needed. H12/H15, media contract, RPM licences. Gate 4K on sustained playback. |
| 3 · M · Choose TV, traverse a long grid, enter a sheet and return to the same item. Restart shell with lock up. | Session entry, S/session, boot, tv, M/types, R/focus, U. H4/H13/H16/H18–24, both weight scripts, mirin metal.md, architecture and design.html. |
| 4 · L · Launch Helium and an inhibited game, use pointer, escape with Home/Back, resume and show PiP. Measure press-to-highlight and dropped repeats. | S/tv, key handling, suspend and thumbnail owner. H8 typed client. Only if IPC changes, H9 Rust/TS types, tables, fixtures and compositor-ipc.md together. |
| 5 · M · Join Wi-Fi, switch audio, type with the remote, log out, verify vault stays shut on autologin and child restrictions survive links. | G, U keyboard, S/lock, accounts, settings, actions. H7/H22–24, secrets, actions and design guide. |
| 6 · M · Speak a search, interrupt playback, dictate, deny and approve a scoped task. Confirm an agent cannot approve or capture its own sheet. | S/voice, dictation, agents, persona and TV presenters. H11 fake clock, H16, voice, actions and secrets contracts. |

## Decisions reserved to the owner

**O** · Part A requires approval for visible changes, external or irreversible acts and weakening
rules. Decide reversible internals and log them (`docs/decisions.md:8-33`).

**A** · Approve the visible session choice/default, Home and Back gestures, scale, focus motion and PiP
behavior. Choose the household trust model, autologin, child guarantees, microphone defaults and phone
pairing. Authorize target provisioning, pairing, release and any destructive migration separately. No
rule exception proposed. Record engineering choices in Part B.
