/**
 * Dashi's bowl, drawn once (M6, D1191): the bowl and its steam are two glyphs on one 16 grid, so each takes its
 * own colour; the steam is rosewater's glyph tone unless told, faint at half, and an empty bowl draws no steam.
 * `EmptyState`'s `bowl` draws the empty bowl seen from a little above in the glyph's place, its hollow showing.
 */

import { describe, expect, test } from "bun:test";
import { render } from "@mirinjs/metal";
import type { ReactElement } from "react";
import { BOWL, BOWL_STEAM, Bowl, EMPTY_BOWL, emptyBowlColours, HOLLOW, STEAM } from "../src/bowl.tsx";
import { EMPTY_STATE, EmptyState } from "../src/empty-state.tsx";
import { Appearance } from "../src/theme/appearance.ts";
import { toneOf } from "../src/theme/tones.ts";
import { fakeHost } from "./host.ts";
import { settle } from "./support/time.ts";

async function drawn(element: ReactElement): Promise<string> {
  const host = fakeHost();
  const root = render(element, host.transport);
  await settle();
  const tree = host.last();
  root.unmount();
  return tree;
}

describe("Bowl", () => {
  test("its two glyphs share one grid; BOWL_STEAM is the two in one colour", () => {
    for (const glyph of [BOWL, STEAM, BOWL_STEAM]) expect(glyph).toContain('viewBox="0 0 16 16"');
    expect(BOWL_STEAM).toContain(BOWL.slice(BOWL.indexOf("<path"), BOWL.indexOf("</svg>")));
    expect(BOWL_STEAM).toContain(STEAM.slice(STEAM.indexOf("<path"), STEAM.indexOf("</svg>")));
  });

  test("lit: the bowl in its ink, the steam in rosewater's glyph tone, by day and by night", async () => {
    for (const dark of [false, true]) {
      const tree = await drawn(
        <Appearance dark={dark}>
          <Bowl testID="bowl" size={15} ink="#123456" />
        </Appearance>,
      );
      expect(tree).toContain('"color":"#123456"');
      expect(tree).toContain(`"color":"${toneOf("rosewater", dark).glyph}"`);
    }
  });

  test("empty: no steam; faint: the steam at half", async () => {
    const empty = await drawn(<Bowl testID="bowl" size={15} ink="#123456" steam="none" />);
    expect(empty).not.toContain(STEAM.replaceAll('"', '\\"'));
    const faint = await drawn(<Bowl testID="bowl" size={15} ink="#123456" steam="faint" steamInk="#abcdef" />);
    expect(faint).toContain('"color":"#abcdef"');
    expect(faint).toContain('"opacity":0.5');
  });
});

describe("EmptyState's bowl", () => {
  test("an empty bowl seen from above, 48, in the glyph's place: no steam, its hollow showing", async () => {
    const tree = await drawn(<EmptyState testID="empty" bowl title="This folder is empty" />);
    expect(tree).toContain(`"size":${EMPTY_STATE.bowl}`);
    expect(tree).toContain(EMPTY_BOWL.replaceAll('"', '\\"'));
    expect(tree).toContain(HOLLOW.replaceAll('"', '\\"'));
    expect(tree).not.toContain(STEAM.replaceAll('"', '\\"'));
  });

  test("its body is rosewater's tone for the mode; its hollow lighter by day and deeper by night", async () => {
    for (const dark of [false, true]) {
      const { body, hollow } = emptyBowlColours(dark);
      expect(body).toBe(toneOf("rosewater", dark).mark);
      const tree = await drawn(
        <Appearance dark={dark}>
          <EmptyState testID="empty" bowl title="This folder is empty" />
        </Appearance>,
      );
      expect(tree).toContain(`"color":"${body}"`);
      expect(tree).toContain(`"color":"${hollow}"`);
    }
    expect(emptyBowlColours(false).hollow).toBe(toneOf("rosewater", true).mark);
    expect(emptyBowlColours(true).hollow).toBe(toneOf("rosewater", false).ink);
  });
});
