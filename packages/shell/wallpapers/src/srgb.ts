/** sRGB's transfer, both ways (channels 0..1): the one thing the workers need of colour, without the kit. */

export const toSrgb = (c: number): number => (c <= 0.0031308 ? 12.92 * c : 1.055 * Math.max(0, c) ** (1 / 2.4) - 0.055);
export const toLin = (c: number): number => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
