/**
 * What `dashi-session reload-shell` reads of running processes, from /proc:
 * a process's command line, parent, group and children, and whether the file
 * it runs was replaced since it started (a package update unlinks the old
 * file, so its `exe` link ends in " (deleted)").
 */

export interface ProcReader {
  /** A file's text, or null when it can't be read. */
  read(path: string): string | null;
  /** Where a link points, or null. */
  link(path: string): string | null;
  /** The names in a folder, or none. */
  list(path: string): string[];
}

const DELETED = " (deleted)";

/** The fields of /proc/<pid>/stat after the command's name (which may hold spaces and parentheses). */
function statFields(proc: ProcReader, pid: number): string[] | null {
  const stat = proc.read(`/proc/${pid}/stat`);
  const close = stat?.lastIndexOf(")") ?? -1;
  if (!stat || close < 0) return null;
  return stat.slice(close + 2).split(" ");
}

/** A process's parent pid, or null. */
export function parentOf(proc: ProcReader, pid: number): number | null {
  const ppid = Number(statFields(proc, pid)?.[1]);
  return Number.isInteger(ppid) && ppid > 0 ? ppid : null;
}

/** A process's group, or null. */
export function groupOf(proc: ProcReader, pid: number): number | null {
  const group = Number(statFields(proc, pid)?.[2]);
  return Number.isInteger(group) && group > 0 ? group : null;
}

/** A process's command line, its arguments split. */
export function commandOf(proc: ProcReader, pid: number): string[] {
  return (proc.read(`/proc/${pid}/cmdline`) ?? "").split("\0").filter(Boolean);
}

/** One variable of a process's environment (a process of the same user), or null. */
export function environOf(proc: ProcReader, pid: number, name: string): string | null {
  const entry = (proc.read(`/proc/${pid}/environ`) ?? "").split("\0").find((line) => line.startsWith(`${name}=`));
  return entry === undefined ? null : entry.slice(name.length + 1);
}

/** A process's children (the main thread's), by pid. */
export function childrenOf(proc: ProcReader, pid: number): number[] {
  const text = proc.read(`/proc/${pid}/task/${pid}/children`) ?? "";
  return text.split(/\s+/).filter(Boolean).map(Number).filter(Number.isInteger);
}

/** The file a process runs, and whether it was replaced since it started; null when it can't be seen. */
export function exeOf(proc: ProcReader, pid: number): { path: string; replaced: boolean } | null {
  const target = proc.link(`/proc/${pid}/exe`);
  if (!target) return null;
  const replaced = target.endsWith(DELETED);
  return { path: replaced ? target.slice(0, -DELETED.length) : target, replaced };
}

/** Every pid in /proc. */
export function allPids(proc: ProcReader): number[] {
  return proc
    .list("/proc")
    .filter((name) => /^\d+$/.test(name))
    .map(Number);
}
