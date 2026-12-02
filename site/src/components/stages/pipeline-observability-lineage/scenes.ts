// The failed night, step by step (content/claims/d6.md, "The stage"). Every run, alert and dataset list is read from the
// DuckDB run in data/pipeline-observability-lineage. The ready frame is "nothing yet"; the last step is the settled state.
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";
import capture from "@/generated/observability/lineage.json";
import type { Trace } from "@/player/types";

export const { incident, edge, sql } = capture;

type Run = { attempt: number; status: string; heartbeat_at: string; finished_at: string | null; rows_out: number | null; error: string | null };
type Alert = { notified_at: string | null; opened_at: string; closed_at: string | null };
type Frame = { runs: [string, string]; alert: string; downstream: string; pages: string };

const clock = (iso: string) => iso.slice(11, 16);
export const n = (value: number) => value.toLocaleString("en-US");

/** The line of one attempt: what its row says now. */
function runLine(number: number, run?: Run): string {
  if (!run) return `attempt ${number}: none yet`;
  if (run.status === "running") return `attempt ${number}: running, heartbeat ${clock(run.heartbeat_at)}`;
  if (run.status === "failed") return `attempt ${number}: failed at ${clock(run.finished_at!)}, ${run.error}`;
  return `attempt ${number}: success at ${clock(run.finished_at!)}, ${n(run.rows_out!)} rows`;
}

function alertLine(alert?: Alert): string {
  if (!alert) return "none";
  if (alert.closed_at) return `closed at ${clock(alert.closed_at)}`;
  return `open since ${clock(alert.opened_at)}, ${alert.notified_at ? `sent ${clock(alert.notified_at)}` : "not sent"}`;
}

/** What is on screen at each step; frame 0 is "nothing yet". */
export const FRAMES: readonly Frame[] = (() => {
  const frames: Frame[] = [{ runs: [runLine(1), runLine(2)], alert: alertLine(), downstream: "not asked yet", pages: "0" }];
  const runs: Record<number, Run> = {};
  let alert: Alert | undefined;
  let downstream = "not asked yet";
  let sent = 0;
  for (const s of incident.steps) {
    let pass = "";
    if ("run" in s && s.run) runs[s.run.attempt] = s.run;
    if ("alerts" in s && s.alerts) alert = s.alerts[0];
    if ("datasets" in s && s.datasets) downstream = s.datasets.join(", ");
    if ("sent" in s && typeof s.sent === "number") {
      sent += s.sent;
      pass = `, this pass ${s.sent}`;
    }
    frames.push({ runs: [runLine(1, runs[1]), runLine(2, runs[2])], alert: alertLine(alert), downstream, pages: `${sent}${pass}` });
  }
  return frames;
})();

// A caption is at most 90 characters, so the read-out stays within 3 lines on a phone (MI-3).
const STEPS = [
  ["Attempt 1 is recorded", "02:00. The row says running before any work starts."],
  ["Attempt 1 fails", "02:10. Its own row says failed, with the error."],
  ["One alert opens", "02:11. One alert for this job and day, sent once."],
  ["Finance asks at 07:00", "One failed job, three datasets affected, one alert."],
  ["The alert job runs again", "07:01. The alert is unchanged and nothing is sent."],
  ["Attempt 2 succeeds", "07:20. A new row for the retry, with 1,000 rows out."],
  ["The alert closes", "07:21. The highest attempt succeeded, so the alert closes."],
] as const;

const scene: Scene = {
  id: "pipeline-observability-lineage",
  name: "One failed night, from the run row to the closed alert",
  note: "",
  items: [],
  frames: [{ id: "ready", title: "", text: "", zones: [], at: {} }, ...STEPS.map(([title, text], i) => ({ id: `s${i + 1}`, title, text, zones: [], at: {} }))],
};
const base = sceneTrace(scene);
const phaseOf = (i: number) => (i < 3 ? "fail" : i < 5 ? "ask" : "fix");
export const trace: Trace = {
  ...base,
  phases: [{ id: "fail", label: "The failure" }, { id: "ask", label: "The questions" }, { id: "fix", label: "The retry" }] as unknown as Trace["phases"],
  steps: base.steps.map((s, i) => ({ ...s, phase: phaseOf(i) })) as Trace["steps"],
};
