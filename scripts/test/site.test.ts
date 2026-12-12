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

test("the desktop tour links to distinct images served by the site", async () => {
  const pageUrl = new URL("/", url).href;
  const html = await (await handle(new Request(pageUrl))).text();
  const captures = new Set<string>();
  for (const [, path] of html.matchAll(/href="(screens\/[^"]+)"/g)) {
    if (path) captures.add(path);
  }
  expect(captures.size).toBe(7);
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

test("each Yuzu wallpaper has light and dark previews and downloads", async () => {
  const prints = ["tidepool", "cloud-ferry", "orchard", "starfisher", "maple-current", "firefly-station", "saffron-bath"];
  for (const print of prints) {
    for (const suffix of ["", "-small", "-dark", "-dark-small"]) {
      const response = await handle(new Request(new URL(`/art/${print}${suffix}.webp`, url).href));
      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toBe("image/webp");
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
  expect(html).toContain("DashiOs");
  expect(html).toContain("Join wishlist");
  expect(html).not.toContain("dnf install");
  expect(html).not.toContain("releases/tag");
  for (const [, file] of html.matchAll(/(?:src|href)="([^"#:]*)"/g)) {
    if (file) expect((await handle(new Request(new URL(file, pageUrl).href))).status).toBe(200);
  }
});

test("every video chapter has a playable recording and a still for reduced motion", async () => {
  const html = await (await handle(new Request(new URL("/", url).href))).text();
  const chapters = [...html.matchAll(/data-clip="([^"]+)"/g)].map((match) => match[1]);
  expect(chapters).toContain("browser");
  expect(chapters).toContain("launcher");
  for (const [, key] of html.matchAll(/data-watch="([^"]+)"/g)) expect(chapters).toContain(key);
  for (const key of chapters) {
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
