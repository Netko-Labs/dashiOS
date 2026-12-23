# AGENTS.md - Dashi

Dashi is a desktop OS on Fedora: a Rust Wayland compositor (`dashi-comp`), a
TypeScript shell and first-party apps on Bun, and UI defined in React and
drawn natively by mirin Metal. This file applies to the whole repository
unless a deeper entry file overrides it.

`CLAUDE.md` only imports this file. Edit this one.

## Project Overview

- **Rust displays; TypeScript decides.** The compositor renders and routes
  input; every decision (placement, shortcuts, permissions, power, network,
  accounts) is the shell's, sent over IPC.
- **TypeScript defines the UI; mirin Metal draws it.** Surfaces are React
  through `@mirinjs/metal`, drawn by `mirin-metal-host` (sumi, mirin's engine).
- **Components:** metal-ui's parts for behavior, `@dashios/ui` for Dashi's
  look. One kit, `@dashios/ui`, in two looks (window and panel) for every
  control, built on `@mirinjs/metal-ui`'s parts and behaviors (behaviors
  without a look: focus, keys, layers, placement, selection), which only
  `@dashios/ui` imports; app-local only for what is not a control. Every
  measure and colour is a token from its theme. See `docs/conventions.md`,
  "UI Components", and `docs/design.html`.
- Runtime and package manager: Bun. Compositor: smithay on calloop.
- mirin is beside the checkout at `../mirin` (its own checkout, or a link to
  one), on the branch that goes with Dashi's: the one
  named like Dashi's (`/` as `-`) when mirin has it, else the one
  `.mirin-branch` names (decisions.md D1693 and D1815).
  Bun installs exact Metal and Metal UI versions from npm. The RPM build
  checks the paired checkout against those pins and vendors its sources.

## Source Of Truth

- `docs/architecture.md` - process model, session startup, IPC, how the pieces
  talk.
- `docs/compositor.md` - dashi-comp's design, module map, and milestones.
- `docs/compositor-ipc.md` - the compositor/shell IPC protocol; both sides and
  this doc change together.
- `docs/applets.md` - the applets channel (programs' items in the menu bar,
  beside tray icons); the protocol, its limits, and examples.
- `docs/launcher-extensions.md` - launcher extensions: views the launcher
  draws from a tree an extension sends (version 6 of the applets channel),
  the element set shared with widgets, the SDK, when they run, permissions.
- `docs/actions.md` - the action registry (every command at a `dashi://`
  address, shared by the launcher, the keymap, links, and agents' MCP tools),
  the address scheme, and the links socket.
- `docs/secrets.md` - the vault and secrets for agents: the socket protocol,
  sign-in, codes, passkeys, payments, the agent sandbox.
- `docs/voice.md` - dashi-voice's contract (the socket, every method and
  event, the states, the models and their sizes, what the shell does); the
  service and the shell change with it.
- `docs/dictation-rewrite.md` - the model that corrects dictation: the seam
  dictation calls (request, reply, deadline), the checks on its answers, the
  model and its server, the evaluation set and the scores.
- `docs/hardware.md` - dashi-hardware's contract (the hardware helper's D-Bus
  interface, the model database, and cardwire's API); the service and its
  callers change with it.
- `docs/conventions.md` - shared code-style, structure, safety, and verification
  rules.
- `docs/decisions.md` - the decision log: how to decide a dilemma, and the calls
  already made (why, cost, how to undo). Read it before asking the owner; add an
  entry in the commit that makes a new call.
- `RECOVERY.md` - what was recovered from 0.1.0 and what was lost.
- `docs/*.html` - the illustrated guides (open `docs/index.html`): the distro
  spec and the design guidelines (`docs/design.html`: the brand, voice, the
  mascot, tokens, type, spacing, chrome, window management, motion, icons,
  components, and the numbered rules apps follow). A change to a color, a
  measure, or a motion updates them in the same commit.
- `tasks/todo.md` - historical (the 0.2–0.5 plan). The live roadmap and backlog are in Washi (DashiOS workspace); decisions are in `docs/decisions.md`.

The shared code-style and structure rules live in `docs/conventions.md`. It is
long, so it is not loaded for you: before changing code, read the sections that
cover the change.

