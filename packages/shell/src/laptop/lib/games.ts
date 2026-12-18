/** The two signals for Automatic's optional gaming mode. No process scans,
 * no title matching and no waking GameMode to ask whether it is running. */

import type { Compositor } from "../../compositor/index.ts";
import type { ModeStore } from "../../power/index.ts";
import type { SettingsStore } from "../../settings-app/store.ts";
import { BUS_NAME, BUS_PATH, BusLink, DBusConnection, getAllProperties, getNameOwner, onPropertiesChanged } from "../../shared/dbus/index.ts";

const SERVICE = "com.feralinteractive.GameMode";
const TARGET = { destination: SERVICE, path: "/com/feralinteractive/GameMode", interface: SERVICE };

export function steamGame(appId: string): boolean {
  return /^steam_app_[1-9][0-9]*$/i.test(appId);
}

type Report = (playing: boolean) => void;
type Follow = (report: Report) => () => void;

/** Either source can outlive the other, including a second game still running. */
export function watchGames(windows: Follow, clients: Follow, report: Report): () => void {
  let steam = false;
  let registered = false;
  const stopSteam = windows((active) => {
    steam = active;
    report(steam || registered);
  });
  const stopClients = clients((active) => {
    registered = active;
    report(steam || registered);
  });
  return () => {
    stopSteam();
    stopClients();
    report(false);
  };
}

function steamWindows(compositor: Compositor | null, report: Report): () => void {
  let generation = 0;
  if (!compositor) return () => {};
  const refresh = () => {
    const request = ++generation;
    void compositor
      .windows()
      .then((windows) => {
        if (generation === request) report(windows.some((window) => steamGame(window.appId)));
      })
      .catch(() => {});
  };
  const stop = compositor.on((event) => {
    if (event.event === "window-opened" || event.event === "window-closed") refresh();
  });
  refresh();
  return () => {
    generation++;
    stop();
  };
}

function gameMode(report: Report): () => void {
  const link = new BusLink(() => DBusConnection.connect({ bus: "session" }));
  let stopped = false;
  link.onConnect(async (bus) => {
    let version = 0;
    const publish = (count: unknown) => {
      if (!stopped && !bus.closed) report(typeof count === "number" && count > 0);
    };
    const read = async () => {
      const request = ++version;
      // A unique name cannot launch the daemon if it exits between these calls.
      const owner = await getNameOwner(bus, SERVICE).catch(() => null);
      const values = owner ? await getAllProperties(bus, { ...TARGET, destination: owner }).catch(() => null) : null;
      if (version === request) publish(values?.get("ClientCount"));
    };
    bus.onClose(() => {
      if (!stopped) report(false);
    });
    await bus.subscribe(
      { type: "signal", sender: BUS_NAME, path: BUS_PATH, interface: BUS_NAME, member: "NameOwnerChanged", args: { 0: SERVICE } },
      () => void read(),
    );
    await onPropertiesChanged(bus, TARGET, (changed) => {
      if (changed.has("ClientCount")) {
        version++;
        publish(changed.get("ClientCount"));
      } else void read();
    });
    await read();
  });
  return () => {
    stopped = true;
    link.close();
  };
}

export function followGames(compositor: Compositor | null, settings: SettingsStore, modes: ModeStore): () => void {
  let stop: (() => void) | undefined;
  const sync = () => {
    if (settings.getSnapshot().data.power.boostGames) {
      stop ??= watchGames(
        (report) => steamWindows(compositor, report),
        gameMode,
        (active) => modes.setGaming(active),
      );
    } else {
      stop?.();
      stop = undefined;
    }
  };
  const unsubscribe = settings.subscribe(sync);
  sync();
  return () => {
    unsubscribe();
    stop?.();
  };
}
