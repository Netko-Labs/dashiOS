/** The picker's row and the login screen's measures (LK-13; decisions.md D1832). */

import { expect, test } from "bun:test";
import { between, placesOf } from "../src/sign-in/lib/places.ts";
import { loginUnit } from "../src/sign-in/lib/unit.ts";
import { contrastRatio } from "../src/theme/contrast.ts";
import { FACE_COLOURS, faceGround, LOGIN_SCREEN } from "../src/theme/index.ts";

const seen = (chosen: number, count: number) => placesOf(chosen, count).filter((place) => place.opacity > 0);

test("one to seven people: the chosen one in the middle and largest, nobody over another, at most five seen", () => {
  for (let count = 1; count <= 7; count++) {
    for (let chosen = 0; chosen < count; chosen++) {
      const places = placesOf(chosen, count);
      const shown = seen(chosen, count);
      expect(places[chosen]).toMatchObject({ x: 0, size: 1, opacity: 1 });
      expect(new Set(shown.map((place) => place.x)).size).toBe(shown.length);
      expect(shown.length).toBe(Math.min(count, 5));
      expect(places.filter((place) => place.size >= 1)).toHaveLength(1);
    }
  }
});

test("→ brings the one on the right to the middle, and goes round everyone", () => {
  for (let count = 3; count <= 7; count++) {
    for (let chosen = 0; chosen < count; chosen++) {
      const next = (chosen + 1) % count;
      expect(placesOf(chosen, count)[next]?.x).toBeGreaterThan(0);
      expect(placesOf(next, count)[chosen]?.x).toBeLessThan(0);
    }
  }
});

test("two people keep their own sides", () => {
  expect(placesOf(0, 2).map((place) => Math.sign(place.x))).toEqual([0, 1]);
  expect(placesOf(1, 2).map((place) => Math.sign(place.x))).toEqual([-1, 0]);
});

test("a slide starts and ends where the row stands; who goes round the loop is unseen when they change sides", () => {
  const from = placesOf(0, 5);
  const to = placesOf(1, 5);
  expect(between(from, to, 0)).toEqual(from);
  expect(between(from, to, 1).map((place) => place.x)).toEqual(to.map((place) => place.x));
  const round = from.findIndex((place, index) => place.x * (to[index]?.x ?? 0) < 0);
  expect(round).toBeGreaterThanOrEqual(0);
  for (const t of [0.4999, 0.5]) expect(between(from, to, t)[round]?.opacity).toBeLessThan(0.01);
});

test("a hundredth is of the screen's shorter side, turned or not; Text size grows only what holds words", () => {
  const plain = loginUnit({ width: 1097, height: 686 }, 1);
  expect(plain.at(10)).toBe(68.5);
  expect(loginUnit({ width: 686, height: 1097 }, 1).at(10)).toBe(68.5);
  const large = loginUnit({ width: 1097, height: 686 }, 1.5);
  expect([large.at(10), large.grown(10)]).toEqual([68.5, 103]);
});

test("everything of the second step fits a laptop's and a monitor's height", () => {
  const { signIn } = LOGIN_SCREEN;
  expect(signIn.block + 2 * (signIn.edge + signIn.bead)).toBeLessThan(100);
});

test("white initials read on every face colour (4.5:1), and the colours go round", () => {
  for (let index = 0; index < FACE_COLOURS.length; index++) expect(contrastRatio("#ffffff", faceGround(index))).toBeGreaterThanOrEqual(4.5);
  expect(faceGround(FACE_COLOURS.length)).toBe(faceGround(0));
});
