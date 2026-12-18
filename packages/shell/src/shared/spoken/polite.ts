/**
 * Words heard, made plain to act on by rule: in lower case, without accents or punctuation, and without the polite words
 * said around a wish ("OK", "please", "Dashi"). The assistant's rules (agents/assistant) and the TV's commands
 * (television/) read what was said through these.
 */

/** Lower case, accents and punctuation gone (an apostrophe kept), one space between words. */
export const flatWords = (heard: string): string =>
  heard
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^\p{L}\p{N}' ]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();

/** Said before or after the words themselves, and still the same wish. */
const POLITE =
  /^(?:ok(?:ay)?|thanks|thank you|gracias|vale|bueno|dashi|hey dashi|please|por favor|so|and|y)\s+|\s+(?:thanks|thank you|gracias|please|por favor|dashi|for now|por ahora)$/g;

/** `flatWords`, with the polite words around it taken off, however many there are. */
export function withoutPolite(heard: string): string {
  let text = flatWords(heard);
  for (let before = ""; before !== text; ) {
    before = text;
    text = text.replace(POLITE, "").trim();
  }
  return text;
}

/** Sounds made while thinking, in English and Spanish: never a word of their own. */
export const THINKING_SOUNDS: ReadonlySet<string> = new Set("um umm uhm uh uhh uh-uh eh ehm ah er erm hm hmm mm mmm mhm".split(" "));
