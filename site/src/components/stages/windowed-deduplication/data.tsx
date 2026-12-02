// The captured rows the lesson names (scripts/capture_patterns.py p05).
import { Rows } from "@/components/page/data-blocks";
import { capture, hhmm, log, offsets } from "./scenes";

const { windows, memory_restart, table_restart, crash, replay, estimate } = capture;
const fmt = (n: number) => n.toLocaleString("en-US");
const by = (outcomes: unknown) => ({ accepted: offsets(outcomes, "accepted"), repeat: offsets(outcomes, "repeat"), conflict: offsets(outcomes, "conflict") });

const NAMES = [["none", "no rule"], ["1", "1 minute"], ["10", "10 minutes"], ["20", "20 minutes"], ["forever", "for ever"]] as const;

export const Windows = () => (
  <Rows caption="One run of the same 8 records per window" rows={NAMES.map(([key, window]) => ({ window, ...by(windows[key].outcomes) }))} />
);

export const Restart = () => (
  <Rows
    caption="A restart after offset 3, with a 10 minute window"
    rows={[
      { "IDs kept in": "process memory", ...by(memory_restart.outcomes) },
      { "IDs kept in": "PostgreSQL table", ...by(table_restart.outcomes) },
    ]}
  />
);

export function Crash() {
  const seen = crash.other_session;
  return (
    <>
      <Rows
        caption="Killed before the commit for offset 3"
        rows={[
          { table: "outcome", "another session sees": `offsets ${seen.outcome_offsets.join(", ")}` },
          { table: "readings", "another session sees": `offsets ${seen.reading_offsets.join(", ")}` },
          { table: "seen", "another session sees": seen.seen_ids.join(", ") },
          { table: "position", "another session sees": `next offset ${seen.next_offset}` },
        ]}
      />
      <p>The restart began at offset {crash.restart_from} and ended with accepted offsets {offsets(crash.final.outcomes, "accepted")}, as the run with no crash did.</p>
    </>
  );
}

const same = (a: unknown, b: unknown) => (JSON.stringify(a) === JSON.stringify(b) ? "no" : "yes");

export const Replay = () => (
  <Rows
    caption="All 8 records read again from offset 0"
    rows={([["kept", replay.seen_kept], ["cleared first", replay.seen_cleared]] as const).map(([seen, run]) => ({
      "seen table": seen,
      "new reading rows": String(run.after.readings.length - run.before.readings.length),
      "outcomes changed": same(run.before.outcomes, run.after.outcomes),
      "seen changed": same(run.before.seen, run.after.seen),
    }))}
  />
);

export const Estimate = () => (
  <p>
    Estimated, assuming 10,000 sensors that each send one reading a minute and 100 bytes for each remembered ID: about {estimate.readings_per_second} readings a second. A 10 minute window holds about {fmt(estimate.ids_10_minutes)} IDs, {fmt(estimate.bytes_10_minutes)} bytes. A 24 hour window holds {fmt(estimate.ids_24_hours)} IDs, {fmt(estimate.bytes_24_hours)} bytes. These are entry bytes only, with no index.
  </p>
);

export const PracticeRows = () => (
  <>
    {[0, 4].map((from) => (
      <Rows
        key={from}
        caption={`One partition, offsets ${from} to ${from + 3}`}
        rows={log.slice(from, from + 4).map((r) => ({
          offset: String(r.offset),
          "event ID": r.event_id,
          "sensor, measured, temperature": `${r.sensor_id}, ${hhmm(r.measured_at)}, ${r.temperature.toFixed(1)}`,
          received: hhmm(r.received_at),
        }))}
      />
    ))}
  </>
);

const CASES = [
  ["10 minutes", windows["10"].outcomes],
  ["20 minutes", windows["20"].outcomes],
  ["10 minutes, memory lost after 3", memory_restart.outcomes],
] as const;

/** `only` picks one case, so each practice answer shows its own row. */
export const PracticeAnswer = ({ only }: { only?: number }) => (
  <Rows caption="Offsets by outcome" rows={CASES.filter((_, i) => only === undefined || i === only).map(([name, outcomes]) => ({ case: name, ...by(outcomes) }))} />
);
