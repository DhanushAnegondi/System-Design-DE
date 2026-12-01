// What the block shows after a step, from the trace, the folded state and the readable files. Pure.
// Rules: ledger/2026-11-25/draft-contract.md section 3. A missing view never invents content.
import { tableReadout } from "@/components/proto/readouts/chip";
import type { FileChange, State, Step, Trace } from "@/player/types";

export type Views = Record<string, unknown>;
export type ScanView = { snapshot_id: string; filter: string | null; row_count: number; planned_files: string[] };
export type Scans = Record<string, ScanView>;

export type ItemState = "write" | "read" | "current" | "dead" | "normal";
export const STATE_WORDS: Record<ItemState, string> = {
  write: "written in this step",
  read: "being read",
  current: "current",
  dead: "not in current snapshot",
  normal: "on disk",
};

// Bottom to top, the layer a file kind sits in.
const LAYER_OF = { data: 0, manifest: 1, "manifest-list": 2, metadata: 3, catalog: 4 } as const;
export type BlockKind = keyof typeof LAYER_OF;
const isBlockKind = (kind: FileChange["kind"]): kind is BlockKind => kind in LAYER_OF;

export type Place = { layer: number; row: number; x: number; y: number };
export type BlockItem = Place & {
  path: string;
  kind: BlockKind;
  state: ItemState;
  /** The state without the read that is passing over it. */
  rest: ItemState;
  pruned: boolean;
  /** First written by this step, so it drops into place. */
  fresh: boolean;
};
export type Edge = { from: string; to: string };
export type BlockModel = {
  table: string;
  items: BlockItem[];
  /** The current metadata file path and snapshot id. */
  pointer: string | null;
  snapshot: string | null;
  /** The metadata file the pointer left in this step. */
  pointerFrom: string | null;
  /** From each file written in this step to what it references. */
  writes: Edge[];
  /** A read or time travel step: the files visited, top down, and the references followed. */
  readLevels: string[][];
  reads: Edge[];
};

// Shapes of the readable files (views). Snapshot ids arrive as strings: they exceed 2^53.
export type ListEntry = {
  snapshot_id: string;
  parent_snapshot_id: string | null;
  manifest_list: string;
  manifests: {
    manifest_path: string;
    added_files_count: number;
    existing_files_count: number;
    deleted_files_count: number;
  }[];
};
export type ManifestView = {
  entries: {
    status: string;
    snapshot_id: string;
    file_path: string;
    record_count: number;
    partition: Record<string, string>;
  }[];
};
export type Snapshot = {
  "snapshot-id": string;
  "manifest-list": string;
  summary: Record<string, string>;
};
export type MetadataView = {
  "format-version": number;
  "table-uuid": string;
  "last-sequence-number": number;
  "current-snapshot-id": string | null;
  snapshots: Snapshot[];
  schemas: { "schema-id": number; fields: { id: number; name: string }[] }[];
  "current-schema-id": number;
  "partition-specs": { "spec-id": number; fields: { "source-id": number; transform: string }[] }[];
  "default-spec-id": number;
};

export const baseName = (path: string) => path.slice(path.lastIndexOf("/") + 1);
export const shortId = (id: string) => `${id.slice(0, 4)}…${id.slice(-4)}`;

export function viewOf<T>(state: State, views: Views, path: string): T | undefined {
  const ref = state.files[path]?.view;
  return ref ? (views[ref] as T | undefined) : undefined;
}

export const tableName = (trace: Trace) =>
  trace.steps
    .flatMap((s) => s.diff.pointers)
    .find((p) => p.name.startsWith("catalog:"))
    ?.name.slice("catalog:".length) ?? "";

/** Every manifest list entry the readable files know about, by snapshot id. */
export function manifestLists(state: State, views: Views): Map<string, ListEntry> {
  const all = new Map<string, ListEntry>();
  for (const file of Object.values(state.files)) {
    if (file.kind !== "manifest-list") continue;
    for (const entry of viewOf<ListEntry[]>(state, views, file.path) ?? []) all.set(entry.snapshot_id, entry);
  }
  return all;
}

// 4 columns by 3 rows per layer; shortcut: a 13th file of a kind would share a place with the first.
const COLUMNS = [-75, -25, 25, 75];
// Rows sit in the front half of the slab: from the 3D camera the layer above hides what is further back.
const ROWS = [-90, -52, -14];

