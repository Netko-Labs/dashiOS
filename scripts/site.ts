// The landing page and its wishlist share one origin. Only site assets are public.
import { Database } from "bun:sqlite";
import { mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "../site");
const WISHLIST = "/api/wishlist";

function publicFiles(): Map<string, string> {
  const files = new Map([["/", join(ROOT, "index.html")]]);
  const assets = new Bun.Glob("**/*.{html,css,js,svg,webp,png,jpg,woff2,txt}");
  for (const file of assets.scanSync({ cwd: ROOT, onlyFiles: true })) files.set(`/${file}`, join(ROOT, file));
  return files;
}

function address(body: unknown): string | null {
  if (!body || typeof body !== "object" || !("email" in body) || typeof body.email !== "string") return null;
  const email = body.email.trim().toLowerCase();
  if (email.length > 254 || !/^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/.test(email)) return null;
  return email;
}

async function signUp(request: Request, db: Database): Promise<Response> {
  if (request.method !== "POST") return new Response(null, { status: 405, headers: { Allow: "POST" } });
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json") return new Response(null, { status: 415 });
  const email = address(await request.json().catch(() => null));
  if (!email) return new Response(null, { status: 400 });
  try {
    db.query("INSERT INTO wishlist (email) VALUES (?) ON CONFLICT(email) DO NOTHING").run(email);
    return new Response(null, { status: 204 });
  } catch {
    return new Response(null, { status: 503 });
  }
}

export function siteHandler(db: Database): (request: Request) => Promise<Response> {
  db.run("CREATE TABLE IF NOT EXISTS wishlist (email TEXT PRIMARY KEY, joined_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)");
  const files = publicFiles();
  return async (request) => {
    const path = new URL(request.url).pathname;
    if (path === WISHLIST) return signUp(request, db);
    if (request.method !== "GET" && request.method !== "HEAD") return new Response(null, { status: 405, headers: { Allow: "GET, HEAD" } });
    const file = files.get(path);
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
    maxRequestBodySize: 2048,
    fetch: siteHandler(db),
  });
  console.log(`DashiOs is listening at ${server.url}`);
}
