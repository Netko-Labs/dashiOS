/**
 * The taskbar's hover pictures and peek (design.html AN-5; the taskbar round's README, "Hover and click"; decisions.md
 * D1033): when they show (pictures-model.ts), where the panel and its cards go, which part of the surface takes the
 * pointer, the places moved to the screen, and the minimize animation's aim with the surface's headroom.
 */

import { describe, expect, test } from "bun:test";
import { placesOnScreen } from "../src/boot/lib/taskbar-pictures.ts";
import { tileRect } from "../src/dock/animation-targets.ts";
import { HoverPictures, LEAVE_MS, PEEK_MS, PICTURES_HEADROOM, PICTURES_HEIGHT, picturesLaid, REST_MS } from "../src/dock/lib/pictures-model.ts";
import { hoverRegion } from "../src/dock/lib/taskbar-hover.tsx";
import { DOCK_HEADROOM } from "../src/dock/lib/view.tsx";
import { DOCK, DOCK_HEIGHT, TASKBAR } from "../src/theme.ts";
import { fakeClockEachTest } from "./support/time.ts";

const clock = fakeClockEachTest();
const P = TASKBAR.pictures;

/** Keys with windows: Files and the browser; Notes is kept with none. */
const pictures = () => new HoverPictures((key) => key === "app:files" || key === "app:browser");

describe("when the pictures show (AN-5)", () => {
  test("resting 400 ms on a key opens its pictures; a key with no window has none", async () => {
    const hover = pictures();
    hover.keyEnter("app:notes");
    await clock.advance(REST_MS + 10);
    expect(hover.getSnapshot().open).toBeNull();
    hover.keyLeave("app:notes");
    hover.keyEnter("app:files");
    await clock.advance(REST_MS - 10);
    expect(hover.getSnapshot().open).toBeNull();
    await clock.advance(20);
    expect(hover.getSnapshot().open).toBe("app:files");
  });

  test("passing over a key opens nothing; while pictures show, the next key's open at once", async () => {
    const hover = pictures();
    hover.keyEnter("app:files");
    await clock.advance(REST_MS / 2);
    hover.keyLeave("app:files");
    await clock.advance(REST_MS);
    expect(hover.getSnapshot().open).toBeNull();
    hover.keyEnter("app:files");
    await clock.advance(REST_MS);
    hover.keyLeave("app:files");
    hover.keyEnter("app:browser");
    expect(hover.getSnapshot().open).toBe("app:browser");
  });

  test("crossing to the pictures keeps them; leaving both closes them after a moment", async () => {
    const hover = pictures();
    hover.keyEnter("app:files");
    await clock.advance(REST_MS);
    hover.keyLeave("app:files");
    await clock.advance(LEAVE_MS / 2);
    hover.inside(true);
    await clock.advance(LEAVE_MS * 2);
    expect(hover.getSnapshot()).toMatchObject({ open: "app:files", inside: true });
    hover.inside(false);
    await clock.advance(LEAVE_MS - 10);
    expect(hover.getSnapshot().open).toBe("app:files");
    await clock.advance(20);
    expect(hover.getSnapshot().open).toBeNull();
  });

  test("resting 500 ms on a picture peeks at its window; leaving it, or the pictures, ends the peek", async () => {
    const hover = pictures();
    hover.keyEnter("app:files");
    await clock.advance(REST_MS);
    hover.inside(true);
    hover.pointAt(7);
    await clock.advance(PEEK_MS - 10);
    expect(hover.getSnapshot().peek).toBeNull();
    await clock.advance(20);
    expect(hover.getSnapshot().peek).toBe(7);
    hover.pointAt(null);
    expect(hover.getSnapshot().peek).toBeNull();
    hover.pointAt(8);
    await clock.advance(PEEK_MS);
    hover.inside(false);
    expect(hover.getSnapshot().peek).toBeNull();
  });

  test("a press, a menu or a drag closes them at once", async () => {
    const hover = pictures();
    hover.keyEnter("app:files");
    await clock.advance(REST_MS);
    hover.dismiss();
    expect(hover.getSnapshot()).toEqual({ open: null, inside: false, peek: null });
  });
});

describe("where they go", () => {
  test("centred over the key, 8 over the bar, the cards 196 wide and 8 apart", () => {
    const laid = picturesLaid(2, 300, 1097);
    expect(laid).toEqual({ x: 300 - (2 * 196 + 8 + 16) / 2, width: 2 * 196 + 8 + 16, card: 196, count: 2 });
    expect(PICTURES_HEIGHT).toBe(P.pad * 2 + P.head + P.headGap + P.picture + P.cardPad);
    expect(PICTURES_HEADROOM).toBe(PICTURES_HEIGHT + P.above);
  });

  test("kept on the bar near its ends; narrower cards, and no more than fit, when an app has many windows", () => {
    expect(picturesLaid(1, 10, 1097).x).toBe(P.edge);
    const right = picturesLaid(1, 1090, 1097);
    expect(right.x + right.width).toBe(1097 - P.edge);
    const many = picturesLaid(7, 548, 1097);
    expect(many.card).toBeLessThan(196);
    expect(many.card).toBeGreaterThanOrEqual(P.least);
    expect(many.width).toBeLessThanOrEqual(1097 - 2 * P.edge);
    expect(picturesLaid(20, 548, 1097).count).toBeLessThanOrEqual(P.most);
  });

  test("the surface takes the pointer on the bar, and on the pictures' column only while they show", () => {
    expect(hoverRegion(1097, null)).toEqual([{ x: 0, y: PICTURES_HEADROOM, width: 1097, height: TASKBAR.height }]);
    const open = picturesLaid(2, 300, 1097);
    expect(hoverRegion(1097, open)[1]).toEqual({ x: open.x, y: 0, width: open.width, height: PICTURES_HEADROOM });
  });

  test("a picture's place on the surface is moved to the screen: the surface spans the screen's foot", () => {
    const frame = { x: 1920, y: 0, width: 1097, height: 686 };
    const height = TASKBAR.height + PICTURES_HEADROOM;
    expect(placesOnScreen([{ window: 7, x: 40.4, y: 30, w: 180, h: 108 }], frame, height)).toEqual([
      { window: 7, x: 1960, y: 686 - height + 30, w: 180, h: 108 },
    ]);
  });

  test("a window minimizes towards its key: the bounds count from the surface's top, headroom and all", () => {
    const screen = { x: 0, y: 0, width: 1097, height: 686 };
    const key = { x: 100, y: PICTURES_HEADROOM + 4, width: 44, height: 40 };
    expect(tileRect(key, { screen, style: "taskbar" }).y).toBe(686 - TASKBAR.height + 4);
    const tile = { x: 100, y: DOCK_HEADROOM + DOCK.paddingTop, width: 44, height: 44 };
    expect(tileRect(tile, { screen, style: "dock" }).y).toBe(686 - DOCK.margin - DOCK_HEIGHT + DOCK.paddingTop);
  });
});
