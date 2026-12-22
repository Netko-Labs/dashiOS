import { describe, expect, test } from "bun:test";
import {
  bool,
  type Infer,
  int,
  length,
  lenientList,
  list,
  literal,
  map,
  maybe,
  must,
  nullable,
  num,
  obj,
  optional,
  orElse,
  record,
  refine,
  ShapeError,
  str,
  tagged,
  union,
  withDefault,
} from "../src/index.ts";

const Window = obj({
  id: int({ min: 1 }),
  title: str({ max: 8 }),
  state: literal("normal", "minimized"),
  space: optional(int({ min: 0, max: 15 })),
  parent: nullable(int({ min: 1 })),
});

describe("leaves", () => {
  test("numbers are finite and in range", () => {
    expect(num().parse(1.5)).toEqual({ ok: true, value: 1.5 });
    expect(num().parse(Number.NaN).ok).toBe(false);
    expect(num().parse("1").ok).toBe(false);
    expect(int({ min: 0, max: 3 }).parse(4, "fingers")).toEqual({ ok: false, error: "fingers must be from 0 to 3" });
    expect(int().parse(1.5, "x")).toEqual({ ok: false, error: "x must be a whole number" });
  });

  test("strings: length in characters, pattern, trimming, control characters", () => {
    expect(str({ max: 2 }).parse("éé").ok).toBe(true);
    expect(str({ max: 2 }).parse("abc", "name")).toEqual({ ok: false, error: "name is longer than 2 characters" });
    expect(str({ pattern: /^[a-z]+$/ }).parse("A").ok).toBe(false);
    expect(str({ trim: true, min: 1 }).parse("  ", "label")).toEqual({ ok: false, error: "label is empty" });
    expect(str({ trim: true }).parse(" a ")).toEqual({ ok: true, value: "a" });
    expect(str({ safe: true }).parse("a\u0007").ok).toBe(false);
  });

  test("string bounds count pairs once and unpaired surrogates separately", () => {
    const exact = str({ min: 2, max: 2, trim: true });
    for (const text of ["", "a", "abc", "🍡", "🍡🍡", "a🍡", "🍡ab", "🍡🍡🍡", "e\u0301", "\ud800a", "\udc00\ud800", "\ud800🍡"]) {
      const points = [...text].length;
      expect(length(text)).toBe(points);
      expect(exact.parse(` ${text} `, "name").ok).toBe(points === 2);
    }
    expect(exact.parse("🍡", "name")).toEqual({ ok: false, error: "name is shorter than 2 characters" });
    expect(exact.parse("🍡🍡a", "name")).toEqual({ ok: false, error: "name is longer than 2 characters" });
  });

  test("booleans and literals", () => {
    expect(bool().parse(1).ok).toBe(false);
    expect(literal("a", null).parse(null)).toEqual({ ok: true, value: null });
    expect(literal("a", "b").parse("c", "kind")).toEqual({ ok: false, error: 'kind must be one of "a", "b"' });
    expect(literal("a", false, 0).parse(false)).toEqual({ ok: true, value: false });
    expect(literal("a", false, 0).parse("0").ok).toBe(false);
  });
});

describe("objects", () => {
  test("parse to a typed value, leaving absent optionals out", () => {
    const value: Infer<typeof Window> = must(Window, { id: 2, title: "Notes", state: "normal", parent: null });
    expect(value).toEqual({ id: 2, title: "Notes", state: "normal", parent: null });
    expect("space" in value).toBe(false);
  });

  test("refuse with the path to what was wrong", () => {
    expect(Window.parse({ id: 2, title: "Notes", state: "normal", parent: 0 }, "window")).toEqual({
      ok: false,
      error: "window.parent must be from 1 to ∞",
    });
    expect(Window.parse({ id: 2, title: "Notes", state: "normal", parent: null, extra: 1 }, "w")).toEqual({
      ok: false,
      error: "w has an unknown field “extra”",
    });
    expect(Window.parse([], "w")).toEqual({ ok: false, error: "w must be an object" });
  });

  test("a loose object drops what it does not name", () => {
    expect(must(obj({ a: int() }, { strict: false }), { a: 1, b: 2 })).toEqual({ a: 1 });
  });

  test("strict objects check own keys before parsing fields and report the first extra key", () => {
    const fields = { id: int() };
    Object.setPrototypeOf(fields, { inherited: str() });
    const item = obj(fields);
    const input = { id: 3 };
    Object.setPrototypeOf(input, { other: true });
    expect(must(item, input)).toEqual({ id: 3 });
    expect(item.parse({ id: false, z: 1, a: 2 }, "row")).toEqual({ ok: false, error: "row has an unknown field “z”" });
  });

  test("strict objects refuse extra keys that every object inherits", () => {
    for (const key of ["constructor", "toString", "__proto__"]) {
      expect(obj({ id: int() }).parse(JSON.parse(`{"id":1,"${key}":1}`), "row")).toEqual({ ok: false, error: `row has an unknown field “${key}”` });
    }
  });

  test("defaults are decided by the shape", () => {
    expect(must(obj({ on: withDefault(bool(), false) }), {})).toEqual({ on: false });
    // A settings file: one bad field falls back, the rest is kept.
    const prefs = obj({ size: orElse(int({ min: 8 }), 13), wrap: orElse(bool(), true) });
    expect(must(prefs, { size: "big", wrap: false })).toEqual({ size: 13, wrap: false });
    expect(must(prefs, {})).toEqual({ size: 13, wrap: true });
  });

  test("must throws, maybe answers null", () => {
    expect(() => must(int(), "x", "count")).toThrow(ShapeError);
    expect(maybe(int(), "x")).toBeNull();
  });
});

