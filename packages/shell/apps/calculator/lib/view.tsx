/**
 * The Calculator's window: the expression line on top, editable like any
 * field (KB-6), with what it works out to under it; the keypad below, which
 * types into the line as the keyboard does; and, when shown, the tape beside
 * it (View ▸ Show Tape), which widens the window rather than squeezing the
 * keys, and the window's least size with it. The keys stay square; the
 * display takes the height they leave, and the line, its result and the keys
 * share one right edge. The display itself is display.tsx; the state and what
 * it remembers are use-calculator-state.ts, the commands are
 * use-calculator-commands.ts. Numbers are written the way the person's region
 * writes them (locale.ts). The tape and whether it shows are remembered
 * (store.ts); the window's frame is the shell's to remember.
 */

import { PopupMenu, useSurface, useTextSize, useTitleBarInset } from "@dashios/ui";
import { View } from "@mirinjs/metal";
import { useEffect, useRef, useState } from "react";
import { type Clipboard, type Size, systemClipboard } from "../../kit/index.ts";
import { CalculatorDisplay } from "./display.tsx";
import { copyNumber } from "./format.ts";
import { Keypad } from "./keypad.tsx";
import { keypadLayout, leastSize, lineRange, sizeAtTextSize, tapeWidthAt } from "./layout.ts";
import { liveResult } from "./line.ts";
import { type NumberLocale, useNumberLocale } from "./locale.ts";
import { FRESH, type Remembered, writeRemembered } from "./store.ts";
import { type MenuAt, Tape } from "./tape.tsx";
import { useCalculatorCommands } from "./use-calculator-commands.ts";
import { useCalculatorState } from "./use-calculator-state.ts";
import { resultWords } from "./words.ts";

export interface CalculatorWindowProps {
  clipboard?: Clipboard;
  locale?: NumberLocale;
  /** What the last launch left: the tape, and whether it showed. */
  remembered?: Remembered;
  /** Asks for a window size and the least it may be made: the tape widens both when it shows. */
  resizeWindow?: (size: Size, least: Size) => void;
  /** Keeps what is remembered; the state file by default. */
  remember?: (remembered: Remembered) => void;
}

/** The right-click menu, and the line's key: a new field asks for the keyboard (autoFocus), which is how the line takes it back after a menu. */
function useMenu(): { menu: MenuAt | null; setMenu: (menu: MenuAt | null) => void; closeMenu: () => void; fieldKey: number } {
  const [menu, setMenu] = useState<MenuAt | null>(null);
  const [fieldKey, setFieldKey] = useState(0);
  const closeMenu = (): void => {
    setMenu(null);
    setFieldKey((key) => key + 1);
  };
  return { menu, setMenu, closeMenu, fieldKey };
}

/** The root's laid-out size, rounded: the old one while it hasn't changed, so nothing re-renders for it. */
function sameSize(old: Size, bounds: { width: number; height: number }): Size {
  const next = { width: Math.round(bounds.width), height: Math.round(bounds.height) };
  return old.width === next.width && old.height === next.height ? old : next;
}

/** The tape's chosen entry: the one last pressed, while it is on the tape (Clear Tape forgets it). */
function useChosenEntry(tapeLength: number): [number | null, (index: number) => void] {
  const [picked, setPicked] = useState<number | null>(null);
  return [picked !== null && picked < tapeLength ? picked : null, setPicked];
}

/**
 * The keys' layout at text size `textSize`, and the line's room: the column less the keys' inset each side, so it
 * ends where the keys do.
 */
function layoutOf(size: Size, showsTape: boolean, textSize: number): { keys: ReturnType<typeof keypadLayout>; room: number } {
  const keypadWidth = size.width - (showsTape ? tapeWidthAt(textSize) : 0);
  const keys = keypadLayout(keypadWidth, size.height, textSize);
  return { keys, room: Math.max(lineRange(textSize).smallest, keypadWidth - keys.inset * 2) };
}

/**
 * A changed text size reaches the window (TY-3, D1253): its least size is the keypad's at the new size, and a window
 * under it grows to it. Only on a change: the window the shell restored at login keeps its frame.
 */
function useWindowAtTextSize(textSize: number, size: Size, showsTape: boolean, resizeWindow: ((size: Size, least: Size) => void) | undefined): void {
  const seen = useRef(textSize);
  useEffect(() => {
    if (seen.current === textSize) return;
    seen.current = textSize;
    resizeWindow?.(sizeAtTextSize(size, showsTape, textSize), leastSize(showsTape, textSize));
  }, [textSize, size, showsTape, resizeWindow]);
}

export function CalculatorWindow({
  clipboard: givenClipboard,
  locale: given,
  remembered = FRESH,
  resizeWindow,
  remember = writeRemembered,
}: CalculatorWindowProps) {
  // wl-copy and wl-paste are looked up once, not on every render.
  const [clipboard] = useState(() => givenClipboard ?? systemClipboard());
  const surface = useSurface();
  const inset = useTitleBarInset();
  const followed = useNumberLocale();
  const locale = given ?? followed;
  const { state, dispatch, showsTape, setShowsTape, size, setSize } = useCalculatorState(remembered, locale, remember);
  const { menu, setMenu, closeMenu, fieldKey } = useMenu();
  const [chosenEntry, setPicked] = useChosenEntry(state.tape.length);
  const { line } = state;
  const outcome = liveResult(line, locale);
  const resultValue = outcome.kind === "value" ? outcome.value : line.carry && line.text === line.carry.text ? line.carry.value : null;
  const { copy, copyResult, paste, clearTape } = useCalculatorCommands({
    clipboard,
    state,
    dispatch,
    locale,
    showsTape,
    setShowsTape,
    size,
    resizeWindow,
    resultValue,
    chosenEntry,
  });
  const textSize = useTextSize();
  useWindowAtTextSize(textSize, size, showsTape, resizeWindow);
  const { keys, room } = layoutOf(size, showsTape, textSize);
  const words = resultWords(state.notice ? { kind: "notice", notice: state.notice } : outcome, locale);
  return (
    <View
      testID="calculator"
      onLayout={(bounds) => setSize((old) => sameSize(old, bounds))}
      style={{ flex: 1, flexDirection: "row", backgroundColor: surface.window, position: "relative" }}
    >
      <View style={{ flex: 1, flexDirection: "column" }}>
        <CalculatorDisplay
          line={line}
          revision={state.revision}
          fieldKey={fieldKey}
          locale={locale}
          dispatch={dispatch}
          words={words}
          room={room}
          keysInset={keys.inset}
          titleInset={inset.top}
          resultValue={resultValue}
          canWrite={clipboard.canWrite}
          copyResult={copyResult}
          paste={paste}
          onMenu={setMenu}
        />
        <Keypad locale={locale} layout={keys} lit={state.lit} onKey={(id) => dispatch({ type: "key", id, locale })} />
      </View>
      {showsTape && (
        <Tape
          tape={state.tape}
          locale={locale}
          headHeight={inset.top}
          canCopy={clipboard.canWrite}
          chosen={chosenEntry}
          onChoose={setPicked}
          onUse={(entry) => dispatch({ type: "use", value: entry.value, locale })}
          onEdit={(index) => dispatch({ type: "recall-entry", index, locale })}
          onCopy={copy}
          onCopyResult={(entry) => copy(copyNumber(entry.value, locale))}
          onClear={clearTape}
          onMenu={setMenu}
        />
      )}
      {menu !== null && <PopupMenu x={menu.x} y={menu.y} items={menu.items} onClose={closeMenu} testID="calculator-menu" />}
    </View>
  );
}
