/**
 * Calendar's date as drawn numerals (design.html IC2-7): ten digits drawn as centre lines on a 64 × 100 box, stroked
 * round, so the date is outlines in every file and needs no font. Tabular: every digit is as wide as the box.
 */

const K = 0.5523;

/** An ellipse's centre line as four cubics. */
const oval = (cx: number, cy: number, rx: number, ry: number): string =>
  `M${cx - rx} ${cy}C${cx - rx} ${cy - K * ry} ${cx - K * rx} ${cy - ry} ${cx} ${cy - ry}` +
  `C${cx + K * rx} ${cy - ry} ${cx + rx} ${cy - K * ry} ${cx + rx} ${cy}` +
  `C${cx + rx} ${cy + K * ry} ${cx + K * rx} ${cy + ry} ${cx} ${cy + ry}` +
  `C${cx - K * rx} ${cy + ry} ${cx - rx} ${cy + K * ry} ${cx - rx} ${cy}Z`;

/** The digits' centre lines, absolute M, L, C and Z only, on the 64 × 100 box. */
const DIGITS: readonly string[] = [
  oval(32, 50, 30, 50),
  "M14 20L40 0L40 100",
  "M2 24C2 10 16 0 32 0C50 0 62 12 62 28C62 44 52 54 40 64L2 100L64 100",
  "M4 0L60 0L28 40C48 40 62 54 62 70C62 88 48 100 32 100C18 100 6 94 0 84",
  "M46 100L46 0L0 70L64 70",
  "M58 0L10 0L6 44C14 40 22 38 32 38C50 38 62 52 62 69C62 88 48 100 30 100C18 100 6 94 0 84",
  `M50 0L12 56${oval(32, 68, 30, 32)}`,
  "M0 0L64 0L22 100",
  `${oval(32, 24, 26, 24)}${oval(32, 72, 30, 28)}`,
  `M14 100L52 44${oval(32, 32, 30, 32)}`,
];

const BOX = { width: 64, height: 100 } as const;
/** The space between two digits, as a share of their height. */
const GAP = 0.06;

const f = (value: number): number => +value.toFixed(2);

/**
 * `text`'s digits as one path's data, centred on `cx`, standing on `baseline`, `height` tall outside their stroke of
 * `weight`.
 */
export function numeralPath(text: string, cx: number, baseline: number, height: number, weight: number): string {
  const s = (height - weight) / BOX.height;
  const advance = BOX.width * s + weight + GAP * height;
  const digits = [...text].filter((each) => each >= "0" && each <= "9");
  const width = digits.length * advance - GAP * height;
  const top = baseline - height + weight / 2;
  return digits
    .map((digit, i) => {
      const left = cx - width / 2 + weight / 2 + i * advance;
      let n = 0;
      return (DIGITS[Number(digit)] ?? "").replace(/-?\d*\.?\d+/g, (value) => `${f(n++ % 2 === 0 ? left + Number(value) * s : top + Number(value) * s)}`);
    })
    .join("");
}
