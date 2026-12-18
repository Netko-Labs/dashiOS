/**
 * dashi-play's messages have one definition in both languages (docs/play.md): `crates/dashi-play/src/fixtures.rs`
 * writes one of each from the Rust types, and Library's shapes parse them here.
 */

import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { list, must, obj, unknown } from "@dashi/shape";
import { eventOf, stillOf } from "../apps/library/lib/play/producer.ts";
import { PlayEventShape, PlayRequestShape, StillShape } from "../apps/library/lib/play/shapes.ts";

const FixturesShape = obj({ requests: list(unknown()), events: list(unknown()), stills: list(unknown()) });
const fixtures = must(FixturesShape, JSON.parse(readFileSync(new URL("../../../test/fixtures/play/messages.json", import.meta.url), "utf8")), "fixtures");

test("every request dashi-play reads is one Library can write", () => {
  const kinds = new Set<string>();
  for (const request of fixtures.requests) kinds.add(must(PlayRequestShape, request, "request").type);
  expect([...kinds].sort()).toEqual(["audio", "open", "pause", "play", "seek", "stop", "subtitles"]);
});

test("every event dashi-play says is one Library reads", () => {
  const kinds = new Set<string>();
  for (const event of fixtures.events) kinds.add(must(PlayEventShape, event, "event").type);
  expect([...kinds].sort()).toEqual(["error", "position", "ready", "state", "tracks"]);
  for (const event of fixtures.events) expect(eventOf(JSON.stringify(event))).toEqual(must(PlayEventShape, event, "event"));
});

test("a still's line reads, and what is no line of dashi-play's is passed over", () => {
  expect(fixtures.stills.length).toBeGreaterThan(1);
  for (const still of fixtures.stills) expect(stillOf(JSON.stringify(still))).toEqual(must(StillShape, still, "still"));
  expect(eventOf("GStreamer said something")).toBeNull();
  expect(eventOf('{"type":"later","new":1}')).toBeNull();
  expect(eventOf('{"type":"state","state":"playing","since":3}')).toEqual({ type: "state", state: "playing" });
  expect(stillOf("")).toBeNull();
  expect(stillOf("[]")).toBeNull();
});
