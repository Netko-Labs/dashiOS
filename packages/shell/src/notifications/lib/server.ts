/**
 * `org.freedesktop.Notifications` at `/org/freedesktop/Notifications`, the
 * desktop notification spec (1.2), on the session bus. Apps' `Notify` calls
 * land in the store; the store's closings and invoked actions go back out as
 * `NotificationClosed` and `ActionInvoked`.
 *
 * Capabilities are what the banners do: a body, action buttons, static
 * icons, a list kept across restarts, sounds, and KDE's `inline-reply`
 * (an `inline-reply` action draws a reply field; the answer goes out as
 * `NotificationReplied`). A picture sent as pixels (`image-data`) is saved
 * small (picture.ts) and shown as a thumbnail. Markup in a body is reduced to
 * plain text, so `body-markup` is not claimed.
 */

import { int, maybe } from "@dashios/schema";
import { type ConnectOptions, DBusConnection, type InterfaceSpec, NameFlags, nameHasOwner, requestName } from "../../shared/dbus/index.ts";
import type { NotificationStore } from "../store.ts";
import { CloseReason } from "../types.ts";
import { parseNotify } from "./parse.ts";
import { savePicture } from "./picture.ts";

export const SERVICE = "org.freedesktop.Notifications";
export const OBJECT_PATH = "/org/freedesktop/Notifications";

export const CAPABILITIES = ["body", "actions", "icon-static", "persistence", "sound", "inline-reply"] as const;
/** A notification id on the wire (`u`). */
const UINT32 = int({ min: 0, max: 4_294_967_295 });
/** name, vendor, version, spec version */
export const SERVER_INFORMATION = ["Dashi", "Dashi", "0.1", "1.2"] as const;

export function notificationsInterface(store: NotificationStore): InterfaceSpec {
  return {
    name: SERVICE,
    methods: {
      GetCapabilities: { out: "as", handler: () => [...CAPABILITIES] },
      Notify: {
        in: "susssasa{sv}i",
        out: "u",
        handler: (args, call) => {
          const { replacesId, input, picture } = parseNotify(args);
          const saved = picture ? savePicture(picture) : "";
          return store.notify(saved ? { ...input, imagePath: saved } : input, replacesId, call.sender ?? "");
        },
      },
      // A notification that is already gone is not an error: the app asked for it to be gone.
      CloseNotification: {
        in: "u",
        handler: ([id]) => {
          const closed = maybe(UINT32, id);
          if (closed !== null) store.close(closed, CloseReason.closedByApp);
        },
      },
      GetServerInformation: { out: "ssss", handler: () => [...SERVER_INFORMATION] },
    },
    signals: { NotificationClosed: "uu", ActionInvoked: "us", NotificationReplied: "us" },
  };
}

export interface NotificationsService {
  close(): void;
}

/**
 * Claim the notification name on the bus and serve it. Resolves to null, after
 * saying why, when there is no bus or another notification daemon owns the
 * name: the shell goes on without notifications.
 */
export async function serveNotifications(store: NotificationStore, options: ConnectOptions = {}): Promise<NotificationsService | null> {
  let connection: DBusConnection;
  try {
    connection = await DBusConnection.connect(options);
  } catch (error) {
    console.error("dashi-shell: notifications are off, no session bus:", error instanceof Error ? error.message : error);
    return null;
  }
  const object = connection.export(OBJECT_PATH, [notificationsInterface(store)]);
  const stopEvents = store.onEvent((event) => {
    if (connection.closed) return;
    if (event.type === "closed") object.emit(SERVICE, "NotificationClosed", event.id, event.reason);
    else if (event.type === "action") object.emit(SERVICE, "ActionInvoked", event.id, event.key);
    else if (event.type === "replied") object.emit(SERVICE, "NotificationReplied", event.id, event.text);
  });
  // A click in the center asks whether the app that sent a notification is still on the bus.
  store.setPresence((sender) => (sender === "" || connection.closed ? Promise.resolve(false) : nameHasOwner(connection, sender)));
  const stop = () => {
    stopEvents();
    store.setPresence(null);
    connection.close();
  };
  try {
    // Never queue: another daemon that has the name keeps it.
    const result = await requestName(connection, SERVICE, NameFlags.doNotQueue);
    if (result !== "primary" && result !== "already-owner") {
      console.error(`dashi-shell: notifications are off, ${SERVICE} is already owned on this bus`);
      stop();
      return null;
    }
  } catch (error) {
    console.error("dashi-shell: notifications are off, could not take the name:", error instanceof Error ? error.message : error);
    stop();
    return null;
  }
  connection.onClose((error) => {
    stopEvents();
    store.setPresence(null);
    if (error) console.error("dashi-shell: the notification service lost its bus connection:", error.message);
  });
  return { close: stop };
}
