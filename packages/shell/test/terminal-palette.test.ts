import { describe, expect, test } from "bun:test";
import { RISTRETTO, RISTRETTO_TERMINAL } from "@dashios/ui";
import { closeCopy, stillRunning } from "../apps/terminal/lib/closing.ts";
import { terminalMenus } from "../apps/terminal/lib/menus.ts";
import { ANSI_NAMES, contrast, DARK_TERMINAL, groundSide, LEGIBLE, LIGHT_TERMINAL, legibleOn, terminalPalette } from "../apps/terminal/lib/palette.ts";
import { lookFor } from "../apps/terminal/lib/views/line.tsx";
import { reservedBy } from "../src/app-menus/lib/reserved.ts";
import { chordFromShortcut } from "../src/app-menus/shortcut.ts";
import { KEYMAP } from "../src/keymap/keymap.ts";

const AA = 4.5;

describe("the terminal palette", () => {
  test("contrast is WCAG's ratio", () => {
    expect(contrast("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(contrast("#ffffff", "#ffffff")).toBe(1);
    expect(contrast("#767676", "#ffffff")).toBeCloseTo(4.54, 2);
  });

  for (const dark of [false, true]) {
    const palette = terminalPalette(dark);
    const mode = dark ? "dark" : "light";

    test(`${mode}: 16 colors, all #RRGGBB, Ristretto's sixteen (D854)`, () => {
      expect(palette.ansi).toHaveLength(ANSI_NAMES.length);
      for (const value of [palette.ground, palette.ink, palette.cursor, ...palette.ansi]) expect(value).toMatch(/^#[0-9a-f]{6}$/i);
      expect(palette.ansi).toEqual([...RISTRETTO_TERMINAL[mode].normal, ...RISTRETTO_TERMINAL[mode].bright]);
    });

    test(`${mode}: the ink and every color programs write text in hold Ristretto's promise on the ground`, () => {
      expect(contrast(palette.ink, palette.ground)).toBeGreaterThanOrEqual(7);
      const exempt = new Set(groundSide(dark));
      palette.ansi.forEach((value, index) => {
        if (exempt.has(index)) return;
        // By day the bright eight are the Light tones walked to 3:1, for emphasis; every other is AA (design.html "Terminal colours").
        const least = !dark && index >= 8 ? 3 : AA;
        const ratio = contrast(value, palette.ground);
        if (ratio < least) throw new Error(`${mode} ${ANSI_NAMES[index]} ${value} is ${ratio.toFixed(2)}:1 on ${palette.ground}`);
      });
    });

    test(`${mode}: the ground's own side falls short of AA (it is a background, not text)`, () => {
      for (const index of groundSide(dark)) expect(contrast(palette.ansi[index] as string, palette.ground)).toBeLessThan(AA);
    });
  }

  test("ls's colored backgrounds stay readable: bright white on red and blue in Light Mode, black on green and yellow in Dark Mode", () => {
    // Ristretto's day white (7) is a grey kept for backgrounds: on red it is 2.5:1, so a program's white on red reads in bright white.
    const [, red, , , blue] = LIGHT_TERMINAL.ansi as string[];
    const brightWhite = LIGHT_TERMINAL.ansi[15] as string;
    expect(contrast(brightWhite, red as string)).toBeGreaterThanOrEqual(3);
    expect(contrast(brightWhite, blue as string)).toBeGreaterThanOrEqual(3);
    const [black, , green, yellow] = DARK_TERMINAL.ansi as string[];
    expect(contrast(black as string, green as string)).toBeGreaterThanOrEqual(3);
    expect(contrast(black as string, yellow as string)).toBeGreaterThanOrEqual(3);
  });
});

test("a program's words on a background of its own hold 4.5:1: ls's 37;41 by day was 2.4:1 (D1066)", () => {
  const day = LIGHT_TERMINAL.ansi as string[];
  const night = DARK_TERMINAL.ansi as string[];
  // White on red, white on blue, black on green and on yellow: ls's setuid, sticky, other-writable and setgid colours.
  const pairs: [string, string][] = [
    [day[7] as string, day[1] as string],
    [day[7] as string, day[4] as string],
    [day[0] as string, day[2] as string],
    [day[0] as string, day[3] as string],
    [night[7] as string, night[1] as string],
    [night[0] as string, night[2] as string],
    [night[0] as string, night[3] as string],
  ];
  expect(contrast(day[7] as string, day[1] as string)).toBeLessThan(2.6);
  for (const [fg, bg] of pairs) expect(contrast(legibleOn(fg, bg), bg)).toBeGreaterThanOrEqual(LEGIBLE);
  // Day white on red walks lighter, only as far as it must; a pair that already holds is left as the program set it.
  const white = legibleOn(day[7] as string, day[1] as string);
  expect(contrast(white, "#FFFFFF")).toBeLessThan(contrast(day[7] as string, "#FFFFFF"));
  expect(contrast(white, day[1] as string)).toBeLessThan(LEGIBLE + 0.5);
  expect(legibleOn(LIGHT_TERMINAL.ink, LIGHT_TERMINAL.ground)).toBe(LIGHT_TERMINAL.ink);
  expect(legibleOn("fg", "#000000")).toBe("fg");
});

test("the grid paints with the palette until a program sets its own ink and ground; the cursor rosewater, the selection the fields'", () => {
  expect(lookFor(LIGHT_TERMINAL, "#8B00E74D", undefined, undefined)).toEqual({
    ground: LIGHT_TERMINAL.ground,
    ink: LIGHT_TERMINAL.ink,
    selection: "#8B00E74D",
    selectionInk: null,
    cursor: LIGHT_TERMINAL.cursor,
    block: { fill: RISTRETTO.rosewater.deep.words, letter: "#FFFFFF" },
  });
  // The engine echoes the palette every frame (lowercase): still the palette's, so still rosewater.
  expect(lookFor(DARK_TERMINAL, "#AD33F8", DARK_TERMINAL.ink.toLowerCase(), DARK_TERMINAL.ground.toLowerCase(), "#FFFFFF")).toMatchObject({
    cursor: DARK_TERMINAL.cursor,
    selectionInk: "#FFFFFF",
  });
  expect(lookFor(DARK_TERMINAL, "#AD33F8", "#ffffff", "#102030")).toMatchObject({
    ground: "#102030",
    ink: "#ffffff",
    cursor: "#ffffff",
    block: { fill: "#ffffff", letter: null },
  });
});

test("the cursor is rosewater: a thin one its tone, a block its fill under a white letter, AA and never black on colour (D875)", () => {
  for (const dark of [false, true]) {
    const palette = terminalPalette(dark);
    expect(palette.cursor).toBe(RISTRETTO_TERMINAL[dark ? "dark" : "light"].cursor);
    const look = lookFor(palette, "#8B00E74D", undefined, undefined);
    expect(look.block.letter).toBe("#FFFFFF");
    expect(contrast(look.block.letter ?? "", look.block.fill)).toBeGreaterThanOrEqual(AA);
  }
});

describe("closing a tab that runs something", () => {
  test("only tabs past their prompt count", () => {
    expect(stillRunning([null, "sleep", null, ""])).toEqual(["sleep", ""]);
    expect(stillRunning([null, null])).toEqual([]);
  });

  test("the tab's question names its program", () => {
    expect(closeCopy({ kind: "tab", id: 1, program: "ssh" })).toEqual({
      title: "Close this tab?",
      message: "Closing it stops “ssh”.",
      confirmLabel: "Close tab",
    });
    expect(closeCopy({ kind: "tab", id: 1, program: "" }).message).toBe("Closing it stops a running program.");
  });

  test("the window's question names up to two, else counts them, in one short line", () => {
    expect(closeCopy({ kind: "window", programs: ["vim"] }).message).toBe("Closing it stops “vim”.");
    expect(closeCopy({ kind: "window", programs: ["vim", "ssh"] }).message).toBe("Closing it stops “vim” and “ssh”.");
    expect(closeCopy({ kind: "window", programs: ["vim", "ssh", "make"] }).message).toBe("Closing it stops 3 running programs.");
    expect(closeCopy({ kind: "window", programs: ["sleep", "sleep"] }).message).toBe("Closing it stops 2 running programs.");
    expect(closeCopy({ kind: "window", programs: ["vim"] }).confirmLabel).toBe("Close window");
  });

  test("quitting asks to quit Terminal, naming what still runs", () => {
    expect(closeCopy({ kind: "window", programs: ["sleep"], quit: true })).toEqual({
      title: "Quit Terminal?",
      message: "Quitting stops “sleep”.",
      confirmLabel: "Quit",
    });
    expect(closeCopy({ kind: "window", programs: ["vim", "ssh", "make"], quit: true }).message).toBe("Quitting stops 3 running programs.");
  });

  test("a tab's menu asks before its closing rows or its move stop what runs", () => {
    expect(closeCopy({ kind: "tabs", ids: [1, 2], programs: ["vim"], which: "others" })).toEqual({
      title: "Close the other tabs?",
      message: "Closing them stops “vim”.",
      confirmLabel: "Close tabs",
    });
    expect(closeCopy({ kind: "tabs", ids: [3], programs: [""], which: "right" }).title).toBe("Close the tabs to the right?");
    expect(closeCopy({ kind: "move", id: 2, program: "make" })).toEqual({
      title: "Move this tab?",
      message: "The new window starts a new shell, so moving it stops “make”.",
      confirmLabel: "Move tab",
    });
  });
});

describe("the Terminal's menus", () => {
  const noop = (): void => {};
  const heard: string[] = [];
  const terminal = (tabs: string[], canCopy = true) =>
    terminalMenus({
      canCopy,
      tabs,
      active: 0,
      canGrow: true,
      canShrink: false,
      actions: {
        copy: noop,
        paste: noop,
        selectAll: noop,
        clear: () => heard.push("clear"),
        newWindow: noop,
        newTab: noop,
        closeTab: noop,
        closeWindow: noop,
        zoom: (step) => heard.push(`zoom ${step}`),
        jump: (prompts) => heard.push(`jump ${prompts}`),
        stepTab: noop,
        showIndex: noop,
      },
    });
  const menus = (tabs: string[]) => terminal(tabs).menus;

  test("every shortcut reaches the app: ❖W closes the tab and ⇧❖W the window, ❖↑ and ❖↓ jump between prompts", () => {
    const rows = menus(["zsh", "vim"]).flatMap((menu) => menu.items.flatMap((row) => ("shortcut" in row && row.shortcut ? [row] : [])));
    for (const row of rows) {
      const chord = chordFromShortcut(row.shortcut as string);
      expect(chord).not.toBeNull();
      if (chord) expect(reservedBy(chord, KEYMAP, ["metal", "dashiTerminal"])).toBeNull();
    }
    const byKey = new Map(rows.map((row) => [row.shortcut, "id" in row ? row.id : ""]));
    expect(byKey.get("❖W")).toBe("close-tab");
    expect(byKey.get("⇧❖W")).toBe("close-window");
    expect(byKey.get("❖↑")).toBe("previous-prompt");
    expect(byKey.get("❖↓")).toBe("next-prompt");
    expect(byKey.get("❖K")).toBe("clear");
    // Any other Dashi app's ❖↑ is still the move to the top, never its menus'.
    expect(reservedBy({ key: "Up", shift: false, ctrl: false, alt: false })).toBe("super+Up");
  });

  test("the rows do what they say; Copy waits for a selection, and the face's size stops at its ends", () => {
    heard.length = 0;
    const { run, menus: rows } = terminal(["zsh"], false);
    for (const id of ["previous-prompt", "next-prompt", "bigger", "smaller", "actual-size", "clear"]) run(id);
    expect(heard).toEqual(["jump -1", "jump 1", "zoom 1", "zoom 0", "clear"]);
    const copy = rows.flatMap((menu) => menu.items).find((row) => "id" in row && row.id === "copy");
    expect(copy && "enabled" in copy && copy.enabled).toBe(false);
  });
});
