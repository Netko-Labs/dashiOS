# DashiOs

DashiOs is an open-source Fedora-based operating system with its own Wayland desktop,
native apps and a keyboard-driven Launcher. Tap **Super + Space** to find a
window or run a command. With Voice enabled, hold the same keys to talk to
Dashi while you work. You can dictate offline or give an optional AI agent
permission to work across your apps.

**DashiOs 1.0.0 “Yuzu” is in development.** [Join the wishlist](https://dashios.dev/#join)
to hear when it’s ready to try.

[Desktop tour](https://dashios.dev/) · [Hear Dashi](https://dashios.dev/#voice) · [Feature inventory](docs/desktop-features.md) · [Architecture](docs/architecture.md) · [Contributing](#contributing)

[![DashiOs Notes showing a sketch walk checklist on the Orchard desktop](site/screens/orchard-notes.webp)](https://dashios.dev/#apps)

*Notes on a Yuzu development build, captured in a VM with sample content.*

## Talk to Dashi

[Try the Voice examples in English or Spanish](https://dashios.dev/#voice).
The demos use scripted audio and sample data. They leave your microphone,
accounts and saved passwords alone.

- **Compare trains.** Ask for direct trains from Kyoto to Tokyo after five.
  Follow up with “Open the cheaper one. When does it arrive?”
- **Sign in and fill a form.** Approve or decline a saved login. In DashiOs,
  Dashi checks the site and fills the [saved password][sign-in] without showing
  it to the agent. Watch it select a window seat and stop before payment.
- **Play chess against the computer.** Follow the opening on the board. When a
  knight attacks your queen, choose a spoken move to retreat or deliver checkmate.

On the desktop, **Edge light** highlights your words in gold and Dashi’s
reply in blue. You can keep typing in your app while Dashi speaks.

- **Ask a follow-up.** Hold **Super + Space** to talk, then release to send.
  With **Listen again** on, you have six seconds to start your next question
  hands-free.
- **Change direction.** Interrupt a reply to ask another question, type a
  message or open history to revisit the last 20 entries. Pause closes the
  microphone and drops an unfinished question. Resume keeps the conversation.
- **Write in your app.** Double-tap the dictation key to dictate hands-free.
  The pencil control lets you dictate during a reply. Dashi continues speaking
  when you finish.

See [Edge light controls][edge] for the full set of conversation controls.

[sign-in]: https://github.com/Netko-Labs/dashiOS/blob/edaa1b20caa03f9e8879f29accc61da5a6f8c2c9/docs/secrets.md#signing-in-codes-your-turn
[edge]: https://github.com/Netko-Labs/dashiOS/blob/4280c5d854f55760ff127ffa211252fc6745dd5d/docs/voice.md#edge-light-on-the-desktop

## A few things to try

| What you want to do | How it works in DashiOs |
| --- | --- |
| Bring a window to you | Tap **Super**, type **Notes** and press **Alt + Enter** to bring the open window to this desktop. **Enter** takes you to the window instead. |
| Find an app command | With a photo open in Preview, search for **Rotate Left** in Launcher. Open the actions menu with **Super + K** to assign a shortcut. |
| Dictate a checklist | Download a speech model once. In Notes, hold your dictation key and say “First, sketch the moon. Second, mix the ink. Third, pull a print.” Dashi numbers the steps. |
| Ask about your work | Type “What should I bring to Saturday’s print workshop?” and press **Tab**. With permission, Dashi can look up the answer in Notes. |
| Hand off a task | Ask Dashi to add the workshop to Calendar with a reminder. Press **Super + Enter** while the agent works to continue in the background. Review progress from the menu bar. |

### Native apps and the desktop

Files, Notes, Calendar, Preview, Text Editor, Calculator, Terminal, Activity Monitor
and Packages ship with the desktop. You can also run Wayland and X11 apps, and
install software from Flathub.

Search open windows, arrange them across desktops, paste earlier clipboard items
or expand a saved snippet. Each of the seven illustrated Yuzu wallpapers has a
static version and a live loop. [Explore the desktop](https://dashios.dev/#features)
to see how the Launcher, dictation and window controls work together.

### What stays on your device

Speech recognition and text-to-speech run locally once you download the models.
You can use the desktop with Voice and agents turned off. If you select a hosted
provider for corrections or agent work, it receives the text needed for that request.

An agent can use supported [native apps](https://dashios.dev/#apps) and a
[connected browser](https://dashios.dev/#browser). Choose which actions to allow,
limit access to a period such as 15 minutes and stop a task from the menu bar.
The [feature inventory](docs/desktop-features.md) distinguishes recorded workflows
from illustrative examples and lists the requirements for each integration.

## How DashiOs works

The Rust compositor renders frames and routes input. The TypeScript shell decides
where windows go, which shortcuts run and when to ask for permission. Apps describe
their interfaces in React, and [mirin Metal](https://github.com/Netko-Labs/mirin)
draws the native surfaces.

The [action registry](docs/actions.md) connects these pieces. An app command
gets a `dashi://` address. Launcher can find that command, a keyboard shortcut
can invoke it and an agent can request it through the Model Context Protocol
(MCP) when the command is available to agents. The registry records which
permissions and confirmations the command needs.

| Area | Start here |
| --- | --- |
| Wayland compositor, input and Xwayland | [dashi-comp](crates/dashi-comp/) · [Compositor guide](docs/compositor.md) · [IPC protocol](docs/compositor-ipc.md) |
| Session, desktop and apps | [Shell](packages/shell/) · [Native apps](packages/shell/apps/) · [Login](packages/greeter/) · [Session files](session/) |
| Native UI and extensions | [UI kit](packages/ui/) · [SDK](packages/sdk/) · [Applets](docs/applets.md) · [Launcher extensions](docs/launcher-extensions.md) |
| Data validation and JSON Schema | [Schema library](packages/schema/) |
| Local services | [Speech](docs/voice.md) · [Dictation](docs/dictation-rewrite.md) · [Secrets](docs/secrets.md) · [Hardware](docs/hardware.md) |
| Building and running the OS | [Packaging](spin/) · [Development VM](vm/) · [CI build dependencies](.github/workflows/check.yml) |
| Website and wishlist | [Landing page](site/) · [Cloudflare Worker](scripts/site-worker.ts) · [Deployment guide](docs/website.md) |

## Build an applet

With Bun installed, start from the [Dashi SDK](https://www.npmjs.com/package/@dashios/sdk)
and [UI kit](https://www.npmjs.com/package/@dashios/ui). The SDK also uses
[Dashi Schema](https://www.npmjs.com/package/@dashios/schema), which you can
install independently for data validation.

```sh
bunx --package @dashios/sdk@next dashi-applet new weather
cd weather
bun install
bun run dashi-applet check
bun run pack
```

Run `bun run dev` in a Dashi session to see the sample in the menu bar.
See [the applet guide](docs/applets.md#the-dev-loop) for local library development.

## Contributing

Start with the [architecture](docs/architecture.md) and [coding conventions](docs/conventions.md).
See the [historical plans and design reviews](tasks/todo.md) and [0.1.0 recovery notes](RECOVERY.md).
For desktop development, use a Linux environment with Rust, Bun and the native
libraries listed in the [CI workflow](.github/workflows/check.yml). Keep the
`mirin` checkout next to `dashiOS`. CI uses the corresponding mirin feature
branch when available and otherwise reads [the fallback branch](.mirin-branch).

From the repository root, with the sibling checkout in place, run the quick checks
and the tests for the area you are changing.

```sh
bun install
bun run check:fast
bun run test
```

Use `bun run check` for the full CI suite. With an installed development VM,
`vm/vm desktop` boots the session, `vm/vm screenshot` captures it and
`vm/vm stop` shuts it down. Include the build, steps to reproduce and relevant
screenshots when [reporting an issue](https://github.com/Netko-Labs/dashiOS/issues).

### Work on the website

Run `bun run site` and open [localhost](http://127.0.0.1:3000/).
The preview uses local SQLite. Production runs on Cloudflare Workers and D1.
See the [website guide](docs/website.md) for local Worker tests, migrations and deployment.

## License

DashiOs is available under the [MIT license](LICENSE). See the
[third-party notices](THIRD-PARTY-NOTICES.md) for bundled components.