| Changing | Read in `docs/conventions.md` |
| --- | --- |
| any code | "The Rule", "File Size And Splitting", "Workflow" |
| a hard-rule offender, or a list in `scripts/lists/` | "Hard Rules" |
| a new file or folder, or an import across modules | "`lib/` And `shared/`", "Project Folder Structure" |
| anything drawn on screen | "UI Components" |
| TypeScript | "TypeScript", "TypeScript Modules" |
| Rust | "Rust", "Rust Safety", "State And Threading" |
| what clients, IPC, D-Bus, devices or files send in | "Security Boundaries" |
| a dependency, or code adapted from elsewhere | "Licenses" |
| tests | "Tests" |
| a spec, a systemd unit or a library version | "Packaging", "Services" |

"Verification" has every check and how to run it alone; "Vocabulary" has the terms.

## Hard Rules

A machine checks these on every push (`docs/conventions.md`, "Hard rules", has
each check and how to run it alone). `bun run check` runs them all, as CI does.
Each starts from a list of today's offenders in `scripts/lists/`: the list may
only shrink, so fix offenders, never add them, and trim the list
(`bun scripts/<check>.ts --shrink`) when you fix one.

- H1: every check runs on every push (CI, and `.githooks/pre-push` for the fast ones).
- H2: no file over 300 lines; a listed file may not grow.
- H3: no function over 80 lines (tests exempt).
- H4: imports go one way, apps → `apps/kit` → `src/shared`; `src` never imports `apps`, an app never imports another.
- H5: no import cycles.
- H6: an `index.ts` only re-exports; entry points are `main.ts`.
- H7: outside data is parsed, never cast: no `JSON.parse(…) as T`, no `as T` on `unknown`.
- H8: the compositor is asked only through `src/compositor/client.ts`'s typed methods.
- H9: the IPC has one definition in both languages and the doc (golden fixtures from the Rust types, parsed by the shell's shapes).
- H10: exported functions in `.ts` have return types (`.tsx` components exempt).
- H11: tests never wait on real time; 2 s per test.
- H12: Rust: no `unwrap()` outside tests, every `unsafe` documented, no blocking file or PNG work on dashi-comp's loop.
- H13: every shell script passes `bash -n` and shellcheck.
- H14: nothing generated is committed; no conflict markers; `CLAUDE.md` only imports `AGENTS.md`; OS versions and library pins match.
- H15: every dependency's licence is on the allowed list, or listed with its reason.
- H16: heavy libraries (the AI SDKs) never load at shell start; the count of library modules at start has a ceiling (Dashi's and mirin's own modules don't count: splitting files adds them).
- H17: a system service scores 5.0 or better on `systemd-analyze security`.
- H18: only a module's own files import its `lib/`; `lib/` is never in a package's `exports` and holds no entry point.
- H19: from outside a module, import its `index.ts` (or a file its `index.ts` re-exports), never a file inside it; only an `index.ts` re-exports.
- H20: `shared/` code is used by two sibling modules or more, in a folder named for its concern.
- H21a: no hex outside `@dashios/ui`'s `theme/`; no font size, radius, weight or shadow off design.html's scales (TY-1, TY-2, RA-1, DE-1).
- H21b: every measure in a style is a token (`TYPE`, `SPACE`, `RADIUS`, `OPACITY`, `MOTION`, …) or a named constant beside its component in `@dashios/ui`.
- H22: controls come from `@dashios/ui`: no hand-drawn control, bare `TextInput` or control-named component outside it.
- H23: Mochi's colour rules: every colour is Ristretto's (no retired colour: Kombu, the ingredients, Tints, Inks, the amber, the old purple), never black on colour by night, the focus colour only for the focus ring, no other platform's palette.
- H24: design.html and the code agree: every measure or colour it binds with `data-token` holds that token's value.

H21a to H24 are the design rules (`docs/design.html`); each runs from the commit that adds
its `scripts/check-design-*.ts`, with one list per workstream (`scripts/lists/h21`, `h21b`, `h22`, `h23`, each `W1.txt` … `W7.txt`); `scripts/check.ts` runs all five checks.

A module is a folder under `packages/shell/src/`, a concern under `src/shared/`, an app,
or a folder under a package's `src/`: `index.ts` (re-exports only), `types.ts`, its public
pieces, and `lib/` for everything private (`docs/conventions.md`, "`lib/` And `shared/`").

## Hard Constraints

- No policy in the compositor. If Rust is choosing, it is in the wrong place.
- No pixels from TypeScript. Shell and apps render through Metal only.
- Privileged Wayland protocols are granted per client by the shell.
- The session runtime is Bun (`dashi-bun` installs it at
  `/usr/libexec/dashi/bin/bun`). No Node shims.
- Never test compositor or shell changes on the host session; use the VM.
- Push branches to `Netko-Labs/dashiOS`: the 0.1.0 source was lost because it
  was never pushed.

## Repository Layout

- `crates/dashi-comp` - the Wayland compositor.
- `crates/dashi-hardware` - the privileged hardware helper (`docs/hardware.md`):
  firmware attributes, power profiles, the charge limit, fans, the SMU and
  external monitors (DDC/CI); the model database is `data/models/`, captured
  hardware `data/fixtures/`.
- `crates/dashi-logitech` - Logitech mice over HID++ (`docs/hardware.md`, "Mice"): a service and a package of their
  own, which `dashi` recommends and doesn't require.
- `crates/dashi-device-kit` - what those two share: the sysfs tree (real or a fixture), a request's outcome, the polkit check.
- `crates/dashi-secretd` - the vault (`docs/secrets.md`): secrets agents can use but never read, its PAM helper, and the Secret Service bridge.
- `crates/dashi-voice` - Dashi's voice (`docs/voice.md`): speech to text and text to speech on this machine, a user service on a socket; its models are fetched, never packaged.
- `crates/dashi-icons` - the build tool that bakes Dashi's icons (`packages/shell/icons/*.dashicon`) into the installed
  icon theme, hicolor's PNGs, with resvg as the Metal host draws them; `spin/build-rpms` runs it, nothing ships it.
- `crates/dashi-term` - the terminal engine on libghostty-vt; a Cargo workspace of its own
  (its own `Cargo.lock`), checked like the others.
- `packages/shell` - `@dashi/shell`: session supervisor (`src/session.ts`), shell
  (`src/main.tsx`), system services, first-party apps (`apps/*`, on `apps/kit`),
  and Dashi's Helium extension (`browser-extension/`, docs/actions.md "Websites").
- `packages/greeter` - `@dashi/greeter`: the login screen, greetd's greeter.
- `packages/ui` - `@dashios/ui`: Dashi's own components and palettes.
- `packages/sdk` - `@dashios/sdk`: Dashi’s SDK (applets, launcher extensions, widgets,
  packages, signatures, the `dashi-applet` CLI; `docs/applets.md`).
- `packages/schema` - `@dashios/schema`: the one parser for outside data (a shape is
  the parser, the type and a JSON Schema; `docs/conventions.md`, "TypeScript").
- `session/` - `dashi-session`, `dashi-greeter`, `dashi-mcp`, `dashi-agent` (the agent sandbox), `dashi-browser-host`, `dashi-dialog`, `dashi-applet`, session target, portal/mime config.
- `spin/` - packaging and image files, by package.
- `vm/` - the development VM (`vm/vm`).
- `docs/` - architecture, compositor, IPC, and convention docs.
- `data/` - the hardware model database (`data/models/`) and captured fixtures (`data/fixtures/`).
- `scripts/` - the hard-rule checks behind `bun run check`, and their lists (`scripts/lists/`);
  `tools/check-repo`; `.githooks/pre-push`; CI in `.github/workflows/check.yml`.

## Commands

- Install dependencies: `bun install` (at the root. Checks and RPM builds also need `../mirin`)
- Every check: `bun run check` (what CI runs); the quick ones: `bun run check:fast`.
  Pre-push hook: `git config core.hooksPath .githooks` once per checkout.
- Typecheck: `bun run typecheck`
- Tests: `bun run test`
- Lint/format: `bun run fmt-lint` (fix: `bun run fmt-lint:fix`)
- Rust: `cargo build --workspace`, `cargo clippy --workspace --all-targets -- -D warnings`,
  `cargo fmt --all --check`, `cargo test --workspace`; the same three in `crates/dashi-term`
  (its own workspace)
- Metal host (in mirin): `cd ../mirin/crates/mirin-metal && cargo build --release --bin mirin-metal-host`
- Packages: `spin/build-rpms [package...|all]` on the laptop (set up with
  `sudo dnf builddep spin/rpm/*.spec`; no VM needed), from a clean HEAD; RPMs in
  `~/rpmbuild/RPMS`. Publish: `spin/copr-publish` (the pejedev/dashi COPR).
- VM: `vm/vm desktop` (boot), `vm/vm ssh` (shell in, user `dashi`), `vm/vm screenshot`,
  `vm/vm stop`; `vm/vm install` and `vm/vm live` boot an image. The VM sees
  `~/Developer` at `/home/dashi/Developer`.
- VM checkout runs (`DASHI_VM_PASSWORD` for the guest's sudo): `vm/vm checkout-greeter on`
  (greetd with this checkout's login screen; pick "Dashi (checkout)" there for this
  checkout's session), `vm/vm checkout-session on` (SDDM autologin into it instead).
- Drive the VM through Dashi's own agent integration (dogfood it): `vm/agent`
  speaks MCP to the VM session's `dashi-mcp` over ssh (`vm/vm mcp`), the server
  any agent uses: `vm/agent screenshot [PNG]`, `vm/agent call TOOL JSON`
  (`launch_app`, `click`, `type_text`, `press_keys`, `record_screen`, …),
  `vm/agent batch -` for several calls; `vm/agent pointer X Y [right]` clicks the
  real pointer at a screenshot's pixels inside the session. A bare QMP click after
  a screenshot lands one menu bar item off: the agents' part of the mark is in the bar only
  while an agent is in sight (it called a tool in the last five minutes). `.mcp.json` offers the same server to
  Claude Code as `dashi-vm`. The first call of each kind asks for consent on the
  VM's screen; allow it there once ("Always Allow"). The sheet is blank in
  `vm/agent`'s own pictures and an agent's `click` never answers it: press its
  button with `vm/agent pointer X Y` (a one-permission sheet on the 1922×1201
  screen has Always Allow at 1020, 918 and Allow Once at 1218, 918), or see it
  first with the person's screenshot key (`vm/qmp.py vm/images/qmp.sock key
  shift-meta_l-3`, saved in the VM's `~/Pictures/Screenshots`). `vm/vm ipc METHOD JSON` sends one
  compositor request from outside the session: only the methods anyone may
  ask (`session`, `outputs`, `gpus`; docs/compositor-ipc.md, "Who may ask").
- Start the VM as its own user unit, so it outlives the shell that started it:
  `systemd-run --user --unit=dashi-vm --collect vm/vm desktop`.
- VM screenshots: QEMU reads the screen with `DASHI_VM_GPU=none`; with the default
  Venus GPU, `vm/vm screenshot` uses `vm/agent` (works mid-drag), else presses the
  shell's ⇧❖3 (needs a running session).

## Verification

- Start with the smallest relevant check, then broaden when shared contracts
  (IPC, `@dashios/ui`'s surface) or platform behavior are affected. Before you
  push: `bun run check` (or at least `bun run check:fast`).
- Docs-only changes: `git diff --check`.
- TypeScript: `bun run typecheck`, the relevant `bun run test`, `bun run fmt-lint`,
  and the hard-rule scripts (`docs/conventions.md`, "Verification").
- Rust: `cargo fmt --all --check`, clippy with `-D warnings`, build, tests;
  `crates/dashi-term` too.
- Compositor, shell, and UI behavior: check it in the VM.
- If a command cannot be run, record the reason and the remaining risk in the
  handoff.

## Git Rules

- Every merge that changes a library's shipped code or public manifest must
  include a version bump for that library. Update exact consumer pins and
  lockfiles together. Bump affected dependents when their shipped pins change.
  Keep prereleases on their prerelease line. After a merge into
  `main` (only there, D1828), CI publishes the library versions npm lacks
  under `next` once checks pass. Stable releases need separate approval.
- Branch from `main` and keep related work on the same branch.
- Target pull requests at `main`. Merge each approved PR into `main` once
  its required checks pass. Commit at logical checkpoints.
- Push branches as you go. Open a PR when asked.
- Never force-push, amend, rebase, squash, reset, or discard shared/user changes
  unless explicitly requested.
- The working tree may be dirty. Preserve unrelated changes and work with them.
