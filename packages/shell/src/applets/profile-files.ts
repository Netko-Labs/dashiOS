/**
 * Dashi owns the Open and Save dialogs. An applet never supplies a path or
 * learns one. There is no persistent grant, and export only creates a new
 * regular file. No applet can edit the file after the person saves it.
 */

import { constants } from "node:fs";
import { open } from "node:fs/promises";
import { type ProfileReply, type ProfileRequest, profileJson } from "@dashi/applet";
import type { chooseFile, chooseSaveFile } from "../shared/portal/index.ts";

type Dialogs = {
  chooseFile: typeof chooseFile;
  chooseSaveFile: typeof chooseSaveFile;
};
const filter = { name: "JSON", types: ["application/json"] };
const jsonFile = (path: string): boolean => /\.json$/i.test(path);
const cancelled = { type: "profile-file", result: "cancelled" } as const;
const failed = (message: string): ProfileReply => ({ type: "profile-file", result: "failed", message });
// Pretty-printed and Windows JSON can be larger than the compact document.
const SOURCE_BYTES = 256 * 1024;

async function read(path: string): Promise<ProfileReply> {
  const file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const stat = await file.stat();
    if (!stat.isFile() || stat.size > SOURCE_BYTES) return failed("Choose a regular JSON file under 256 KiB.");
    const bytes = Buffer.alloc(stat.size + 1);
    const { bytesRead } = await file.read(bytes);
    if (bytesRead !== stat.size) return failed("The file changed. Choose it again.");
    const text = profileJson(new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(0, bytesRead)));
    return text === null ? failed("Choose a JSON object up to 30 KiB after removing whitespace.") : { type: "profile-file", result: "opened", text };
  } finally {
    await file.close();
  }
}

async function save(path: string, text: string): Promise<ProfileReply> {
  const file = await open(path, "wx", 0o600);
  try {
    await file.writeFile(`${text}\n`);
    await file.sync();
    return { type: "profile-file", result: "saved" };
  } finally {
    await file.close();
  }
}

export class ProfileDialogs {
  private busy = false;
  constructor(private readonly connect: () => Promise<Dialogs> = () => import("../shared/portal/index.ts")) {}
  async ask(id: string, request: ProfileRequest, closed: () => boolean): Promise<ProfileReply> {
    if (this.busy) return failed("Finish the open file dialog first.");
    this.busy = true;
    try {
      const dialogs = await this.connect();
      if (closed()) return cancelled;
      const path =
        request.action === "open"
          ? await dialogs.chooseFile({ title: `Share a JSON file with ${id}`, filter, accept: jsonFile })
          : await dialogs.chooseSaveFile({ title: `Save a new JSON file from ${id}`, filter, name: request.name });
      if (!path || closed()) return cancelled;
      if (!jsonFile(path)) return failed("Choose a filename ending in .json.");
      if (request.action === "open") return await read(path);
      return await save(path, request.text);
    } catch (error) {
      if (error instanceof Error && "code" in error && error.code === "EEXIST") return failed("That file already exists. Choose a new name.");
      return failed("Dashi could not open the dialog or access that JSON file.");
    } finally {
      this.busy = false;
    }
  }
}

export const profileDialogs = new ProfileDialogs();
