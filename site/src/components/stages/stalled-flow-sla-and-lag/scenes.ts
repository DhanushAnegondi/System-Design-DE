// The captured Kafka and PostgreSQL run (scripts/capture_patterns.py p30): seven checks, one step each.
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";
import capture from "@/generated/patterns/p30.json";

export { capture };

export const KEYS = ["A", "B", "C", "C_restart", "D", "E", "F"] as const;
export type Key = (typeof KEYS)[number];

export const NAMES: Record<Key, string> = {
  A: "healthy",
  B: "consumer stopped",
  C: "rows saved, no commit",
  C_restart: "consumer restarted",
  D: "S3 quiet",
  E: "source stopped",
  F: "stopped, then a burst",
};

/** "2026-11-20T08:10:00+00:00" or "2026-11-20 08:10:00+00" to "08:10". */
export const hhmm = (at: string) => at.slice(11, 16);
export const minutes = (seconds: number) => `${seconds / 60} min`;

export const check = (key: Key) => capture.checks[key];

/** PARTITION to LAG of `--describe`, and STATE and #MEMBERS of `--describe --state`, cut from the captured text. */
export function output(key: Key) {
  const cells = (text: string) => text.trim().split("\n").map((line) => line.trim().split(/\s+/));
  const lag = cells(check(key).describe).map((c) => c.slice(2, 6));
  // The state header holds "(ID)" and the coordinator "(1)" as words of their own, so count from the end.
  const state = cells(check(key).describe_state)[1].slice(-2);
  const widths = [11, 16, 16, 0];
  const row = (c: string[]) => c.map((v, i) => v.padEnd(widths[i])).join("");
  return [...lag.map(row), "", "STATE   #MEMBERS", `${state[0].padEnd(8)}${state[1]}`].join("\n");
}

export const behind = (key: Key) => check(key).partitions.filter((p) => p.behind).map((p) => `p${p.partition}`);
export const silent = (key: Key) => check(key).stations.filter((s) => s.silent).map((s) => s.station_id);
export const verdict = (key: Key) => `behind: ${behind(key).join(", ") || "none"}. silent: ${silent(key).join(", ") || "none"}`;

export const scene: Scene = {
  id: "stalled-flow-sla-and-lag",
  name: "Seven checks",
  note: "",
  items: [],
  frames: [
    { id: "ready", title: "", text: "", zones: [], at: {} },
    ...KEYS.map((key) => ({
      id: key,
      title: `${hhmm(check(key).at)}: ${NAMES[key]}`,
      text: `The table holds ${check(key).rows} rows. Its newest event is ${minutes(check(key).table_age_s)} old.`,
      zones: [],
      at: {},
    })),
  ],
};
export const trace = { ...sceneTrace(scene), phases: [{ id: "layout", label: "The checks" }] };
