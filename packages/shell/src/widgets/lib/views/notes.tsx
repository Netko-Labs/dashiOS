/** Read the newest pinned note. Editing preserves its title, location, and every undisplayed line. */
import { Checkbox, GlyphButton, glyphs, RISTRETTO_NEUTRALS, SPACE, TextArea } from "@dashios/ui";
import { View } from "@mirinjs/metal";
import { useMemo, useState } from "react";
import type { Note } from "../../../shared/notes/index.ts";
import { useWidgetEnv } from "../../env.tsx";
import { useCard, useRedacted } from "../../look.tsx";
import { Grow, Meta, Title, Words } from "../../parts.tsx";
import type { WidgetSize } from "../../types.ts";
import { shownNote } from "../data.ts";
import { noteLines, saveWidgetNote, tickNote } from "../note-edit.ts";
import { WidgetHeading } from "./heading.tsx";

interface Draft {
  note: Note | null;
  body: string;
}

export function NotesWidget({ size, preview = false }: { size: WidgetSize; preview?: boolean }) {
  const { hub, now, locked } = useWidgetEnv();
  const c = useCard();
  const hidden = useRedacted();
  const [revision, refresh] = useState(0);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [feedback, setFeedback] = useState("");
  // biome-ignore lint/correctness/useExhaustiveDependencies: re-read the folder after a change and each minute
  const note = useMemo(() => (hidden ? null : shownNote(hub?.notes() ?? [])), [hub, now, revision, hidden]);
  const editable = !!hub && !locked && !preview;
  const save = ({ note, body }: Draft) => {
    if (!editable) return;
    const result = saveWidgetNote(note, body);
    refresh((v) => v + 1);
    if (result === "saved") setDraft(null);
    setFeedback(result === "changed" ? "Note changed elsewhere" : result === "failed" ? "Couldn’t save note" : "");
  };
  const cancel = () => {
    setDraft(null);
    setFeedback("");
  };
  if (hidden)
    return (
      <>
        <WidgetHeading app="notes" title="Notes" />
        <Grow />
        <Words>Unlock to read</Words>
      </>
    );
  if (editable && draft) return <NoteEditor draft={draft} save={save} setDraft={setDraft} cancel={cancel} feedback={feedback} />;
  const edit = () => {
    setDraft({ note, body: note?.body ?? "" });
    setFeedback("");
  };
  return (
    <>
      <WidgetHeading
        app="notes"
        title="Notes"
        end={editable && <GlyphButton testID="note-edit" glyph={glyphs.COMPOSE} label={note ? "Edit note" : "New note"} onPress={edit} />}
      />
      {note ? (
        <>
          <View style={{ marginTop: SPACE.gap, marginBottom: SPACE.xs }}>
            <Title max={size === "wide" ? 42 : 18}>{note.title || "Untitled"}</Title>
          </View>
          {noteLines(note)
            .slice(0, feedback ? 2 : 3)
            .map((line) =>
              line.checked !== null && editable ? (
                <Checkbox
                  key={line.index}
                  testID={`note-task:${line.index}`}
                  label={line.text}
                  checked={line.checked}
                  look="panel"
                  task={{ mark: c.mark, ink: c.ink, onMark: RISTRETTO_NEUTRALS.light.text, secondary: c.secondary }}
                  onChange={(checked) => save({ note, body: tickNote(note.body, line.index, checked) })}
                />
              ) : (
                <View key={line.index} style={{ paddingVertical: SPACE.xs }}>
                  <Words ink max={size === "wide" ? 48 : 21}>
                    {line.text}
                  </Words>
                </View>
              ),
            )}
        </>
      ) : (
        <>
          <Grow />
          <Words>No notes yet</Words>
        </>
      )}
      {feedback && <Meta>{feedback}</Meta>}
    </>
  );
}

function NoteEditor({
  draft,
  save,
  setDraft,
  cancel,
  feedback,
}: {
  draft: Draft;
  save: (draft: Draft) => void;
  setDraft: (draft: Draft) => void;
  cancel: () => void;
  feedback: string;
}) {
  return (
    <>
      <WidgetHeading
        app="notes"
        title="Notes"
        end={
          <View style={{ flexDirection: "row" }}>
            <GlyphButton testID="note-cancel" label="Cancel" glyph={glyphs.CLOSE} onPress={cancel} />
            <GlyphButton testID="note-save" label="Save note" glyph={glyphs.CHECK} onPress={() => save(draft)} />
          </View>
        }
      />
      <View style={{ marginTop: SPACE.s, flex: 1 }}>
        <TextArea
          testID="note-body"
          look="panel"
          label="Note body"
          placeholder="Write a note"
          value={draft.body}
          autoFocus
          onChangeText={(body) => setDraft({ ...draft, body })}
          onSubmit={() => save(draft)}
          onKeyPress={(key) => {
            if (key === "Escape") cancel();
          }}
        />
      </View>
      {feedback && <Meta>{feedback}</Meta>}
    </>
  );
}
