/**
 * What Library and dashi-play say to each other (docs/play.md): the requests Library writes, a line each, and the
 * events and the still's line it reads. The Rust types are `crates/dashi-play/src/protocol.rs`; one of every message
 * is in `test/fixtures/play/messages.json`, written from them and parsed here (test/play-contract.test.ts). A field a
 * later dashi-play adds is passed over.
 */

import { bool, type Infer, int, list, literal, nullable, num, obj, optional, str, tagged } from "@dashi/shape";

const LOOSE = { strict: false } as const;

export const PlayRequestShape = tagged("type", {
  open: obj({ path: str(), at: optional(num({ min: 0 })), paused: optional(bool()) }),
  play: obj({}),
  pause: obj({}),
  seek: obj({ to: num({ min: 0 }) }),
  audio: obj({ track: int({ min: 0 }) }),
  subtitles: obj({ track: nullable(int({ min: 0 })) }),
  stop: obj({}),
});
export type PlayRequest = Infer<typeof PlayRequestShape>;

const TrackShape = obj({ id: int({ min: 0 }), name: str(), language: nullable(str()) }, LOOSE);
export type PlayTrack = Infer<typeof TrackShape>;

export const PlayStateShape = literal("loading", "playing", "paused", "ended", "stopped");
export type PlayState = Infer<typeof PlayStateShape>;

export const PlayEventShape = tagged("type", {
  ready: obj({ version: int() }, LOOSE),
  state: obj({ state: PlayStateShape }, LOOSE),
  position: obj({ at: num(), length: nullable(num()), dropped: num() }, LOOSE),
  tracks: obj({ audio: list(TrackShape), subtitles: list(TrackShape), audioAt: nullable(int()), subtitlesAt: nullable(int()) }, LOOSE),
  error: obj({ kind: literal("unreadable", "unsupported", "sound", "failed"), words: str() }, LOOSE),
});
export type PlayEvent = Infer<typeof PlayEventShape>;

/** What `dashi-play still` prints about a film. */
export const StillShape = obj(
  { playable: bool(), needs: nullable(str()), length: nullable(num()), width: nullable(int()), height: nullable(int()), written: bool() },
  LOOSE,
);
export type Still = Infer<typeof StillShape>;

/** The protocol's version this Library speaks. */
export const PLAY_VERSION = 1;
