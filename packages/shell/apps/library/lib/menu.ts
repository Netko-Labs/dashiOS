/**
 * The list over a film (model.ts): starting it over, then its subtitles (Off first) when it has any, then its sound
 * tracks when it has more than one. A row says what choosing it asks of dashi-play.
 */

import type { TvFilmRow } from "@dashi/ui/tv";
import type { PlayEvent, PlayRequest } from "./play/shapes.ts";
import { trackWords } from "./words.ts";

export type Tracks = Extract<PlayEvent, { type: "tracks" }>;

export interface MenuRow extends TvFilmRow {
  asks: PlayRequest;
}

export function menuRows(tracks: Tracks | null, locale?: string): MenuRow[] {
  const rows: MenuRow[] = [{ id: "start", name: "Start from the beginning", asks: { type: "seek", to: 0 } }];
  if (tracks && tracks.subtitles.length > 0) {
    rows.push({ id: "subtitles-off", name: "Off", heading: "Subtitles", chosen: tracks.subtitlesAt === null, asks: { type: "subtitles", track: null } });
    for (const track of tracks.subtitles)
      rows.push({
        id: `subtitles-${track.id}`,
        name: trackWords(track, locale),
        chosen: tracks.subtitlesAt === track.id,
        asks: { type: "subtitles", track: track.id },
      });
  }
  if (tracks && tracks.audio.length > 1)
    tracks.audio.forEach((track, index) => {
      rows.push({
        id: `audio-${track.id}`,
        name: trackWords(track, locale),
        ...(index === 0 ? { heading: "Sound" } : {}),
        chosen: tracks.audioAt === track.id,
        asks: { type: "audio", track: track.id },
      });
    });
  return rows;
}
