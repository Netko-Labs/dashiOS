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
