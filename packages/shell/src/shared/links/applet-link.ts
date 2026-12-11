/** Packages' Open on an installed applet (D1583): the link that presses its item in the menu bar (applet-store/open-applet.ts serves it). */

export const OPEN_APPLET_ADDRESS = "dashi://store/open-applet";

/** The link for applet `id`. */
export const openAppletLink = (id: string): string => `${OPEN_APPLET_ADDRESS}?id=${encodeURIComponent(id)}`;
