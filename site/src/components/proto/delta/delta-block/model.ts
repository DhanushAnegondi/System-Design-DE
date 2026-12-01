// What the Delta block shows after a step, from the trace, the folded state and the readable commit files. Pure.
import type { State, Step, Trace } from "@/player/types";

export type Views = Record<string, unknown>;

type FileAction = { path: string; size?: number; dataChange?: boolean };
export type LogAction = {
  commitInfo?: {
    operation?: string;
    operationParameters?: Record<string, string>;
    operationMetrics?: Record<string, number>;
  };
  protocol?: unknown;
  metaData?: unknown;
  add?: FileAction;
  remove?: FileAction;
};

export type CommitState = "future" | "done" | "current";
export type Commit = {
  version: number;
  /** The log file name. */
  name: string;
  operation: string;
  mode: string;
  /** `v2 · MERGE`, the prototype's pill text. */
  pill: string;
  actions: LogAction[];
  adds: string[];
  removes: string[];
  state: CommitState;
  /** Replayed by the read in this step. */
  read: boolean;
};

export type FileState = "future" | "fresh" | "live" | "tombstoned";
export type DataFile = {
  path: string;
  /** `p0-dff3`, as the prototype names its files. */
  label: string;
  records: number;
  bytes: number;
  addedAt: number;
  /** The version that removed it, or null; never a later version than the one on screen. */
  removedAt: number | null;
  state: FileState;
  /** In the version this step reads. */
  read: boolean;
};

export type DeltaModel = {
  commits: Commit[];
  files: DataFile[];
  /** The table's version after this step; null before the table exists. */
  version: number | null;
  /** The version this step reads, if it is a read. */
  reading: number | null;
  /** The commit whose actions are listed: the one read, else the current one. */
  shown: Commit | null;
  summary: string;
  /** The version and rows this step reads, if it is a read. */
  readSummary: string | null;
  /** This step wrote a commit. */
  wrote: boolean;
};

const PREFIX = "delta-warehouse/";
export const baseName = (path: string) => path.slice(path.lastIndexOf("/") + 1);
export const shortName = (path: string) => `${baseName(path).slice(0, 15)}…`;
const label = (path: string) => baseName(path).slice(0, 15).replace("part-0000", "p");

function modeOf({ operationParameters, operationMetrics: metrics }: NonNullable<LogAction["commitInfo"]>) {
  if (metrics?.num_target_rows_updated !== undefined) {
    return `${metrics.num_target_rows_updated} updated, ${metrics.num_target_rows_inserted} inserted`;
  }
  const mode = operationParameters?.mode;
  if (mode === "ErrorIfExists") return "new table";
  return operationParameters?.predicate ? `${mode?.toLowerCase()} by predicate` : (mode?.toLowerCase() ?? "");
}

/** The version a step commits, if it commits one. */
export const versionWritten = (step: Step) => {
  const to = step.diff.pointers.find((p) => p.name.startsWith("version:"))?.to;
  return to === null || to === undefined ? null : Number(to);
};

export function deltaModel(trace: Trace, index: number, state: State, views: Views): DeltaModel {
  const step = trace.steps[index] as Step | undefined;
  const pointer = Object.entries(state.pointers).find(([name]) => name.startsWith("version:"))?.[1];
  const version = pointer === null || pointer === undefined ? null : Number(pointer);
  const wrote = step ? versionWritten(step) !== null : false;
  const ref = step?.phase === "read" ? step.view?.replace(/^data\/orders\//, "") : undefined;
  const reading = (ref ? (views[ref] as { version: number } | undefined)?.version : undefined) ?? null;

  // Every commit and file of the whole trace, so a later one already has its place.
  const changes = trace.steps.flatMap((s) => s.diff.files);
  const commits: Commit[] = changes
    .filter((f) => f.kind === "metadata")
    .map((f) => {
      const v = Number(baseName(f.path).replace(".json", ""));
      const actions = (views[f.view!] as LogAction[] | undefined) ?? [];
      const info = actions.find((a) => a.commitInfo)?.commitInfo ?? {};
      const operation = info.operation ?? "unknown";
      return {
        version: v,
        name: baseName(f.path),
        operation,
        mode: modeOf(info),
        pill: `v${v} · ${operation.split(" ")[0]}`,
        actions,
        adds: actions.flatMap((a) => (a.add ? [PREFIX + a.add.path] : [])),
        removes: actions.flatMap((a) => (a.remove ? [PREFIX + a.remove.path] : [])),
        state: version === null || v > version ? "future" : v === version ? "current" : "done",
        read: reading !== null && v <= reading,
      };
    });

  // Replaying add and remove up to a version gives the files that version reads.
  const liveAt = (v: number) => {
    const live = new Set<string>();
    for (const commit of commits.slice(0, v + 1)) {
      commit.removes.forEach((path) => live.delete(path));
      commit.adds.forEach((path) => live.add(path));
    }
    return live;
  };
  const readFiles = reading === null ? new Set<string>() : liveAt(reading);

  const files: DataFile[] = changes
    .filter((f) => f.kind === "data" && f.op === "write")
    .map((f) => {
      const addedAt = commits.find((c) => c.adds.includes(f.path))!.version;
      const removal = commits.find((c) => c.removes.includes(f.path))?.version;
      const removedAt = removal !== undefined && version !== null && removal <= version ? removal : null;
      const fileState: FileState =
        version === null || addedAt > version
          ? "future"
          : removedAt !== null
            ? "tombstoned"
            : wrote && addedAt === version
              ? "fresh"
              : "live";
      return {
        path: f.path,
        label: label(f.path),
        records: f.records ?? 0,
        bytes: f.bytes,
        addedAt,
        removedAt,
        state: fileState,
        read: readFiles.has(f.path),
      };
    });

  const live = files.filter((f) => f.state === "fresh" || f.state === "live");
  const rowsIn = (list: DataFile[]) => list.reduce((sum, f) => sum + f.records, 0);

  return {
    commits,
    files,
    version,
    reading,
    shown: commits[reading ?? version ?? -1] ?? null,
    summary: version === null ? "no table yet" : `Current table: v${version} · ${rowsIn(live)} rows`,
    readSummary: reading === null ? null : `Reading v${reading} · ${rowsIn(files.filter((f) => f.read))} rows`,
    wrote,
  };
}
