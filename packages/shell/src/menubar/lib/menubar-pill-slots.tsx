/**
 * The bar's one indicator (decisions.md D138, D261), as a slot of the menu
 * bar's status side (menubar-program-slots.tsx): nothing of Dashi's agent
 * at rest. It shows only while something acts on the computer that the
 * person is not already watching: an agent connected from outside, a run,
 * or Dashi's own agent kept working on its own. It is a safety rule, not
 * decoration: the person can always see, and stop, what acts. A click opens
 * the agents' panel, where each one has its row and Stop.
 */

import { isRistrettoName, RISTRETTO } from "@dashios/ui";
import { useSyncExternalStore } from "react";
import { AgentMark } from "../../agent-mark.tsx";
import type { Turn } from "../../agents/index.ts";
import { DEFAULT_PERSONA, markSvg } from "../../shared/pill/index.ts";
import type { BarPill } from "../pill.ts";
import type { ProgramContext, StatusSources } from "./menubar-program-slots.tsx";
import type { StatusSlot } from "./menubar-status.tsx";
import { NARROWER_TURN_FORMS, TURN_CHIP, TurnChip, type TurnForm, turnLabel } from "./turn-chip.tsx";

const NEVER = () => () => {};

export interface PillNow {
  colour: string;
  /** The persona's mark, as SVG. */
  glyph: string;
  name: string;
}

/** The persona's colour, mark and name, read live; null without a pill. */
export function usePill(pill: BarPill | undefined, agent: string): PillNow | null {
  const persona = useSyncExternalStore(pill?.hub.persona.subscribe ?? NEVER, pill ? pill.hub.persona.getSnapshot : () => DEFAULT_PERSONA);
  if (!pill) return null;
  // The default mauve follows the appearance (its ink by day, its Dark tone by night); a colour the person chose is
  // theirs, its deep tone when it names one of Ristretto's (D857).
  const chosen = persona.colour.toLowerCase() === DEFAULT_PERSONA.colour.toLowerCase() ? null : persona.colour;
  const colour = chosen === null ? agent : isRistrettoName(chosen) ? RISTRETTO[chosen].deep.words : chosen;
  return { colour, glyph: markSvg(persona.mark), name: persona.name };
}

/** The turns an agent waits on the person for (agents/ask/now.ts TurnWatch), and what the bar's chip does. */
export interface BarTurns {
  subscribe(listener: () => void): () => void;
  getSnapshot(): readonly Turn[];
  /** Done, pressed in the bar: it counts only if the person's own hands pressed it (agent-sheets/lib/turns.ts). */
  done(agent: number): void;
  /** The window a turn waits on, brought forward. */
  show(turn: Turn): void;
}

/**
 * "Your turn": a chip for each agent that waits on the person, against the mark (D1130); never hidden, and never
 * pushing the bar's other items into "…": where the room is short it wears a shorter form first (D1221).
 */
export function turnSlots({ sources, turns }: { sources: Pick<StatusSources, "turns">; turns: readonly Turn[] }): StatusSlot[] {
  const source = sources.turns;
  if (!source) return [];
  return turns.map((turn) => {
    const chip = (form: TurnForm) => <TurnChip turn={turn} form={form} onDone={() => source.done(turn.agent)} onShow={() => source.show(turn)} />;
    return {
      key: `turn:${turn.agent}`,
      goes: null,
      label: turnLabel(turn),
      radius: TURN_CHIP.height / 2,
      // Return on it from the keyboard is Done, as the press is: a key on the bar is the person's own (input-origin).
      open: { kind: "action" as const, run: () => source.done(turn.agent) },
      node: chip("full"),
      forms: NARROWER_TURN_FORMS.map(chip),
      // Another turn's words: its forms are measured anew.
      content: turn.reason,
    };
  });
}

/** The one indicator, or nothing when nothing acts. */
export function agentMarkSlot({ sources, mark, outside, pill, tip, appName, turns }: ProgramContext, accessible: boolean): StatusSlot[] {
  if (mark.kind === "none") return [];
  const { output, menus } = sources;
  // Pink, with how many: the sheets that wait on the person, and each agent's "Your turn" (CO-15).
  const need = outside.waiting + turns.length;
  const name = pill?.name ?? "Dashi";
  const label = need > 0 ? `${name}: ${need} ${need === 1 ? "agent needs" : "agents need"} you` : mark.label;
  const panel = (right: number) => void menus.toggleAgents(appName, right, null, output);
  return [
    {
      key: "agent-mark",
      goes: null,
      label,
      radius: 11,
      open: { kind: "panel" as const, run: (bounds) => panel(bounds ? bounds.x + bounds.width : 0) },
      node: (
        <AgentMark
          need={need}
          watching={mark.watching}
          open={false}
          working={mark.kind === "mark" && mark.working}
          {...(pill ? { colour: pill.colour, glyph: pill.glyph } : {})}
          label={label}
          tip={mark.tip}
          agents={outside}
          onAgents={panel}
          onPress={panel}
          onTip={tip}
          accessible={accessible}
        />
      ),
    },
  ];
}
