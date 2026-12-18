import { describe, expect, test } from "bun:test";
import { matchCommand, plainWish, SEARCH_URL } from "../src/television/lib/voice/commands.ts";
import { bestNamed, likeness, plainName } from "../src/television/lib/voice/names.ts";

interface App {
  id: string;
  name: string;
}
interface Film {
  path: string;
  name: string;
}

const apps: App[] = [
  { id: "dev.dashi.library", name: "Library" },
  { id: "dev.dashi.calendar", name: "Calendar" },
  { id: "dev.dashi.photos", name: "Photos" },
  { id: "dev.netko.toasti", name: "Toasti" },
  { id: "dev.dashi.files", name: "Files" },
];
const films: Film[] = [
  { path: "/home/a/Videos/Cloud.Ferry.2024.1080p.mkv", name: "Cloud.Ferry.2024.1080p" },
  { path: "/home/a/Videos/The Long Quiet.mp4", name: "The Long Quiet" },
  { path: "/home/a/Videos/Series/Harbour Lights S01E02.mkv", name: "Harbour Lights S01E02" },
];
const known = { apps, appName: (app: App) => app.name, films, filmName: (film: Film) => film.name };
const match = (heard: string) => matchCommand(heard, known);

describe("what was said, made plain", () => {
  test("Dashi's name, sounds, polite and asking words go", () => {
    expect(plainWish("Dashi, what's going on today?")).toBe("what's going on today");
    expect(plainWish("Hey Dashi, um, can you open Library please?")).toBe("open library");
    expect(plainWish("OK, I'd like to play Cloud Ferry for me, thanks.")).toBe("play cloud ferry");
    expect(plainWish("Uh. Um.")).toBe("");
  });
});

describe("names", () => {
  test("a film's file name is its words", () => {
    expect(plainName("Cloud.Ferry.2024.1080p")).toBe("cloud ferry");
    expect(plainName("1917")).toBe("1917");
  });

  test("names that sound alike are near; others are not", () => {
    expect(likeness("cloud fairy", "cloud ferry")).toBeGreaterThan(0.6);
    expect(likeness("calendar", "camera")).toBeLessThan(0.6);
  });

  test("the same name first, then one holding every word, then the most alike", () => {
    const names = ["Long Quiet", "The Long Quiet Returns", "Quiet"];
    expect(bestNamed("quiet", names, (name) => name)).toBe("Quiet");
    expect(bestNamed("long quiet", names, (name) => name)).toBe("Long Quiet");
    expect(bestNamed("long quite", names, (name) => name)).toBe("Long Quiet");
    expect(bestNamed("submarine", names, (name) => name)).toBeNull();
  });
});

describe("commands", () => {
  test("open an app by its name, heard loosely", () => {
    expect(match("Open Library.")).toEqual({ kind: "open", app: apps[0] as App });
    expect(match("Dashi, launch the calendar app")).toEqual({ kind: "open", app: apps[1] as App });
    expect(match("Can you open Toasty?")).toEqual({ kind: "open", app: apps[3] as App });
  });

  test("play a film by its name, heard loosely", () => {
    expect(match("Play Cloud Ferry.")).toEqual({ kind: "play", film: films[0] as Film });
    expect(match("play cloud fairy")).toEqual({ kind: "play", film: films[0] as Film });
    expect(match("Watch the long quiet")).toEqual({ kind: "play", film: films[1] as Film });
    expect(match("put on harbour lights")).toEqual({ kind: "play", film: films[2] as Film });
  });

  test("pause and go on", () => {
    expect(match("Pause.")).toEqual({ kind: "media", key: "media-pause" });
    expect(match("pause the movie")).toEqual({ kind: "media", key: "media-pause" });
    expect(match("Resume")).toEqual({ kind: "media", key: "media-play" });
    expect(match("Play.")).toEqual({ kind: "media", key: "media-play" });
    expect(match("keep playing")).toEqual({ kind: "media", key: "media-play" });
  });

  test("home", () => {
    expect(match("Go home.")).toEqual({ kind: "home" });
    expect(match("take me home")).toEqual({ kind: "home" });
  });

  test("search the web, or open a site, in Toasti", () => {
    expect(match("Search for slow cooker recipes")).toEqual({
      kind: "web",
      url: `${SEARCH_URL}slow%20cooker%20recipes`,
      words: "slow cooker recipes",
      search: true,
    });
    expect(match("open youtube")).toEqual({ kind: "web", url: "https://youtube.com", words: "youtube", search: false });
    expect(match("go to netflix dot com")).toEqual({ kind: "web", url: "https://netflix.com", words: "netflix dot com", search: false });
  });

  test("the volume", () => {
    expect(match("Volume up")).toEqual({ kind: "volume", key: "volume-up" });
    expect(match("turn it down")).toEqual({ kind: "volume", key: "volume-down" });
    expect(match("Mute.")).toEqual({ kind: "volume", key: "volume-mute" });
  });

  test("the time, the date and today", () => {
    expect(match("What time is it?")).toEqual({ kind: "time" });
    expect(match("What's the date?")).toEqual({ kind: "date" });
    expect(match("what day is it today")).toEqual({ kind: "date" });
    expect(match("Dashi, what's going on today?")).toEqual({ kind: "today" });
    expect(match("What's on today?")).toEqual({ kind: "today" });
    expect(match("what do I have today")).toEqual({ kind: "today" });
  });

  test("anything else is for an agent, as it was said", () => {
    expect(match("Book a table for two tonight.")).toEqual({ kind: "agent", text: "Book a table for two tonight." });
    expect(match("Show me the weather")).toEqual({ kind: "agent", text: "Show me the weather" });
    expect(match("play some jazz")).toEqual({ kind: "agent", text: "play some jazz" });
    expect(match("open the garage door")).toEqual({ kind: "agent", text: "open the garage door" });
  });

  test("nothing but sounds is nothing", () => {
    expect(match("Um, uh.")).toEqual({ kind: "nothing" });
  });
});
