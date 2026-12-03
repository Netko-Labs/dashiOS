/** Where the Mochi lock puts things (LK-1, LK-4, LK-6) and how it moves (LK-4's table, LK-12). */

import { describe, expect, test } from "bun:test";
import { footRow, liveTop, reachPlaces, restClock, restPlaces } from "../src/lock/lib/layout.ts";
import { AT_REST, BACK_MS, backFrame, nodAt, REACH_MS, REACHED, reachFrame, shakeAt } from "../src/lock/lib/motion.ts";

describe("the lock's places", () => {
  test("on the laptop (1097 × 686) they are the frames': the clock 161 at 64, the cards at 461, you at 569", () => {
    expect(restPlaces(686)).toEqual({ clock: { height: 161, top: 64 }, date: 24, cards: 461, face: 569 });
    expect(reachPlaces(686)).toEqual({ clock: { height: 40, top: 58 }, face: 196 });
  });

  test("the clock is 0.235 of the height, from 140 to 260", () => {
    expect(restClock(1440).height).toBe(260);
    expect(restClock(500).height).toBe(140);
    expect(restClock(900).height).toBe(212);
  });

  test("the foot's row: two cards 12 apart, centred; a live card takes the middle", () => {
    expect(footRow(1097, 2, false)).toEqual({ cards: [343, 555], live: null });
    const withLive = footRow(1097, 2, true);
    expect(withLive.live).toBe(Math.round((1097 - (200 + 12 + 360 + 12 + 200)) / 2) + 212);
    expect(withLive.cards).toEqual([157, 741]);
    expect(footRow(1097, 0, true)).toEqual({ cards: [], live: 369 });
    expect(liveTop(461)).toBe(471);
  });
});

describe("reaching to sign in", () => {
  test("the frost and the clock's step start at once; the glass turns to ink 66–137; the field 120–280; the rest arrives by 300", () => {
    const start = reachFrame(0);
    expect(start).toMatchObject({ frosted: false, clock: 0, glass: 1, ink: 0, rest: 1, field: 0, arrive: 0 });
    expect(reachFrame(66).ink).toBe(0);
    expect(reachFrame(100).rest).toBe(0);
    expect(reachFrame(137).ink).toBe(1);
    expect(reachFrame(120).field).toBe(0);
    expect(reachFrame(200).fieldGrow).toBeGreaterThan(0.96);
    expect(reachFrame(240).clock).toBe(1);
    expect(reachFrame(REACH_MS)).toEqual(REACHED);
  });

  test("back to rest is the same motion backwards in 240 ms", () => {
    expect(backFrame(0).clock).toBe(1);
    expect(backFrame(BACK_MS)).toEqual(AT_REST);
    expect(backFrame(BACK_MS / 2).frosted).toBe(true);
  });

  test("under Reduce Motion nothing travels: the rest fades out by 80 ms, the sign-in fades in 80–200, the frost at once", () => {
    expect(reachFrame(1, true).frosted).toBe(true);
    expect(reachFrame(40, true)).toMatchObject({ clock: 0, you: 0, rest: 0.5 });
    expect(reachFrame(80, true)).toMatchObject({ clock: 1, you: 1, rest: 0, ink: 0 });
    expect(reachFrame(140, true).ink).toBe(0.5);
    expect(reachFrame(200, true)).toMatchObject({ ink: 1, field: 1, arrive: 1, fieldGrow: 1 });
  });

  test('a wrong password is the jelly "no": still for the flinch, beats of 9, 6 and 3 points, the face nodding, none under Reduce Motion', () => {
    // The flinch: the ring turns red at once and the field holds still for 100 ms.
    expect([0, 50, 100].map((ms) => shakeAt(ms))).toEqual([0, 0, 0]);
    const beats = Array.from({ length: 200 }, (_, i) => shakeAt(100 + i));
    expect(Math.max(...beats)).toBeCloseTo(9, 1);
    expect(Math.min(...beats)).toBeCloseTo(-6, 1);
    // The third half-beat is the smallest: damped, 9 → 6 → 3.
    expect(Math.max(...beats.slice(134))).toBeCloseTo(3, 1);
    expect(shakeAt(300)).toBe(0);
    expect(shakeAt(340)).toBe(0);
    expect(nodAt(133)).toBeCloseTo(shakeAt(133) / 3, 5);
    expect([shakeAt(150, true), nodAt(150, true)]).toEqual([0, 0]);
  });
});
