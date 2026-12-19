import { Database } from "bun:sqlite";
import { expect, test } from "bun:test";
import { siteHandler } from "../site.ts";
import worker from "../site-worker.ts";

const origin = "https://dashios.dev";
const endpoint = `${origin}/api/wishlist`;

function bindings(db: Database, allowed = true) {
  return {
    ASSETS: { fetch: siteHandler(db) },
    SIGNUP_LIMIT: { limit: async () => ({ success: allowed }) },
    WISHLIST: {
      prepare: (sql: string) => ({
        bind: (email: string) => ({
          run: async () => {
            db.query(sql).run(email);
            return { success: true };
          },
        }),
      }),
    },
  };
}

function submit(email: string, from = origin): Request {
  return new Request(endpoint, {
    method: "POST",
    body: JSON.stringify({ email }),
    headers: { Origin: from, "Content-Type": "application/json; charset=utf-8" },
  });
}

test("the Worker writes one normalized signup and exposes no read endpoint", async () => {
  using db = new Database(":memory:");
  const env = bindings(db);
  for (const address of [" Mei@Example.org ", "mei@example.org"]) {
    const response = await worker.fetch(submit(address), env);
    expect(response.status).toBe(204);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.text()).toBe("");
  }
  expect(db.query("SELECT email FROM wishlist WHERE joined_at IS NOT NULL").all()).toEqual([{ email: "mei@example.org" }]);
  const get = await worker.fetch(new Request(endpoint), env);
  expect(get.status).toBe(405);
  expect(get.headers.get("Allow")).toBe("POST");
  expect(get.headers.get("X-Robots-Tag")).toBe("noindex");
  expect((await worker.fetch(new Request(`${endpoint}/list`), env)).status).toBe(404);
  db.run("DROP TABLE wishlist");
  expect((await worker.fetch(submit("lin@example.org"), env)).status).toBe(503);
});

test("the Worker rejects abusive, oversized and invalid requests before writing", async () => {
  using db = new Database(":memory:");
  const env = bindings(db);
  const email = "reed@example.org";
  expect((await worker.fetch(submit(email, "https://other.example"), env)).status).toBe(403);
  expect((await worker.fetch(submit("x".repeat(2049)), env)).status).toBe(413);
  expect((await worker.fetch(submit("invalid"), env)).status).toBe(400);
  const denied = await worker.fetch(submit(email), bindings(db, false));
  expect(denied.status).toBe(429);
  expect(denied.headers.get("Retry-After")).toBe("60");
  expect(db.query("SELECT * FROM wishlist").all()).toEqual([]);
});

test("homepage aliases permanently redirect to one HTTPS address without losing the query", async () => {
  using db = new Database(":memory:");
  const env = bindings(db);
  for (const alias of ["http://dashios.dev/", "https://www.dashios.dev/", "https://dashios.dev/index.html"]) {
    const response = await worker.fetch(new Request(`${alias}?from=notes`), env);
    expect(response.status).toBe(308);
    expect(response.headers.get("Location")).toBe(`${origin}/?from=notes`);
  }
});

test("the Worker serves audio and video probes across chunk boundaries with or without a known length", async () => {
  using db = new Database(":memory:");
  const env = bindings(db);
  for (const known of [true, false]) {
    env.ASSETS.fetch = async () => {
      const headers = new Headers({ "Content-Type": "video/mp4" });
      if (known) headers.set("Content-Length", "12");
      const stream = new ReadableStream({
        start(controller) {
          for (const part of ["abcd", "efgh", "ijkl"]) controller.enqueue(new TextEncoder().encode(part));
          controller.close();
        },
      });
      return new Response(stream, { headers });
    };
    const read = (range: string, path = "/art/sample.mp4") => worker.fetch(new Request(`${origin}${path}`, { headers: { Range: `bytes=${range}` } }), env);
    const audio = await read("0-1", "/voice/en-class.mp3");
    expect(audio.status).toBe(206);
    expect(await audio.text()).toBe("ab");
    const middle = await read("2-8");
    expect(middle.status).toBe(206);
    expect(middle.headers.get("Content-Range")).toBe("bytes 2-8/12");
    expect(await middle.text()).toBe("cdefghi");
    expect(await (await read("0-1")).text()).toBe("ab");
    expect(await (await read("-2")).text()).toBe("kl");
    expect((await read("12-")).status).toBe(416);
  }
});

test("the crawler sees a single canonical page, its desktop images and share card without running scripts", async () => {
  using db = new Database(":memory:");
  const env = bindings(db);
  const read = (path: string) => worker.fetch(new Request(origin + path), env);
  const page = await (await read("/")).text();
  expect(page).toContain(`rel="canonical" href="${origin}/"`);
  expect(page).toContain(`property="og:image" content="${origin}/share.jpg"`);
  expect((await read("/share.jpg")).headers.get("Content-Type")).toBe("image/jpeg");
  const schema = page.match(/<script type="application\/ld\+json">([\s\S]+?)<\/script>/)?.[1] ?? "";
  expect(JSON.parse(schema)).toMatchObject({
    "@graph": [
      { "@type": "WebSite", url: `${origin}/` },
      { "@type": "SoftwareApplication", name: "DashiOs" },
    ],
  });
  const rules = await (await read("/robots.txt")).text();
  expect(rules).toContain(`Sitemap: ${origin}/sitemap.xml`);
  expect(rules).toContain("Disallow: /api/");
  const sitemap = await (await read("/sitemap.xml")).text();
  expect(sitemap.match(/<loc>.*?<\/loc>/g)).toEqual([`<loc>${origin}/</loc>`]);
  const images = [...sitemap.matchAll(/<image:loc>(.*?)<\/image:loc>/g)];
  expect(images.length).toBe(5);
  for (const [, image] of images) {
    const url = new URL(image ?? "");
    expect(url.origin).toBe(origin);
    expect(page).toContain(`src="${url.pathname.slice(1)}"`);
    expect((await read(url.pathname)).status).toBe(200);
  }
  expect((await read("/unknown")).status).toBe(404);
});
