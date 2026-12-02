/**
 * A track's title as a person reads it (D1163): a player that has no title for what it plays names it by where it
 * is (Helium plays a bare file as "127.0.0.1:8765/Slow%20Tide.wav"; others give "file:///…" or "https://…"). A
 * host and a port are not a song: such a title becomes the file's own name, its escapes undone ("Slow Tide.wav").
 * A real title is kept as it is.
 */

/**
 * A URL with a scheme ("https://", "file://"), or a bare host with an optional port before a path ("127.0.0.1:8765/…"):
 * a host as a browser writes it, lower case, so a title with capitals ("Mr.Brightside/Remix") is never taken for one.
 */
const SCHEME = /^[a-z][a-z0-9+.-]*:\/\//i;
const HOST_PATH = /^(localhost|[a-z0-9-]+(\.[a-z0-9-]+)+|\[[0-9a-f:]+\])(:\d{1,5})?\//;

/** `segment` with its %-escapes undone, or as it is when they don't decode. */
function unescaped(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

/** The title to show for `title`: the file's name when the title is only where the track is, else the title. */
export function trackTitle(title: string): string {
  const where = title.trim();
  const scheme = SCHEME.test(where);
  if (!scheme && !HOST_PATH.test(where)) return title;
  const path = (scheme ? where.replace(SCHEME, "") : where).replace(/[?#].*$/, "");
  const parts = path.split("/").filter((part) => part !== "");
  // The first part is the host (none for file:///): a title that is only a host keeps its host, without the port.
  const name = parts.length > 1 ? (parts.at(-1) ?? "") : (parts[0] ?? "").replace(/:\d+$/, "");
  const clean = unescaped(name).trim();
  return clean === "" ? title : clean;
}
