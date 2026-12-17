/** The person whose session it is, as the lock and the TV's home show them. */

import { statSync } from "node:fs";
import { userInfo } from "node:os";

/** Whose session this is. */
export function sessionUser(): string {
  return process.env.USER || userInfo().username;
}

/** Where AccountsService keeps the pictures people chose (Settings sets it). */
const PICTURES = "/var/lib/AccountsService/icons";
const MAX_PICTURE_BYTES = 8 * 1024 * 1024;

/** `user`'s account picture, if there is a reasonable one. */
export function accountPicture(user: string, dir = PICTURES): string | undefined {
  if (!/^[a-z_][a-z0-9_.-]*\$?$/i.test(user)) return undefined;
  const path = `${dir}/${user}`;
  try {
    const stat = statSync(path);
    return stat.isFile() && stat.size > 0 && stat.size <= MAX_PICTURE_BYTES ? path : undefined;
  } catch {
    return undefined;
  }
}

/** The name Dashi greets: the account's full name, else its login. */
export async function displayName(user: string): Promise<string> {
  try {
    const getent = Bun.spawn(["getent", "passwd", user], { stdout: "pipe", stderr: "ignore" });
    const line = (await new Response(getent.stdout).text()).trim();
    const gecos = line.split(":")[4]?.split(",")[0]?.trim();
    return gecos || user;
  } catch {
    return user;
  }
}
