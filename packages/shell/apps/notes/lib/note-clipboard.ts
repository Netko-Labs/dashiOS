/**
 * The note's clipboard, for Edit's rows and the text's menu: Copy and Cut
 * give the words as they read (reading.ts), Copy as Markdown the source
 * (the selection's, from its first line's marker, or the whole note), and
 * Paste takes a browser's rich text as Markdown. Cut takes the words out
 * only once the clipboard has them. Where the body isn't being edited, or
 * without wl-clipboard, the command goes to the field (`fallback`), as its
 * own keys would.
 */

import { serializeNote } from "../../../src/shared/notes/index.ts";
import { type Clipboard, systemClipboard } from "../../kit/index.ts";
import { htmlToMarkdown } from "./html.ts";
import type { NotesModel } from "./model.ts";
import { asItReads } from "./reading.ts";
import type { NotesState } from "./state.ts";

export type FieldCommand = "cut" | "copy" | "paste" | "selectAll";

export interface NoteClipboard {
  cut(): void;
  copy(): void;
  paste(): void;
  copyMarkdown(): void;
  /** Puts `text` on the clipboard (a link's address, a folder's path). */
  write(text: string): void;
}

const shared = systemClipboard();

/** Note `id`'s file as Markdown: the open note's as typed, before it is saved. */
export function noteMarkdown(state: NotesState, id: string): string {
  const note = state.notes.find((each) => each.id === id);
  if (!note) return "";
  const shown = id === state.selected && state.draft ? state.draft : note;
  return serializeNote({ title: shown.title, body: shown.body, heading: note.heading });
}

export function noteClipboard(model: NotesModel, fallback: (command: FieldCommand) => void, clipboard: Clipboard = shared): NoteClipboard {
  const state = (): NotesState => model.getSnapshot();
  const selected = (): string => {
    const { draft, selection, editing } = state();
    return draft && editing ? asItReads(draft.body, selection) : "";
  };
  const cut = (): void => {
    const text = selected();
    if (text === "" || !clipboard.canWrite) return fallback("cut");
    const { draft, selection } = state();
    void clipboard.writeText(text).then((written) => {
      // Taken out only once it is on the clipboard, and only from where it was.
      const now = state();
      if (written && now.draft === draft && now.selection === selection) model.replaceSelection("", "Cut");
    });
  };
  const paste = async (): Promise<void> => {
    const html = state().editing && clipboard.readHtml ? await clipboard.readHtml() : null;
    const markdown = html ? htmlToMarkdown(html) : "";
    if (markdown === "") fallback("paste");
    else model.replaceSelection(markdown, "Paste");
  };
  return {
    cut,
    copy: () => {
      const text = selected();
      if (text === "" || !clipboard.canWrite) fallback("copy");
      else void clipboard.writeText(text);
    },
    paste: () => void paste(),
    copyMarkdown: () => {
      const { selection, selected: id } = state();
      const text = selection.start !== selection.end ? model.selectedSource() : id ? noteMarkdown(state(), id) : "";
      if (text !== "") void clipboard.writeText(text);
    },
    write: (text) => void clipboard.writeText(text),
  };
}
