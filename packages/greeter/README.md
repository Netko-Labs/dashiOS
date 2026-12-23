# @dashi/greeter

Dashi's login screen. greetd runs it through `session/dashi-greeter`, inside
`dashi-comp`; it draws `@dashios/ui`'s `LoginScreen` with mirin Metal, on one
layer-shell surface over the whole screen, in two steps (docs/design.html
LK-13): at rest, then signing in. A connected screen has it before the
laptop's own; the others show `LoginBackdrop`, the wallpaper alone.

- `src/greetd/`: greetd's IPC (`protocol.ts`), a connection (`client.ts`),
  and the login flow (`login.ts`): open a session, answer PAM, start the
  chosen session. The password goes to greetd and nowhere else.
- `src/users.ts`, `src/sessions.ts`: who can log in (`/etc/passwd`, regular
  ids, a login shell) and what can start (`wayland-sessions`, Dashi's first).
- `src/memory.ts`: the last user and session, in the greeter's state folder.
- `src/sign-in.ts`: the step, who is chosen and what is typed. PAM is asked
  about a person only once a character is typed or Return is pressed, so
  looking through the people never logs anyone in.
- `src/screens.ts`, `src/stage.ts`: the compositor's screens, and which one
  has the form. It moves with the step, the person and the password.
- `src/weather.ts`, `src/battery.ts`, `src/cards.ts`: the cards at rest. The
  weather is Open-Meteo's for the time zone's city, kept beside `last.json`.
- `src/access.ts`: the Accessibility menu's choices, for this screen only.
- `src/view.tsx`, `src/main.tsx`: the screen and the process.

Once the session is chosen, the greeter ends its compositor
(`DASHI_GREETER_COMPOSITOR`) so greetd can start it.

```sh
bun test                      # protocol, login flow, parsers
vm/vm checkout-greeter on     # the VM logs in through this checkout's greeter
```
