/** Kernel key names (linux/input-event-codes.h) to xkb keysyms (xkeyboard-config's evdev keycodes, symbols/inet). */
export const KERNEL_KEYSYMS: Readonly<Record<string, string>> = {
  KEY_PROG1: "XF86Launch1",
  KEY_PROG2: "XF86Launch2",
  KEY_PROG3: "XF86Launch3",
  KEY_PROG4: "XF86Launch4",
  KEY_KBDILLUMTOGGLE: "XF86KbdLightOnOff",
  KEY_KBDILLUMUP: "XF86KbdBrightnessUp",
  KEY_KBDILLUMDOWN: "XF86KbdBrightnessDown",
  KEY_MICMUTE: "XF86AudioMicMute",
  KEY_BATTERY: "XF86Battery",
  KEY_CONFIG: "XF86Tools",
  KEY_FAVORITES: "XF86Favorites",
};
