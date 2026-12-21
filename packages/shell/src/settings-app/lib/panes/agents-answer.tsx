/**
 * Settings › Agents, the launcher's part: who answers an Ask ("Answer
 * requests with": the harnesses installed, a local model, Claude or GPT
 * with a key, or none; nothing until the person picks; answerer-list.tsx),
 * where the key is, which model, and the history of what agents did, with
 * Undo for settings changes.
 */

import { MoreButton, SPACE } from "@dashios/ui";
import { View } from "@mirinjs/metal";
import { useEffect, useState } from "react";
import { ANSWERERS, type AnswererChoice, isHarnessId } from "../../../agents/ask/answerer.ts";
import { ago, type HistoryEntry } from "../../../agents/ask/history.ts";
import type { KeyPlace, Provider } from "../../../agents/ask/keys.ts";
import type { AnswerStatus } from "../../../agents/ask/types.ts";
import { Caption, Group, Note } from "../../../shared/cards/index.ts";
import { AnswererList, useHarnesses } from "../../answerer-list.tsx";
import { useSettings } from "../../hooks.ts";
import { Spot } from "../../spot.tsx";
import type { SettingsStore } from "../../store.ts";
import type { ByPerson } from "../person-only.ts";
import { Row as Item } from "../row.tsx";
import { Setting } from "../setting.tsx";
import { ModelRows } from "./agents-models.tsx";
import { ListRow, MiniButton } from "./parts.tsx";

const KEY_NAMES: Readonly<Record<Provider, { who: string; variable: string; host: string }>> = {
  anthropic: { who: "Claude", variable: "ANTHROPIC_API_KEY", host: "api.anthropic.com" },
  openai: { who: "GPT", variable: "OPENAI_API_KEY", host: "api.openai.com" },
};

/** How the key row says where a provider's key is (Claude's by default). */
export function keyWords(place: KeyPlace | null, provider: Provider = "anthropic"): string {
  const { who, variable, host } = KEY_NAMES[provider];
  switch (place) {
    case "vault":
      return `In your vault. ${who} never sees it.`;
    case "environment":
      return `From ${variable} in your session. ${who} never sees it; your vault can keep it instead.`;
    case "none":
      return `No key yet. In Passwords, add a token called “${provider}” for ${host}.`;
    default:
      return "Looking…";
  }
}

/** How GPT's model row says what answers. */
export function gptModelWords(models: readonly string[] | null | undefined, named: string | undefined): string {
  if (models === undefined) return "Looking…";
  if (named) return `Answers with ${named}.`;
  if (models === null) return "Your key's models will be listed here once it's in.";
  if (models.length === 0) return "Your key lists no chat model.";
  return `Answers with ${models[0]}, the most capable your key lists.`;
}

/** How the model row says what runs here. */
export function modelWords(models: readonly string[] | null | undefined, named: string | undefined): string {
  if (models === undefined) return "Looking…";
  if (models === null) return "No local model is running. Install Ollama and a model, then come back.";
  if (models.length === 0) return "No model is installed yet.";
  return `${named ?? models[0]}, on this computer. Nothing you ask leaves it.`;
}

/** Most models offered as pills (UI-2); more are a hand-edit of settings.json. */
const _MODEL_PILLS = 6;
/** An opened row lists this many of its connections, newest first. */
const PARTS_SHOWN = 20;

const now = (): number => Math.floor(Date.now() / 1000);

/** One agent's connections in quick succession (agents/ask/lib/sessions.ts): one row, opened to list each. */
function SessionsRow({ entry, parts }: { entry: HistoryEntry; parts: readonly HistoryEntry[] }) {
  const [opened, setOpened] = useState(false);
  const shown = parts.slice(-PARTS_SHOWN).reverse();
  const earlier = parts.length - shown.length;
  return (
    <View testID={`agents-history:${entry.id}`} style={{ flexDirection: "column" }}>
      <ListRow name={entry.who} detail={`${entry.summary} · ${ago(entry.time, now())}`}>
        <MoreButton
          testID={`agents-history-open:${entry.id}`}
          open={opened}
          more={`${parts.length} connections`}
          less="Hide connections"
          onPress={() => setOpened((open) => !open)}
        />
      </ListRow>
      {opened && (
        <View testID={`agents-history-parts:${entry.id}`} style={{ flexDirection: "column", paddingLeft: SPACE.xl, paddingBottom: SPACE.s }}>
          {shown.map((part) => (
            <ListRow key={part.id} testID={`agents-history-part:${part.id}`} name={part.summary} detail={ago(part.time, now())} />
          ))}
          {earlier > 0 && <Note>{earlier === 1 ? "And 1 earlier connection." : `And ${earlier} earlier connections.`}</Note>}
        </View>
      )}
    </View>
  );
}

