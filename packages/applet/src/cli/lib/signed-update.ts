/** Upgrade an already trusted author, using a package on disk. No key,
 * permission answer or catalog address comes from the supplied files. */
import { trustedComment } from "../../catalog.ts";
import { carriedChoices, consentNames, installFiles, readInstalled } from "../../installed.ts";
import { compareVersions, dashiSatisfies } from "../../manifest.ts";
import { SDK_VERSION, sha256, unpack } from "../../package.ts";
import { verify } from "../../signing/minisign.ts";

export function installSignedUpdate(root: string, bytes: Uint8Array, signature: string): { id: string; version: string } {
  const unpacked = unpack(bytes);
  if ("error" in unpacked) throw new Error(unpacked.error);
  const { manifest } = unpacked;
  const { id, version } = manifest;
  const current = readInstalled(root).find((item) => item.manifest.id === id);
  const key = current?.record.authorKey;
  if (!current || !key) throw new Error(`No trusted installation of ${id}. Install it from its catalog first.`);
  if (current.record.firstParty || current.record.disabled?.reason === "pulled") throw new Error("Use Packages to repair this applet.");
  const checked = verify(bytes, signature, key);
  if (!checked.ok) throw new Error(checked.reason);
  const digest = sha256(bytes);
  if (checked.trustedComment !== trustedComment(manifest, digest)) throw new Error("The signed comment must match the ID, version and digest.");
  if (compareVersions(version, current.record.version) <= 0) throw new Error("A signed update must be newer than the installed applet.");
  if (!dashiSatisfies(manifest.dashi, SDK_VERSION)) throw new Error("The package requires a different Dashi version.");
  const asked = consentNames(manifest);
  const previous = new Set(consentNames(current.manifest));
  const old = current.record;
  installFiles(root, unpacked, {
    version,
    sha256: digest,
    source: "local",
    authorKey: key,
    ...(old.catalog ? { catalog: old.catalog } : {}),
    consent: old.consent.filter((name) => previous.has(name) && asked.includes(name)),
    ...carriedChoices(old, asked),
  });
  return { id, version };
}
