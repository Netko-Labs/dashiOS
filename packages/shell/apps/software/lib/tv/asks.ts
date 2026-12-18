/**
 * What Packages asks on a TV before it goes ahead, in the page's place: the desktop's sheets' questions (sheets.tsx),
 * said for a TV. Cancel is first, so the ring starts on it: a press too many changes nothing. Pure.
 */

import type { TvChoice } from "@dashi/ui/tv";
import type { InstalledApp } from "../../../../src/shared/software/index.ts";

export type Ask =
  | { kind: "remove"; app: InstalledApp }
  | { kind: "get"; id: string; name: string; reasons: readonly string[] }
  | { kind: "system"; count: number; restart: boolean }
  | { kind: "restart" };

const YES: Readonly<Record<Ask["kind"], string>> = { remove: "Remove", get: "Get", system: "Update", restart: "Restart" };

export const answersOf = (ask: Ask): TvChoice[] => [
  { id: "cancel", words: "Cancel" },
  { id: "yes", words: YES[ask.kind] },
];

export function askWords(ask: Ask): { question: string; lines: string[] } {
  switch (ask.kind) {
    case "remove":
      return {
        question: `Remove “${ask.app.name}”?`,
        lines: [
          "The app is taken off this TV. Its settings and data stay, so getting it again picks up where you left off.",
          ...(ask.app.installation === "system" ? ["It is installed for everyone, so you’ll be asked for your PIN or password."] : []),
        ],
      };
    case "get":
      return { question: `Get “${ask.name}”?`, lines: ["It asks for more than most apps:", ...ask.reasons] };
    case "system":
      return {
        question: "Update the system?",
        lines: [
          `${ask.count} ${ask.count === 1 ? "package" : "packages"} will be updated. You’ll be asked for your PIN or password.`,
          ...(ask.restart ? ["The kernel or core libraries are included, so the TV needs a restart afterwards."] : []),
        ],
      };
    case "restart":
      return { question: "Restart now?", lines: ["The TV restarts right away to finish the updates. What plays stops."] };
  }
}
