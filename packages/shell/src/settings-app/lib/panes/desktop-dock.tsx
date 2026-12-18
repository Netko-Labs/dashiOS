/**
 * Desktop & Dock: how the Dock looks (the floating Dock or a taskbar across
 * the bottom), whether it hides until the pointer reaches the screen's
 * bottom edge, and whether it is shown at all. All of it is settings.json
 * `dock`, which the shell applies as it changes. Spaces' settings are here
 * too (settings.json `spaces.switchOnActivate`, and
 * `spaces.fullscreenDesktop`: a full-screen app gets a Desktop of its own;
 * `spaces.perScreen`: each screen has its own Desktops, a switch shown only
 * while there is more than one screen, D1640).
 */

import { useSyncExternalStore } from "react";
import { Caption, Group } from "../../../shared/cards/index.ts";
import { Page } from "../../ui.tsx";
import { Setting } from "../setting.tsx";

const NO_SCREENS = { subscribe: () => () => {}, count: () => 1 };

/** The screens there are (settings-app/screens.ts): the per-screen switch shows only with more than one. */
interface Screens {
  subscribe(listener: () => void): () => void;
  getSnapshot(): { screens: readonly unknown[] };
}

export function DesktopDockPane({ screens: store }: { screens?: Screens }) {
  const screens = useSyncExternalStore(store?.subscribe ?? NO_SCREENS.subscribe, () => store?.getSnapshot().screens.length ?? NO_SCREENS.count());
  return (
    <Page title="Dock & Taskbar">
      <Group testID="dock-settings">
        <Setting id="desktop-dock/show-dock" control="dock-visible" />
        <Setting id="desktop-dock/style" stack={false} control="dock-style" />
        <Setting id="desktop-dock/autohide" control="dock-autohide" />
        <Setting id="desktop-dock/magnify" control="dock-magnify" />
      </Group>
      <Caption keys="⌥❖D">Hiding is also in the Dock's right-click menu, and on</Caption>
      <Group testID="spaces-settings">
        <Setting id="desktop-dock/go-to-app-desktop" control="spaces-switch-on-activate" />
        <Setting id="desktop-dock/full-screen-desktop" control="spaces-fullscreen-desktop" />
        {screens > 1 ? <Setting id="desktop-dock/desktops-per-screen" control="spaces-per-screen" /> : null}
      </Group>
      <Caption keys="⌃↑">Swipe sideways with three fingers or more to change desktops. Overview shows them all, on</Caption>
    </Page>
  );
}
