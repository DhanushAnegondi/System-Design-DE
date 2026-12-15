// The tables and numbers the lesson names. Times and answers come from the simulation (scripts/capture_patterns.py p19).
import { Code, Rows } from "@/components/page/data-blocks";
import { Simulated } from "@/components/proto/readouts/simulated";
import { capture, clock, CONNECTIONS, DEADLINE, endsAt, MINUTES, minutesAt, START, WIDTHS, ZONES } from "./scenes";

const n = (value: number) => value.toLocaleString("en-US");

export const Mapping = () => (
  <Code>{`@task(max_active_tis_per_dag=16)
def load_zone(zone: str) -> str:
    ...

outcomes = load_zone.expand(zone=list_zones())
publish(outcomes)`}</Code>
);

export const Shapes = () => (
  <Rows
    caption="Which shape fits"
    rows={[
      { shape: "A few fixed tasks", "pick it when": "you know the paths while writing the pipeline, say rides, payments and docks" },
      { shape: "One task per item", "pick it when": "the list is only known on the night, and each item should retry and be seen on its own" },
      { shape: "One engine job", "pick it when": "the items are many and tiny, so a task for each would cost more than the work" },
      { shape: "A queue per consumer", "pick it when": "several consumers each need their own copy and should fail on their own" },
    ]}
  />
);

export function Race() {
  const { crash, race_slot: slot, race_joins: joins } = capture;
  return (
    <>
      <p>
        If a worker dies before its commit, that zone has no outcome, so the join publishes nothing and says it is {crash.join}.
      </p>
      <p>
        And if z2 changes while the join is reading, the join&apos;s commit is refused. It reads again, and publishes {slot.rides} rides. A slower second join that read the old rows is refused as {joins.a_reread}.
      </p>
      <Simulated />
    </>
  );
}

export function AtOnce() {
  const uses = (width: number) =>
    width > CONNECTIONS ? `${width}, over the ${CONNECTIONS}` : width === 16 ? `${width} of ${CONNECTIONS}, ${capture.spare_connections_at_16} spare` : `${width} of ${CONNECTIONS}`;
  return (
    <>
      <p>
        Estimated, assuming {ZONES} files of {MINUTES} minutes each, no start-up time, a {clock(START)} start, one database connection per running file and {CONNECTIONS} connections allowed.
      </p>
      <Rows
        caption="200 files, by how many run at once"
        rows={WIDTHS.map((w) => ({ "at once": w, "all files done": Number(w) > CONNECTIONS ? `not all finish (${minutesAt(w)} min, ends ${clock(endsAt(w))}, only with no connection limit)` : `${minutesAt(w)} min, ends ${clock(endsAt(w))}`, connections: uses(Number(w)) }))}
      />
    </>
  );
}

export function TenTimes() {
  const b = capture.batched;
  const work = b.items * MINUTES;
  const window = DEADLINE - START;
  return (
    <>
      <p>
        Now picture {n(b.items)} zones. The first limit you meet is the list: past {n(1024)} zones, one list creates more tasks than the default allows. So we hand each task {b.items / b.tasks} zones: {b.tasks} tasks of {b.minutes_per_task} minutes.
      </p>
      <p>
        Estimated, with the same assumptions and 16 at once: {b.batched_minutes_at_16} minutes, ending {clock(START + b.batched_minutes_at_16)}. Without batching it would be {b.unbatched_minutes_at_16} minutes, ending {clock(START + b.unbatched_minutes_at_16)}. Both miss {clock(DEADLINE)}.
      </p>
      <p>
        Behind the list limit stands the database. At 16 at once, this window fits {n((window / MINUTES) * 16)} zones. For {n(b.items)}, {n(work)} minutes of work in a window of {window} minutes needs all {work / window} connections, with nothing spare for a retry. Ask for more connections, make a file quicker, start earlier, or move the split into an engine.
      </p>
    </>
  );
}

