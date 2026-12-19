import { Database } from "bun:sqlite";
import { afterEach, beforeEach, expect, test } from "bun:test";
import { siteHandler } from "../site.ts";

let db: Database;
let handle: ReturnType<typeof siteHandler>;
const url = "https://example.org/api/wishlist";

beforeEach(() => {
  db = new Database(":memory:");
  handle = siteHandler(db);
});
afterEach(() => db.close());

function submit(body: string, type = "application/json"): Promise<Response> {
  return handle(new Request(url, { method: "POST", body, headers: { "Content-Type": type } }));
}

test("joining twice confirms the signup both times and retains one address", async () => {
  for (const email of [" Reed@Example.org ", "reed@example.org"]) {
    const response = await submit(JSON.stringify({ email }));
    expect(response.status).toBe(204);
  }
  expect(db.query("SELECT email FROM wishlist WHERE joined_at IS NOT NULL").all()).toEqual([{ email: "reed@example.org" }]);
});

test("invalid requests do not save anything", async () => {
  for (const body of ["{", "{}", "null", '{"email":123}', '{"email":"a b@example.org"}', '{"email":"a@b."}', '{"email":"bad"}']) {
    expect((await submit(body)).status).toBe(400);
  }
  expect((await submit("{}", "text/plain")).status).toBe(415);
  expect(db.query("SELECT * FROM wishlist").all()).toEqual([]);
});

test("a storage error does not confirm a signup", async () => {
  db.run("DROP TABLE wishlist");
  expect((await submit('{"email":"reed@example.org"}')).status).toBe(503);
});

