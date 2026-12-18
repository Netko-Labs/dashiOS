/** Library's words: a film's times as a clock shows them, its length as it is said, a track's name. */

import type { PlayTrack } from "./play/shapes.ts";

const two = (value: number): string => String(value).padStart(2, "0");

/** Seconds as a player shows them: "4:07", "1:02:45". */
export function clockTime(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor((whole % 3600) / 60);
  return hours > 0 ? `${hours}:${two(minutes)}:${two(whole % 60)}` : `${minutes}:${two(whole % 60)}`;
}

/** A length as it is said: "45 s", "12 min", "1 h 32 min", "2 h". */
export function lengthWords(seconds: number): string {
  if (seconds < 60) return `${Math.max(1, Math.round(seconds))} s`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min`;
  const rest = minutes % 60;
  return rest === 0 ? `${Math.floor(minutes / 60)} h` : `${Math.floor(minutes / 60)} h ${rest} min`;
}

/** Elapsed and what is left, for the line under a film: "12:04  ·  −1:18:22"; elapsed alone when the length isn't known. */
export const timesWords = (at: number, length: number | null): string =>
  length === null || length <= 0 ? clockTime(at) : `${clockTime(at)}  ·  −${clockTime(Math.max(0, length - at))}`;

/** A language's code ("en", "spa") in words, when the computer knows it. */
function languageWords(code: string, locale?: string): string | null {
  try {
    const name = new Intl.DisplayNames(locale ? [locale] : undefined, { type: "language", fallback: "none" }).of(code);
    return name ? name.charAt(0).toUpperCase() + name.slice(1) : null;
  } catch {
    return null;
  }
}

/** A track as its row names it: its language, its own title after it when it has one that says more, else its number. */
export function trackWords(track: PlayTrack, locale?: string): string {
  const language = track.language ? languageWords(track.language, locale) : null;
  const title = track.name.trim();
  // A muxer's stand-in for a title says nothing.
  const says = title !== "" && !/^(audio|video|subtitles?|track ?\d*)$/i.test(title);
  if (language) return says && title.toLowerCase() !== language.toLowerCase() ? `${language}  ·  ${title}` : language;
  return says ? title : `Track ${track.id + 1}`;
}
