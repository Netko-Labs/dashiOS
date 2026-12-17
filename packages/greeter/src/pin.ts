/** Whether a person has a PIN that would let them in on a TV (docs/signin.md): `dashi-signin` keeps them, and turns one off after five wrong tries. */

import { existsSync } from "node:fs";

const PINS = "/var/lib/dashi-signin/pins";

export function pinWorks(uid: number, exists: (path: string) => boolean = existsSync): boolean {
  return exists(`${PINS}/${uid}`) && !exists(`${PINS}/${uid}.off`);
}
