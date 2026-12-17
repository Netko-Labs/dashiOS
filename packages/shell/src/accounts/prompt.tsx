/**
 * Opens the password sheet and the PIN's: one at a time, holding the keyboard until it is
 * closed (the same kind of surface as the Wi-Fi password sheet). Each is a sheet
 * of Settings' (SE-15, UI-5), so it hangs from Settings' window over the scrim:
 * its surface lies over the window exactly. When the shell can't say where
 * Settings is (no compositor, the window gone), it is centred on the screen.
 */

import type { ReactElement } from "react";
import type { Compositor } from "../compositor/index.ts";
import { sheetSurfaceWidth } from "../menus/sheets.tsx";
import type { OpenOverlay, OverlayHandle } from "../overlay.tsx";
import type { PasswordChanger } from "../shared/accounts/index.ts";
import { PinSheet } from "./lib/pin-sheet.tsx";
import { PasswordChangeSheet, type PasswordSheetPlace } from "./lib/sheet.tsx";

/** The surface on the screen when Settings can't be found: the card and its shadow's room. */
const ON_SCREEN = { height: 420 } as const;

/** Where a window is, as a layer surface over it is placed: its screen, and its frame from that screen's top left. */
export interface WindowPlace {
  output?: string;
  left: number;
  top: number;
  width: number;
  height: number;
}

interface Frame {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface SheetWords {
  title: string;
  namespace: string;
  /** On the screen, when Settings can't be found. */
  height: number;
}

/**
 * The surface a sheet of Settings' is on: exactly over the window, or centred on the screen. It holds the keyboard;
 * its namespace is the sheet's own.
 */
function sheetSurface({ title, namespace, height }: SheetWords, place: WindowPlace | null): Parameters<OpenOverlay>[0] {
  const keyboard = { layer: "overlay", keyboard: "exclusive", namespace } as const;
  if (!place) return { title, width: sheetSurfaceWidth(), height, surface: keyboard };
  return {
    title,
    width: place.width,
    height: place.height,
    surface: {
      ...keyboard,
      anchor: ["top", "left"],
      // Placed from the screen's corner, not pushed by the menu bar's zone: exactly over the window.
      exclusiveZone: -1,
      margin: { top: place.top, left: place.left },
      ...(place.output === undefined ? {} : { output: place.output }),
    },
  };
}

/** A surface's place over a window with this outer frame, on the screen that holds most of it (null: none). */
export function placeOver(frame: Frame | null, screens: ReadonlyArray<{ name: string; frame: Frame | null }>): WindowPlace | null {
  if (!frame || frame.width <= 0 || frame.height <= 0) return null;
  const cx = frame.x + frame.width / 2;
  const cy = frame.y + frame.height / 2;
  const screen = screens.find(({ frame: s }) => s !== null && cx >= s.x && cx < s.x + s.width && cy >= s.y && cy < s.y + s.height);
  if (!screen?.frame) return null;
  return { output: screen.name, left: frame.x - screen.frame.x, top: frame.y - screen.frame.y, width: frame.width, height: frame.height };
}

/** Where the window with this app id is now (Settings'), from the compositor; null without one. */
export function windowPlaceOf(compositor: Compositor | null, appId: string): () => Promise<WindowPlace | null> {
  return async () => {
    if (!compositor) return null;
    const [windows, screens] = await Promise.all([compositor.windows(), compositor.outputs()]);
    return placeOver(windows.find((window) => window.appId === appId)?.frame ?? null, screens);
  };
}

/** A sheet over Settings: one at a time, holding the keyboard until it is closed. */
class SettingsSheet {
  private current: OverlayHandle | null = null;
  /** Counts the asks: only the latest one opens, once Settings' place is known. */
  private asks = 0;

  constructor(
    private readonly open: OpenOverlay,
    /** Where Settings' window is; null when it can't be said. */
    private readonly settings: () => Promise<WindowPlace | null>,
  ) {}

  protected ask(sheet: SheetWords, draw: (place: PasswordSheetPlace) => ReactElement): void {
    this.close();
    const serial = ++this.asks;
    void this.settings()
      .catch(() => null)
      .then((place) => {
        if (serial !== this.asks) return;
        const handle = this.open(sheetSurface(sheet, place), draw(place ? "window" : "screen"), () => {
          if (this.current === handle) this.current = null;
        });
        this.current = handle;
      });
  }

  close(): void {
    this.asks++;
    const current = this.current;
    this.current = null;
    current?.close();
  }
}

const NOWHERE = async (): Promise<null> => null;

export class PasswordChangePrompt extends SettingsSheet {
  constructor(
    open: OpenOverlay,
    private readonly changer: PasswordChanger,
    settings: () => Promise<WindowPlace | null> = NOWHERE,
  ) {
    super(open, settings);
  }

  change(needsCurrent: boolean): void {
    this.ask({ title: "Change password", namespace: "dashi.password", height: ON_SCREEN.height }, (place) => (
      <PasswordChangeSheet changer={this.changer} needsCurrent={needsCurrent} place={place} onClose={() => this.close()} />
    ));
  }
}

/** Asks for a new PIN, typed twice. It is the caller's to set, once the sheet is gone: polkit's own sheet comes next. */
export class PinPrompt extends SettingsSheet {
  constructor(open: OpenOverlay, settings: () => Promise<WindowPlace | null> = NOWHERE) {
    super(open, settings);
  }

  choose(onChosen: (pin: string) => void): void {
    this.ask({ title: "Set PIN", namespace: "dashi.pin", height: ON_SCREEN.height }, (place) => (
      <PinSheet
        place={place}
        onClose={() => this.close()}
        onChosen={(pin) => {
          this.close();
          onChosen(pin);
        }}
      />
    ));
  }
}
