/**
 * Notifications for the shell: the store, the D-Bus server that fills it, the
 * banners that show it, and the list that shows the history (the area, opened
 * from the menu bar's clock). `startNotifications` wires the server, the
 * banners, the kept list and the sounds, and hands back the store.
 */

import { spawnShellHost } from "../shared/metal/index.ts";
import { playSound, soundFor } from "../shared/sounds/index.ts";
import { mayServeNotifications } from "../system/stand-in.ts";
import { keepPath, keptText, loadKept, saveKept } from "./lib/keep.ts";
import { prunePictures } from "./lib/picture.ts";
import { serveNotifications } from "./lib/server.ts";
import { type BannerMoreAt, BannerStack } from "./stack.tsx";
import { NotificationStore } from "./store.ts";

export interface Notifications {
  store: NotificationStore;
  close(): void;
}

export interface NotificationsOptions {
  /** Whether the shell may take the notification name on the session bus; defaults to the development-run gate (system/stand-in.ts). */
  serve?: boolean;
  /** The screen banners appear on, asked when the first of a run of banners arrives; the compositor's choice without it. */
  screen?: () => Promise<string | undefined>;
  /** Where the list is kept across restarts (lib/keep.ts); null keeps it in memory only (a development run, tests). */
  keep?: string | null;
  /** A banner's More was pressed: open its menu there (the menus' popover). */
  openMore?: (at: BannerMoreAt) => void;
}

/** How long the list waits after a change before it is written, so a burst is one write. */
const KEEP_WAIT_MS = 2_000;

/** Takes back the kept list and writes it again after each change; returns what stops it (writing what is due). */
function keepList(store: NotificationStore, path: string): () => void {
  prunePictures(Date.now());
  const kept = loadKept(path, Date.now());
  store.restore(kept.history, kept.apps);
  let timer: ReturnType<typeof setTimeout> | null = null;
  const write = () => {
    timer = null;
    const { history, apps } = store.getSnapshot();
    saveKept(path, keptText(history, apps, Date.now()));
  };
  const stop = store.subscribe(() => {
    timer ??= setTimeout(write, KEEP_WAIT_MS);
  });
  return () => {
    stop();
    if (timer) {
      clearTimeout(timer);
      write();
    }
  };
}

export function startNotifications(store = new NotificationStore(), options: NotificationsOptions = {}): Notifications {
  const stack = new BannerStack(store, (options) => spawnShellHost(options), undefined, options.screen, undefined, options.openMore);
  const stopBanners = stack.start();
  const serve = options.serve ?? mayServeNotifications(process.env);
  // A development run keeps nothing: the file is the person's own session's.
  const stopKeeping = options.keep === null || !serve ? () => {} : keepList(store, options.keep ?? keepPath());
  // The sound the person's choice for its app asks for (Settings › Notifications › Play a sound).
  const stopSounds = store.onEvent((event) => {
    if (event.type === "sound") playSound(soundFor(event.notification.sound));
  });
  let service: { close(): void } | null = null;
  let closed = false;
  // A development run does not take the name on the developer's own bus (their notifications
  // would land in a window of ours). The banners still show what the shell itself posts.
  if (serve) {
    // The bus may be slow or absent; the shell doesn't wait for it.
    serveNotifications(store)
      .then((started) => {
        if (closed) started?.close();
        else service = started;
      })
      .catch((error) => console.error("dashi-shell: notifications are off:", error));
  } else {
    console.error(
      "dashi-shell: not serving org.freedesktop.Notifications (this is a development run; DASHI_NOTIFICATIONS=1 serves it on the bus you point DBUS_SESSION_BUS_ADDRESS at)",
    );
  }
  return {
    store,
    close() {
      closed = true;
      service?.close();
      stopBanners();
      stopKeeping();
      stopSounds();
    },
  };
}
