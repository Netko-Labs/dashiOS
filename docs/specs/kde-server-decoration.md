# Spec: the KDE server-decoration protocol, as facts (clean room)

Why: GTK asks a compositor to draw a window's title bar only through this protocol. Its published definition
(KDE's `server-decoration.xml`, also vendored by the `wayland-protocols-misc` crate) is LGPL-2.1-or-later, and Dashi
builds no LGPL code into itself (docs/conventions.md, "Licenses"; the owner, 3 Dec: no LGPL). So, as the rulebook
says for copyleft sources, one person read the definition and wrote down only the facts below, the wire interface a
client and compositor must agree on, with no text from it; someone who has not read it implements from this page.

Source of these facts: KDE's `server-decoration.xml` (copyright 2015 Martin Gräßlin), read 3 Dec 2026 by the lead.

## Interfaces

Protocol name: `server_decoration`.

### `org_kde_kwin_server_decoration_manager`, version 1 (a global)

| # | Kind | Name | Arguments |
|---|---|---|---|
| request 0 | request | `create` | `id`: new_id of `org_kde_kwin_server_decoration`; `surface`: object `wl_surface` |
| event 0 | event | `default_mode` | `mode`: uint (enum `mode`) |

Enum `mode`: `None` = 0, `Client` = 1, `Server` = 2.

### `org_kde_kwin_server_decoration`, version 1

| # | Kind | Name | Arguments |
|---|---|---|---|
| request 0 | request (destructor) | `release` | none |
| request 1 | request | `request_mode` | `mode`: uint (enum `mode`) |
| event 0 | event | `mode` | `mode`: uint (enum `mode`) |

Enum `mode`: the same three values as the manager's.

## Behaviour clients expect (as GTK uses it)

- The compositor sends `default_mode` on the manager when a client binds it: the mode the compositor uses for a
  surface that asks nothing.
- A client makes one decoration object per toplevel surface with `create`, then may send `request_mode`; the
  compositor answers with `mode`, the mode it will use. `Server` means the compositor draws the title bar and the
  client draws none; `Client` means the client draws its own; `None` means no decoration at all.
- `release` destroys the object; the surface then goes back to the compositor's default.
- Request and event numbers are by order in each interface, as in the tables (opcode 0 first).
