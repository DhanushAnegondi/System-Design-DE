// One table after 30 small appends, then compacted, then cleaned up on a copy. Every count and byte is from the
// capture (data/a7); the steps and their words are ours (content/claims/a7.md, PQ-10).
import capture from "@/generated/patterns/a7.json";
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";

const n = (value: number) => value.toLocaleString("en-US");
const { c1, c3, c4, c6 } = capture;
const storedAfter = c3.live_files + c1.live_files;

export const DAYS = Object.keys(c1.files_per_day);

export type Moment = {
  /** The 30 small files: read by the current version, kept for older ones, or removed. */
  small: "live" | "old" | "removed";
  live: string;
  stored: string;
  note: string;
};

const live = `${c3.live_files} live files, ${n(c3.live_bytes)} bytes`;
const compacted = { small: "old", live, stored: `${storedAfter} files on storage, ${n(c3.disk_bytes)} bytes` } as const;

export const START: Moment = {
  small: "live",
  live: `${c1.live_files} live files, ${n(c1.live_bytes)} bytes`,
  stored: `${c1.live_files} files on storage, ${n(c1.disk_bytes)} bytes`,
  note: `version ${c1.version}: ${c1.rows} rows`,
};

export const STEPS: (Moment & { id: string; title: string; text: string })[] = [
  {
    ...compacted,
    id: "compact",
    title: "Compact: fewer live, more stored",
    text: "Three larger files now answer reads. The 30 old ones stay, so storage went up, not down.",
    note: `version ${c4.version}: ${c4.rows} rows, as first written`,
  },
  {
    ...compacted,
    id: "dry_run",
    title: "A dry run lists nothing yet",
    text: "A dry run only lists what cleanup would delete. These files are too fresh to be eligible.",
    note: `default dry run: ${c6.default_dry_run.length} files listed`,
  },
  {
    small: "removed",
    id: "cleanup",
    title: "Forced cleanup of a copy",
    text: "On a throwaway copy with no retention period, the old files go. Current rows match; version 29 fails.",
    live,
    stored: `${c3.live_files} files on storage, ${n(c6.disk_bytes_after)} bytes`,
    note: `version ${c4.version}: fails, a file is missing`,
  },
];

const scene: Scene = {
  id: "small-files-and-compaction",
  name: "Live and stored files",
  note: "",
  items: [],
  frames: [
    { id: "ready", title: "", text: "", zones: [], at: {} },
    ...STEPS.map((s) => ({ id: s.id, title: s.title, text: s.text, zones: [], at: {} })),
  ],
};

const base = sceneTrace(scene);
export const trace = {
  ...base,
  phases: [
    { id: "compact", label: "Compact" },
    { id: "dry_run", label: "Dry run" },
    { id: "cleanup", label: "Clean up" },
  ],
  steps: base.steps.map((step, i) => ({ ...step, phase: STEPS[i].id })) as typeof base.steps,
};
