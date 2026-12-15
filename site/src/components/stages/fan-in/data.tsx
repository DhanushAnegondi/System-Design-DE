// The tables and numbers the lesson names. Publish results and estimates come from the simulation capture; the
// engine rows restate the cited docs.
import { Rows } from "@/components/page/data-blocks";
import { Simulated } from "@/components/proto/readouts/simulated";
import { capture, list, ZONES, type Zone } from "./scenes";

export const Arrivals = () => (
  <>
    <Rows
      caption="Ride day 26 November, in the order the zones arrive"
      rows={[...ZONES]
        .sort((a, b) => capture.arrivals[a].localeCompare(capture.arrivals[b]))
        .map((zone: Zone) => ({ zone, rides: String(capture.rides[zone]), "arrives at": capture.arrivals[zone] }))}
    />
    <Simulated />
  </>
);

const way = (name: string, runs: string, good: string) => ({ way: name, "the join runs when": runs, "good for": good });

export const Rules = () => (
  <Rows
    caption="Ways to wait"
    rows={[
      way("Wait for all", "all_success, Airflow's default: every input has succeeded", "a number that is wrong without every part, like an invoice"),
      way("All finished", "all_done: every input is done, whatever the result", "clean-up work that must run anyway"),
      way("First success", "one_success: one input has succeeded, without waiting for the rest", "two copies of the same data"),
      way("First failure", "one_failed: one input has failed, without waiting for the rest", "raising an alarm early"),
      way("Our deadline", "all inputs are in, or the deadline arrives; it counts what came", "readers who can act on a labelled estimate"),
    ]}
  />
);

const engine = (name: string, waits: string, know: string) => ({ engine: name, "it waits for": waits, "know this": know });

export const Engines = () => (
  <Rows
    caption="Waiting for many inputs in three engines"
    rows={[
      engine("Airflow task", "by default, every direct upstream task to succeed", "a trigger rule changes the wait"),
      engine("Snowflake task", "by default, every parent to succeed; a failed parent means the task is not scheduled", "at most 100 parent tasks. SYSTEM$PREDECESSORS_STATE (public preview) waits for resumed predecessors to finish, success or not, then decides"),
      engine("Parallel state", "every branch of the AWS Step Functions state to reach an end state", "if one branch fails the state fails and branches are stopped, but invoked Lambda functions keep running. A redrive reruns only failed or aborted branches (all of them after States.DataLimitExceeded)"),
      engine("Distributed Map", "the child workflow runs of this Step Functions state", "ToleratedFailurePercentage is 0 by default, so one failed or timed out child fails the run"),
      engine("Flink operator", "the smallest event time among its inputs, which watermarks move forward", "table.exec.source.idle-timeout (Table and SQL) is 0 by default: a silent source is not marked idle, so it holds the clock back"),
    ]}
  />
);

const trap = (name: string, notice: string, repair: string) => ({ trap: name, "what you notice": notice, "how you repair": repair });

export const EngineTraps = () => (
  <Rows
    caption="Traps inside the engines"
    rows={[
      trap("Skipped branch", "Airflow: the join is skipped too, so the run ends and publishes nothing new", "give the join none_failed_min_one_success (nothing failed or upstream_failed, at least one succeeded), then clear it"),
      trap("Green but wrong", "Airflow: an all_done last task succeeds, so the run is green with a zone missing", "add a last task that fails when a listed zone is missing from the result, then rebuild"),
      trap("Suspended task", "Snowflake: a suspended child counts as succeeded, so a zone is missing", "resume the task, run the graph again and rebuild the day"),
      trap("Stopped branch", "Step Functions: its function writes late, with an older attempt number", "write each attempt to its own staging place and publish only the current one"),
      trap("Idle source", "Flink: output stops moving while the other inputs flow", "turn on the idle timeout, then plan for that source's late records"),
    ]}
  />
);

const broken = (name: string, notice: string, repair: string) => ({ "what goes wrong": name, "how you notice": notice, "how you repair": repair });

