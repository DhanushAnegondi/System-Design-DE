// The captured results the lesson names (scripts/capture_patterns.py p03), and the practice sums.
import { Code, Rows } from "@/components/page/data-blocks";
import { capture, short, total } from "./scenes";

const { marker, steps, checks, empty, deadline, triggers, stopped } = capture;

export const HalfNight = () => (
  <p>
    In our run, a job started by the clock while the second file was half written read {steps[2].fixed_time} of {total} rows, and nothing failed.
  </p>
);

/** The captured marker, with its hashes cut to eight characters. */
export const MarkerFile = () => (
  <Code>
    {`{ "batch_id": "${marker.batch_id}",\n  "files": [\n${marker.files
      .map((f) => `    { "name": "${f.name}", "rows": ${f.rows},\n      "sha256": "${short(f.sha256)}" }`)
      .join(",\n")} ] }`}
  </Code>
);

const REASONS: Record<string, string> = { missing: "missing", rows: "row count", sha256: "SHA-256" };

export function Checks() {
  const row = (what: string, found: { state: string; file: string; reason: string }) => ({
    "what we did": what, state: found.state, file: found.file, reason: REASONS[found.reason],
  });
  return (
    <Rows
      caption="Three damaged copies of a finished batch"
      rows={[
        row(`${checks.removed.file} removed`, checks.removed),
        row(`${checks.short.file} cut to ${checks.short.rows_in_file} rows`, checks.short),
        row(`one digit changed in ${checks.changed_digit.file}`, checks.changed_digit),
      ]}
    />
  );
}

export const EmptyNight = () => (
  <p>
    In our run, a marker that listed no files was {empty.state} with {empty.rows} rows.
  </p>
);

export const Deadline = () => (
  <p>
    With no marker at all, our scripted wait looked {deadline.checks} times from {deadline.first} to {deadline.last}, both ends included, and ended <code>{deadline.state}</code>.
  </p>
);

export function Triggers() {
  const row = (message: string, run: { state: string; writer_called?: boolean; rows?: number; reason?: string }) => ({
    message,
    outcome: [run.state, run.rows && `${run.rows} rows`, run.reason].filter(Boolean).join(", "),
    "output written": run.writer_called ? "yes" : "no",
  });
  return (
    <Rows
      caption="Triggers for one batch"
      rows={[
        row("first message", triggers.first),
        row("the same message again", triggers.again),
        row("marker with other content", triggers.other_marker),
      ]}
    />
  );
}

export const Stopped = () => (
  <Rows
    caption="Stopped between the output and the done record"
    rows={[
      { moment: "after the stop", "output rows": String(stopped.after_stop.output_rows), "output hash": short(stopped.after_stop.output_sha256), "done records": String(stopped.after_stop.done_records) },
      { moment: "after the next trigger", "output rows": String(stopped.rerun.rows), "output hash": short(stopped.rerun_output_sha256), "done records": String(stopped.done_records) },
    ]}
  />
);

export function Estimate() {
  const { poke_slot_hours: poke, checking_slot_hours: checking } = capture.estimate;
  return (
    <ul>
      <li>Estimated, assuming 40 waits of 3 hours, a check every 5 minutes (36 checks a wait) and 2 seconds a check.</li>
      <li>Holding a slot all the time, as in poke mode: {poke} slot-hours.</li>
      <li>Holding a slot only while checking: about {checking} slot-hours.</li>
    </ul>
  );
}

// Practice: the inputs the question states (content/claims/p03.md). The answers below are worked from them.
const FILES = [["first", 120], ["second", 80], ["third", 100]] as const;
const SECOND_HOLDS = 40;
const WAITS = { sensors: 20, hours: 2 };

export const PracticeRows = () => <Rows caption="Files in the order they are written" rows={FILES.map(([file, rows]) => ({ file, rows }))} />;

export function PracticeAnswer({ only }: { only: "clock" | "slots" }) {
  if (only === "slots") {
    return <p>{WAITS.sensors} waits of {WAITS.hours} hours, each holding its slot throughout: {WAITS.sensors * WAITS.hours} slot-hours.</p>;
  }
  const all = FILES.reduce((sum, [, rows]) => sum + rows, 0);
  const read = FILES[0][1] + SECOND_HOLDS;
  return <p>It reads {read} rows ({FILES[0][1]} and {SECOND_HOLDS}), so {all - read} are missing.</p>;
}
