# Dashi in the living room

**Assumed design.** Pick up the remote and the most useful thing is already in focus. Resume a film in one press, look right to see when to leave for stargazing, or open the album an agent just sorted. Put the remote down and the same album can become the room’s picture frame, with a clock, the next shared event, the lights and a count of finished jobs. The advantage over a TV box is continuity. Work done during a film becomes something the household can enjoy later, without interrupting the film or putting a private desktop on the wall.

**Assumed** covers every recommendation, example, calculation and interaction below unless marked **observed**. The study assumes a four-direction clickpad. All actions have a click route. Runner-up is an app grid with a separate photo saver. It takes another trip through an app to see what changed at home.

## What to keep

**Observed** in the MIT Dashi tree (`LICENSE:1–21`). Paths beginning with theme/ are relative to `packages/dashi-ui/src/`.

- `docs/conventions.md:11–23` assigns decisions to TypeScript and drawing to Metal. The HTML is a disposable interaction study. Production would use React, the panel look of @dashi/ui and shell-owned focus.
- `docs/design.html:246–272,313–329,347–355,1410–1444` and `docs/decisions.md:9781–9786` retire the mascot. Use the bowl with three wisps, one chrome row, sentence case and a specific next action. No animated host.
- `theme/ristretto.ts:9–11,49–64,81–92,138–151,171–181` defines the palette and roles. It credits Catppuccin (MIT, `THIRD-PARTY-NOTICES.md:117–145`). Dark uses true black, #E4E8F7 text and #A9AFC6 secondary text. Fixed mauve for agents, pink for attention, red for failure. Default accent #C273FF, white on #AD33F8 for chosen actions. Lavender #B2BDFF is the focus ring.
- `theme/tile.ts:43–73` and `docs/design.html:950–970,1034–1043,1458–1468` give Nyūhaku, Hotaru, Andon and the wallpapers. Keep the fourth-power squircle, smoke #1F1F23 behind the glyph, the running app’s reflected light and the Dock lamp. The art belongs to the household, never a paid placement.
- `theme/glass.ts:47–71,117–174`, `theme/floor.ts:1–10,55–81` and `docs/design.html:729–763` define Frost. Thin Dock, regular panels, paper widgets. Neutral tints, static grain, light inside rim, dark outside hairline. Two glass layers maximum. Use solid twins with Reduce Transparency or a missed budget. Never tint a pane with the accent.

## Where a click goes

**Assumed.** Three levels maximum. **1** is Home or Ambient. **2** is one activity. **3** is one temporary surface over it. A new surface replaces the current one. Controls inside a surface change in place. Back dismisses that surface to its invoker. Entering an activity replaces the previous activity and clears overlays. The switcher can recover it.

| Place | Entry and exit |
| --- | --- |
| First run, separate root | Before pairing, show and speak the model-specific pairing gesture beside a large remote diagram. Verify a random sequence of three pictured buttons, then practice directions and center before claiming success. Then show language and accessibility, screen fit and type sample, network or Skip, shared profile, Ambient preview and optional voice. One step at a time. Back revisits a step. Home goes to the first unfinished requirement and can skip optional steps. No account, speech or typing required to start offline. |
| Home, 1 | Bowl and Search, Controls, profile and time on one line. Resume on the left. Up reaches Search, Right reaches the next event, Down reaches the Dock. A second paper widget holds one agent result. The Dock has Library, Music, Photos, Ambient, Apps and Settings. Back rests the display. |
| Ambient, 1 | Enter from Home, Controls or idle. Sharp wallpaper or an approved album, date, clock, up to two paper cards plus one live status. The first click or direction returns to Home and is consumed. Back at rest stays put. No camera-based presence check. |
| Library, Photos, Music, calendar, agents, 2 | Show a short list or one picture. Picking media replaces this activity with playback. Open an agent result for review. Sharing or granting access requires the owner and an explicit confirmation. No approval from Ambient. |
| Now playing, 2 | Video fills the screen. Center or an arrow reveals transport, 3, focused on Play or Pause. Show elapsed and total time, ±10 seconds and Captions. Back hides transport, then returns Home. Home pauses video and saves its place. Audio can continue. Hide controls after 5 s of playing unless interacting or using assistive navigation. |
| Control Center, 3 | Hold Home or choose Controls. Right-hand grid over current activity. Captions, dimming, sound, profile, switcher, Ambient and Settings. Only available controls. No toolbars inside. Focus stays inside. |
| Search and voice, 3 | Search opens keys and matching titles together. Mic opens the transcript with Edit and Type instead. Choosing either replaces the contents of the sheet. Play a result to enter Now playing. Back cancels capture and closes the sheet. |
| Switch apps, 3 | Double Home or choose Apps. Last-used activities by icon, name and status, with titles hidden for locked profiles. Select to resume. No screenshots of private apps. |
| Settings, 2 | Dock or Controls. A short list for picture, sound, remote, network, accessibility, Ambient and privacy. Open a group at 3. Change values inline and preview in place. Back keeps reversible choices. A screen-fit test reverts unless accepted. |
| Profiles, 3 | Shared by default. Guest has a fresh history. Personal opens with a local code entered on a number pad. Home at the gate returns to Shared. Switching closes personal surfaces, stops private media, clears drafts and restores that profile’s focus. |

