/** Dashi UI's glyphs, on a 16-unit grid and tinted by the Svg `color` (as the shell's own). */

const svg = (body: string): string => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16">${body}</svg>`;
const stroke = (d: string, width = 1.5): string =>
  `<path d="${d}" stroke="#000" stroke-width="${width}" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;

/** Dashi's mark: a bowl of dashi with steam (the menu bar's Dashi menu, About, Setup, the installer). */
export const LOGO = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><path d="M1.5 8.25h13a6.5 6 0 0 1-13 0z" fill="#000"/><path d="M5 1.75c-.9 1 .9 1.9 0 2.9M8 1.25c-.9 1 .9 1.9 0 2.9M11 1.75c-.9 1 .9 1.9 0 2.9" stroke="#000" stroke-width="1.3" fill="none" stroke-linecap="round"/></svg>`;
export const PLAY = svg('<path d="M5 3.8q0-1.2 1.1-.6l6.5 4.1q1 .7 0 1.4l-6.5 4.1q-1.1.6-1.1-.6z"/>');
export const PAUSE = svg(stroke("M5.5 4v8M10.5 4v8", 2.6));
/** The track after this one, and the one before. */
export const SKIP_NEXT = svg(`<path d="M3.6 4.1q0-1.1 1-.5l5.2 3.8q.8.6 0 1.2l-5.2 3.8q-1 .6-1-.5z"/>${stroke("M12.2 4v8", 1.8)}`);
export const SKIP_PREVIOUS = svg(`<path d="M12.4 4.1q0-1.1-1-.5L6.2 7.4q-.8.6 0 1.2l5.2 3.8q1 .6 1-.5z"/>${stroke("M3.8 4v8", 1.8)}`);
/** Two notes under one beam: something plays (Music's idea, as a line). */
export const NOTES = svg(
  `${stroke("M6.2 11.4V3.9l6.2-1.4v7.4")}<circle cx="4.6" cy="11.6" r="1.7" fill="#000"/><circle cx="10.8" cy="10.1" r="1.7" fill="#000"/>`,
);
/** A house. */
export const HOUSE = svg(stroke("M2.6 7.6L8 2.9l5.4 4.7M4.2 6.6v6.2h7.6V6.6M6.7 12.8V9.6h2.6v3.2"));
/** A screen on its foot: the desktop. */
export const SCREEN = svg(stroke("M3.4 3.2h9.2a1 1 0 0 1 1 1v5.6a1 1 0 0 1-1 1H3.4a1 1 0 0 1-1-1V4.2a1 1 0 0 1 1-1zM6 13.2h4M8 10.8v2.4"));
/** Three sliders: settings. */
export const SLIDERS = svg(
  `${stroke("M2.6 4.4h4.2M10.6 4.4h2.8M2.6 11.6h2.2M8.6 11.6h4.8")}<circle cx="8.7" cy="4.4" r="1.7" stroke="#000" stroke-width="1.5" fill="none"/><circle cx="6.7" cy="11.6" r="1.7" stroke="#000" stroke-width="1.5" fill="none"/>`,
);
export const COMPOSE = svg(stroke("M13.5 8.5v3a2 2 0 0 1-2 2h-7a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3M6.5 9.5l.5-2.2 5.2-5.2 1.7 1.7-5.2 5.2z"));
/** A circle with an x: a field's clear button (outlines only: the Svg tints every fill one color). */
export const CLEAR = svg(`<circle cx="8" cy="8" r="6.2" stroke="#000" stroke-width="1.3" fill="none"/>${stroke("M5.9 5.9l4.2 4.2M10.1 5.9l-4.2 4.2", 1.4)}`);
/** An x: dismiss a notice. */
export const CLOSE = svg(stroke("M4.2 4.2l7.6 7.6M11.8 4.2l-7.6 7.6", 1.6));
/** A question mark: something waits on the person (the agents' mark and the capsule's disc on amber). */
export const QUESTION = svg(`${stroke("M5.6 5.6a2.4 2.4 0 1 1 3.6 2.1c-.8.5-1.2 1-1.2 1.9", 1.8)}<circle cx="8" cy="12.4" r="1.1" fill="#000"/>`);
/** A filled rounded square: stop (the capsule's Done while hands-free, a recording). */
export const SQUARE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><rect x="3" y="3" width="10" height="10" rx="2.5" fill="#000"/></svg>`;
/** A plus: add one more (the overview's new Desktop). */
export const ADD = svg(stroke("M8 3.2v9.6M3.2 8h9.6", 1.6));
/** Take away: a row's −, beside the gallery's + (Settings › Lock screen's widgets). */
export const REMOVE = svg(stroke("M3.2 8h9.6", 1.6));
export const CHEVRON_UP = svg(stroke("M4.5 10l3.5-3.5 3.5 3.5", 1.6));
export const CHEVRON_DOWN = svg(stroke("M4.5 6.5l3.5 3.5 3.5-3.5", 1.6));
/** Three dots: "More" where there is no room for the word (a toolbar's, the menu bar's, a row's). One glyph everywhere. */
export const MORE = svg(
  '<circle cx="3.5" cy="8" r="1.3" fill="#000"/><circle cx="8" cy="8" r="1.3" fill="#000"/><circle cx="12.5" cy="8" r="1.3" fill="#000"/>',
);
/** A chevron up over a chevron down: a pop-up button, whose menu opens over it. */
export const CHEVRON_LEFT = svg(stroke("M10 4.5L6.5 8l3.5 3.5", 1.6));
export const CHEVRON_RIGHT = svg(stroke("M6 4.5L9.5 8 6 11.5", 1.6));
/** An arrow ahead: the lock's go button (LK-4). */
export const ARROW_RIGHT = svg(stroke("M3.4 8h9.2M9 4.4L12.6 8 9 11.6", 1.6));
/** An arrow up: send what was typed (a notification's reply, D1575). */
export const ARROW_UP = svg(stroke("M8 12.6V3.4M4.4 7L8 3.4 11.6 7", 1.6));
/** Something went wrong: an exclamation in a circle (ErrorState). */
export const PROBLEM = svg(
  `<circle cx="8" cy="8" r="6.2" stroke="#000" stroke-width="1.3" fill="none"/>${stroke("M8 4.8v3.8", 1.6)}<circle cx="8" cy="11.1" r=".95" fill="#000"/>`,
);
/** No connection: a cloud crossed out (ErrorState's offline kind). */
export const OFFLINE = svg(
  `${stroke("M4.6 12.2h6.6a2.7 2.7 0 0 0 .4-5.4 3.8 3.8 0 0 0-7.2-.6A2.9 2.9 0 0 0 4.6 12.2z", 1.3)}${stroke("M2.4 2.4l11.2 11.2", 1.4)}`,
);
export const CHEVRON_UP_DOWN = svg(stroke("M5.2 6.2L8 3.4l2.8 2.8", 1.5) + stroke("M5.2 9.8L8 12.6l2.8-2.8", 1.5));
/** An octagon with an x: stop (quit) a process. */
export const STOP = svg(`${stroke("M5.5 1.8h5l3.7 3.7v5l-3.7 3.7h-5l-3.7-3.7v-5z", 1.4)}${stroke("M6 6l4 4M10 6l-4 4", 1.5)}`);
export const WARNING = svg(`${stroke("M8 2.2l6.2 11H1.8z", 1.4)}${stroke("M8 6.4v3.2", 1.6)}<circle cx="8" cy="11.5" r=".9" fill="#000"/>`);
export const LOCK = svg(`${stroke("M4.6 7.2V5.4a3.4 3.4 0 0 1 6.8 0v1.8", 1.4)}<rect x="3.4" y="7.2" width="9.2" height="6.8" rx="1.6" fill="#000"/>`);

export const INFO = svg(
  `<circle cx="8" cy="8" r="6" stroke="#000" stroke-width="1.4" fill="none"/>${stroke("M8 7.2v3.8", 1.5)}<circle cx="8" cy="5" r=".95" fill="#000"/>`,
);

export const SEARCH = svg(`<circle cx="7" cy="7" r="4.4" stroke="#000" stroke-width="1.5" fill="none"/>${stroke("M10.4 10.4l3.2 3.2", 1.6)}`);

/** A check mark: the chosen row in a menu, the connected network. */
export const CHECK =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><path d="M3.5 8.5L6.6 11.6L12.5 4.6" stroke="#000" stroke-opacity="1" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>';

/** Power: Sleep (a crescent), Restart (an arrow coming round), Shut Down (the power symbol). */
export const SLEEP = svg(`<path d="M12.9 9.7A5.6 5.6 0 0 1 6.3 3.1a5.6 5.6 0 1 0 6.6 6.6z" fill="#000"/>`);
export const RESTART = svg(stroke("M12.6 8.6A4.7 4.7 0 1 1 11.2 4.7", 1.6) + stroke("M11.6 2.2v2.8H8.8", 1.6));
export const SHUT_DOWN = svg(stroke("M8 2.2v5.4", 1.6) + stroke("M4.9 4.4a4.8 4.8 0 1 0 6.2 0", 1.6));
/** Wi-Fi: three arcs, one over the other (the lock's status, LK-4). */
export const WIFI = svg(stroke("M2.2 6.2a8.2 8.2 0 0 1 11.6 0", 1.5) + stroke("M4.4 8.6a5 5 0 0 1 7.2 0", 1.5) + stroke("M6.6 11a1.9 1.9 0 0 1 2.8 0", 1.5));

/** An eye: a password shown (the sign-in field's reveal, D1164). */
export const EYE = svg(`${stroke("M1.5 8s2.4-4.6 6.5-4.6S14.5 8 14.5 8s-2.4 4.6-6.5 4.6S1.5 8 1.5 8z", 1.4)}<circle cx="8" cy="8" r="2.1" fill="#000"/>`);
/** An eye struck through: a password hidden again. */
export const EYE_OFF = svg(
  `${stroke("M1.5 8s2.4-4.6 6.5-4.6S14.5 8 14.5 8s-2.4 4.6-6.5 4.6S1.5 8 1.5 8z", 1.4)}<circle cx="8" cy="8" r="2.1" fill="#000"/>${stroke("M2.6 2.6l10.8 10.8", 1.5)}`,
);
/** A person with open arms: Accessibility (the lock's and the login's bead, D1164; Settings' pane). */
export const ACCESS = svg(`<circle cx="8" cy="2.9" r="1.45" fill="#000"/>${stroke("M2.8 5.9l5.2 1 5.2-1M8 6.9v3.2M8 10.1l-2.4 4.1M8 10.1l2.4 4.1", 1.5)}`);

/** The home, on the TV's login screen (tv/lib/tiles.tsx): a bulb, a plug, a thermometer, a cloud, a door ajar, a scene's sparks, something passing, a gauge. */
export const BULB = svg(`${stroke("M5.9 10.4a4.4 4.4 0 1 1 4.2 0v1.2H5.9z", 1.4)}${stroke("M6.6 14h2.8", 1.4)}`);
export const PLUG = svg(`${stroke("M5.6 2v3M10.4 2v3M8 11.4V14", 1.5)}<path d="M3.8 5.2h8.4v2.2a4.2 4 0 0 1-8.4 0z" fill="#000"/>`);
export const THERMOMETER = svg(
  `${stroke("M6.2 9V3.6a1.8 1.8 0 0 1 3.6 0V9a3.1 3.1 0 1 1-3.6 0z", 1.4)}<circle cx="8" cy="11.5" r="1.4" fill="#000"/>${stroke("M8 11V6.4", 1.3)}`,
);
export const CLOUD = svg(stroke("M4.6 12.5h6.9a2.9 2.9 0 0 0 .3-5.8 4 4 0 0 0-7.6 1A2.4 2.4 0 0 0 4.6 12.5z", 1.4));
export const DOOR = svg(`${stroke("M2.2 13.8h11.6M4 13.8V2.4h8v11.4", 1.4)}<path d="M4 2.4l5 1.4v11.4L4 13.8z" fill="#000"/>`);
export const SCENE = svg(
  '<path d="M6.6 2.6c.5 3 1.4 3.9 4.4 4.4-3 .5-3.9 1.4-4.4 4.4-.5-3-1.4-3.9-4.4-4.4 3-.5 3.9-1.4 4.4-4.4zM12 9.6c.25 1.6.8 2.1 2.4 2.4-1.6.3-2.15.8-2.4 2.4-.25-1.6-.8-2.1-2.4-2.4 1.6-.3 2.15-.8 2.4-2.4z" fill="#000"/>',
);
export const MOVEMENT = svg(
  `<circle cx="3.6" cy="8" r="1.7" fill="#000"/>${stroke("M7 5.2a4 4 0 0 1 0 5.6M9.6 3.4a6.6 6.6 0 0 1 0 9.2M12.2 1.8a9.4 9.4 0 0 1 0 12.4", 1.4)}`,
);
export const GAUGE = svg(`${stroke("M3.2 12.2a6 6 0 1 1 9.6 0", 1.5)}${stroke("M8 9.4l2.4-3", 1.5)}<circle cx="8" cy="9.4" r="1.2" fill="#000"/>`);
/** A microphone: Dashi listens (the TV's voice band, tv/voice.tsx). */
export const MIC = svg(`<rect x="5.7" y="1.6" width="4.6" height="7.8" rx="2.3" fill="#000"/>${stroke("M3.4 7.4a4.6 4.6 0 0 0 9.2 0M8 12v2.4", 1.5)}`);
/** Two sizes of one letter: text size. */
export const TEXT_SIZE = svg(`${stroke("M1.6 12.6L5.2 3.4l3.6 9.2M2.9 9.6h4.6", 1.5)}${stroke("M10 12.6l2.2-5.4 2.2 5.4M10.8 10.9h2.8", 1.3)}`);
/** A disc half filled: contrast. */
export const CONTRAST = svg(`<circle cx="8" cy="8" r="5.8" stroke="#000" stroke-width="1.4" fill="none"/><path d="M8 2.2a5.8 5.8 0 0 1 0 11.6z" fill="#000"/>`);
