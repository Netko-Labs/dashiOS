/**
 * Every portal dialog's frame: the one toolbar row (the title, and what the
 * dialog puts beside it: Back, Up, the folder pop-up and the search field
 * for the file chooser), the content, and the buttons at the bottom right,
 * the default one ink (primary). Esc is Cancel and Enter the default button,
 * through the KeySink, when nothing in the dialog takes the keyboard; a
 * button that grants something (Allow, Share) is never pressed by Enter, so
 * a Return meant for the app can't give away the camera. As a sheet the
 * window has no title bar of its own: the toolbar is its top edge, hung
 * under the app's title bar.
 */

import { ALERT_WINDOW, AppWindow, Button, type KeyInput, KeySink, SPACE } from "@dashios/ui";
import { View } from "@mirinjs/metal";
import type { ReactNode } from "react";

export interface FrameButton {
  label: string;
  testID: string;
  onPress: () => void;
  primary?: boolean;
  disabled?: boolean;
  /** It grants access or shares something: only a click presses it, never Enter. */
  grants?: boolean;
}

export interface PortalFrameProps {
  title: string;
  /** Controls at the toolbar's start, before the title (Back and Up). */
  leading?: ReactNode;
  /** Controls at the toolbar's end. */
  toolbar?: ReactNode;
  buttons: readonly FrameButton[];
  onCancel: () => void;
  /** Keys when nothing else takes them; false when the dialog has its own field focused. */
  keys?: boolean;
  onKey?: (key: KeyInput) => void;
  /** What goes at the bottom left, beside the buttons (a filter menu, an "Always" box). */
  footer?: ReactNode;
  /** Above everything: a popup menu. */
  overlay?: ReactNode;
  children: ReactNode;
}

/** The frame's padding: the alert window's (ALERT_WINDOW), so a portal's dialog and its alerts sit alike. */
const FRAME_PADDING = ALERT_WINDOW.padding;

/** The button Enter presses: the default one, unless it is disabled or grants something (then none). */
export function enterButton(buttons: readonly FrameButton[]): FrameButton | undefined {
  return buttons.find((button) => button.primary && !button.disabled && !button.grants);
}

export function PortalFrame({ title, leading, toolbar, buttons, onCancel, keys = true, onKey, footer, overlay, children }: PortalFrameProps) {
  const primary = enterButton(buttons);
  return (
    <AppWindow title={title} leading={leading} toolbar={toolbar} overlay={overlay}>
      {keys && (
        <KeySink
          testID="portal:keys"
          onKey={(key) => {
            if (key.kind === "escape") onCancel();
            else if (key.kind === "enter") primary?.onPress();
            else onKey?.(key);
          }}
        />
      )}
      <View style={{ flex: 1, flexDirection: "column", gap: SPACE.button, padding: FRAME_PADDING, paddingTop: SPACE.button, minHeight: 0 }}>
        <View style={{ flex: 1, flexDirection: "column", gap: SPACE.gap, minHeight: 0 }}>{children}</View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: SPACE.m, flexShrink: 0 }}>
          <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: SPACE.m, minWidth: 0 }}>{footer}</View>
          {buttons.map((button) => (
            <Button
              key={button.testID}
              label={button.label}
              testID={button.testID}
              onPress={button.onPress}
              primary={button.primary === true}
              disabled={button.disabled === true}
            />
          ))}
        </View>
      </View>
    </AppWindow>
  );
}
