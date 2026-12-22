/** The capsule's pure parts (src/capsule/lib): what shows, the words that fit, a card's limit, the colours, the spoken yes. */

import { expect, test } from "bun:test";
import { contrastRatio, PERSONA_COLOUR_IDS, RISTRETTO } from "@dashios/ui";
import { footOf } from "../src/capsule/lib/card.tsx";
import { dashiColours, dashiFill, inkColours } from "../src/capsule/lib/measures.ts";
import { cardContent, head, shownOf, tail } from "../src/capsule/lib/model.ts";
import { dotHeights } from "../src/capsule/lib/parts.tsx";
import { spokenLine } from "../src/capsule/lib/voice-line.tsx";
import { doneLine, planSpoken, spokenYesNo } from "../src/capsule/lib/words.ts";
import type { OpenCard } from "../src/capsule/types.ts";
import type { PillAsk } from "../src/shared/pill/index.ts";

const permission = (steps: string[]): PillAsk => ({
  kind: "permission",
  id: "t1",
  task: "t1",
  request: "Turn on Dark Mode and open Notes",
  steps,
  spoken: true,
  since: 1,
});
const open = (ask: PillAsk): OpenCard => ({ what: { ask }, keyboard: false, armsAt: 0, hears: false, from: 0 });

test("one thing shows: an open card first, then dictation, then Dashi", () => {
  const listening = { phase: "listening", text: "hi", answering: true } as const;
  expect(shownOf({ phase: "idle" }, { phase: "idle" }, null)).toEqual({ kind: "none" });
  expect(shownOf({ phase: "key-down" }, listening, null).kind).toBe("dictation");
  expect(shownOf({ phase: "idle" }, listening, null).kind).toBe("voice");
  const card = open(permission(["Turn Dark Mode on"]));
  expect(shownOf({ phase: "key-down" }, listening, card)).toEqual({ kind: "card", card, listening });
  expect(shownOf({ phase: "idle" }, { phase: "idle" }, card)).toEqual({ kind: "card", card, listening: null });
});

test("under a card the capsule's line is not drawn, so the card says that Dashi speaks and that ❖Esc stopped it", () => {
  const card = open(permission(["Turn Dark Mode on"]));
  const speaking = shownOf({ phase: "idle" }, { phase: "answer", words: ["I", "would"], at: 0, full: "I would" }, card);
  expect(speaking).toEqual({ kind: "card", card, listening: null, voice: "speaking" });
  expect(shownOf({ phase: "idle" }, { phase: "stopped", until: 1 }, card)).toEqual({ kind: "card", card, listening: null, voice: "stopped" });
  const hint = "Press a button, or tap the Dashi key then Return.";
  // While it speaks the foot names the keys that stop it; stopped, it says so; then the hint is back.
  expect(footOf(hint, null, "speaking")).toEqual({ words: "❖Esc stops the voice.", loud: false, bold: false });
  expect(footOf(hint, null, "stopped")).toEqual({ words: "Stopped", loud: true, bold: true });
  expect(footOf(hint, null)).toEqual({ words: hint, loud: false, bold: false });
  // What Dashi hears goes before either.
  expect(footOf(hint, { text: "yes" }, "stopped").words).toBe("yes");
});

test("the words that fit keep their end while listening and their start otherwise", () => {
  expect(tail("one two three", 40)).toBe("one two three");
  expect(tail("the release notes are almost done and Alex is checking", 24)).toBe("…and Alex is checking");
  expect(head("the release notes are almost done", 12)).toBe("the release…");
  expect(tail("  spaced\n out  ", 40)).toBe("spaced out");
});

test("a card shows every step of a plan that fits, and names the task it answers", () => {
  const content = cardContent({ ask: permission(["Turn Dark Mode on", "Open “Notes”"]) }, "Dashi");
  expect(content).toMatchObject({
    kind: "permission",
    who: "Dashi asks",
    about: "“Turn on Dark Mode and open Notes”",
    question: "Do these 2 things?",
    whole: true,
    more: "",
  });
  expect(content.lines).toEqual(["1. Turn Dark Mode on", "2. Open “Notes”"]);
  expect(cardContent({ ask: permission(["Lock the screen"]) }, "Miso")).toMatchObject({ who: "Miso asks", question: "Do this?", lines: ["Lock the screen"] });
});

test("past the limit nothing is cut silently: the start, how much more, and not whole", () => {
  const steps = Array.from({ length: 8 }, (_, index) => `Step number ${index + 1}`);
  const content = cardContent({ ask: permission(steps) }, "Dashi");
  expect(content.whole).toBe(false);
  expect(content.lines).toHaveLength(5);
  expect(content.more).toBe("and 3 more steps");
  const long = cardContent({ reading: { id: "r", request: "what is new", text: "word ".repeat(200) } }, "Dashi");
  expect(long.whole).toBe(false);
  expect(long.lines).toHaveLength(1);
  expect(long.more).toBe("and more below");
});

