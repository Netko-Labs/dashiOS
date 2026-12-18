import { expect, test } from "bun:test";
import { SEARCH } from "../src/glyphs.ts";
import { SliderTile } from "../src/panel/slider-tile.tsx";
import { TILE } from "../src/panel/tiles.tsx";
import { sent, words } from "./support/tree.ts";

test("the Sound heading, speaker and drag track have independent targets", async () => {
  const events: (string | number)[] = [];
  const width = 320;
  const { node, root, host } = await sent(
    <SliderTile
      look={{ testID: "sound", title: "Sound", glyph: SEARCH, level: 0.65, value: "65%", width, height: TILE.sliderRow }}
      standing={false}
      onLevel={(value) => events.push(value)}
      detail="Headphones"
      onOpen={() => events.push("open")}
      speaker={{ label: "Mute", toggle: () => events.push("mute") }}
    />,
  );
  expect(words(node("sound-heading"))).toEqual(["Sound", "· Headphones"]);
  expect(node("sound-lead")?.props).toMatchObject({ left: 0, width: TILE.knob, access: { role: "button", label: "Mute" } });
  expect(node("sound-track")?.props).toMatchObject({ left: TILE.knob, right: 0 });
  for (const part of ["heading", "lead"]) host.emit({ type: "press", nodeId: root.nodeId(`sound-${part}`) ?? "" });
  expect(events).toEqual(["open", "mute"]);
  const bounds = { x: 100 + TILE.knob, y: 50, width: width - TILE.knob, height: TILE.flatBar };
  const nodeId = root.nodeId("sound-track") ?? "";
  host.emit({ type: "pointer", nodeId, phase: "down", x: 260, y: 75, bounds });
  host.emit({ type: "pointer", nodeId, phase: "move", x: 90, y: 75, bounds });
  expect(events).toEqual(["open", "mute", 0.5, 0]);
  root.unmount();
});