describe("lists, records, unions", () => {
  test("a list refuses at its first bad entry, by index", () => {
    expect(list(int(), { max: 3 }).parse([1, "2"], "swipe")).toEqual({ ok: false, error: "swipe[1] must be a whole number" });
    expect(list(int(), { max: 1 }).parse([1, 2], "swipe")).toEqual({ ok: false, error: "swipe has more than 1 entries" });
  });

  test("a lenient list drops bad entries and cuts to its max", () => {
    expect(must(lenientList(str(), { max: 2 }), ["a", 1, "b", "c"])).toEqual(["a", "b"]);
    expect(must(lenientList(str(), { max: 2 }), ["a", 1])).toEqual(["a"]);
    expect(must(lenientList(str(), { max: 0 }), ["a"])).toEqual([]);
  });

  test("records check keys and values", () => {
    const shape = record(int(), { key: str({ pattern: /^[a-z]+$/ }) });
    expect(must(shape, { a: 1 })).toEqual({ a: 1 });
    expect(shape.parse({ A: 1 }).ok).toBe(false);
    expect(shape.parse({ a: "1" }, "r")).toEqual({ ok: false, error: "r.a must be a whole number" });
    expect(record(int(), { max: 1 }).parse({ a: "1", b: 2 }, "r")).toEqual({ ok: false, error: "r has more than 1 entries" });
  });

  test("a record keeps __proto__ as a key and never as its prototype", () => {
    const parsed = must(record(obj({ admin: int() })), JSON.parse('{"__proto__":{"admin":1},"b":{"admin":2}}'));
    expect(Object.keys(parsed)).toEqual(["__proto__", "b"]);
    expect(Object.getPrototypeOf(parsed)).toBe(Object.prototype);
    expect("admin" in parsed).toBe(false);
  });

  test("a union takes the first that parses", () => {
    const shape = union(int(), str());
    expect(must(shape, "a")).toBe("a");
    expect(shape.parse(true).ok).toBe(false);
  });

  test("tagged unions parse by their tag", () => {
    const Event = tagged("event", { lock: obj({ locked: bool() }), active: obj({}) });
    expect(must(Event, { event: "lock", locked: true })).toEqual({ event: "lock", locked: true });
    expect(Event.parse({ event: "nope" }, "e").ok).toBe(false);
    expect(Event.parse({ event: "active", x: 1 }, "e")).toEqual({ ok: false, error: "e has an unknown field “x”" });
  });

  test("map and refine", () => {
    const Doubled = map(int(), (n) => n * 2);
    expect(must(Doubled, 2)).toBe(4);
    const Even = refine(int(), (n, where) => (n % 2 === 0 ? null : `${where} must be even`));
    expect(Even.parse(3, "n")).toEqual({ ok: false, error: "n must be even" });
  });

  test("a value with its own error field is not a refusal", () => {
    expect(must(obj({ error: str() }), { error: "x" })).toEqual({ error: "x" });
  });
});

describe("JSON Schema", () => {
  test("says the same as the parser", () => {
    expect(Window.schema()).toEqual({
      type: "object",
      properties: {
        id: { type: "integer", minimum: 1 },
        title: { type: "string", maxLength: 8 },
        state: { enum: ["normal", "minimized"] },
        space: { type: "integer", minimum: 0, maximum: 15 },
        parent: { anyOf: [{ type: "integer", minimum: 1 }, { type: "null" }] },
      },
      required: ["id", "title", "state", "parent"],
      additionalProperties: false,
    });
    expect(tagged("t", { a: obj({ n: int() }) }).schema()).toEqual({
      oneOf: [{ type: "object", properties: { t: { const: "a" }, n: { type: "integer" } }, required: ["t", "n"], additionalProperties: false }],
    });
  });
});
