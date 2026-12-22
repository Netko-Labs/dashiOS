import {
  ARROW_UP,
  CAPSULE,
  CHEVRON_LEFT,
  CHEVRON_RIGHT,
  CLOSE,
  GlyphButton,
  glyphs,
  RISTRETTO,
  RISTRETTO_NEUTRALS,
  SPACE,
  TextField,
  useType,
} from "@dashios/ui";
import { Text, View } from "@mirinjs/metal";
import { useState } from "react";
import { HISTORY, KEYBOARD, MIC } from "../../shared/settings/index.ts";
import type { EdgeProps } from "./edge-light.tsx";
import { inkColours } from "./measures.ts";
import { buttonInks } from "./parts.tsx";

const inks = buttonInks(inkColours(false));
const glass = { ...inks, fill: `${RISTRETTO_NEUTRALS.light.text}D9`, onFill: CAPSULE.white };
const end = { ...glass, fill: RISTRETTO.red.deep.words };
const row = { flexDirection: "row", alignItems: "center", gap: SPACE.gap } as const;

function Action({
  glyph,
  label,
  onPress,
  tone = glass,
  disabled = false,
}: {
  glyph: string;
  label: string;
  onPress(): void;
  tone?: typeof inks;
  disabled?: boolean;
}) {
  return <GlyphButton look="inks" size="voice" filled testID={`edge:${label}`} glyph={glyph} label={label} onPress={onPress} inks={tone} disabled={disabled} />;
}

function Compose({ voice, name, width }: EdgeProps & { width: number }) {
  const [text, setText] = useState("");
  const submit = (value: string) => {
    if (value.trim()) voice.control?.("send", value);
  };
  const cancel = () => voice.control?.("pause");
  return (
    <View style={{ ...row, width }}>
      <View style={{ flex: 1 }}>
        <TextField
          autoFocus
          testID="edge:field"
          placeholder={`Ask ${name}`}
          value={text}
          onChangeText={setText}
          onSubmit={submit}
          onKeyPress={(key) => {
            if (key === "Escape") cancel();
          }}
        />
      </View>
      <Action label="Back to voice" glyph={MIC} onPress={() => voice.control?.("listen")} />
      <Action label="Send" onPress={() => submit(text)} glyph={ARROW_UP} tone={inks} disabled={!text.trim()} />
      <Action label="End conversation" onPress={() => voice.stop(true)} glyph={CLOSE} tone={end} />
    </View>
  );
}

/** Only the live conversation. Page long sentences without giving the layer the keyboard. */
function History({ voice, name, width }: EdgeProps & { width: number }) {
  const size = useType().heading.size;
  const [back, setBack] = useState(0);
  const length = Math.max(18, Math.floor(((width - 128) * 2) / size));
  const pages =
    voice.recent?.().flatMap(({ kind: who, text }) => {
      const chars = Array.from(text);
      return Array.from({ length: Math.ceil(chars.length / length) }, (_, i) => ({ who, text: chars.slice(length * i, length * (i + 1)).join("") }));
    }) ?? [];
  const index = Math.max(0, pages.length - 1 - back);
  const page = pages[index];
  return (
    <View style={{ ...row, width }}>
      <Action label="Earlier" glyph={CHEVRON_LEFT} disabled={index === 0} onPress={() => setBack(back + 1)} />
      <View style={{ flex: 1, alignItems: "center", gap: SPACE.xs }}>
        {page && (
          <Text style={{ fontSize: size, color: page.who === "person" ? RISTRETTO.yellow.dark : RISTRETTO.sky.dark }}>
            {`${page.who === "person" ? "You" : name} · ${index + 1} / ${pages.length}`}
          </Text>
        )}
        <Text style={{ fontSize: size, textAlign: "center", color: CAPSULE.white }}>{page?.text ?? "No messages yet"}</Text>
      </View>
      <Action label="Later" glyph={CHEVRON_RIGHT} disabled={!back} onPress={() => setBack(back - 1)} />
    </View>
  );
}

export function EdgeControls(props: EdgeProps & { width: number; history: boolean; toggle(): void }) {
  const { state, voice, history, toggle, onVoice, onBounds, onDictation } = props;
  const hearing = state.phase === "listening";
  const typing = state.phase === "open" && state.mode === "typing";
  const replying = state.phase === "answer";
  const transfer = state.phase === "heard" && !!state.text.trim();
  const close = () => {
    if (state.phase === "step" && state.task) onVoice({ do: "stop", task: state.task });
    voice.stop(true);
  };
  const dictate = () => {
    onDictation({ do: "start" });
  };
  return (
    <View testID="edge-actions" key={typing ? "field" : "actions"} onLayout={onBounds} style={{ alignItems: "center", gap: SPACE.page }}>
      {history && <History {...props} />}
      {typing ? (
        <Compose {...props} />
      ) : (
        <View style={row}>
          <Action label={history ? "Hide history" : "Show history"} glyph={HISTORY} tone={history ? inks : glass} onPress={toggle} />
          {replying ? (
            <Action label="Dictate" glyph={glyphs.COMPOSE} onPress={dictate} />
          ) : transfer ? (
            <Action label="Type it instead" glyph={glyphs.COMPOSE} onPress={() => onVoice({ do: "type-instead" })} />
          ) : (
            <Action
              label="Type a message"
              glyph={KEYBOARD}
              onPress={() => {
                if (history) toggle();
                voice.control?.("type");
              }}
            />
          )}
          {hearing ? (
            <Action label="Pause" glyph={glyphs.PAUSE} tone={inks} onPress={() => voice.control?.("pause")} />
          ) : (
            <Action
              label={state.phase === "open" ? "Resume" : "Interrupt"}
              glyph={state.phase === "open" ? glyphs.PLAY : MIC}
              tone={inks}
              onPress={() => voice.control?.("listen")}
            />
          )}
          <Action label="End conversation" glyph={CLOSE} tone={end} onPress={close} />
        </View>
      )}
    </View>
  );
}
