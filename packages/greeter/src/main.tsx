/**
 * dashi-greeter: Dashi's login screen. greetd runs it (through
 * session/dashi-greeter, inside dashi-comp); it shows the login form on one
 * screen and a backdrop on each other one (stage.ts), logs the
 * person in through greetd, then ends its compositor so greetd can start
 * their session.
 *
 *   GREETD_SOCK=… WAYLAND_DISPLAY=… bun src/main.tsx
 */

import { hostTextAntialiasing, TextSelectionLook } from "@dashios/ui";
import { type NativeHostTransport, render, spawnNativeHost } from "@mirinjs/metal";
import { LoginAccess } from "./access.ts";
import { BatteryWatch } from "./battery.ts";
import { noteHost } from "./display.ts";
import { connectGreetd, Login, type LoginState } from "./greetd/index.ts";
import { recall, remember } from "./memory.ts";
import { metalHost } from "./paths.ts";
import { power } from "./power.ts";
import { type ScreenWatch, watchScreens } from "./screens.ts";
import { loadSessions } from "./sessions.ts";
import { SignIn } from "./sign-in.ts";
import { type Show, Stage } from "./stage.ts";
import { loadUsers } from "./users.ts";
import { Backdrop, Greeter } from "./view.tsx";
import { Weather } from "./weather.ts";

process.on("unhandledRejection", (reason) => console.error("dashi-greeter: unhandled rejection:", reason));

/** How long the form waits for the compositor to name the screens; how long "Starting…" shows before the greeter ends. */
const FORM_WAIT_MS = 1500;
const CLOSE_AFTER_MS = 400;

const users = loadUsers();
const sessions = loadSessions();
const last = recall();
const session = sessions.find((each) => each.id === last.session) ?? sessions[0];
if (!session) {
  console.error("dashi-greeter: no Wayland sessions are installed");
  process.exit(1);
}
const user = users.find((each) => each.name === last.user) ?? users[0] ?? null;

const greetd = await connectGreetd();
const login: Login = new Login(greetd, (state: LoginState) => {
  signIn.heard(state);
  if (state.kind === "started") finish();
});
const signIn = new SignIn({ users, sessions, user, session, login });
const access = new LoginAccess().connect();
const weather = new Weather();
const battery = new BatteryWatch();
const stops = [weather.start(), battery.start()];

/** A full-screen surface on `output`, the keyboard's when it is the form. */
function surfaceOn(output: string | undefined, isForm: boolean): NativeHostTransport {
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
      keyboard: isForm ? "exclusive" : "none",
      namespace: isForm ? "dashi-greeter" : "dashi-greeter-backdrop",
      ...(output === undefined ? {} : { output }),
    },
    // What a screen reader calls it (`MIRIN_METAL_APP_NAME`); a host from before ignores it.
    env: { MIRIN_METAL_APP_NAME: "Dashi" },
  });
  // Its protocol line says whether the clock may be Inter Display's.
  noteHost(host);
  return host;
}

const show: Show = (what, output) => {
  const host = surfaceOn(output, what === "form");
  const root = render(
    <TextSelectionLook>
      {what === "form" ? (
        <Greeter users={users} sessions={sessions} signIn={signIn} access={access} weather={weather} battery={battery} onPower={power} />
      ) : (
        <Backdrop signIn={signIn} access={access} />
      )}
    </TextSelectionLook>,
    host,
  );
  return {
    output,
    close: () => {
      root.unmount();
      host.close();
    },
  };
};

const stage = new Stage(show);
const screens: ScreenWatch | null = await watchScreens({ onScreens: (now) => stage.arrange(now), glass: access.glass() }).catch((error) => {
  console.error("dashi-greeter: no screens from the compositor:", error);
  return null;
});
access.subscribe(() => screens?.glass(access.glass()));
setTimeout(() => stage.openAnyway(), FORM_WAIT_MS);

/** In: remember who, close up, and end the compositor so greetd starts the session. */
function finish(): void {
  const { user, session } = signIn.get();
  remember({ user: user?.name ?? null, session: session.id });
  greetd.close();
  screens?.stop();
  for (const stop of stops) stop();
  setTimeout(() => {
    stage.close();
    const compositor = Number(process.env.DASHI_GREETER_COMPOSITOR);
    if (Number.isInteger(compositor) && compositor > 1) process.kill(compositor, "SIGTERM");
    process.exit(0);
  }, CLOSE_AFTER_MS);
}
