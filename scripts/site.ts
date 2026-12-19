// The landing page and its wishlist share one origin. Only site assets are public.
import { Database } from "bun:sqlite";
import { mkdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

import { byteRange, insertSignup, maxSignupBytes, signUp, wishlistPath } from "./site-http.ts";

const ROOT = join(import.meta.dir, "../site");
const schema = readFileSync(join(import.meta.dir, "site-migrations/0001_wishlist.sql"), "utf8");

function publicFiles(): Map<string, string> {
  const files = new Map([["/", join(ROOT, "index.html")]]);
  const assets = new Bun.Glob("**/*.{html,css,js,svg,webp,png,jpg,woff2,txt,mp4,mp3,xml}");
  for (const file of assets.scanSync({ cwd: ROOT, onlyFiles: true })) files.set(`/${file}`, join(ROOT, file));
  return files;
}

// Media players request just the bytes around the playhead when seeking.
function recording(request: Request, path: string): Response {
  const media = Bun.file(path);
  const size = media.size;
  const headers = new Headers({ "Content-Type": path.endsWith(".mp3") ? "audio/mpeg" : "video/mp4", "Accept-Ranges": "bytes", "Content-Length": String(size) });
  if (request.method === "HEAD") return new Response(null, { headers });
  const range = byteRange(request, size);
  if (!range) return new Response(media, { headers });
  const { start, end } = range;
  if (start > end) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
  headers.set("Content-Length", String(end - start + 1));
  headers.set("Content-Range", `bytes ${start}-${end}/${size}`);
  return new Response(media.slice(start, end + 1), { status: 206, headers });
}

export function siteHandler(db: Database): (request: Request) => Promise<Response> {
  db.run(schema);
  const save = async (email: string) => {
    db.query(insertSignup).run(email);
  };
  const files = publicFiles();
  return async (request) => {
    const path = new URL(request.url).pathname;
    if (path === wishlistPath) return signUp(request, save);
    if (request.method !== "GET" && request.method !== "HEAD") return new Response(null, { status: 405, headers: { Allow: "GET, HEAD" } });
    const file = files.get(path);
    if (file && /\.(mp3|mp4)$/.test(file)) return recording(request, file);
    return file ? new Response(Bun.file(file)) : new Response("Page not found", { status: 404 });
  };
}

if (import.meta.main) {
  const data = process.env.DASHI_SITE_DATA ?? join(process.env.XDG_DATA_HOME ?? join(homedir(), ".local/share"), "dashios-site");
  mkdirSync(data, { mode: 0o700, recursive: true });
  const db = new Database(join(data, "wishlist.sqlite"));
  const server = Bun.serve({
    hostname: process.env.HOST ?? "127.0.0.1",
    port: Number(process.env.PORT ?? 3000),
    maxRequestBodySize: maxSignupBytes,
    fetch: siteHandler(db),
  });
  console.log(`DashiOs is listening at ${server.url}`);
}
