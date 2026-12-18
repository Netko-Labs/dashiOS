# dashiOS

A desktop OS on Fedora. **Rust displays; TypeScript decides.**

- `crates/dashi-comp/`: the Wayland compositor (Rust, smithay).
- `packages/shell/`: `@dashi/shell`, the session supervisor, shell, system
  services, and first-party apps (TypeScript on Bun). TypeScript defines the
  UI; mirin Metal (`../mirin`, `mirin-metal-host`) draws it.
- `packages/dashi-ui/`: `@dashi/ui`, Dashi's own components. Anything shadcn
  has comes from `@mirinjs/metal-ui`.
- `session/`: the login entry point and session files.
- `spin/`: packaging and image files.
- `vm/`: the development VM.
- [DashiOs landing page](site/index.html) — run `bun run site` to serve the page
  and its wishlist at `http://127.0.0.1:3000`. Opening the HTML directly previews the page only.

### Landing page

Yuzu is the codename for DashiOs 1.0.0, currently in development.
The tour in [site/index.html](site/index.html) uses [five desktop screenshots](site/screens/)
from a VM running a Yuzu development build at 2560 × 1600. The VM used a customized
Dock and sample notes.
Choose **View screenshots** at the bottom left of the hero to open the desktop tour.
The Notes and Agents demos also open their captures directly. Use the arrow keys or
swipe to change scenes, and select a detail to zoom in. Escape closes the viewer.

The wallpaper picker uses [the seven rebuilt Yuzu scenes](https://github.com/Netko-Labs/dashiOS/tree/b5755608c3f7118397eea9dc25321406992bc44c/art/yuzu).
The [art directory](site/art/) contains the original 4K WebP downloads and Settings
thumbnails, 1080p still previews and silent MP4s encoded from Dashi’s WebM loops.
Phones play smaller 540p copies. Live playback starts when the wallpaper is visible.
Reduced motion and data saving default to a still. The OS screenshots and demo footage
show the earlier artwork from the build in which they were captured.

The hero dialog and the form below the FAQ both use `POST /api/wishlist`.
The Bun server stores one row per email
address and its signup time in `$XDG_DATA_HOME/dashios-site/wishlist.sqlite`
(default `~/.local/share/dashios-site/wishlist.sqlite`). Set `DASHI_SITE_DATA` to a
private, persistent directory when hosting. The server collects signups only.
Launch emails are a separate step. Run `bun test scripts/test/site.test.ts` to check the form handler.

### Desktop development

Expects mirin checked out next to this repo (`../mirin`, `feat/metal-linux`).

Start with `docs/architecture.md` and `docs/conventions.md`. The plan is
`tasks/todo.md`; what survived 0.1.0 is in `RECOVERY.md`.
