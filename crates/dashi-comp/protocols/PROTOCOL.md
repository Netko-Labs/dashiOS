# Dashi's Wayland protocols

`dashi-chrome-v1.xml` is Dashi's own protocol. **Dashi owns it** (dashi-comp serves it; a change
lands here first, with the server). mirin keeps a byte-for-byte copy in
`forks/sumi/crates/sumi-linux/protocols/` for its client; when this file changes, copy it there.

**The wire is frozen** (decisions.md D1610): a message's opcode is its place in its interface, and
a client built from an older copy sends the old numbers. A new request or event goes **after the
last one** of its interface, never between: version 5 once put `untint_pane` before `clear`, and an
older client's `clear` arrived as `untint_pane`, a protocol error that closed its windows. The tests
in `src/protocols/dashi_chrome.rs` (opcodes) and mirin's `dashi/wire.rs` (order) pin what shipped.

## Version 1: unified chrome

`get_chrome(toplevel)` → `dashi_chrome_v1.set_style(unified)`: no title bar, the traffic lights
over the window; `controls` says where they are.

## Version 2: glass (Dashi 0.10, decisions.md D730–D749)

For each surface with glass, a client sends, **in the same `wl_surface.commit` as the buffer that
draws on it**:

1. `ext_background_effect_surface_v1.set_blur_region(region)`: the union of its panes (the region is
   what every compositor that blurs reads);
2. `dashi_glass_v1.add_pane(x, y, width, height, radius, level)` once per pane (at most 16): the
   corner radius and the material, which a region can't say.

Then `commit`. A commit with neither `add_pane` nor `clear` keeps the panes as they are. `clear`
then `commit` removes them.

| level | value | wears it |
|---|---|---|
| thin | 0 | the bar, the Dock |
| regular | 1 | menus, Control Center, the launcher and its conversation, banners, sheets |
| thick | 2 | the focused window's sidebar |
| paper | 3 | widgets |
| veil | 4 | the lock screen's wallpaper |

What a level looks like (blur, saturation, tint per mode, grain, rim, keel, the contrast floor)
is the shell's: it sends the numbers to dashi-comp over IPC (`glass-style`), from `@dashios/ui`'s
`theme/glass.ts`. A client never sends a colour.

Events:

- `drawing(material | none)`: sent when the object is made and when it changes. `material`: the
  compositor draws the panes (frosted, wallpaper-only under battery saver, or the level's solid twin
  under Reduce Transparency): paint **no fill** under them. `none`: it doesn't (the person turned glass
  off for this app, or the GPU can't): paint the fill you'd paint without glass.
- `tone(0xRRGGBB)`: the mean colour of what is behind the first pane, blurred and lifted, before the
  tint: at once for new panes (their first frame of glass, still or moving behind) and for a new
  `dashi_glass_v1` of a surface whose tone is known; then when it settles after a change, at most
  every 120 ms, and once a second while it keeps changing. Words on glass lean toward its hue
  (Frost's vibrant inks).

Rules the server keeps:

- Where a surface has panes, they are its glass and its blur region is not read. A surface with a
  blur region and no panes (an app that isn't Dashi's: foot, kitty) is blurred in that region with
  `regular`'s blur and saturation and no tint, no rim, no floor: the app tints itself.
- Panes are clipped to the surface; a radius is held to half the pane's shorter side.
- Glass is granted per client by the shell (`glass-clients`): the shell's own processes always;
  other apps unless the person turned it off. Not granted: `ext_background_effect_manager_v1`
  sends `capabilities(0)` and `dashi_glass_v1` sends `drawing(none)`, and nothing is drawn.

## Version 3: a pane cut to what shows of it

`dashi_glass_v1.cut_pane(x, y, width, height)` after an `add_pane`: the pane shows only inside the
rectangle, its shape kept.

## Version 4: hiding the traffic lights (Dashi 0.10, decisions.md D1430–D1436)

`dashi_chrome_v1.set_controls_visible(0)`: a unified window's traffic lights go, in a 140 ms fade
(at once with Reduce Motion). While they are hidden the compositor draws none, in the window, in
the overview and in the shell's pictures, and takes no press there: the press, and the hover, go
to the surface. `set_controls_visible(1)` brings them back the same way. An app whose sidebar
holds the lights in its top row hides them while the sidebar is hidden (Toasti).

- They show until asked. `set_style(standard)` and destroying the object show them again, so a
  window that goes unified again starts with them shown.
- `controls` keeps reporting the rectangle they take while they are hidden, so the app can lay
  out for when they come back. Asked of a window that is not unified, it changes nothing until
  it is.
- Version 4 adds nothing to glass: every interface here takes the manager's version (a
  `dashi_chrome_v1` made from a version 3 manager is version 3), so a request new to one
  interface bumps them all. A client sends `set_controls_visible` only when its object is
  version 4 or later; an older Dashi keeps showing the lights.

