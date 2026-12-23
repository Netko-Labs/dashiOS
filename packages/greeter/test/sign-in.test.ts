/** The two steps and their keys (LK-13; decisions.md D1832): what wakes, what is typed first, who the arrows choose, when PAM is asked. */

import { describe, expect, test } from "bun:test";
import type { WindowKeyInfo } from "@mirinjs/metal";
import type { LoginState } from "../src/greetd/index.ts";
import { SignIn } from "../src/sign-in.ts";

const USERS = ["alexk", "guest", "sam"].map((name, i) => ({ name, displayName: name, uid: 1000 + i }));
const SESSIONS = ["dashi", "gnome"].map((id) => ({ id, name: id, cmd: [id], desktopNames: [id] }));
const PROMPT: LoginState = { kind: "prompt", message: "Password", secret: true, notice: null, wrong: false };

/** The store over a greetd that says only what the test does, and what it was asked. */
function signIn(names: readonly string[] = ["alexk", "guest", "sam"]) {
  const users = USERS.filter((user) => names.includes(user.name));
  const asked: string[] = [];
  const store: SignIn = new SignIn({
    users,
    sessions: SESSIONS,
    user: users[0] ?? null,
    session: SESSIONS[0] ?? { id: "", name: "", cmd: [], desktopNames: [] },
    login: {
      begin: async (user, session) => {
        asked.push(`begin ${user} ${session.cmd[0]}`);
        store.heard({ kind: "opening", notice: null });
      },
      cancel: async () => {
        asked.push("cancel");
        store.heard({ kind: "idle" });
      },
      choose: (session) => void asked.push(`choose ${session.cmd[0]}`),
      answer: async (text) => {
        asked.push(`answer ${text}`);
        store.heard({ kind: "checking" });
      },
    },
  });
  const press = (key: string, more: Partial<WindowKeyInfo> = {}): void =>
    store.key({ key, ...(key.length === 1 ? { text: key } : {}), ctrl: false, alt: false, shift: false, meta: false, repeat: false, ...more });
  const now = () => {
    const { step, user, value } = store.get();
    return [step, user?.name ?? null, value];
  };
  return { store, asked, press, now };
}

describe("at rest", () => {
  test("any key goes on, and a character is the password's first; Esc stays", () => {
    for (const [key, value] of [
      ["space", ""],
      ["enter", ""],
      ["left", ""],
      ["f5", ""],
      ["h", "h"],
    ] as const) {
      const { press, now } = signIn();
      press(key, key === "space" ? { text: " " } : {});
      expect(now()).toEqual(["sign-in", "alexk", value]);
    }
    const { press, now } = signIn();
    press("escape");
    expect(now()).toEqual(["rest", "alexk", ""]);
    press("c", { ctrl: true });
    expect(now()).toEqual(["sign-in", "alexk", ""]);
  });

  test("going on asks PAM nothing: an account without a password would be in", () => {
    const { store, press, asked } = signIn();
    store.wake();
    press("right");
    press("right");
    expect(asked).toEqual([]);
  });
});

describe("who logs in", () => {
  test("the arrows go round everyone while nothing is typed, and are the field's after", () => {
    const { press, now } = signIn();
    press("space");
    const seen = ["right", "right", "right", "left"].map((key) => {
      press(key);
      return now()[1];
    });
    expect(seen).toEqual(["guest", "sam", "alexk", "sam"]);
    press("h");
    press("left");
    expect(now()).toEqual(["sign-in", "sam", "h"]);
  });

  test("choosing another clears what was typed and gives up the first's login", () => {
    const { store, press, now, asked } = signIn();
    press("h");
    store.heard(PROMPT);
    store.choose("sam");
    expect(now()).toEqual(["sign-in", "sam", ""]);
    expect(asked).toEqual(["begin alexk dashi", "cancel"]);
    store.choose("sam");
    store.choose("nobody");
    expect(asked).toHaveLength(2);
  });

  test("one account: the arrows do nothing; none: nothing is asked", () => {
    const one = signIn(["sam"]);
    one.press("space");
    one.press("right");
    expect(one.now()).toEqual(["sign-in", "sam", ""]);
    const none = signIn([]);
    none.press("h");
    none.press("enter");
    none.press("right");
    expect(none.asked).toEqual([]);
  });

  test("nobody else while a password is checked, and no way back", () => {
    const { store, press, now } = signIn();
    press("h");
    store.heard(PROMPT);
    store.submit();
    press("right");
    store.choose("sam");
    press("escape");
    expect(now()).toEqual(["sign-in", "alexk", ""]);
  });
});

describe("the password", () => {
  test("the first character asks PAM once; Return before it answers sends what is typed when it does", () => {
    const { store, press, asked } = signIn();
    press("h");
    press("i");
    press("enter");
    expect(asked).toEqual(["begin alexk dashi"]);
    store.heard(PROMPT);
    expect(asked).toEqual(["begin alexk dashi", "answer hi"]);
    expect(store.get().value).toBe("");
  });

  test("Return with nothing typed asks PAM, for an account without a password or a fingerprint, and never answers a password's prompt", () => {
    const { store, press, asked } = signIn();
    press("space");
    press("enter");
    store.heard(PROMPT);
    press("enter");
    expect(asked).toEqual(["begin alexk dashi"]);
    store.heard({ ...PROMPT, message: "Passcode or Return for a push" });
    press("enter");
    expect(asked.at(-1)).toBe("answer ");
  });

  test("typed again while the last is checked: kept, and not sent until Return", () => {
    const { store, press, asked } = signIn();
    press("a");
    store.heard(PROMPT);
    press("enter");
    press("b");
    store.heard({ ...PROMPT, wrong: true });
    expect(store.get().value).toBe("b");
    expect(asked).toEqual(["begin alexk dashi", "answer a"]);
    press("enter");
    expect(asked.at(-1)).toBe("answer b");
  });

  test("Esc goes back to rest: what was typed is forgotten and PAM let go", () => {
    const { store, press, now, asked } = signIn();
    press("h");
    store.heard(PROMPT);
    press("escape");
    expect(now()).toEqual(["rest", "alexk", ""]);
    expect(asked.at(-1)).toBe("cancel");
  });

  test("after an error Return starts over", () => {
    const { store, press, asked } = signIn();
    press("space");
    store.heard({ kind: "error", message: "no such file" });
    press("enter");
    expect(asked).toEqual(["begin alexk dashi"]);
  });
});

test("the session to start goes round, and the login is told", () => {
  const { store, press, asked } = signIn();
  store.nextSession();
  expect([store.get().session.id, asked]).toEqual(["gnome", ["choose gnome"]]);
  press("h");
  expect(asked.at(-1)).toBe("begin alexk gnome");
  store.nextSession();
  expect(store.get().session.id).toBe("dashi");
});
