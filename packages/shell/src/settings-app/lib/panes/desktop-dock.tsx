/**
 * Desktop & Dock: how the Dock looks (the floating Dock or a taskbar across
 * the bottom), whether it hides until the pointer reaches the screen's
 * bottom edge, and whether it is shown at all. All of it is settings.json
 * `dock`, which the shell applies as it changes. Spaces' settings are here
 * too (settings.json `spaces.switchOnActivate`, and
 * `spaces.fullscreenDesktop`: a full-screen app gets a Desktop of its own).
 */

import { Caption, Group } from "../../../shared/cards/index.ts";
import { Page } from "../../ui.tsx";
import { Setting } from "../setting.tsx";

export function DesktopDockPane() {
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
      </Group>
      <Caption keys="⌃↑">Swipe sideways with three fingers or more to change desktops. Overview shows them all, on</Caption>
    </Page>
  );
}
