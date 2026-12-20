/**
 * The surfaces the glass rounds drew (decisions.md D760 to D769): the Dock, the banners' lane and Control
 * Center's Now Playing tile. Values only, gathered into `GLASS` (glass.ts): nothing reads them yet but
 * design.html (H24); y4 builds them and may move each beside its component. The lock's were C · Split's
 * until Mochi's lock replaced it (theme/lock.ts, D980).
 */

/**
 * The Dock (D764): radius `radius`; a hover label of regular glass `label.height` tall, `label.gap` above
 * the icon, after `label.delayMs`; a count badge and a download bar in ink; autohide shows nothing but a
 * `reveal.band` point band at the edge, which opens it after `reveal.restMs` at rest; magnification grows
 * the icon under the pointer to `magnify.peak` and its neighbours to `magnify.neighbour`, lifted
 * `magnify.lift`. The label is `label.radius` round with `label.padding` at its sides and at most
 * `label.maxWidth` wide; a count is a pill `badge.height` tall (at least as wide), `badge.padding` at its
 * sides, `badge.offset` out past the icon's top right corner, ringed `badge.ring` in the Dock's twin; the
 * download's plate sits `download.bottom` above the icon's foot, the bar `download.border` inside it.
 * By night over near black (a maximized dark window, a black wallpaper) its glass lifts a little (DK-7, D1505 to
 * D1508): a white veil at `lift.veil` over the glass (today's smoke, about #1F1F23 over black, becomes about
 * #2A2A2E) and a rim of white at `lift.rim`, `lift.rimPx` device pixels wide, just inside its edge. All of it where
 * the backdrop's tone (the compositor's mean behind the pane) is at most `lift.full` in luminance, none from
 * `lift.clear`, smoothly between; it eases in over `lift.inMs` and out over `lift.outMs`. Never the menu bar, menus
 * or the launcher.
 */
const DOCK = {
  radius: 20,
  label: { height: 26, gap: 8, delayMs: 300, radius: 9, padding: 11, maxWidth: 320 },
  badge: { height: 18, padding: 5, offset: 5, ring: 2 },
  download: { height: 6, inset: 6, bottom: 5, border: 1 },
  reveal: { band: 2, restMs: 250 },
  magnify: { peak: 1.42, neighbour: 1.18, lift: 12 },
  lift: { colour: "#FFFFFF", veil: 0.05, rim: 0.06, rimPx: 1, full: 0.007, clear: 0.017, inMs: 420, outMs: 250 },
} as const;

/**
 * Banners (NO-6, D729): regular glass `width` wide, radius `radius`, in their own lane left of the widget
 * column, top-aligned with it, newest on top, `gap` apart.
 */
const BANNER = { width: 356, radius: 18, gap: 8 } as const;

/**
 * Control Center's Now Playing tile (CC-7, D765): a tile `height` tall (a grid row) on a fill, the sleeve a `sleeve`
 * square at a card's corners, as the Mochi frames draw it (D1000).
 */
const NOW_PLAYING = { height: 62, sleeve: 40 } as const;

/**
 * Where a dragged window would tile (WI-10, D767): a pane of `level` glass, radius `radius`, `inset` in
 * from the frame it would take, never the accent. The compositor draws it; the shell sends this (`layout`).
 */
const TILE_PREVIEW = { level: "thin", radius: 10, inset: 6 } as const;

export const GLASS_SURFACES = { dock: DOCK, banner: BANNER, nowPlaying: NOW_PLAYING, tilePreview: TILE_PREVIEW } as const;
