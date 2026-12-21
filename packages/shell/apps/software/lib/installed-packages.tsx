/**
 * Installed, the apps that came as packages (flows/store row 10): from
 * Fedora, Terra, a COPR or Dashi, each with its source and Open on the one
 * row; Remove… is on its page.
 * Dashi's own parts are listed apart and can't be removed here. Command-line
 * tools aren't listed: dnf can't tell the ones the person added from the
 * thousands the system came with. What the system's first transaction
 * installed (the image: its helpers, Firefox) came with the computer and
 * isn't listed (dnf's history; D333), nor what dnf brought only because
 * another package needed it ("Fcitx5 qt Qt6gui" with Fcitx; D365).
 */

import { Group } from "@dashios/ui";
import type { CatalogEntry, Offer } from "../../../src/shared/software/index.ts";
import { useCatalog } from "./catalog-hooks.ts";
import { StateChip } from "./chip.tsx";
import { SectionHeader } from "./heading.tsx";
import { ItemRow, ROW } from "./item-row.tsx";
import { AppIcon, useActions } from "./parts.tsx";
import { packageMenuItems, rowMenu } from "./row-menu.ts";
import { useServices } from "./services.ts";
import { offerLabel } from "./source-words.ts";

function PackageRow({ entry, offer, label, dashi }: { entry: CatalogEntry; offer: Offer; label: string; dashi: boolean }) {
  const actions = useActions();
  const { copyText } = useServices();
  const icon = entry.icon?.startsWith("/") ? { file: entry.icon } : { url: entry.icon };
  return (
    <ItemRow
      testID={`installed-package:${offer.ref}`}
      openTestID={`installed-package:${offer.ref}:open`}
      onOpen={() => actions.openEntry(entry.key, offer.source)}
      icon={<AppIcon {...icon} name={entry.name} size={ROW.icon} />}
      name={entry.name}
      summary={entry.summary || label}
      line={[dashi ? "Part of Dashi" : "Installed", offer.version, dashi ? "updates with Dashi" : entry.summary ? label : null].filter(Boolean).join(" · ")}
      lineTone="success"
      onMenu={(point) => rowMenu.open(point, packageMenuItems(entry, offer, dashi, actions, copyText))}
      action={entry.desktopId !== null && <StateChip chip={{ kind: "open" }} testID={`open-package:${offer.ref}`} onPress={() => actions.openPackage(entry)} />}
    />
  );
}

export function InstalledPackages({ needle }: { needle: string }) {
  const data = useCatalog();
  if (data === null) return null;
  const rows = data.entries.flatMap((entry) => {
    if (entry.kind !== "app") return [];
    const offer = entry.offers.find((each) => each.kind === "rpm" && each.installed);
    if (!offer) return [];
    if (offer.cameWithSystem || offer.dependency) return [];
    if (needle !== "" && !`${entry.name} ${offer.ref}`.toLowerCase().includes(needle)) return [];
    const dashi = data.sources.find((source) => source.id === offer.source)?.dashi === true;
    return [{ entry, offer, dashi, label: offerLabel(data.sources, offer) }];
  });
  if (rows.length === 0) return null;
  rows.sort((a, b) => Number(a.dashi) - Number(b.dashi) || a.entry.name.localeCompare(b.entry.name));
  return (
    <>
      <SectionHeader title="Apps from packages" detail="The ones you added from Fedora, Terra or a COPR. They aren’t sandboxed." />
      <Group testID="installed-packages">
        {rows.map((row) => (
          <PackageRow key={row.entry.key} {...row} />
        ))}
      </Group>
    </>
  );
}
