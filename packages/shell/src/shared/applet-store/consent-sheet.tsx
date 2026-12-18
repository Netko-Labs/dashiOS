/**
 * The question before an applet gets what it asks for: when Software gets
 * one from the catalog, when an update asks for more, and when one arrives
 * another way and is about to run for the first time (the shell asks then).
 * Its real icon, who made it and who vouches for it ("Reviewed by Dashi",
 * "Signed by its author"), and what it will be able to do in the plain lines
 * Packages' trust card and Settings use (@dashi/applet's permissions.ts).
 * For an update, what is new comes first and what was already allowed folds
 * away. The alert frame (UI-5) with the applet's icon as its tile:
 * `AlertSheet` hung in Packages' window, centred on the shell's own surface.
 * A grant: Enter never says yes, only a click does (UI-6).
 */

import { COMMANDS_CONSENT, cannotDo, describePermission, type Manifest, permissionName, permissionTitle } from "@dashi/applet";
import { ALERT_TILE, type AlertButton, AlertSheet, type AlertSheetProps, MoreButton, RADIUS, SPACE, TYPE, useColors, WEIGHT } from "@dashi/ui";
import { Image, Text, View } from "@mirinjs/metal";
import { useState } from "react";
import { PackageTile } from "../icons/index.ts";

/** The sheet's surface on the shell, with room for its shadow and a long list. */
export const APPLET_CONSENT = { width: 460, height: 560 } as const;
const WIDTH = 420;

/** The line for what it adds to the launcher ("Adds 3 commands to the launcher"), or null when it adds none. */
export function commandsLine(manifest: Pick<Manifest, "commands">): string | null {
  const count = manifest.commands.length;
  return count === 0 ? null : `Adds ${count === 1 ? "1 command" : `${count} commands`} to the launcher`;
}

/** One ask as Settings › Extensions lists it: its name, then what it lets it do (the password note included). */
export interface Ask {
  title: string;
  detail: string;
}

const askOf = (permission: Manifest["permissions"][number]): Ask => ({ title: permissionTitle(permission), detail: describePermission(permission) });

/** One line per permission, each once, in the manifest's order: "Fans · Set fan curves · asks for your password each time". */
export function abilityLines(manifest: Pick<Manifest, "permissions">): string[] {
  return [...new Set(manifest.permissions.map((permission) => `${permissionTitle(permission)} · ${describePermission(permission)}`))];
}

/** What it asks for, split into what is new and what `granted` already allows (none granted: all new); each once. */
export function splitAsks(manifest: Pick<Manifest, "permissions" | "commands">, granted: readonly string[] = []): { fresh: Ask[]; kept: Ask[] } {
  const had = new Set(granted);
  const fresh = new Map<string, Ask>();
  const kept = new Map<string, Ask>();
  const add = (into: Map<string, Ask>, ask: Ask): void => void into.set(`${ask.title}\n${ask.detail}`, ask);
  for (const permission of manifest.permissions) add(had.has(permissionName(permission)) ? kept : fresh, askOf(permission));
  const commands = commandsLine(manifest);
  if (commands) add(had.has(COMMANDS_CONSENT) ? kept : fresh, { title: "Launcher commands", detail: commands });
  return { fresh: [...fresh.values()], kept: [...kept.values()] };
}

/** "By Netko Labs · Reviewed by Dashi · Signed by its author": who made it and who vouches for it (`reviewed` undefined: not known here). */
export function trustLine(manifest: Pick<Manifest, "author">, reviewed: boolean | undefined, signed: boolean): string {
  const review = reviewed === undefined ? null : reviewed ? "Reviewed by Dashi" : "Not reviewed by Dashi";
  return [`By ${manifest.author.name}`, review, signed ? "Signed by its author" : "Added by hand, not signed"]
    .filter((part): part is string => part !== null)
    .join(" · ");
}

export type ConsentKind = "get" | "update" | "allow" | "again";

export interface AppletConsentProps {
  manifest: Manifest;
  /**
   * "get" from Packages, "update" when a new version asks for more, "allow" before one added another way first
   * runs, "again" when a permission taken back is given back (Settings › Extensions).
   */
  kind: ConsentKind;
  /** Dashi's maintainers checked it (the catalog says so); undefined where that isn't known (the shell). */
  reviewed?: boolean;
  /** It comes from the catalog, signed by its author (checked before it is installed). */
  signed?: boolean;
  /** Permission names already allowed: an update lists only what is new up front. */
  granted?: readonly string[];
  /** Its icon's file; the generic package until there is one. */
  icon?: string | null;
  onAnswer(yes: boolean): void;
}

