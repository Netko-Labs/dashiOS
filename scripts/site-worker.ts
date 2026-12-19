import { byteRange, insertSignup, signUp, wishlistPath } from "./site-http.ts";

// Only the Cloudflare bindings used here. The desktop workspace needs no edge runtime dependency.
interface Bindings {
  ASSETS: { fetch(request: Request): Promise<Response> };
  WISHLIST: { prepare(sql: string): { bind(email: string): { run(): Promise<{ success: boolean }> } } };
  SIGNUP_LIMIT: { limit(options: { key: string }): Promise<{ success: boolean }> };
}

function subscribe(request: Request, env: Bindings): Promise<Response> {
  const key = request.headers.get("CF-Connecting-IP") ?? "local";
  return signUp(
    request,
    async (email) => {
      const result = await env.WISHLIST.prepare(insertSignup).bind(email).run();
      if (!result.success) throw new Error("Wishlist insert failed");
    },
    async () => (await env.SIGNUP_LIMIT.limit({ key })).success,
  );
}

// Read only up to the requested end, even when a player probes a large movie for its first two bytes.
async function excerpt(stream: ReadableStream<Uint8Array>, start: number, end: number): Promise<Uint8Array> {
  const reader = stream.getReader();
  const bytes = new Uint8Array(end - start + 1);
  let offset = 0;
  while (offset <= end) {
    const chunk = await reader.read();
    if (chunk.done) throw new Error("Incomplete media stream");
    const value = chunk.value;
    if (offset + value.length > start) {
      bytes.set(value.subarray(Math.max(0, start - offset), end + 1 - offset), Math.max(0, offset - start));
    }
    offset += value.length;
  }
  await reader.cancel();
  return bytes;
}

async function media(request: Request, file: Response): Promise<Response> {
  const headers = new Headers(file.headers);
  headers.set("Accept-Ranges", "bytes");
  const validator = request.headers.get("If-Range");
  if (!file.body || !request.headers.has("Range") || (validator && validator !== headers.get("ETag"))) {
    return new Response(file.body, { headers });
  }
  // Some versions of the asset binding omit the length. Only buffer in that case.
  const buffered = headers.has("Content-Length") ? null : await file.blob();
  const size = buffered?.size ?? Number(headers.get("Content-Length"));
  const range = byteRange(request, size);
  if (!range) return new Response(buffered ?? file.body, { headers });
  const { start, end } = range;
  if (start > end) {
    if (!buffered) await file.body.cancel();
    return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
  }
  headers.set("Content-Range", `bytes ${start}-${end}/${size}`);
  headers.set("Content-Length", String(end - start + 1));
  const body = buffered?.slice(start, end + 1) ?? (start === 0 && end === size - 1 ? file.body : await excerpt(file.body, start, end));
  return new Response(body, { status: 206, headers });
}

export default {
  async fetch(request: Request, env: Bindings): Promise<Response> {
    const url = new URL(request.url);
    if (url.hostname === "www.dashios.dev") url.hostname = "dashios.dev";
    if (url.hostname === "dashios.dev") url.protocol = "https:";
    if (url.pathname === "/index" || url.pathname === "/index.html") url.pathname = "/";
    if (url.href !== request.url) return Response.redirect(url.href, 308);
    if (url.pathname === wishlistPath) return subscribe(request, env);
    if (url.pathname.startsWith("/api/")) return new Response("Not found", { status: 404 });
    const file = await env.ASSETS.fetch(request);
    return file.status === 200 && /\.(mp3|mp4)$/.test(url.pathname) ? media(request, file) : file;
  },
};