export const AirflowLimits = () => (
  <Rows
    caption="Airflow settings"
    rows={[
      { setting: "max_map_length", "what it does": "one expand creates at most this many tasks, 1,024 by default" },
      { setting: "default_pool", "what it does": "tasks with no pool share it, and it starts with 128 slots" },
      { setting: "max_active_tis_per_dag", "what it does": "you set it on the mapped task to cap how many of its copies run at once" },
      { setting: "max_active_tasks_per_dag", "what it does": "running tasks in one Dag run, 16 by default" },
      { setting: "parallelism", "what it does": "running tasks per scheduler, 32 by default" },
    ]}
  />
);

export const CloudLimits = () => (
  <Rows
    caption="Step Functions and Snowflake"
    rows={[
      { where: "Inline Map", "the limit": "up to 40 iterations at once" },
      { where: "Distributed Map", "the limit": "with no concurrency value, or zero: up to 10,000 child executions at once" },
      { where: "Failures", "the limit": "tolerated failure is 0 by default, so one failed child fails a Distributed Map" },
      { where: "History", "the limit": "25,000 events in one Standard Workflow execution, then it fails; an Express one has no such limit" },
      { where: "Snowflake", "the limit": "at most 100 child tasks for one task, 1,000 tasks in a graph" },
    ]}
  />
);

export const Breaks = () => (
  <Rows
    caption="Five ways a fan-out breaks"
    rows={[
      { break: "Join skipped", "how you notice": "with a branch task: no new publish by the deadline, or published zone versions or outcomes differ from the slots 10 minutes on (assumed)", "how you repair": "set the join's rule to none_failed_min_one_success, then run the join again" },
      { break: "Empty zone list", "how you notice": "the list came from a file listing or a broken query: no files are processed and nothing is published", "how you repair": "check the list against the zone registry and fail the list task when it is short; fix the query, then run it and every task after it" },
      { break: "New file type", "how you notice": "the quarantine count rises, or a Choice with no Default errors", "how you repair": "add the rule, have the export send each quarantined file again as a new version, then run those zones and the join" },
      { break: "Database full", "how you notice": "connection errors grow with the number of running files", "how you repair": "lower the cap, run the failed files again, then the join" },
      { break: "Corrupt file", "how you notice": "the same file fails on every try", "how you repair": "treat a file that cannot be parsed as a failed check, so it is quarantined; keep retrying a timeout or access error instead. Run it again, then the join" },
    ]}
  />
);

export function PracticeAnswer({ only }: { only: 1 | 2 | 3 | 4 | 5 }) {
  const p = capture.practice;
  const total = 89 * 4 + 40;
  if (only === 1) {
    return (
      <p>
        No sooner than {p.lower_bound} minutes. The work is {total} minutes, which over 10 workers is {total / 10}, and the longest file alone takes {p.lower_bound}.
      </p>
    );
  }
  if (only === 2) {
    return (
      <p>
        First in the list: {p.big_first} minutes, because the other nine workers clear the 89 small files meanwhile. Last: 80 small files are done at minute 32, then the big one starts and ends at minute {p.big_last}. So start your largest items first.
      </p>
    );
  }
  if (only === 3) {
    return (
      <p>
        With defaults the one failure fails the map. At 2, one failure of 90 is 1.1%, so the map does not fail; two are 2.2%, which exceeds it. Either way, the failed zone still needs an outcome: with our rule the join waits until someone records it as quarantined.
      </p>
    );
  }
  if (only === 4) {
    return <p>The Choice raises an error for that file, and with default settings one failed child fails the map. Add a Default that sends it to quarantine and counts it, and the other files carry on.</p>;
  }
  return (
    <p>
      Airflow creates no copies and marks the mapped task skipped, and a join with the default rule is skipped too. Compare the list with the zones you expect before you map, and fail the run when it is short.
    </p>
  );
}