Only the clock and Dashi wallpaper ship enabled at rest. Opt in separately to an album, a shared calendar, room state and agent counts. Preview the exact public view. Hide names, addresses, message contents, camera feeds and approval prompts. Never infer consent from the currently open profile. A private session locks on idle. The example room has opted in.

## The remote

**Assumed.** A hold acts at 500 ms and consumes release. Double means two releases within 300 ms. Only TV/Home needs a double timer. Dispatch a single Home on expiry or immediately before a different key. Directions and volume act on press. Ignore automatic repeats elsewhere. A second Select cannot activate a newly opened dialog until released and armed. Never carry a pressed key through wake, reconnect or profile change.

| Button and context | Short | Hold | Double |
| --- | --- | --- | --- |
| Up, Down, Left, Right | One neighbor. Reveal hidden transport first. In an active slider Left/Right adjust, Up/Down leave. | Repeat after 400 ms, then every 120 ms. Stop at edge. | Two steps |
| Clickpad center | Select, toggle or type one character. On video reveal controls. At rest wake only. | Same once. Repeat only on Erase. | Two letters on the same keyboard, otherwise one action across a screen change |
| Back | Cancel edit or top surface, then activity to Home, Home to Ambient. At Ambient stay. | One Back | Two Backs, one level each |
| TV/Home | Close all temporary UI, cancel capture and go Home. On Home restore Resume or first useful item. | Control Center, also available on Home | Switch apps, also on Dock |
| Play/Pause | Toggle active media without taking focus. On Home with no session start a focused playable item. Otherwise idle. | Same once | Two toggles |
| Volume + / − | One step at the selected output. Show a level only if known. | Repeat to the limit | Two steps |
| Mute | Toggle sound at that output. Preserve the old level. | Same once | Two toggles |
| Siri / mic | Open voice search with Start and Type instead. No recording on a tap. | Push to talk while held, release to review. In a field propose dictation. | Open once, never latch the mic |
| Power | Wake or show “Turn off the screen?” with Cancel focused | Same once | Same once, never confirm |

Power confirmation pauses and saves, then blanks locally. Keep the mini awake until wake is proven. Request TV standby only on a verified route while Dashi is the active source. If an external device handles a button directly, do not send a second command. Put working sound controls and Screen off in Control Center when the corresponding key is unavailable. Wake consumes the first key. First run and locked profiles constrain destinations to safe actions. Neither Back nor Home submits text, grants consent or quits an app.

## Focus at three meters

**Observed.** The ring and its exceptions are in `docs/design.html:1357`. Type and spacing live in `theme/measures.ts:23–147`, timing in `theme/measures.ts:174–209,221–226` and `docs/design.html:940–945`.

**Assumed.** One steady ring around the whole target. Reserve 2 points of ground, then 2 of lavender, following the corner plus 4. Separate an accent fill with the 1.5-point white keyline. Put dark ground behind the ring over bright art. Raise the top rim, use the small shadow and grow to 1.025 around center over 120 ms, ease-out cubic. Never tilt or track a finger with parallax. A focused Dock key catches white light. A selected value retains a check or “On” after focus leaves. A ring never means playing or enabled.

