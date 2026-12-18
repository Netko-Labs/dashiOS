/** A one-off offset on an awake NVIDIA card. The separate helper owns the
 * rollback deadline, even while the shell is busy or after it closes. */
import { SPACE } from "@dashi/ui";
import { View } from "@mirinjs/metal";
import { useEffect, useRef, useState } from "react";
import { type ClockDomain, type Clocks, type ClockTest, clockTool } from "../../../graphics/clock-offsets.ts";
import { Button, Caption, Group, Note } from "../../../shared/cards/index.ts";
import { Slider } from "../../ui.tsx";
import { Row as FormRow } from "../row.tsx";
import { Setting } from "../setting.tsx";

type Draft = { domain: ClockDomain; target: number };
type Stage = "ready" | "reading" | "review" | "authorizing" | "trying" | "finishing";
const label = (domain: ClockDomain) => (domain === "graphics" ? "GPU core" : "Video memory");
const mhz = (value: number) => `${value > 0 ? "+" : ""}${value} MHz`;
const actions = { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: SPACE.m } as const;

function OffsetRow({ domain, data, review }: { domain: ClockDomain; data: Clocks; review: (choice: Draft) => void }) {
  const offset = data[domain];
  const [value, setValue] = useState(offset?.current ?? 0);
  if (!offset) return null;
  const { min, max, current } = offset;
  const choose = (next: number) => setValue(Math.max(min, Math.min(max, next)));
  return (
    <FormRow
      label={`${label(domain)} offset`}
      detail={`Current ${mhz(current)} · Driver range ${mhz(min)} to ${mhz(max)}`}
      below={
        <View style={actions}>
          <Slider testID={`offset:${domain}`} outlined range={{ min, max, step: 1 }} value={value} format={mhz} onCommit={choose} />
          <Button testID={`offset-lower:${domain}`} label="−5" disabled={value <= min} onPress={() => choose(value - 5)} />
          <Button testID={`offset-raise:${domain}`} label="+5" disabled={value >= max} onPress={() => choose(value + 5)} />
          <Button testID={`offset-zero:${domain}`} label="Zero" disabled={value === 0} onPress={() => choose(0)} />
        </View>
      }
    >
      <Button testID={`offset-review:${domain}`} label="Review…" disabled={value === current} onPress={() => review({ domain, target: value })} />
    </FormRow>
  );
}

function Decision({ draft, decide }: { draft: Draft; decide: (keep: boolean) => void }) {
  const [left, setLeft] = useState(30);
  useEffect(() => {
    const end = Date.now() + 30_000;
    const ticking = setInterval(() => setLeft(Math.max(0, Math.ceil((end - Date.now()) / 1000))), 500);
    return () => clearInterval(ticking);
  }, []);
  return (
    <FormRow label={`${label(draft.domain)} · Keep the ${mhz(draft.target)} offset?`} detail={`The previous offset returns automatically in ${left} s.`}>
      <View style={actions}>
        <Button label="Restore" testID="clock-restore" onPress={() => decide(false)} />
        <Button label="Keep" testID="clock-keep" disabled={left === 0} onPress={() => decide(true)} />
      </View>
    </FormRow>
  );
}

function useTrial(card: string, tool: typeof clockTool) {
  const [stage, setStage] = useState<Stage>("ready");
  const [data, setData] = useState<Clocks | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [message, setMessage] = useState("");
  const trial = useRef<ClockTest | null>(null);
  const revision = useRef(0);
  useEffect(
    () => () => {
      revision.current++;
      trial.current?.answer(false);
    },
    [],
  );
  const read = async () => {
    const id = ++revision.current;
    setStage("reading");
    setData(null);
    setMessage("");
    try {
      const report = await tool.inspect(card);
      if (id === revision.current) setData(report);
    } catch (error) {
      if (id === revision.current) setMessage(error instanceof Error ? error.message : "Could not check these clocks.");
    } finally {
      if (id === revision.current) setStage("ready");
    }
  };
  const start = async () => {
    if (stage !== "review" || !draft || !data || trial.current) return;
    const id = ++revision.current;
    setStage("authorizing");
    try {
      const active = tool.start(card, data, draft.domain, draft.target, () => {
        if (id === revision.current) setStage("trying");
      });
      trial.current = active;
      const result = await active.result;
      if (id !== revision.current) return;
      const current = data[draft.domain];
      if (result === "kept" && current) setData({ ...data, [draft.domain]: { ...current, current: draft.target } });
      setMessage(result === "kept" ? "Kept until the driver resets. Zero returns this clock to stock." : "Previous offset restored.");
    } catch (error) {
      if (id !== revision.current) return;
      setData(null);
      setMessage(error instanceof Error ? error.message : "Check the clock again.");
    } finally {
      if (id === revision.current) {
        trial.current = null;
        setDraft(null);
        setStage("ready");
      }
    }
  };
  const review = (next: Draft | null) => {
    setDraft(next);
    setStage(next ? "review" : "ready");
    setMessage("");
  };
  const decide = (keep: boolean) => {
    setStage("finishing");
    trial.current?.answer(keep);
  };
  return { stage, data, draft, message, read, review, start, decide };
}

export function ClockPanel({ card, tool = clockTool }: { card: string; tool?: typeof clockTool }) {
  const { stage, data, draft, message, read, review, start, decide } = useTrial(card, tool);
  return (
    <>
      <Group testID="graphics-clocks">
        <Setting id="graphics/clocks">
          <Button label={stage === "reading" ? "Checking…" : "Check clocks"} testID="clock-inspect" disabled={stage !== "ready"} onPress={() => void read()} />
        </Setting>
        {data &&
          stage === "ready" &&
          (["graphics", "memory"] as const).map((domain) => (data[domain] ? <OffsetRow key={domain} domain={domain} data={data} review={review} /> : null))}
        {draft && data && stage === "review" && (
          <FormRow
            label={`${label(draft.domain)} offset · ${mhz(data[draft.domain]?.current ?? 0)} to ${mhz(draft.target)}`}
            detail="An unstable clock can crash apps or your computer. Save your work first. Only keep the change if it runs reliably."
            stack
          >
            <View style={actions}>
              <Button label="Cancel" testID="clock-cancel" onPress={() => review(null)} />
              <Button label="Try for 30 seconds…" testID="clock-test" onPress={() => void start()} />
            </View>
          </FormRow>
        )}
        {stage === "authorizing" && <Note>Waiting for administrator approval…</Note>}
        {stage === "trying" && draft && <Decision draft={draft} decide={decide} />}
        {stage === "finishing" && <Note>Checking the result…</Note>}
        {message.length > 0 && <Note testID="clock-result">{message}</Note>}
      </Group>
      <Caption>Offsets apply at maximum performance (P0). They stay out of profiles and are never reapplied at startup.</Caption>
    </>
  );
}