const QUESTION: Record<ConsentKind, (name: string) => string> = {
  get: (name) => `Get “${name}”?`,
  update: (name) => `Update “${name}”?`,
  allow: (name) => `Allow “${name}”?`,
  again: (name) => `Allow “${name}” again?`,
};

const MESSAGE: Record<ConsentKind, string> = {
  get: "It goes in the menu bar. You can turn it off, take back what it can reach, or remove it in Settings › Extensions.",
  update: "The new version asks for more than you allowed before.",
  allow: "It was added to this computer and asks before it runs for the first time.",
  again: "You took this back. It asks again, as when you added it.",
};

/** Its icon on the tile's 40 square; with none, the generic package (D1586, D1601), never its first letter. */
function Icon({ file }: { file: string | null | undefined }) {
  if (!file) return <PackageTile size={ALERT_TILE.size} />;
  return <Image source={file} style={{ width: ALERT_TILE.size, height: ALERT_TILE.size, borderRadius: RADIUS.card }} />;
}

/** Each ask as Settings › Extensions' row has it: the name, and its line under it, muted. */
function Lines({ lines, testID }: { lines: readonly Ask[]; testID: string }) {
  const colors = useColors();
  return (
    <View testID={testID} style={{ flexDirection: "column", gap: SPACE.s }}>
      {lines.map((line) => (
        <View key={`${line.title}\n${line.detail}`} style={{ flexDirection: "column", gap: SPACE.px }}>
          <Text style={{ fontSize: TYPE.body.size, lineHeight: TYPE.body.line, fontWeight: WEIGHT.semibold, color: colors.text }}>{line.title}</Text>
          <Text style={{ fontSize: TYPE.secondary.size, lineHeight: TYPE.secondary.line, color: colors.textMuted }}>{line.detail}</Text>
        </View>
      ))}
    </View>
  );
}

function consentButtons(kind: ConsentKind, onAnswer: (yes: boolean) => void): AlertButton[] {
  return [
    { label: kind === "update" ? "Not now" : "Cancel", testID: "consent-cancel", onPress: () => onAnswer(false), cancel: true },
    {
      label: kind === "get" ? "Get" : kind === "update" ? "Update" : "Allow",
      // "again" allows, as "allow" does.
      testID: "consent-add",
      onPress: () => onAnswer(true),
      kind: "primary",
      isDefault: false,
    },
  ];
}

/** The sheet's words and buttons: the icon and the question, who vouches for it, what it can do. Esc says no; Enter says nothing. */
function useAppletConsent({ manifest, kind, reviewed, signed = false, granted, icon, onAnswer }: AppletConsentProps): AlertSheetProps {
  const colors = useColors();
  const [showKept, setShowKept] = useState(false);
  const { fresh, kept } = splitAsks(manifest, kind === "update" || kind === "again" ? granted : []);
  const cannot = cannotDo(manifest.permissions);
  const caption = { fontSize: TYPE.caption.size, lineHeight: TYPE.caption.line, fontWeight: WEIGHT.semibold, color: colors.textMuted } as const;
  return {
    testID: "applet-consent",
    width: WIDTH,
    question: QUESTION[kind](manifest.name),
    message: MESSAGE[kind],
    glyph: "",
    icon: <Icon file={icon} />,
    buttons: consentButtons(kind, onAnswer),
    children: (
      <>
        <Text style={{ fontSize: TYPE.secondary.size, lineHeight: TYPE.secondary.line, color: colors.textMuted }}>{trustLine(manifest, reviewed, signed)}</Text>
        <View style={{ flexDirection: "column", gap: SPACE.s }}>
          <Text style={caption}>
            {fresh.length === 0
              ? "It asks for nothing more than showing itself in the menu bar"
              : kind === "update"
                ? "New"
                : kind === "again"
                  ? "It will be able to again"
                  : "It will be able to"}
          </Text>
          <Lines lines={fresh} testID="applet-consent:new" />
          {kept.length > 0 && (
            <MoreButton
              testID="applet-consent:kept-toggle"
              open={showKept}
              more={`Already allowed (${kept.length})`}
              less="Hide what is allowed"
              onPress={() => setShowKept((now) => !now)}
            />
          )}
          {showKept && <Lines lines={kept} testID="applet-consent:kept" />}
          {cannot !== null && <Text style={{ fontSize: TYPE.secondary.size, color: colors.textMuted }}>{cannot}</Text>}
        </View>
      </>
    ),
  };
}

/** In a window (Software): a sheet hung from its toolbar. */
export function AppletConsentSheet(props: AppletConsentProps) {
  return <AlertSheet {...useAppletConsent(props)} />;
}

/** On the shell's own surface (an applet added another way): the same sheet, centred. */
export function AppletConsentCard(props: AppletConsentProps) {
  return <AlertSheet {...useAppletConsent(props)} place="screen" />;
}