- Use unscaled boxes in the active surface. Require the destination center ahead and overlap on the perpendicular axis. Minimize forward distance plus half the perpendicular center distance. Break ties by reading order. Bridge isolated rows explicitly. Skip disabled controls. No wrap or bouncing. An edge stays still. If there is more, scroll exactly one target into view.
- A physical direction always steps once. Lock a swipe to its dominant axis after roughly one fifth of the pad. Another fifth steps again, up to three per stroke. Stop on lift. Discard touch travel that belongs to a click. Offer clicks only and slower repeat.
- Remember item ID and scroll position per profile and activity. Restore the invoker on dismissal. If gone, choose the nearest surviving neighbor, then the first safe action. Updates never move focus. Keep the ring visible on the first frame.
- Panels open in 160 ms. Reduce Motion makes focus, scrolling, glass and scene changes instant. Keep ring, gap, labels and rim. No slides, zooms, breathing or automated photo pans.

## The measure

**Assumed.** Use one 960 × 540 point layout at both resolutions. A point is 2 pixels at 1080p and 4 at 2160p. Use region-aware numerals and time. Inter for words, Noto Sans fallback, 400 reading and 600 labels. At 20 points and up use Inter Display 600. The wordmark is Bold. **Observed** type rules and clock proportions in `docs/design.html:535–548,1239–1243` and `theme/lock.ts:24–39`.

| Role | Points | 3840 × 2160 px | 1920 × 1080 px |
| --- | ---: | ---: | ---: |
| Safe margin each side, then top/bottom | 48 / 27 | 192 / 108 | 96 / 54 |
| Smallest words / line, TYPE.heading | 15 / 20 | 60 / 80 | 30 / 40 |
| Body and buttons / line, field | 17 / 22 | 68 / 88 | 34 / 44 |
| Headings and captions / line, title | 20 / 26 | 80 / 104 | 40 / 52 |
| Featured title / line, enlarged title | 28 / 34 | 112 / 136 | 56 / 68 |
| Clock, numeral weight 360 | 158 | 632 | 316 |
| Smallest target, square | 40 | 160 | 80 |
| Focus gap then ring | 2 + 2 | 8 + 8 | 4 + 4 |
| Key gap / row gap / inset / section | 10 / 12 / 16 / 24 | 40 / 48 / 64 / 96 | 20 / 24 / 32 / 48 |
| Radius, control / panel row / widget / Dock / Controls | 7 / 9 / 18 / 20 / 28 | 28 / 36 / 72 / 80 / 112 | 14 / 18 / 36 / 40 / 56 |

Keep the ring and captions inside the inner 90% on each axis. Only pictures bleed. Allow a fit adjustment. The featured title and clock are proposed living-room measures. They need named kit constants and guide entries before implementation.

For a 55-inch 16:9 panel at 3 m, width ≈ 1,218 mm. A 30 px em at 1080p is 19 mm tall. Assuming a lowercase x-height of 0.54 em, the visible x is 10.3 mm, or 11.8 arcminutes using 2 × atan(height / 6000) × 3438. Body gives 13.3′, captions 15.7′ and a 40-point target about 58′. Doubling pixels at 4K preserves the angles. At 43 inches try 1.3× text to recover the same size. Check with actual readers and the smallest script. These are design targets, not acuity standards.

Hold 4.5:1 for words, 3:1 for marks and focus against the worst adjacent pixels. Apply Frost’s extra 0.15 margin on glass, accounting for fills and grain. Use a solid backing over unpredictable video. Aim for 7:1 for sustained reading. In a dark room start with black surrounds and SDR UI. Trial a 60–80 cd/m² UI white where calibrated, 20–30 at rest. Offer manual dimming independent of the movie. Do not promise panel brightness from a software slider.

For OLED, hide paused controls and enter Ambient after 2 idle minutes, or 5 on Home. Keep audio. Change pictures and reposition the whole clock/card composition among safe anchors each minute. Cut on minute boundaries with Reduce Motion. Blank after 10 idle minutes total by default and during scheduled quiet hours. No permanent logo, progress strip or static overnight clock. Offer immediate black instead of Ambient. These measures limit exposure and cannot guarantee against retention.

## Words without a keyboard

