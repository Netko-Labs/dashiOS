/**
 * Packages' Open on an installed applet (D1543): `dashi://store/open-applet?id=<applet id>` opens the applet's item
 * in the menu bar as a press would, so its popover (or the window it opens) comes up where the person would look for
 * it. The app sends it over the links socket (shared/links); the launcher lists no row for it, since a row can't name
 * the applet. An applet with no item in the bar now (a launcher extension, one in "…") answers why, and nothing opens.
 */

import { type ActionDef, type ActionSource, failed, invalid, ok, ready } from "../actions/index.ts";
import { OPEN_APPLET_ADDRESS } from "../shared/links/index.ts";

/** `open(id)` presses applet `id`'s item in the bar; false when no bar shows one. */
export function openAppletSource(open: (id: string) => boolean): ActionSource {
  const action: ActionDef = {
    address: OPEN_APPLET_ADDRESS,
    title: "Open an Applet",
    description: "",
    properties: { id: { type: "string", description: "The applet's id, as its manifest names it." } },
    required: ["id"],
    scope: null,
    readOnly: true,
    destructive: false,
    who: "person",
    source: "packages",
    keywords: { en: [] },
    kind: "open",
    check: (args) => {
      const id = args.id;
      if (typeof id !== "string" || id === "") return invalid("Which applet? Its id is missing.");
      return ready(() => Promise.resolve(open(id) ? ok("The applet is open.") : failed("It has no item in the menu bar now.")));
    },
  };
  return { id: "packages", actions: () => [action] };
}
