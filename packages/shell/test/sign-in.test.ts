import { expect, test } from "bun:test";
import { pinState, pinWorks, type Ran, signInTool } from "../src/shared/accounts/index.ts";

const TOOL = "/usr/libexec/dashi/dashi-signin";

/** The tool as it would answer, and what it was run with. */
function tool(answer: Partial<Ran>, installed = true) {
  const runs: Array<{ command: readonly string[]; input: string }> = [];
  const signIn = signInTool(
    async (command, input) => {
      runs.push({ command, input });
      return { code: 0, stdout: "", stderr: "", ...answer };
    },
    (path) => installed && path === TOOL,
  );
  return { signIn, runs };
}

test("What is set is the tool's to say; nothing without the tool, or from an answer that makes no sense", async () => {
  const read = (stdout: string, installed = true) => tool({ stdout }, installed).signIn.read();
  expect(await read('{"pin":true,"pinOff":false,"automatic":"ada"}')).toEqual({ pin: "set", automatic: "ada" });
  expect(await read('{"pin":true,"pinOff":true,"automatic":null}')).toEqual({ pin: "off", automatic: null });
  expect(await read('{"pin":false,"pinOff":false,"automatic":null}')).toEqual({ pin: "none", automatic: null });
  expect(await read('{"pin":"yes"}')).toBeNull();
  expect(await read("not json")).toBeNull();
  expect(await read("{}", false)).toBeNull();
});

test("A PIN goes down stdin, never in the arguments; changes go through pkexec", async () => {
  const { signIn, runs } = tool({});
  expect(await signIn.setPin("2468")).toEqual({ ok: true });
  await signIn.setPin(null);
  await signIn.setAutomatic(true);
  expect(runs).toEqual([
    { command: ["pkexec", TOOL, "pin", "set"], input: "2468" },
    { command: ["pkexec", TOOL, "pin", "clear"], input: "" },
    { command: ["pkexec", TOOL, "automatic", "on"], input: "" },
  ]);
});

test("Cancelling, a refusal and the tool's own words each say what happened", async () => {
  const said = async (answer: Partial<Ran>) => {
    const result = await tool(answer).signIn.setAutomatic(false);
    return result.ok ? null : result.message;
  };
  expect(await said({ code: 126 })).toBe("Nothing was changed.");
  expect(await said({ code: 127 })).toContain("Not allowed");
  expect(await said({ code: 1, stderr: "dashi-signin: greetd has no login screen set\n" })).toBe("greetd has no login screen set");
});

test("A PIN works while it is there and not turned off", () => {
  const having = (...files: string[]) => pinWorks(1000, (path) => files.includes(path.split("/").at(-1) ?? ""));
  expect(having("1000")).toBe(true);
  expect(having("1000", "1000.off")).toBe(false);
  expect(having("1001")).toBe(false);
});

test("A PIN that was turned off is told from one that isn't there", () => {
  const state = (...files: string[]) => pinState(1000, (path) => files.includes(path.split("/").at(-1) ?? ""));
  expect([state(), state("1000"), state("1000", "1000.off")]).toEqual(["none", "set", "off"]);
});

test("What unlocks goes down stdin too, and the tool's status is the answer", async () => {
  const { signIn, runs } = tool({});
  expect(await signIn.unlocks("2468")).toBe(true);
  expect(runs).toEqual([{ command: ["pkexec", TOOL, "unlock"], input: "2468" }]);
  expect(await tool({ code: 1 }).signIn.unlocks("1111")).toBe(false);
});