/** Each file's place, fixed by the order the trace first writes files of its kind. */
export function layoutOf(trace: Trace): Map<string, Place> {
  const places = new Map<string, Place>();
  const counts: Partial<Record<BlockKind, number>> = {};
  for (const { path, kind } of trace.steps.flatMap((s) => s.diff.files)) {
    if (!isBlockKind(kind) || places.has(path)) continue;
    const n = counts[kind] ?? 0;
    counts[kind] = n + 1;
    const row = Math.floor(n / 4) % 3;
    places.set(
      path,
      kind === "catalog" ? { layer: 4, row: 0, x: 0, y: 0 } : { layer: LAYER_OF[kind], row, x: COLUMNS[n % 4], y: ROWS[row] },
    );
  }
  return places;
}

// `live` is Step.live (draft-contract section 1): the data files the current snapshot lists after the step.
const liveOf = (step: Step | undefined): string[] => (step as (Step & { live?: string[] }) | undefined)?.live ?? [];

function readPath(trace: Trace, index: number, state: State, views: Views, scans: Scans | undefined) {
  const none = { levels: [] as string[][], edges: [] as Edge[], pruned: new Set<string>() };
  const step = trace.steps[index];
  if (!step?.view || (step.phase !== "read" && step.phase !== "time-travel")) return none;
  const ref = step.view.replace(/^data\/orders\//, "");
  const scan = scans?.[ref] ?? (views[ref] as ScanView | undefined);
  if (!scan) return none;

  const table = tableName(trace);
  const catalog = Object.values(state.files).find((f) => f.kind === "catalog")?.path;
  const metadata = state.pointers[`catalog:${table}`];
  const entry = manifestLists(state, views).get(scan.snapshot_id);
  if (!catalog || !metadata || !entry) return none;

  const planned = new Set(scan.planned_files);
  const listed = new Set<string>();
  const manifests: string[] = [];
  const edges: Edge[] = [
    { from: catalog, to: metadata },
    { from: metadata, to: entry.manifest_list },
  ];
  for (const { manifest_path } of entry.manifests) {
    const files = (viewOf<ManifestView>(state, views, manifest_path)?.entries ?? []).filter((e) => e.status !== "DELETED");
    files.forEach((f) => listed.add(f.file_path));
    const read = files.filter((f) => planned.has(f.file_path));
    if (!read.length) continue;
    manifests.push(manifest_path);
    edges.push({ from: entry.manifest_list, to: manifest_path }, ...read.map((f) => ({ from: manifest_path, to: f.file_path })));
  }
  return {
    levels: [[catalog], [metadata], [entry.manifest_list], manifests, [...planned]],
    edges,
    pruned: new Set([...listed].filter((path) => !planned.has(path))),
  };
}

function writeEdges(step: Step | undefined, state: State, views: Views): Edge[] {
  if (!step) return [];
  const lists = [...manifestLists(state, views).values()];
  return step.diff.files
    .filter((f) => f.op === "write")
    .flatMap(({ path, kind }) => {
      let to: string[] = [];
      if (kind === "metadata") {
        const meta = viewOf<MetadataView>(state, views, path);
        const current = meta?.snapshots.find((s) => s["snapshot-id"] === meta["current-snapshot-id"]);
        to = current ? [current["manifest-list"]] : [];
      } else if (kind === "manifest-list") {
        to = lists.find((l) => l.manifest_list === path)?.manifests.map((m) => m.manifest_path) ?? [];
      } else if (kind === "manifest") {
        to = (viewOf<ManifestView>(state, views, path)?.entries ?? []).filter((e) => e.status === "ADDED").map((e) => e.file_path);
      }
      return to.filter((target) => state.files[target]).map((target) => ({ from: path, to: target }));
    });
}

export function blockModel(trace: Trace, index: number, state: State, views: Views, scans?: Scans): BlockModel {
  const step = trace.steps[index] as Step | undefined;
  const table = tableName(trace);
  const pointer = state.pointers[`catalog:${table}`] ?? null;
  const snapshot = state.pointers[`main:${table}`] ?? null;

  const live = new Set(liveOf(step));
  const wasLive = new Set(trace.steps.slice(0, Math.max(0, index)).flatMap(liveOf));
  const written = new Set(step?.diff.files.filter((f) => f.op === "write").map((f) => f.path));

  const before = new Set(trace.steps.slice(0, Math.max(0, index)).flatMap((s) => s.diff.files.map((f) => f.path)));

  const entry = snapshot ? manifestLists(state, views).get(snapshot) : undefined;
  const current = new Set([...live, ...(pointer ? [pointer] : [])]);
  if (entry) {
    current.add(entry.manifest_list);
    entry.manifests.forEach((m) => current.add(m.manifest_path));
  } else if (snapshot) {
    // Without the manifest list file, only what the trace itself ties to the snapshot.
    Object.values(state.files)
      .filter((f) => (f.kind === "manifest" || f.kind === "manifest-list") && f.snapshot === snapshot)
      .forEach((f) => current.add(f.path));
  }

  const read = readPath(trace, index, state, views, scans);
  const onPath = new Set(read.levels.flat());
  const places = layoutOf(trace);

  const items = Object.values(state.files).flatMap((file): BlockItem[] => {
    const { path, kind, op } = file;
    const place = places.get(path);
    if (!place || !isBlockKind(kind)) return [];
    const dead = op !== "write" || (kind === "data" && wasLive.has(path) && !live.has(path));
    const rest: ItemState = dead ? "dead" : kind === "catalog" || current.has(path) ? "current" : written.has(path) ? "write" : "normal";
    const itemState = onPath.has(path) ? "read" : rest;
    const fresh = written.has(path) && !before.has(path);
    return [{ ...place, path, kind, state: itemState, rest, pruned: read.pruned.has(path), fresh }];
  });

  return {
    table,
    items,
    pointer,
    snapshot,
    pointerFrom: step?.diff.pointers.find((p) => p.name === `catalog:${table}`)?.from ?? null,
    writes: writeEdges(step, state, views),
    readLevels: read.levels,
    reads: read.edges,
  };
}

export type Operation = "idle" | "read" | "write" | "maint";
const operationOf = (step: Step | undefined): Operation => {
  if (!step) return "idle";
  if (step.phase === "read" || step.phase === "time-travel") return "read";
  return step.phase === "expire" ? "maint" : "write";
};

export type SnapshotRow = { id: string; operation: string; files: string; records: string; state: "cur" | "expired" | "" };

/** The snapshots every committed metadata file up to this step has listed; those gone from the current one are expired. */
function snapshotRows(trace: Trace, index: number, state: State, views: Views): SnapshotRow[] {
  const name = `catalog:${tableName(trace)}`;
  const committed = trace.steps
    .slice(0, index + 1)
    .flatMap((s) => s.diff.pointers)
    .filter((p) => p.name === name && p.to)
    .map((p) => viewOf<MetadataView>(state, views, p.to!));
  const seen = new Map<string, Snapshot>();
  committed.forEach((meta) => meta?.snapshots.forEach((s) => seen.set(s["snapshot-id"], s)));
  const now = committed.at(-1);
  const kept = new Set(now?.snapshots.map((s) => s["snapshot-id"]));

  return [...seen].map(([id, { summary }]) => {
    const added = summary["added-data-files"];
    const deleted = summary["deleted-data-files"];
    return {
      id: shortId(id),
      operation: summary.operation,
      files: [added && `+${added}`, deleted && `−${deleted}`].filter(Boolean).join(" "),
      records: summary["total-records"],
      state: id === now?.["current-snapshot-id"] ? "cur" : kept.has(id) ? "" : "expired",
    };
  });
}

export function panelModel(trace: Trace, index: number, state: State, views: Views) {
  const step = trace.steps[index] as Step | undefined;
  const { metadata, snapshot, records } = tableReadout(state, tableName(trace));
  const sql = step?.sql ? views[step.sql.path] : undefined;
  return {
    op: operationOf(step),
    title: step?.title ?? trace.title,
    sql: typeof sql === "string" ? sql.trim() : null,
    chips: [
      ["metadata", metadata ?? "none"],
      ["snapshot", snapshot ?? "none"],
      ["live files", String(liveOf(step).length)],
      ["records", String(records)],
    ] as [string, string][],
    snapshots: snapshotRows(trace, index, state, views),
    next: index < 0 ? trace.steps[0]?.title : undefined,
    log: trace.steps
      .slice(Math.max(0, index - 4), index + 1)
      .reverse()
      .map((s) => ({ id: s.id, text: s.title, op: operationOf(s) })),
  };
}
