/** A film on a TV (D1722): the frames' embed, the line at its foot, the list over it, and a begun film's bar on its tile. */

import { expect, test } from "bun:test";
import { render, View } from "@mirinjs/metal";
import { TvFilm, type TvFilmProps, type TvKey, TvPage, TvPictures } from "../src/tv/index.ts";
import { fakeHost, layOut } from "./host.ts";
import { windowKey } from "./support/controls-view.ts";
import { settle } from "./support/time.ts";

const LINE = { name: "Harbour", about: "Paused", hint: "Center plays", times: "12:04  ·  −1:18:22", progress: 0.25 };

async function film(props: Partial<TvFilmProps> = {}) {
  const host = fakeHost();
  const keys: TvKey[] = [];
  const root = render(<TvFilm socket="/run/user/1000/film.sock" line={LINE} lineShown onKey={(key) => keys.push(key)} {...props} />, host.transport);
  await settle();
  layOut(host, root.nodeId("tv-film"), 1920, 1080);
  await settle();
  const shows = (testID: string): boolean => root.nodeId(testID) !== undefined;
  const says = (words: string): boolean => host.last().includes(JSON.stringify(words));
  return { root, host, keys, shows, says };
}

test("the film's frames come on its socket, the size of the screen", async () => {
  const { root, host, shows } = await film();
  expect(shows("tv-film-frames")).toBe(true);
  const tree = host.last();
  expect(tree).toContain('"type":"embed"');
  expect(tree).toContain('"socket":"/run/user/1000/film.sock"');
  expect(tree).toMatch(/"type":"embed","props":\{[^}]*"width":1920[^}]*"height":1080/);
  root.unmount();
});

test("with no socket there are no frames, and what is wrong is said in the film's place", async () => {
  const { root, shows, says } = await film({ socket: null, note: "This film needs an AV1 decoder." });
  expect([shows("tv-film-frames"), shows("tv-film-note"), says("This film needs an AV1 decoder.")]).toEqual([false, true, true]);
  root.unmount();
});

test("the line says the film's name, how it stands with what the buttons do, its times, and how far it is", async () => {
  const { root, shows, says } = await film();
  expect([says("Harbour"), says("Paused  ·  Center plays"), says("12:04  ·  −1:18:22"), shows("tv-film-progress")]).toEqual([true, true, true, true]);
  root.unmount();
  const bare = await film({ line: { ...LINE, about: "", progress: undefined } });
  expect([bare.says("Center plays"), bare.shows("tv-film-progress")]).toEqual([true, false]);
  bare.root.unmount();
});

test("the list has the ring on one row, headings where groups start, and no list without one", async () => {
  const rows = [
    { id: "start", name: "Start from the beginning" },
    { id: "s-off", name: "Off", heading: "Subtitles", chosen: true },
    { id: "s-0", name: "Spanish" },
  ];
  const { root, shows, says } = await film({ menu: { rows, at: 2 } });
  expect([shows("tv-film-menu"), shows("tv-film-row-s-0"), shows("tv-ring"), says("Subtitles"), says("Spanish")]).toEqual([true, true, true, true, true]);
  root.unmount();
  const none = await film();
  expect([none.shows("tv-film-menu"), none.shows("tv-ring")]).toEqual([false, false]);
  none.root.unmount();
});

test("every key is the film's to hear", async () => {
  const { root, host, keys } = await film();
  for (const key of ["left", "enter", "escape"]) host.emit(windowKey(root.nodeId("tv-film") ?? "", key) as Parameters<typeof host.emit>[0]);
  await settle();
  expect(keys).toEqual([
    { kind: "move", direction: "left" },
    { kind: "choose", held: false },
    { kind: "back", held: false },
  ]);
  root.unmount();
});

test("a film begun has a bar along its tile's foot", async () => {
  const host = fakeHost();
  const tiles = [
    { id: "a", name: "Harbour", note: "1 h 30 min", picture: () => <View />, progress: 0.4 },
    { id: "b", name: "Orchard", note: "12 min", picture: () => <View /> },
  ];
  const root = render(
    <TvPage title="Library" where="Films" time="9:41" hint="Center plays" onKey={() => {}}>
      <TvPictures tiles={tiles} named at={0} onPress={() => {}} />
    </TvPage>,
    host.transport,
  );
  await settle();
  layOut(host, root.nodeId("tv-page"), 1920, 1080);
  await settle();
  expect([root.nodeId("tv-picture-progress-a") !== undefined, root.nodeId("tv-picture-progress-b") !== undefined]).toEqual([true, false]);
  root.unmount();
});
