/** The administrator's prompt with a PIN: digits while it works, the password once it is off (docs/signin.md). */
import { expect, test } from "bun:test";
import { PolkitController, type Presenter } from "../src/polkit/lib/controller.ts";
import type { HelperEvent, HelperProcess } from "../src/polkit/lib/helper.ts";
import type { SheetActions, SheetStore } from "../src/polkit/lib/model.ts";
import type { AuthRequest } from "../src/polkit/lib/request.ts";
import { fakeClockEachTest, settle } from "./support/time.ts";

fakeClockEachTest();

const REQUEST: AuthRequest = { actionId: "dev.test", message: "Change it", iconName: "", details: new Map(), cookie: "c", uids: [1000] };

function prompt(works: { pin: boolean }) {
  const shown: { store: SheetStore | null; actions: SheetActions | null } = { store: null, actions: null };
  const presenter: Presenter = {
    show: (store, actions) => Object.assign(shown, { store, actions }),
    hide: () => {},
  };
  const helpers: Array<(event: HelperEvent) => void> = [];
  const answers: string[] = [];
  const controller = new PolkitController({
    presenter,
    lock: { isLocked: false, onChange: () => () => {} },
    helper: "/helper",
    me: 1000,
    lookup: async (uid) => ({ uid, login: "ada", label: "Ada" }),
    hasPin: () => works.pin,
    start: (_options, onEvent): HelperProcess => {
      helpers.push(onEvent);
      return {
        respond: async (answer) => {
          answers.push(answer);
          return true;
        },
        stop: () => {},
      };
    },
  });
  const done = controller.begin(REQUEST);
  return { shown, helpers, answers, done };
}

test("Digits are offered while the PIN works; after the try that turns it off, the password is", async () => {
  const works = { pin: true };
  const { shown, helpers, answers, done } = prompt(works);
  await settle();
  helpers[0]?.({ type: "prompt", text: "Password: ", echo: false });
  expect(shown.store?.getSnapshot()).toMatchObject({ pin: true, phase: "prompt" });
  shown.actions?.submit("1111");
  works.pin = false;
  helpers[0]?.({ type: "failure" });
  helpers[1]?.({ type: "info", text: "Too many wrong PINs." });
  helpers[1]?.({ type: "prompt", text: "Password: ", echo: false });
  expect(shown.store?.getSnapshot()).toMatchObject({ pin: false, phase: "prompt", notice: { text: "Too many wrong PINs." } });
  shown.actions?.submit("the password");
  helpers[1]?.({ type: "success" });
  await done;
  expect(answers).toEqual(["1111", "the password"]);
});
