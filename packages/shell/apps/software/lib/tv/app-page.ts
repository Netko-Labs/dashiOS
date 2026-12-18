/**
 * An app's page on a TV, in words: what it is, how it stands here, what can be done with it now, and a few facts. From
 * the catalog's answer where there is one, else from what the tile and this machine know. Pure.
 */

import type { TvChoice } from "@dashi/ui/tv";
import { type AppDetails, formatBytes } from "../../../../src/shared/software/index.ts";
import { type AppState, busyLabel, whereInstalled } from "../model.ts";
import { askReasons, licenseWords, releaseHeading } from "../trust-words.ts";
import type { Loaded } from "./loads.ts";
import type { TvAppRef } from "./places.ts";

export interface TvAppPage {
  app: TvAppRef;
  /** The catalog's icon, once it said; the tile's until then. */
  icon: string | null;
  summary: string;
  byline: string;
  status: string | null;
  /** How far a change to it is, 0 to 1, or null when nobody knows; undefined when nothing is being done. */
  progress: number | null | undefined;
  buttons: TvChoice[];
  facts: { label: string; value: string }[];
  body: string[];
}

interface Fact {
  label: string;
  value: string | null;
}

const said = (facts: readonly Fact[]): { label: string; value: string }[] =>
  facts.flatMap((fact) => (fact.value === null || fact.value === "" ? [] : [{ label: fact.label, value: fact.value }]));

function catalogFacts(details: AppDetails): Fact[] {
  const size = details.installedSize ?? details.downloadSize;
  return [
    { label: "Version", value: details.version },
    { label: "Updated", value: details.released === null ? null : releaseHeading(null, new Date(details.released * 1000)) },
    { label: "Size", value: size === null ? null : formatBytes(size) },
    { label: "License", value: details.license === null ? null : licenseWords(details.license).value },
  ];
}

function machineFacts(state: AppState): Fact[] {
  if (state.kind !== "open" && state.kind !== "update") return [];
  const { version, size, origin } = state.installed;
  return [
    { label: "Version", value: version },
    { label: "Size", value: size === null ? null : formatBytes(size) },
    { label: "From", value: origin },
  ];
}

function buttonsFor(state: AppState, asks: boolean): TvChoice[] {
  if (state.kind === "busy") return [{ id: "stop", words: "Stop" }];
  if (state.kind === "get") return [{ id: "get", words: asks ? "Get…" : "Get" }];
  const rest = [
    { id: "open", words: "Open" },
    { id: "remove", words: "Remove…" },
  ];
  return state.kind === "update" ? [{ id: "update", words: "Update" }, ...rest] : rest;
}

function statusOf(state: AppState, loaded: Loaded<AppDetails>): string | null {
  if (state.kind === "busy") return busyLabel(state.operation);
  if (state.kind === "update") return `${whereInstalled(state.installed)}  ·  An update is waiting`;
  if (state.kind === "open") return whereInstalled(state.installed);
  if (loaded.status === "failed")
    return loaded.offline ? "You’re offline, so there is little to say about it." : "Flathub isn’t responding. Try again in a minute.";
  return loaded.status === "ready" && loaded.value.eol ? "This app is no longer maintained." : null;
}

export function appPage(app: TvAppRef, loaded: Loaded<AppDetails>, state: AppState): TvAppPage {
  const details = loaded.status === "ready" ? loaded.value : null;
  const maker = details?.developer ?? null;
  return {
    app,
    icon: details?.icon ?? app.icon,
    summary: details?.summary || app.summary || app.name,
    byline:
      details === null
        ? loaded.status === "loading"
          ? "Loading…"
          : ""
        : [maker, details.verified ? "Verified by Flathub" : null].filter(Boolean).join("  ·  "),
    status: statusOf(state, loaded),
    progress: state.kind === "busy" ? (state.operation.status === "running" ? (state.operation.progress?.fraction ?? null) : undefined) : undefined,
    buttons: buttonsFor(state, details !== null && askReasons(details).length > 0),
    facts: said(details ? catalogFacts(details) : machineFacts(state)),
    body: details?.description ?? [],
  };
}
