// Shared by the local Bun preview and the public Worker. Neither exports a list of subscribers.
import { maybe, obj, str } from "../packages/schema/src/index.ts";

export const wishlistPath = "/api/wishlist";
export const insertSignup = "INSERT INTO wishlist (email) VALUES (?) ON CONFLICT(email) DO NOTHING";
export const maxSignupBytes = 2048;
const signup = obj({ email: str({ trim: true, safe: true, max: 254 }) });

function reply(status: number, headers = {}): Response {
  return new Response(null, { status, headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex", ...headers } });
}

// A chunked request can omit Content-Length. Stop reading before parsing an oversized body.
async function signupBody(request: Request): Promise<string | null> {
  const reader = request.body?.getReader();
  if (!reader) return "";
  const bytes = new Uint8Array(maxSignupBytes);
  let size = 0;
  for (;;) {
    const chunk = await reader.read();
    if (chunk.done) return new TextDecoder().decode(bytes.subarray(0, size));
    if (size + chunk.value.length > maxSignupBytes) {
      await reader.cancel();
      return null;
    }
    bytes.set(chunk.value, size);
    size += chunk.value.length;
  }
}

export async function signUp(request: Request, save: (email: string) => Promise<void>, allow?: () => Promise<boolean>): Promise<Response> {
  if (request.method !== "POST") return reply(405, { Allow: "POST" });
  const origin = request.headers.get("Origin");
  if (origin && origin !== new URL(request.url).origin) return reply(403);
  if (request.headers.get("Content-Type")?.split(";")[0]?.trim().toLowerCase() !== "application/json") return reply(415);
  if (Number(request.headers.get("Content-Length")) > maxSignupBytes) return reply(413);
  try {
    if (allow && !(await allow())) return reply(429, { "Retry-After": "60" });
    const body = await signupBody(request);
    if (body === null) return reply(413);
    let parsed: unknown;
    try {
      parsed = JSON.parse(body);
    } catch {
      return reply(400);
    }
    const email = maybe(signup, parsed)?.email.toLowerCase();
    if (!email || email.length > 254 || !/^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/.test(email)) return reply(400);
    await save(email);
    return reply(204);
  } catch {
    return reply(503);
  }
}

// Cloudflare's static asset service returns a complete file even when Safari
// asks for the first two bytes. Serve the same single ranges in both runtimes.
export function byteRange(request: Request, size: number): { start: number; end: number } | null {
  const range = /^bytes=(\d*)-(\d*)$/i.exec(request.headers.get("Range") ?? "");
  if (!range || !(range[1] || range[2]) || request.method !== "GET") return null;
  const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
  const end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
  return { start, end };
}
