/**
 * The glyphs a file's right-click menu leads its rows with, as desktop-right-click-* draws them (D1005): Dashi's 16
 * grid, a 1.53 stroke, at most one soft part at 22 %, tinted by the row (the sub at rest, white when lit). Open, Open
 * With, Get Info, Rename, Duplicate and Move to Trash are the frames' own drawings; the rest are drawn the same way.
 */

const svg = (body: string): string => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16">${body}</svg>`;
const line = (d: string): string => `<path d="${d}" fill="none" stroke="#000" stroke-width="1.533" stroke-linecap="round" stroke-linejoin="round"/>`;
const soft = (d: string): string => `<path d="${d}" fill="#000" fill-opacity="0.22" stroke="none"/>`;

const PAGE = "M4.75 1.75H9.25L12.5 5V13C12.5 13.69 11.94 14.25 11.25 14.25H4.75C4.06 14.25 3.5 13.69 3.5 13V3C3.5 2.31 4.06 1.75 4.75 1.75Z";
const CORNER = "M9.25 1.75V4.5C9.25 4.91 9.59 5.25 10 5.25H12.5";
const RING = "M1.75 8a6.25 6.25 0 1 0 12.5 0a6.25 6.25 0 1 0-12.5 0Z";
const BACK_SHEET = "M7.25 5.25H12.25A2 2 0 0 1 14.25 7.25V12.25A2 2 0 0 1 12.25 14.25H7.25A2 2 0 0 1 5.25 12.25V7.25A2 2 0 0 1 7.25 5.25Z";
const BIN_RIM = "M2.25 4.25a5.75 1.75 0 1 0 11.5 0a5.75 1.75 0 1 0-11.5 0Z";
const BIN = "M2.25 4.25L3.6 12.15Q3.75 13.75 5.25 13.75H10.75Q12.25 13.75 12.4 12.15L13.75 4.25";
const FOLDER =
  "M1.75 4.25C1.75 3.42 2.42 2.75 3.25 2.75H6.25L7.75 4.25H12.75C13.58 4.25 14.25 4.92 14.25 5.75V11.75C14.25 12.58 13.58 13.25 12.75 13.25H3.25C2.42 13.25 1.75 12.58 1.75 11.75Z";

export const MENU_GLYPHS = {
  open: svg(`${soft(`${CORNER}H12.5Z`)}${line(PAGE)}${line(CORNER)}`),
  openWith: svg(
    soft("M1.75 2.75H14.25V6H1.75Z") +
      line("M3.75 2.75H12.25A2 2 0 0 1 14.25 4.75V11.25A2 2 0 0 1 12.25 13.25H3.75A2 2 0 0 1 1.75 11.25V4.75A2 2 0 0 1 3.75 2.75Z") +
      line("M1.75 6H14.25"),
  ),
  folder: svg(soft(FOLDER) + line(FOLDER) + line("M6.25 8.75H9.75")),
  info: svg(`${soft(RING)}${line(RING)}${line("M8 7.25V11.25")}<circle cx="8" cy="4.9" r="0.95" fill="#000"/>`),
  rename: svg(soft("M3 10.75L10.6 3.15L12.85 5.4L5.25 13H3Z") + line("M3 10.75L10.6 3.15A1.6 1.6 0 0 1 12.85 5.4L5.25 13H3Z") + line("M9.25 4.5L11.5 6.75")),
  duplicate: svg(
    soft(BACK_SHEET) + line(BACK_SHEET) + line("M10.75 2.5V2.25A.5.5 0 0 0 10.25 1.75H3.75C2.67 1.75 1.75 2.67 1.75 3.75V10.25A.5.5 0 0 0 2.25 10.75H2.5"),
  ),
  compress: svg(
    soft("M1.75 2.25H14.25V5.25H1.75Z") +
      line("M1.75 2.25H14.25V5.25H1.75Z") +
      line("M2.75 5.25V12.25C2.75 13.08 3.42 13.75 4.25 13.75H11.75C12.58 13.75 13.25 13.08 13.25 12.25V5.25") +
      line("M6.5 8.25H9.5"),
  ),
  cut: svg(line("M4.5 9.5a2 2 0 1 0 0 4a2 2 0 1 0 0-4Z") + line("M11.5 9.5a2 2 0 1 0 0 4a2 2 0 1 0 0-4Z") + line("M5.9 10.1L12.25 2.25M10.1 10.1L3.75 2.25")),
  paste: svg(
    soft("M6.25 1.75H9.75V4.25H6.25Z") +
      line(
        "M5.25 3H4.25C3.42 3 2.75 3.67 2.75 4.5V12.75C2.75 13.58 3.42 14.25 4.25 14.25H11.75C12.58 14.25 13.25 13.58 13.25 12.75V4.5C13.25 3.67 12.58 3 11.75 3H10.75",
      ) +
      line("M6.25 1.75H9.75V4.25H6.25Z"),
  ),
  putBack: svg(line("M5.75 3.25L2.75 6.25L5.75 9.25") + line("M2.75 6.25H10C12.07 6.25 13.75 7.93 13.75 10C13.75 12.07 12.07 13.75 10 13.75H7")),
  trash: svg(
    soft("M2.25 4.25A5.75 1.75 0 0 0 13.75 4.25L12.4 12.15Q12.25 13.75 10.75 13.75H5.25Q3.75 13.75 3.6 12.15Z") +
      line(BIN_RIM) +
      line(BIN) +
      line("M6.4 8L6.55 11.25M9.6 8L9.45 11.25"),
  ),
} as const;
