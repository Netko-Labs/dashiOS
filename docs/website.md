# DashiOs website

[The public website](https://dashios.dev/) serves one HTML page with a desktop
tour and two signup forms. The [Worker configuration](../wrangler.toml) maps
`dashios.dev` and `www.dashios.dev` to `dashios-site`. The Worker redirects the
www homepage and index aliases to the canonical HTTPS homepage.

## Preview locally

Run these commands from the repository root with Bun installed.

```sh
bun test scripts/test/site.test.ts scripts/test/site-worker.test.ts
bun run site
```

Open [the Bun preview](http://127.0.0.1:3000/). Opening the HTML directly
previews the visuals only. The Bun server writes to
`$XDG_DATA_HOME/dashios-site/wishlist.sqlite` or
`~/.local/share/dashios-site/wishlist.sqlite`. Set `DASHI_SITE_DATA` to
choose a different private directory outside [site](../site/).

For a closer production test, use Node.js and Wrangler with the local D1 emulator.
The emulator keeps its own data in the ignored `.wrangler/` directory.

```sh
npx wrangler@4.176.0 d1 migrations apply dashios-wishlist --local
npx wrangler@4.176.0 dev --local
```

Open the URL Wrangler prints. Submit the same test address in two sessions.
Check for one row in the local database.

```sh
npx wrangler@4.176.0 d1 execute dashios-wishlist --local --command "SELECT COUNT(*) FROM wishlist"
```

## Wishlist

Both forms send JSON such as `{"email":"reader@example.org"}` to
`POST /api/wishlist`. The [shared handler](../scripts/site-http.ts) caps the
body at 2 KiB, rejects foreign browser origins, validates the address and
normalizes whitespace and case. The Worker rate limit allows ten attempts
per minute per client IP at each Cloudflare location.

The [schema](../scripts/site-migrations/0001_wishlist.sql) stores the email
address and the original signup time. A successful insert and a duplicate
both return an empty 204 response. The API has no subscriber read endpoint.
The Worker collects signups only. Sending launch email is a separate step.

Keep test addresses in local storage. Use the Cloudflare dashboard or an
authenticated D1 session for production administration. A deployment
leaves existing D1 rows in place. It never imports the local preview database.

## Deploy

Use a Wrangler login with access to the Netko Labs account, the D1 database and
the `dashios.dev` zone. The existing database is bound as `WISHLIST`. Add schema
changes as new numbered SQL files under [site-migrations](../scripts/site-migrations/).

```sh
npx wrangler@4.176.0 whoami
npx wrangler@4.176.0 deploy --dry-run
npx wrangler@4.176.0 d1 migrations apply dashios-wishlist --remote
npx wrangler@4.176.0 deploy
```

Only [site](../site/) is public. The Worker handles signups, canonical redirects
and MP4 byte ranges. Check the [crawler rules](https://dashios.dev/robots.txt),
[image sitemap](https://dashios.dev/sitemap.xml) and [share card](https://dashios.dev/share.jpg)
after publishing. The sitemap lists the homepage once and references the five OS
screenshots shown in the tour. Keep the [plain-text overview](../site/llms.txt)
in sync when product availability or links change.

```sh
curl -I https://www.dashios.dev/
curl -I https://dashios.dev/api/wishlist
curl -sS -D - -o /dev/null -r 0-1 https://dashios.dev/art/tidepool-small.mp4
```

Expect a permanent redirect, a 405 allowing only POST and a 206 with the requested
byte range. If a release needs reverting, use the previous deployment in Workers.
A Worker rollback leaves D1 migrations in place.

## Media provenance

Choose **View screenshots** in the hero to open the desktop tour. Use arrow
keys or swipe to change scenes. Select a detail to zoom and Escape to close.
The five [screenshots](../site/screens/) came from a 2560 × 1600 Yuzu VM with
a customized Dock and sample notes. The [feature inventory](desktop-features.md)
describes the browser recording, native Notes demo and illustrated interactions.

The [rebuilt Yuzu scenes](https://github.com/Netko-Labs/dashiOS/tree/b5755608c3f7118397eea9dc25321406992bc44c/art/yuzu)
arrived after those captures. The [wallpaper collection](../site/art/) includes
original 4K WebP downloads, Settings thumbnails, 1080p previews and silent MP4s
encoded from Dashi’s WebM loops. Phones play 540p copies. Reduced motion and
data saving default to the still artwork.

## Web font

The initial page preloads a 70 KB Latin subset of [Inter](../site/fonts/Inter-LICENSE.txt).
The full variable font remains available for other scripts. To rebuild the subset
with FontTools and Brotli installed, run the following from the repository root.
Keep the range in [main.css](../site/main.css) in sync.

```sh
pyftsubset site/fonts/InterVariable.woff2 --flavor=woff2 \
  --unicodes='U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2190-2193,U+21B5,U+2212,U+2215,U+FEFF,U+FFFD,U+2713,U+2726' \
  --output-file=site/fonts/InterLatin.woff2
```
