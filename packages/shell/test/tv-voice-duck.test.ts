import { describe, expect, test } from "bun:test";
import { DUCKED, Duck } from "../src/television/lib/voice/duck.ts";

/** A playing stream as pw-dump writes it: a node of Stream/Output/Audio, running, at `level` (the cube PipeWire keeps). */
function stream(id: number, name: string, level: number, state = "running"): unknown {
  const cube = level ** 3;
  return {
    id,
    type: "PipeWire:Interface:Node",
    info: {
      state,
      props: { "media.class": "Stream/Output/Audio", "application.name": name, "object.serial": id + 1000, "node.name": `${name}-out` },
      params: { Props: [{ volume: 1, mute: false, channelVolumes: [cube, cube] }] },
    },
  };
}

describe("what plays, quieter under the voice", () => {
  test("each app's stream that plays goes down, and back to its own level after", async () => {
    const commands: string[][] = [];
    const dump = JSON.stringify([stream(41, "dashi-play", 0.8), stream(52, "Toasti", 0.5), stream(60, "paused app", 0.9, "suspended")]);
    const duck = new Duck(async (command) => {
      commands.push([...command]);
      return command[0] === "pw-dump" ? dump : "";
    });
    await duck.lower();
    expect(commands.slice(1)).toEqual([
      ["wpctl", "set-volume", "-l", "1.0", "41", (0.8 * DUCKED).toFixed(2)],
      ["wpctl", "set-volume", "-l", "1.0", "52", (0.5 * DUCKED).toFixed(2)],
    ]);
    // Twice down is once down: the levels kept are the streams' own.
    await duck.lower();
    expect(commands.length).toBe(3);
    commands.length = 0;
    await duck.restore();
    expect(commands).toEqual([
      ["wpctl", "set-volume", "-l", "1.0", "41", "0.80"],
      ["wpctl", "set-volume", "-l", "1.0", "52", "0.50"],
    ]);
    commands.length = 0;
    await duck.restore();
    expect(commands).toEqual([]);
  });

  test("Dashi's own voice is never turned down, and without PipeWire nothing is", async () => {
    const commands: string[][] = [];
    const duck = new Duck(async (command) => {
      commands.push([...command]);
      return command[0] === "pw-dump" ? JSON.stringify([stream(9, "dashi-voice", 1)]) : "";
    });
    await duck.lower();
    expect(commands).toEqual([["pw-dump", "--no-colors"]]);
    const none = new Duck(async () => null);
    await none.lower();
    await none.restore();
  });
});
