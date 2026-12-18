import { afterEach, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PICKER, pickerLayout } from "../src/share-picker/lib/layout.ts";
import { NOES, REPEAT_MS, REST_MS, Refusals } from "../src/share-picker/lib/refusals.ts";
import { serveSharePicker } from "../src/share-picker/lib/server.ts";
import { choiceLine, isPickRequest, parseAnswer, type ShareChoice, socketPath } from "../src/share-picker/protocol.ts";
import { until } from "./support/time.ts";

describe("what the wlr portal reads", () => {
  test("a screen by its output, a window by its toplevel identifier", () => {
    expect(choiceLine({ kind: "screen", output: "eDP-1" })).toBe("Monitor: eDP-1");
    expect(choiceLine({ kind: "window", toplevel: "a1B2c3" })).toBe("Window: a1B2c3");
    expect(choiceLine({ kind: "screen", output: "eDP-1\nWindow: x" })).toBeNull();
    expect(choiceLine({ kind: "window", toplevel: "" })).toBeNull();
  });

  test("the command prints only an answer it understands", () => {
    expect(parseAnswer('{"choice":"Monitor: HDMI-A-1"}')).toBe("Monitor: HDMI-A-1");
    expect(parseAnswer('{"choice":null}')).toBeNull();
    expect(parseAnswer('{"choice":"rm -rf /"}')).toBeNull();
    expect(parseAnswer("not json")).toBeNull();
    expect(isPickRequest('{"pick":{}}')).toBe(true);
    expect(isPickRequest('{"quit":{}}')).toBe(false);
  });

  test("the socket is in the runtime folder, unless said otherwise", () => {
    expect(socketPath({ XDG_RUNTIME_DIR: "/run/user/1000" })).toBe("/run/user/1000/dashi-share.sock");
    expect(socketPath({ DASHI_SHARE_SOCKET: "/tmp/x.sock" })).toBe("/tmp/x.sock");
    expect(socketPath({})).toBeNull();
  });
});

describe("the picker's layout", () => {
  test("a picture per screen in its shape, four windows to a row, buttons at the bottom", () => {
    const layout = pickerLayout([16 / 9, 4 / 3], 6);
    expect(layout.screens.map((rect) => Math.round((rect.width / rect.height) * 100) / 100)).toEqual([1.78, 1.33]);
    expect(layout.windows).toHaveLength(6);
    expect(layout.windows[4]?.y).toBeGreaterThan(layout.windows[0]?.y ?? 0);
    expect(layout.windows[4]?.x).toBe(layout.windows[0]?.x);
    expect(layout.share.y).toBeGreaterThan(layout.option.y);
    expect(layout.size.height).toBe(layout.share.y + layout.share.height + PICKER.pad);
  });

  test("many screens shrink to fit; many windows stop at the most shown", () => {
    const layout = pickerLayout([16 / 9, 16 / 9, 16 / 9, 16 / 9], 40);
    const last = layout.screens.at(-1);
    expect((last?.x ?? 0) + (last?.width ?? 0)).toBeLessThanOrEqual(PICKER.width - PICKER.pad);
    expect(layout.windows).toHaveLength(PICKER.windows);
    expect(pickerLayout([1], 0).windowsHeading).toBeNull();
  });
});