**Observed.** `docs/voice.md:8–19,31–42` describes the default PipeWire mic, downloaded models, live partials, stop and cancel. **Assumed.** Offer the C920 room microphone first, with explicit consent. Identify it by name. Never silently change to a room mic if a remote mic fails. Show “Listening” and a level only after open. Release, Back, Home, loss of input or a hard timeout closes it. No automatic reopening. Show the transcript before action.

Search locally with each letter. Keep a stable alphabet grid, Space, Erase, numbers and punctuation, plus one row of matches. Select an exact result or Edit to move the caret. Include case, accented letters and language layouts for general fields. Support a direct Start/Stop action for people who cannot hold. Passwords and codes get masked keys, no voice, suggestions, history or spoken value. A failed search leaves the query editable. Back from a search discards the sheet, never a character.

## Recovery and access

**Assumed.**

- Empty Home offers “Open library” and a sample of Ambient. No calendar or agent means that space goes back to the picture. No results leaves Clear and the keyboard. Hold existing content for 200 ms before showing “Searching…”.
- Offline shows “Offline · Saved items only.” Keep local playback, clock, downloaded speech and settings. Mark cached dates with their age. Replace stale live device state with “Unavailable”. Offer Network and Try again.
- On playback failure keep title and position. “This video stopped at 16:19.” Focus Try again, beside Library. On unavailable voice say “The microphone isn’t available.” Focus Type instead. Never retry an agent action silently.
- At confirmed low charge show one quiet reminder and a battery reading if known. On disconnect cancel holds and listening. After a grace period pause video, preserve position and show “Remote disconnected. Charge it, then press a button.” Return focus on reconnect, consume the first press. A lost sole remote cannot drive a menu. Offer replacement pairing at a deliberate restart with the old remote absent. Require a timed on-screen challenge and the owner’s recovery code. Preserve the old bond until tested. Verify this route with the device before relying on it.
- Offer spoken setup and a screen reader from the first paired screen. Announce screen, label, role, state, position and available action. Coalesce repeats, announce errors once and keep clocks silent. Return to the originating control. Duck sound only while speaking. Provide offline speech for setup independently of optional dictation.
- **Observed** text factors in `theme/text-size.ts:10–12` are 1, 1.15, 1.3 and 1.5. **Assumed.** Grow rows with type, reduce columns and page lists. Keep controls intact. Never shrink words to fit. Offer opaque surfaces and high contrast separately.
- Single-switch scanning highlights groups then items on an adjustable interval. Center chooses. Include Back, Home, Pause scanning and Resume as targets. Two-switch mode uses Right for Next and center for Select. Every hold and double has an on-screen equivalent.
- Captions stay per profile with language, size, backing and audio description where offered. Keep two lines inside safe bounds, move above transport and sound notices, and expose speaker and sound cues. Never require audio to learn a state.

## Study boundaries

**Observed** in `mockup.html:26–74,97–143,145–251`. The stand-alone page uses inline CSS, SVG and JavaScript. Arrows move, Enter selects, Esc backs out, H goes Home, Space toggles playback, C opens Controls, M shows sample voice results, A rests the screen and S switches apps. The remote below has separate shortcut buttons for holds and doubles. Try Up, Enter from Resume, then choose letters. In Controls go down three times for Settings.

**Observed** during verification of `mockup.html:161–251`. Bun parsed the script and ran its handlers with temporary in-memory element stubs and synthetic Home rectangles. Checks passed for directional moves, keyboard entry and erase, restoring focus, playback, captions, settings, voice results, photos, power and the 15 remote keys’ presence. No external fetch or asset references were found. T3 HTML preview failed before startup because libatk-1.0, libXcomposite, libXdamage and libatspi were unavailable. Rendering and the browser console remain unverified.

**Assumed limits.** The sample uses fixed time and art, scripted voice, a playback timer, an English search grid and illustrative profiles. It does not capture sound, play media, connect devices, enforce account security or run idle timers. Browser glass approximates Frost. Local fonts may substitute for Inter. Test layout and contrast with real fonts on light and dark frames, then seat readers 3 m away at both resolutions. Check first click after wake, repeated swipes, long translated labels, caption clearance, screen reader return, remote loss mid-dictation and an overnight blanking cycle. No physical TV, remote, brightness, wake or microphone test was performed.
