/**
 * The shell's side of the portal (protocol.ts) and org.freedesktop.ScreenSaver,
 * on one session-bus connection: holds (inhibit/), sheets (sheets.ts), and
 * web apps for the Dock (launchers.ts). Whoever leaves the bus lets go of
 * what it held, so an app (or a portal) that dies stops keeping the
 * computer awake. Without a session bus, it says so and the shell goes on.
 */

import { type Hold, type InhibitStore, SCREENSAVER, SCREENSAVER_PATHS, type ScreenSaverHost, screenSaverInterface } from "../inhibit/index.ts";
import {
  BUS_NAME,
  BUS_PATH,
  type ConnectOptions,
  DBusConnection,
  DBusError,
  ERRORS,
  getNameOwner,
  type InterfaceSpec,
  NameFlags,
  nameHasOwner,
  requestName,
} from "../shared/dbus/index.ts";
import { PORTAL_BACKEND, PORTAL_HOST, SHELL_NAME, SHELL_PATH } from "../shared/portal-host/index.ts";

export interface PortalHostDeps {
  store: InhibitStore;
  screenSaver: Omit<ScreenSaverHost, "store">;
  /** A portal dialog titled `title` is coming for `parent`; false when the handle is not one. */
  expectSheet(title: string, parent: string): boolean;
  /** Pin the launcher `appId` installs next. */
  addToDock(appId: string, name: string): void;
  /** The apps' holds the shell before this one kept (inhibit/kept.ts): taken back for callers still on the bus. */
  kept?: readonly Hold[];
}

export interface PortalHost {
  /** Tell ScreenSaver callers the lock screen came or went. */
  lockChanged(locked: boolean): void;
  /** Serve more interfaces under `dev.dashi.Shell` (the action registry's, actions/dbus.ts). */
  serve(path: string, interfaces: readonly InterfaceSpec[]): void;
  close(): void;
}

export function portalHostInterface(deps: PortalHostDeps, isPortal: (sender: string | undefined) => Promise<boolean>): InterfaceSpec {
  const fromPortal = async (sender: string | undefined) => {
    if (!(await isPortal(sender))) throw new DBusError(ERRORS.accessDenied, "only dashi-portal may ask that");
  };
  return {
    name: PORTAL_HOST,
    methods: {
      Inhibit: {
        in: "ssu",
        out: "u",
        handler: ([appId, reason, flags], call) => {
          if (!call.sender) throw new DBusError(ERRORS.accessDenied, "no caller");
          const id = deps.store.add({ owner: call.sender, appId: String(appId), reason: String(reason), flags: Number(flags), via: "portal" });
          if (id === null) throw new DBusError(ERRORS.limitsExceeded, "too many holds from one caller");
          return id;
        },
      },
      Uninhibit: {
        in: "u",
        handler: ([id], call) => {
          if (call.sender) deps.store.release(Number(id), call.sender);
        },
      },
      ExpectSheet: {
        in: "ss",
        out: "b",
        handler: async ([title, parent], call) => {
          await fromPortal(call.sender);
          return deps.expectSheet(String(title), String(parent));
        },
      },
      AddToDock: {
        in: "ss",
        handler: async ([appId, name], call) => {
          await fromPortal(call.sender);
          deps.addToDock(String(appId), String(name));
        },
      },
    },
  };
}

/** The holds of a shell before this one, for callers still on the bus (once NameOwnerChanged is followed, so none slips by). */
async function takeBack(connection: DBusConnection, deps: PortalHostDeps): Promise<void> {
  const kept = deps.kept ?? [];
  if (kept.length === 0) return;
  const owners = [...new Set(kept.map((hold) => hold.owner))];
  const alive = new Set<string>();
  await Promise.all(owners.map(async (owner) => (await nameHasOwner(connection, owner).catch(() => false)) && alive.add(owner)));
  const back = kept.filter((hold) => alive.has(hold.owner));
  deps.store.restore(back);
  console.error(`dashi-shell: keep awake: ${back.length} of ${kept.length} apps' holds back after the shell restarted`);
}

export async function startPortalHost(deps: PortalHostDeps, options: ConnectOptions = {}): Promise<PortalHost | null> {
  let connection: DBusConnection;
  try {
    connection = await DBusConnection.connect(options);
  } catch (error) {
    console.error("dashi-shell: no keep-awake or portal host, no session bus:", error instanceof Error ? error.message : error);
    return null;
  }
  // dashi-portal owns its name on one connection and calls the shell on another, so the
  // caller counts as the portal when it is the owner's own process.
  const pidOf = async (name: string): Promise<number | null> => {
    const [pid] = await connection
      .call({ destination: BUS_NAME, path: BUS_PATH, interface: BUS_NAME, member: "GetConnectionUnixProcessID", signature: "s", body: [name] })
      .catch(() => [null]);
    return typeof pid === "number" && Number.isInteger(pid) && pid > 0 ? pid : null;
  };
  const isPortal = async (sender: string | undefined) => {
    if (sender === undefined) return false;
    const owner = await getNameOwner(connection, PORTAL_BACKEND).catch(() => null);
    if (owner === null) return false;
    if (owner === sender) return true;
    const [ownerPid, senderPid] = await Promise.all([pidOf(owner), pidOf(sender)]);
    return ownerPid !== null && ownerPid === senderPid;
  };
  connection.export(SHELL_PATH, [portalHostInterface(deps, isPortal)]);
  const screenSaver = screenSaverInterface({ ...deps.screenSaver, store: deps.store });
  const exported = SCREENSAVER_PATHS.map((path) => connection.export(path, [screenSaver]));
  // Whoever leaves the bus lets go: an app that crashed mid-video, or the portal.
  await connection
    .subscribe({ type: "signal", sender: BUS_NAME, interface: BUS_NAME, member: "NameOwnerChanged" }, (message) => {
      const [name, , owner] = message.body;
      if (typeof name === "string" && name.startsWith(":") && owner === "") deps.store.releaseOwner(name);
    })
    .catch((error) => console.error("dashi-shell: holds will outlive the apps that die:", error instanceof Error ? error.message : error));
  await takeBack(connection, deps);
  for (const name of [SHELL_NAME, SCREENSAVER]) {
    const result = await requestName(connection, name, NameFlags.doNotQueue).catch(() => "exists" as const);
    if (result !== "primary" && result !== "already-owner") console.error(`dashi-shell: ${name} is owned by another program; it keeps it`);
  }
  connection.onClose((error) => {
    if (error) console.error("dashi-shell: the portal host lost its bus connection:", error.message);
  });
  return {
    lockChanged(locked) {
      if (connection.closed) return;
      for (const object of exported) object.emit(SCREENSAVER, "ActiveChanged", locked);
    },
    serve: (path, interfaces) => {
      if (!connection.closed) connection.export(path, interfaces);
    },
    close: () => connection.close(),
  };
}