describe("an app that keeps asking after a no", () => {
  const clocked = () => {
    const clock = { at: 10_000 };
    return { clock, refusals: new Refusals(() => clock.at) };
  };

  test("its repeats are refused until it pauses; the person may then ask again", () => {
    const { clock, refusals } = clocked();
    expect(refusals.refuses()).toBe(false);
    refusals.answered(false);
    for (let asked = 0; asked < 40; asked++) {
      clock.at += 250;
      expect(refusals.refuses()).toBe(true);
    }
    clock.at += REPEAT_MS;
    expect(refusals.refuses()).toBe(false);
  });

  test("one that asks slowly is refused for a while after a few noes", () => {
    const { clock, refusals } = clocked();
    for (let no = 0; no < NOES; no++) {
      expect(refusals.refuses()).toBe(false);
      refusals.answered(false);
      clock.at += REPEAT_MS;
    }
    expect(refusals.refuses()).toBe(true);
    clock.at += REST_MS;
    expect(refusals.refuses()).toBe(false);
  });

  test("a choice starts afresh", () => {
    const { clock, refusals } = clocked();
    for (let round = 0; round < NOES; round++) {
      refusals.answered(false);
      clock.at += REPEAT_MS;
      refusals.answered(true);
      expect(refusals.refuses()).toBe(false);
    }
  });
});

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function socket(): string {
  const dir = mkdtempSync(join(tmpdir(), "dashi-share-"));
  dirs.push(dir);
  return join(dir, "dashi-share.sock");
}

/** Run the real command against `path`; its stdout and exit status. */
async function runPicker(path: string): Promise<{ out: string; code: number }> {
  const child = Bun.spawn(["bun", join(import.meta.dir, "../bin/dashi-share-picker.ts")], {
    env: { ...process.env, DASHI_SHARE_SOCKET: path },
    stdout: "pipe",
    stderr: "pipe",
  });
  const out = await new Response(child.stdout).text();
  return { out, code: await child.exited };
}

describe("asking the shell", () => {
  test("the command prints the choice for the portal", async () => {
    const path = socket();
    const stop = serveSharePicker(path, async () => ({ kind: "screen", output: "eDP-1" }));
    try {
      expect(await runPicker(path)).toEqual({ out: "Monitor: eDP-1\n", code: 0 });
    } finally {
      stop();
    }
  });

  test("declined, or no shell: nothing printed, and never 127", async () => {
    const path = socket();
    const stop = serveSharePicker(path, async () => null);
    try {
      expect(await runPicker(path)).toEqual({ out: "", code: 1 });
    } finally {
      stop();
    }
    expect(await runPicker(path)).toEqual({ out: "", code: 1 });
  });

  test("after a no, an app's next request opens no picker", async () => {
    const path = socket();
    let asked = 0;
    // A clock that stands still: every request comes right after the no.
    const refusals = new Refusals(() => 10_000);
    const stop = serveSharePicker(
      path,
      async () => {
        asked++;
        return null;
      },
      refusals,
    );
    try {
      expect(await runPicker(path)).toEqual({ out: "", code: 1 });
      expect(await runPicker(path)).toEqual({ out: "", code: 1 });
      expect(asked).toBe(1);
    } finally {
      stop();
    }
  });

  test("one picker at a time; a hang-up closes it", async () => {
    const path = socket();
    let release: (choice: ShareChoice | null) => void = () => {};
    let aborted = false;
    let asked = 0;
    const stop = serveSharePicker(
      path,
      (abort) =>
        new Promise((resolve) => {
          asked++;
          release = resolve;
          abort.addEventListener("abort", () => {
            aborted = true;
          });
        }),
    );
    try {
      const first = runPicker(path);
      await until(() => asked === 1, "the first picker to open");
      // A second while the first is up is declined at once.
      expect(await runPicker(path)).toEqual({ out: "", code: 1 });
      release({ kind: "window", toplevel: "abc123" });
      expect(await first).toEqual({ out: "Window: abc123\n", code: 0 });

      const lines: string[] = [];
      const hangUp = await Bun.connect({ unix: path, socket: { data: (_socket, chunk) => void lines.push(new TextDecoder().decode(chunk)) } });
      hangUp.write('{"pick":{}}\n');
      await until(() => asked === 2, "the second picker to open");
      hangUp.end();
      await until(() => aborted, "the hang-up to close the picker");
      expect(lines).toEqual([]);
      // The next one may open.
      const next = runPicker(path);
      await until(() => asked === 3, "the next picker to open");
      release({ kind: "screen", output: "DP-2" });
      expect(await next).toEqual({ out: "Monitor: DP-2\n", code: 0 });
    } finally {
      stop();
    }
  });
});
