import { expect, test } from "bun:test";
import { tilesShown } from "../src/index.ts";

test("a home that doesn't answer isn't shown as it was", () => {
  const tiles = [{ id: "0", kind: "lock", name: "Front door", words: "Locked", on: false, acts: false } as const];
  expect(tilesShown({ online: true, tiles })).toEqual(tiles);
  expect(tilesShown({ online: false, tiles })[0]?.words).toBe("Not answering");
});