export const Breaks = () => (
  <Rows
    caption="What breaks on this board"
    rows={[
      broken("West is late", "alerting finds no ready entry for west in the arrival log", "the 07:00 run publishes three zones, labelled partial; ask west's owner. The run after west is ready replaces the day, and readers see it when the cache entry expires"),
      broken("Partial read as full", "someone quotes it as the day's total", "send complete and the missing zones with every figure, through the API and the cache, and show them beside the number"),
      broken("The join stops", "from 07:00 a newer ready version is not in the published day, or a day with ready zones is unpublished, 10 minutes on (assumed)", "restart it. Running again is safe: an old attempt is refused and a repeat changes nothing. If no zone is ready, the inputs are at fault and a restart cannot help: ask the zones' owners"),
      broken("Old load writes", "staging holds rows of an attempt the arrival log does not name", "nothing to undo: the join reads only the attempt the log names, and the log refuses a lower one"),
      broken("Resend differs", "a zone sends a version again with other numbers; the arrival log says conflict and keeps the last good entry", "a person checks, then the zone sends a newer one, such as version 3. Until then that zone stays at its last good version; other zones still publish"),
    ]}
  />
);

export function Estimate() {
  const { days, joins_for_250_inputs: joins } = capture.estimate;
  return (
    <>
      <Rows
        caption="Estimated, assuming each input is on time 99 days in 100, independently"
        rows={days.map((d) => ({ inputs: String(d.inputs), "days with every input on time": `${d.all_on_time_percent}%`, "days a year with a late one": String(d.late_days) }))}
      />
      <p>
        Estimated from a limit: Snowflake allows 100 parents on one task, so 250 inputs in a two-level tree need {joins.first_level} first-level joins and {joins.final} final join over those.
      </p>
    </>
  );
}

export function Race() {
  const { race, zone_slot: slot } = capture;
  return (
    <p>
      Two runs can overlap: the 07:00 writer reads three zones, a 07:40 writer then commits all four, and only then does the first one try to commit. Here the 07:00 writer loses the compare, reads again and is refused as {race.a_reread}, so the report stays at {race.rides} rides. Each zone&apos;s own staging follows the same rule: attempt 1 writing after attempt 2 is {slot.attempt_1_after} too.
    </p>
  );
}

export const PracticeInputs = () => (
  <Rows
    caption="Five zones, result due at 02:00"
    rows={[
      { zone: "east", "what happens": "succeeds at 01:05" },
      { zone: "north", "what happens": "succeeds at 01:10" },
      { zone: "south", "what happens": "succeeds at 01:20" },
      { zone: "central", "what happens": "fails at 01:30" },
      { zone: "west", "what happens": "succeeds at 02:40" },
    ]}
  />
);

export function PracticeAnswer({ only }: { only: 1 | 2 | 3 | 4 | 5 }) {
  const { eligible_after: at, publishes, retry_of_0200_at_0250: retry } = capture.practice;
  const [first, second, third] = publishes;
  if (only === 1) return <p>It never runs. all_success needs every upstream task to succeed and central failed, so the join is marked upstream_failed.</p>;
  if (only === 2) {
    return (
      <p>
        one_success can run once east succeeds at {at.one_success}, when east is the only ready zone. If it starts later it may find more, so for two copies name the winner, or pin what was ready at that time. one_failed can run once central fails at {at.one_failed}: raise an alert with it, do not publish. all_done can run once west finishes at {at.all_done}, after the deadline, with four successes and one failure. The task may start later than that.
      </p>
    );
  }
  if (only === 3) {
    return (
      <p>
        At {first.at} it publishes {list(first.zones)}: {first.zones.length} of 5, partial. At {second.at} it adds west: {second.zones.length} of 5, still partial.
      </p>
    );
  }
  if (only === 4) return <p>It is refused as {retry}: its attempt number is older and it holds fewer zones than the stored result. A retried task is different: it takes a new number, reads the four ready zones and answers duplicate.</p>;
  return (
    <p>
      The day is rebuilt: {third.zones.length} of 5, complete. If central had closed instead, this ride day, already published, keeps its list of five: it stays at {second.zones.length} of 5, partial, central missing, and nothing rebuilds it. Change the expected list from a stated date, for future days not yet published. Do not lower the count for old days.
    </p>
  );
}