export function HistoryRow({ entry, onUndo }: { entry: HistoryEntry; onUndo: (index: number) => void }) {
  if (entry.parts && entry.parts.length > 1) return <SessionsRow entry={entry} parts={entry.parts} />;
  const undos = entry.steps.flatMap((step, index) => (step.undo && !step.undone && step.outcome === "done" ? [{ index, title: step.undo.title }] : []));
  // A Row gives the words the room they need (a lone Text with one line and no width shows only "…").
  return (
    <Item
      testID={`agents-history:${entry.id}`}
      stack={undos.length > 0}
      label={entry.request ? `${entry.who}: ${entry.request}` : entry.who}
      detail={`${entry.summary} · ${ago(entry.time, now())}`}
    >
      {undos.length > 0 && (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: SPACE.s }}>
          {undos.map((undo) => (
            <MiniButton key={undo.index} testID={`agents-undo:${entry.id}:${undo.index}`} label={`Undo: ${undo.title}`} onPress={() => onUndo(undo.index)} />
          ))}
        </View>
      )}
    </Item>
  );
}

/** Where the chosen answerer's key is (the model is its own rows: agents-models.tsx). */
function AnswererDetail({ choice, answers }: { choice: AnswererChoice; answers: AnswerStatus }) {
  const [place, setPlace] = useState<KeyPlace | null>(null);
  useEffect(() => {
    let current = true;
    setPlace(null);
    if (choice === "claude") void answers.keyPlace("anthropic").then((found) => current && setPlace(found));
    return () => {
      current = false;
    };
  }, [choice, answers]);
  if (choice !== "claude") return null;
  return (
    <Group testID="agents-answerer-detail">
      <Setting id="agents/key" testID="agents-key" detail={keyWords(place, "anthropic")} />
    </Group>
  );
}

export function AnswerSettings({ settings, answers }: { settings: SettingsStore; answers: AnswerStatus; byPerson?: ByPerson }) {
  const { data } = useSettings(settings);
  const choice = data.agents.answerer;
  const [entries, setEntries] = useState<readonly HistoryEntry[]>(() => answers.history());
  const [notice, setNotice] = useState<string | null>(null);
  const harnesses = useHarnesses(answers.harnesses);

  useEffect(() => answers.onHistory(() => setEntries(answers.history())), [answers]);

  const choose = (value: AnswererChoice) => settings.patch("agents", { answerer: value });
  const undo = (entry: HistoryEntry, index: number) => {
    const step = entry.steps[index];
    if (!step?.undo) return;
    void answers.undo(entry.id, index, step.undo).then((outcome) => setNotice(outcome.ok ? `Undone: ${step.undo?.title}` : outcome.error));
  };
  const harnessName = isHarnessId(choice) ? ANSWERERS[choice].name : null;

  return (
    <>
      <Group testID="agents-answerer">
        <Setting id="agents/answer-with" />
        <AnswererList testID="agents-answerer-choice" chosen={choice} harnesses={harnesses} onChoose={choose} />
      </Group>
      <Caption>Not yet: needs Dashi's loop for GPT.</Caption>
      {choice === "claude" && <AnswererDetail choice={choice} answers={answers} />}
      <ModelRows settings={settings} answers={answers} />
      {choice === "opencode" && (
        <Caption>
          For Fireworks, connect your account in OpenCode. Nexus Auto chooses a model for each turn. DeepSeek Flash Ultra-fast uses a paid Fireworks route.
        </Caption>
      )}
      {harnessName !== null && (
        <Caption>{`${harnessName} runs in Dashi's agent sandbox with only its own sign-in; its own tools are off and Dashi's are on.`}</Caption>
      )}
      <Caption>
        What you say or type goes to it with what is in front (the window, its page, your selection). It does what you ask; only paying, signing in, losing work
        for good, changing the system and speaking for you ask first.
      </Caption>
      <Spot id="agents/history" cards>
        <Caption above>History</Caption>
        <Group testID="agents-history">
          {entries.length === 0 ? (
            <Note testID="agents-history-none">No agent work yet. What agents do for you is listed here.</Note>
          ) : (
            entries.map((entry) => <HistoryRow key={entry.id} entry={entry} onUndo={(index) => undo(entry, index)} />)
          )}
        </Group>
      </Spot>
      {notice !== null && <Caption>{notice}</Caption>}
    </>
  );
}
