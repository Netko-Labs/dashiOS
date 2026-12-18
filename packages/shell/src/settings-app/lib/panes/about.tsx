/**
 * About: Dashi and the machine it runs on. It opens with its first card, not
 * a hero (SE-A33): the system's name and version first. A reading it can't
 * make leaves its row out; "Unknown" never shows (SE-17). Its facts are
 * `Fact`s: each name quiet, its value in ink beside it (D1106).
 */

import { useMemo } from "react";
import { Button, Group } from "../../../shared/cards/index.ts";
import { formatMemory, formatStorage, versionLine } from "../../../shared/machine/index.ts";
import type { PaneContext } from "../../context.ts";
import { Page } from "../../ui.tsx";
import { Setting } from "../setting.tsx";
import { Fact } from "./parts.tsx";

export function AboutPane({ about, openSetup }: Pick<PaneContext, "about" | "openSetup">) {
  // Read once when the pane opens; none of it changes while Settings is up.
  const info = useMemo(() => about(), [about]);
  const cpu = info.processor ? `${info.processor.model}${info.processor.threads > 0 ? ` (${info.processor.threads} threads)` : ""}` : null;
  return (
    <Page title="About">
      <Group testID="about-system">
        <Fact id="about/version" title={info.os?.name ?? "Dashi"} testID="about-version">
          {versionLine(info)}
        </Fact>
        <Fact id="about/name">{info.hostname}</Fact>
        {info.base !== null && (
          <Fact id="about/based-on" testID="about-base">
            {info.base}
          </Fact>
        )}
        <Fact id="about/kernel" testID="about-kernel">
          {info.kernel}
        </Fact>
      </Group>
      <Group testID="about-hardware">
        {cpu !== null && (
          <Fact id="about/processor" testID="about-cpu">
            {cpu}
          </Fact>
        )}
        <Fact id="about/memory" testID="about-memory">
          {formatMemory(info.memory)}
        </Fact>
        {info.gpus.length > 0 && (
          <Fact id="about/graphics" testID="about-gpu">
            {info.gpus}
          </Fact>
        )}
        {info.disk !== null && (
          <Fact id="about/storage" detail={`${formatStorage(info.disk.free)} available`} testID="about-disk">
            {formatStorage(info.disk.total)}
          </Fact>
        )}
      </Group>
      <Group testID="about-setup">
        <Setting id="about/setup-assistant">
          <Button testID="about-setup-open" label="Open…" onPress={openSetup} />
        </Setting>
      </Group>
    </Page>
  );
}