## Version 5: a pane without the level's tint (Dashi 0.10, decisions.md D1440–D1449)

`dashi_glass_v1.untint_pane()` after an `add_pane`: that pane keeps its level's blur, the colour
lift, the grain, the rim and the keel, but has **no tint and no contrast floor**. It is for an app
that lays its own tint over its glass (Toasti's sidebar: white or graphite frost, or a colour, at
the opacity the person picks), so the level's tint is not under it, muddying a colour or holding
it from going clearer. The app keeps its own words' contrast over what it tints.

- A pane not untinted keeps its tint; panes of both kinds may share a surface.
- Where glass is drawn solid (Reduce Transparency, a GPU that can't, too deep under glass), an
  untinted pane is its level's solid twin, as a tinted one is; battery saver shows the
  wallpaper behind it, untinted.
- `tone` is the backdrop before any tint, so it means the same for both.
- With no pane added since the last commit, `no_pane`, as for `cut_pane`.
- Every interface moves to version 5 (D1431's rule). A client sends `untint_pane` only when its
  `dashi_glass_v1` is version 5 or later; on an older Dashi its panes keep the level's tint, and an
  app that tints itself lays its tint over that.

## Version 6: placing the traffic lights (Dashi 0.10, decisions.md D1540–D1545)

`dashi_chrome_v1.set_controls_origin(x, y)`: a unified window's lights' area (the rectangle
`controls` reports, 76 by the toolbar strip's height) goes to `x, y` in surface-local logical
coordinates. The compositor draws the lights there, in the window, the overview and the shell's
pictures, takes their presses and hovers there, and sends `controls` with the new rectangle. An
app whose sidebar holds the lights in its first row moves them with the sidebar: on the right, or
floating in from the edge (Toasti).

- It takes effect when it is heard, not on the next commit: an app that moves its sidebar in an
  animation the compositor doesn't see (a host-side transition) hides the lights while it moves
  and places them where it settles, then shows them.
- Negative values count as 0, and the area is kept inside the window: an origin past the right
  or bottom edge is drawn at that edge (`wm/lights.rs`, `fit_controls`).
- They start at 0, 0. `set_style(standard)` and destroying the object put them back there, as
  `set_controls_visible` shows them; asked of a window that is not unified yet, it is kept for
  when it is. Hidden lights move too.
- Every interface moves to version 6 (D1431's rule). A client sends `set_controls_origin` only
  when its `dashi_chrome_v1` is version 6 or later; on an older Dashi the lights stay at the
  top-left, and the app keeps its layout for them there (mirin reports `movable` only from 6).

## Without the protocol

A client on a compositor without `dashi_chrome_manager_v1` v2 sends only the blur region (or
nothing) and paints its own fill, as today.

## server-decoration.xml: KDE's protocol, in Dashi's words

`server-decoration.xml` is Dashi's own definition (MIT) of the wire of KDE's server-decoration
protocol, the only one by which GTK 3 and GTK 4 ask for a compositor's title bar. It was written
clean room from `docs/specs/kde-server-decoration.md`, a page of facts about KDE's file, by someone
who never read that file (decisions.md D1284). KDE's file is LGPL-2.1-or-later: **never copy it
here or put it in this one's place**, and take no text from it or from code generated from it. A
change to the wire starts in the spec; the unit test in `src/protocols/server_decoration.rs` pins
the names, versions, messages and values to it. dashi-comp serves it, and the tests speak it
(`tests/support/client/decorations.rs`).
