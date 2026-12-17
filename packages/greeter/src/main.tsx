/**
 * dashi-greeter: Dashi's login screen. greetd runs it (through
 * session/dashi-greeter, inside dashi-comp); it shows the login form over the
 * main screen and a backdrop over each other one (screens.ts), logs the
 * person in through greetd, then ends its compositor so greetd can start
 * their session.
 *
 *   GREETD_SOCK=… WAYLAND_DISPLAY=… bun src/main.tsx
 */

import { hostTextAntialiasing, TextSelectionLook } from "@dashi/ui";
import { type NativeHostTransport, render, spawnNativeHost } from "@mirinjs/metal";
import type { ReactElement } from "react";
import { LoginAccess } from "./access.ts";
import { noteHost } from "./display.ts";
import { connectGreetd, Login, type LoginState } from "./greetd/index.ts";
import { recall, remember } from "./memory.ts";
import { metalHost } from "./paths.ts";
import { power } from "./power.ts";
import { formMove, mainScreen, type Screen, watchScreens } from "./screens.ts";
import { commandFor, loadSessions } from "./sessions.ts";
import type { LoginStore } from "./sign-in.ts";
import { isTv, TV_TEXT_SIZE } from "./tv.ts";
import { loadUsers } from "./users.ts";
import { Backdrop, Greeter } from "./view.tsx";

process.on("unhandledRejection", (reason) => console.error("dashi-greeter: unhandled rejection:", reason));

const users = loadUsers();
const sessions = loadSessions();
const last = recall();
const initialSession = sessions.find((s) => s.id === last.session) ?? sessions[0];
if (!initialSession) {
  console.error("dashi-greeter: no Wayland sessions are installed");
  process.exit(1);
}
const initialUser = users.find((u) => u.name === last.user) ?? (users.length === 1 ? (users[0] ?? null) : null);

const greetd = await connectGreetd();
const listeners = new Set<() => void>();
let chosen = { user: initialUser?.name ?? null, session: initialSession.id };
const login = new Login(greetd, (state: LoginState) => {
  for (const listener of listeners) listener();
  if (state.kind === "started") finish();
});

const store: LoginStore = {
  subscribe: (listener) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  get: () => login.current,
  begin: (user, session) => {
    chosen = { user: user.name, session: session.id };
    login.begin(user.name, commandFor(session)).catch((error) => console.error("dashi-greeter: login:", error));
  },
  choose: (session) => {
    chosen = { ...chosen, session: session.id };
    login.choose(commandFor(session));
  },
  answer: (text) => void login.answer(text).catch((error) => console.error("dashi-greeter: login:", error)),
};

/** A full-screen surface on `output` (undefined: the compositor's choice), the keyboard's when `keyboard`. */
function surfaceOn(output: string | undefined, keyboard: boolean): NativeHostTransport {
  const host = spawnNativeHost(metalHost(), {
    title: "Login",
    appId: "dev.dashi.greeter",
    // Grays, or what the environment opted in to (D142).
    textAntialiasing: hostTextAntialiasing(),
    surface: {
      role: "layer",
      layer: "overlay",
      anchor: ["top", "bottom", "left", "right"],
      exclusiveZone: -1,
      keyboard: keyboard ? "exclusive" : "none",
      namespace: keyboard ? "dashi-greeter" : "dashi-greeter-backdrop",
      ...(output === undefined ? {} : { output }),
    },
    // What a screen reader calls it (`MIRIN_METAL_APP_NAME`); a host from before ignores it.
    env: { MIRIN_METAL_APP_NAME: "Dashi" },
  });
  // Its protocol line says whether the clock may be Inter Display ExtraLight.
  noteHost(host);
  return host;
}

const tv = isTv();
// Accessibility's bead (D1164): what it turns on is the login screen's own, for as long as it shows.
const access = new LoginAccess(tv ? TV_TEXT_SIZE : undefined).connect();
const signIn = { users, initialUser, initialSession, login: store };
const greeter = tv ? await tvGreeter() : <Greeter {...signIn} sessions={sessions} onPower={power} access={access} />;

/** The TV's form, loaded only there: a desktop's login screen has no use for it. */
async function tvGreeter(): Promise<ReactElement> {
  const [{ TvGreeter }, { connectHome }] = await Promise.all([import("./tv-view.tsx"), import("@dashi/home")]);
  return <TvGreeter {...signIn} home={connectHome()} onPower={power} access={access} />;
}

/** A surface and the tree on it; closing ends the host. */
interface Shown {
  output: string | undefined;
  close(): void;
}
function show(element: ReactElement, output: string | undefined, keyboard: boolean): Shown {
  const host = surfaceOn(output, keyboard);
  const root = render(<TextSelectionLook>{element}</TextSelectionLook>, host);
  return {
    output,
    close: () => {
      root.unmount();
      host.close();
    },
  };
}

/** How long the form waits for the compositor to name the main screen; how long "Starting…" shows before the greeter ends. */
const FORM_WAIT_MS = 1500;
const CLOSE_AFTER_MS = 400;

// The login form goes on the main screen; the compositor is asked which that
// is, for a moment, before the form opens wherever the compositor puts it.
let form: Shown | null = null;
const backdrops = new Map<string, Shown>();

/** The compositor said which screens there are, even that there are none. */
let told = false;

function arrange(screens: Screen[]): void {
  told = true;
  const main = mainScreen(screens);
  const move = formMove(form, screens);
  if (move !== "stay") {
    form?.close();
    form = move === "open" ? show(greeter, main, true) : null;
  }
  const others = new Set(screens.map((screen) => screen.name).filter((name) => name !== main));
  for (const [name, backdrop] of backdrops) {
    if (others.has(name)) continue;
    backdrop.close();
    backdrops.delete(name);
  }
  for (const name of others) {
    if (!backdrops.has(name)) backdrops.set(name, show(<Backdrop />, name, false));
  }
}
const stopScreens = await watchScreens(arrange).catch((error) => {
  console.error("dashi-greeter: no screens from the compositor:", error);
  return () => {};
});
setTimeout(() => {
  if (!told && form === null) form = show(greeter, undefined, true);
}, FORM_WAIT_MS);

/** In: remember who, close up, and end the compositor so greetd starts the session. */
function finish(): void {
  remember(chosen);
  greetd.close();
  stopScreens();
  setTimeout(() => {
    form?.close();
    for (const backdrop of backdrops.values()) backdrop.close();
    const compositor = Number(process.env.DASHI_GREETER_COMPOSITOR);
    if (Number.isInteger(compositor) && compositor > 1) process.kill(compositor, "SIGTERM");
    process.exit(0);
  }, CLOSE_AFTER_MS);
}