test("the hero and feature links open screenshots in the same viewer", async () => {
  const pageUrl = new URL("/", url).href;
  const captures = new Set<string>();
  const links: string[] = [];
  const check = new HTMLRewriter()
    .on("#stage img", {
      element(photo) {
        captures.add(photo.getAttribute("src") ?? "");
        expect(photo.getAttribute("alt")).toBeTruthy();
        expect(photo.getAttribute("loading")).toBe("lazy");
      },
    })
    .on('a[aria-controls="viewer"]', {
      element(link) {
        links.push(link.getAttribute("href") ?? "");
      },
    });
  await check.transform(await handle(new Request(pageUrl))).text();
  expect(links).toHaveLength(3);
  for (const link of links) expect(captures.has(link)).toBe(true);
  expect(captures.size).toBe(5);
  for (const path of captures) {
    const response = await handle(new Request(new URL(path, pageUrl).href));
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toMatch(/^image\//);
  }
});

test("both signup forms point to the same wishlist and require an email", async () => {
  const page = await handle(new Request(new URL("/", url).href));
  const forms: string[] = [];
  const emails: string[] = [];
  const check = new HTMLRewriter()
    .on("form.signup", {
      element(form) {
        forms.push(`${form.getAttribute("method")} ${form.getAttribute("action")}`);
      },
    })
    .on("form.signup input[type=email][required]", {
      element(input) {
        emails.push(input.getAttribute("name") ?? "");
      },
    });
  await check.transform(page).text();
  expect(forms).toEqual(["post /api/wishlist", "post /api/wishlist"]);
  expect(emails).toEqual(["email", "email"]);
});

test("each Yuzu scene has a preview, a thumbnail, a 4K download and two seekable live loops", async () => {
  const prints = ["tidepool", "cloud-ferry", "orchard", "starfisher", "maple-current", "firefly-station", "saffron-bath"];
  for (const print of prints) {
    for (const suffix of ["", "-small", "-4k"]) {
      const response = await handle(new Request(new URL(`/art/${print}${suffix}.webp`, url).href));
      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toBe("image/webp");
    }
    for (const suffix of ["", "-small"]) {
      const file = new URL(`/art/${print}${suffix}.mp4`, url);
      const response = await handle(new Request(file.href, { headers: { Range: "bytes=4-7" } }));
      expect(response.status).toBe(206);
      expect(response.headers.get("Content-Type")).toBe("video/mp4");
      expect(await response.text()).toBe("ftyp");
    }
  }
});

test("the public site offers the wishlist and never lists addresses", async () => {
  expect((await handle(new Request(url))).status).toBe(405);
  for (const path of ["/wishlist.sqlite", "/scripts/site.ts", "/.git/config"]) {
    expect((await handle(new Request(new URL(path, url).href))).status).toBe(404);
  }
  const pageUrl = new URL("/", url).href;
  const page = await handle(new Request(pageUrl));
  const html = await page.text();
  expect(html).toContain("DashiOs 1.0.0 “Yuzu” · In development");
  expect(html).toContain("Join wishlist");
  expect(html).not.toContain("dnf install");
  expect(html).not.toContain("releases/tag");
  for (const [, file] of html.matchAll(/(?:src|href)="([^"#:]*)"/g)) {
    if (file) expect((await handle(new Request(new URL(file, pageUrl).href))).status).toBe(200);
  }
});

test("inline demos loop silently, with stills and no player controls", async () => {
  const videos: string[] = [];
  let wallpapers = 0;
  const page = await handle(new Request(new URL("/", url).href));
  const check = new HTMLRewriter().on("video", {
    element(element) {
      for (const attr of ["muted", "playsinline", "loop"]) expect(element.hasAttribute(attr)).toBe(true);
      expect(element.hasAttribute("controls")).toBe(false);
      expect(element.hasAttribute("src")).toBe(false);
      if (element.getAttribute("class") === "live-wallpaper") {
        wallpapers++;
        expect(element.getAttribute("preload")).toBe("none");
        return;
      }
      const key = element.getAttribute("data-loop");
      expect(element.hasAttribute("autoplay")).toBe(true);
      expect(element.getAttribute("data-src")).toBe(`films/${key}.mp4`);
      expect(element.getAttribute("poster")).toBe(`films/${key}.webp`);
      if (key) videos.push(key);
    },
  });
  const html = await check.transform(page).text();
  expect(wallpapers).toBe(2);
  expect(videos.sort()).toEqual(["browser", "notes"]);
  expect(html).toContain('data-loop="voice"');
  expect(html).toContain('data-loop="launcher"');
  expect(html).toContain('data-loop="ask"');
  expect(html.match(/aria-controls="conversation"/g)).toHaveLength(2);
  expect(html).toContain("icons/toasti.svg");
  for (const key of videos) {
    const poster = await handle(new Request(new URL(`/films/${key}.webp`, url).href));
    expect(poster.headers.get("Content-Type")).toMatch(/^image\/webp/);
    const movie = await handle(new Request(new URL(`/films/${key}.mp4`, url).href, { method: "HEAD" }));
    expect(movie.headers.get("Content-Type")).toBe("video/mp4");
    expect(movie.headers.get("Accept-Ranges")).toBe("bytes");
    expect(Number(movie.headers.get("Content-Length"))).toBeGreaterThan(0);
    expect(movie.body).toBeNull();
  }
});

test("recordings can seek from a byte offset or from the end", async () => {
  const movie = new URL("/films/browser.mp4", url).href;
  const full = await handle(new Request(movie));
  const bytes = new Uint8Array(await full.arrayBuffer());
  const length = bytes.length;
  expect(new TextDecoder().decode(bytes.slice(4, 8))).toBe("ftyp");
  for (const [range, start, end] of [
    ["0-1", 0, 1],
    ["32-68", 32, 68],
    ["-21", length - 21, length - 1],
    [`${length - 1}-`, length - 1, length - 1],
    [`${length - 2}-${length}`, length - 2, length - 1],
  ] as const) {
    const part = await handle(new Request(movie, { headers: { Range: `bytes=${range}` } }));
    expect(part.status).toBe(206);
    expect(part.headers.get("Content-Range")).toBe(`bytes ${start}-${end}/${length}`);
    expect(new Uint8Array(await part.arrayBuffer())).toEqual(bytes.slice(start, end + 1));
  }
  const pastEnd = await handle(new Request(movie, { headers: { Range: `bytes=${length}-` } }));
  expect(pastEnd.status).toBe(416);
  expect(pastEnd.headers.get("Content-Range")).toBe(`bytes */${length}`);
});

test("Voice serves all three examples and their interactive choices in both languages without preloading speech", async () => {
  const page = await (await handle(new Request(new URL("/", url).href))).text();
  expect(page).toContain('href="#voice"');
  expect(page).toContain('id="voice"');
  expect(page).not.toContain(".mp3");
  const turns = Array.from(page.matchAll(/data-turn="([a-z]+)"/g), (match) => match[1]);
  expect(turns).toEqual(["route", "signin", "chess"]);
  const branches = ["passenger", "mate", "retreat"];
  const examples = await Promise.all(["voice-rail", "voice-chess"].map(async (name) => (await handle(new Request(new URL(`/${name}.js`, url).href))).text()));
  const scenes = examples.join("");
  for (const choice of ["deny", ...branches]) expect(scenes).toContain(`data-choice="${choice}"`);
  expect(scenes).not.toMatch(/<(input|form)\b/i);
  for (const lang of ["en", "es"]) {
    expect(page).toContain(`lang="${lang}"`);
    for (const turn of [...turns, ...branches]) {
      const clip = new URL(`/voice/${lang}-${turn}.mp3`, url).href;
      const info = await handle(new Request(clip, { method: "HEAD" }));
      expect(info.headers.get("Content-Type")).toBe("audio/mpeg");
      expect(info.body).toBeNull();
      const size = Number(info.headers.get("Content-Length"));
      expect(size).toBeGreaterThan(0);
      const start = await handle(new Request(clip, { headers: { Range: "bytes=0-1" } }));
      expect(start.status).toBe(206);
      expect(start.headers.get("Content-Range")).toBe(`bytes 0-1/${size}`);
      expect((await start.arrayBuffer()).byteLength).toBe(2);
    }
  }
});