test("Read it all scrolls in place, a view at a time, and the end is whole: every word shows once", () => {
  const steps = Array.from({ length: 13 }, (_, index) => `Step number ${index + 1}`);
  const what = { ask: permission(steps) };
  const seen: string[] = [];
  let from = 0;
  for (let views = 0; views < 10; views++) {
    const content = cardContent(what, "Dashi", from);
    seen.push(...content.lines);
    expect(content.whole).toBe(content.end);
    if (content.end) break;
    expect(content.next).toBeGreaterThan(from);
    from = content.next;
  }
  expect(seen).toEqual(steps.map((step, index) => `${index + 1}. ${step}`));
  expect(cardContent(what, "Dashi", from)).toMatchObject({
    end: true,
    whole: true,
    more: "",
    lines: ["11. Step number 11", "12. Step number 12", "13. Step number 13"],
  });
  // One long line is cut at words, and nothing of it is lost.
  const text = "word ".repeat(200).trim();
  const reading = { reading: { id: "r", request: "", text } };
  const words: string[] = [];
  for (let at = 0, views = 0; views < 10; views++) {
    const content = cardContent(reading, "Dashi", at);
    words.push(...content.lines);
    if (content.end) break;
    at = content.next;
  }
  expect(words.join(" ")).toBe(text);
  // Scrolled past a message that got shorter, its end shows.
  expect(cardContent({ ask: permission(["One", "Two"]) }, "Dashi", 9)).toMatchObject({ end: true, lines: ["2. Two"] });
});

test("a question with more choices than the card holds shows none of them as buttons", () => {
  const question = (choices: string[]): PillAsk => ({ kind: "question", id: "q", text: "Which one?", choices, who: "Codex", about: "", since: 1 });
  expect(cardContent({ ask: question(["a", "b"]) }, "Dashi")).toMatchObject({
    kind: "question",
    who: "Codex asks",
    about: "",
    whole: true,
    choices: ["a", "b"],
  });
  expect(cardContent({ ask: question(["a", "b", "c", "d", "e"]) }, "Dashi")).toMatchObject({ whole: false, choices: [] });
});

test("Dashi's fill is the persona's colour's deep tone under white, both modes (D857); dictation's the text by day and milk by night", () => {
  expect(dashiFill("mauve")).toBe(RISTRETTO.mauve.deep.words);
  for (const colour of PERSONA_COLOUR_IDS) {
    const capsule = dashiColours(colour);
    expect(contrastRatio(capsule.text, capsule.fill)).toBeGreaterThanOrEqual(4.5);
    expect(capsule.onPrimary).toBe(capsule.fill);
    // White on a colour (CO-14): the asking disc is pink's deep tone under white, the waiting dot white.
    expect([capsule.asks, capsule.waits]).toEqual([RISTRETTO.pink.deep.words, "#FFFFFF"]);
  }
  expect(inkColours(false)).toMatchObject({ fill: RISTRETTO_TEXT, text: "#FFFFFF" });
  expect(inkColours(true)).toMatchObject({ fill: "#F4F5F8", text: RISTRETTO_TEXT });
  for (const dark of [false, true]) {
    const capsule = inkColours(dark);
    expect(contrastRatio(capsule.text, capsule.fill)).toBeGreaterThanOrEqual(7);
    // Soft words are words: 4.5:1 (CO-6, D870); the check and the waiting dot are marks: 3:1 on the capsule.
    expect(contrastRatio(capsule.soft, capsule.fill)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(capsule.ok, capsule.fill)).toBeGreaterThanOrEqual(3);
    expect(contrastRatio(capsule.waits, capsule.fill)).toBeGreaterThanOrEqual(3);
  }
});

const RISTRETTO_TEXT = "#3D3F56";

test("the dots are dots at rest and bars with the voice, the middle one tallest", () => {
  expect(dotHeights(0)).toEqual([4, 4, 4, 4, 4]);
  const loud = dotHeights(1);
  expect(loud[2]).toBe(19);
  expect(Math.max(...loud)).toBe(loud[2] ?? 0);
  expect(dotHeights(7)).toEqual(loud);
});

test("yes and no count only as the whole of what was said", () => {
  expect(spokenYesNo("Yes.")).toBe(true);
  expect(spokenYesNo(" sí ")).toBe(true);
  expect(spokenYesNo("No!")).toBe(false);
  expect(spokenYesNo("yes but only the first one")).toBeNull();
  expect(spokenYesNo("")).toBeNull();
});

test("a plan is said with how to say yes, and a finished task says what it did", () => {
  expect(planSpoken("Sure", ["Turn Dark Mode on"])).toBe("Sure. I would turn Dark Mode on. Say yes, or press Yes.");
  expect(planSpoken("", ["A", "B"])).toBe("My plan has 2 steps: A; B. Say yes, or press Yes.");
  const done = { kind: "done" };
  expect(doneLine([{ title: "Turn Dark Mode on", state: done }])).toEqual({ line: "Done: Turn Dark Mode on", ok: true });
  expect(
    doneLine([
      { title: "A", state: done },
      { title: "B", state: { kind: "failed" } },
    ]),
  ).toEqual({ line: "1 of 2 steps didn't work.", ok: false });
});

test("the spoken line shows the line being said: said words, then the ones to come", () => {
  const words = "It is half past eleven on Friday night and the build is green".split(" ");
  expect(spokenLine(words, -1, 30)).toEqual({ said: "", coming: "It is half past eleven on" });
  expect(spokenLine(words, 2, 30)).toEqual({ said: "It is half", coming: "past eleven on" });
  expect(spokenLine(words, 8, 30)).toEqual({ said: "Friday night and", coming: "the build is" });
});
