/** Edit the actual Markdown line. A stale widget must never replace a newer note. */
import { defaultRoot, type Note, NotesStore } from "../../shared/notes/index.ts";

interface Line {
  index: number;
  text: string;
  checked: boolean | null;
}

const task = /^(\s*[-*+]\s+\[)([ xX])(\]\s*)/;

export function noteLines(note: Note): Line[] {
  return note.body
    .split("\n")
    .map((line, index) => {
      const tick = task.exec(line);
      const text = line
        .replace(task, "")
        .replace(/^#+\s*|^[-*+]\s+/, "")
        .trim();
      return { index, text, checked: tick ? tick[2] !== " " : null };
    })
    .filter((line) => line.text !== "" && line.text !== note.title);
}

export function tickNote(body: string, index: number, checked: boolean): string {
  return body
    .split("\n")
    .map((line, i) => (i === index ? line.replace(task, (_, prefix, _tick, end) => prefix + (checked ? "x" : " ") + end) : line))
    .join("\n");
}

export function saveWidgetNote(base: Note | null, body: string, store: NotesStore = new NotesStore(defaultRoot())): "saved" | "changed" | "failed" {
  try {
    if (!base) {
      if (body.trim()) store.create({ body });
      return "saved";
    }
    const fresh = store.read(base.id);
    if (fresh.body !== base.body || fresh.title !== base.title || fresh.heading !== base.heading) return "changed";
    if (fresh.body !== body) store.save(base.id, { body, title: fresh.title }, { rename: false });
    return "saved";
  } catch {
    return "failed";
  }
}
