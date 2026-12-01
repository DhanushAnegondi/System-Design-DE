// The task states, the two estimates, the failures and the follow-ups. Wording is content/claims/b6.md.
import { Reveal } from "@/components/page/reveal";
import { catchup, retryMinutes } from "./rules";

const STATES = [
  ["scheduled", "Its dependencies are met and it should run."],
  ["queued", "It is waiting for a worker."],
  ["running", "A worker is running it."],
  ["up_for_retry", "It failed and has attempts left."],
  ["upstream_failed", "A task before it failed, and its rule needed that task."],
] as const;

export const TaskStates = () => (
  <table aria-label="Task states" className="w-full text-left">
    <thead>
      <tr>
        <th className="pr-3 text-left">State</th>
        <th className="text-left">What it means</th>
      </tr>
    </thead>
    <tbody>
      {STATES.map(([state, means]) => (
        <tr key={state}>
          <td className="py-1 pr-3 align-top"><code className="whitespace-nowrap">{state}</code></td>
          <td className="py-1 align-top">{means}</td>
        </tr>
      ))}
    </tbody>
  </table>
);

export function RetryTime() {
  const [retries, timeout, delay] = [3, 10, 5];
  return (
    <p>
      Estimated, assuming {retries} retries, a {timeout} minute <code>execution_timeout</code>, {delay * 60} seconds between attempts and every attempt running to the timeout: {retries + 1} x {timeout} + {retries} x {delay} = {retryMinutes(retries, timeout, delay)} minutes before the task is failed. That counts only the attempts and the fixed waits; queue, scheduling and cleanup time come on top.
    </p>
  );
}

export function Catchup() {
  const atOnce = 16;
  const each = 10;
  const { runs, rounds, minutes } = catchup(3 * 24, atOnce, each);
  return (
    <p>
      An hourly Dag with catchup on that was off for three days has {runs} missed runs. With <code>max_active_runs</code> at its default of {atOnce}, that is at least {rounds} rounds ({runs} / {atOnce}, rounded up). Estimated, assuming {each} minutes a run, each round starting together and no other limit in the way: about {minutes} minutes.
    </p>
  );
}

const BROKEN = [
  [
    "The report shows the wrong day",
    "The day printed on the report is one day earlier than finance expected. Nothing failed.",
    "Work out the ride day in one place for the timetable you use and test it. Then backfill the wrong dates with the choice All Runs (completed), because a missing-only backfill skips dates that already ran, and check each report it should have fixed.",
  ],
  [
    "A pause leaves days with no run",
    "A ride day is missing from the report after the Dag was switched off and on.",
    "Work out which logical dates stand for the missing ride days, compare them with the dates a dry run prints, then backfill.",
  ],
  [
    "A green run hides a failure",
    "The run says success, but a task inside it failed and its output is old or missing.",
    "Do not let a clean-up task be the only last task, and alert on every failed task.",
  ],
  [
    "A task looks stuck as running",
    "A task has been running far longer than usual and nothing is being written.",
    "Airflow finds a task whose job died and fails or retries it. Set execution_timeout so that a slow attempt ends too, and set retries.",
  ],
] as const;

export const Failures = () => (
  <>
    {BROKEN.map(([what, notice, repair]) => (
      <Reveal key={what} label={what}>
        <p>You notice: {notice}</p>
        <p>Repair: {repair}</p>
      </Reveal>
    ))}
  </>
);

const ASKED = [
  ["A daily run is scheduled for midnight on the 9th. Which date is it?", "It depends on the timetable. The trigger timetable labels it the 9th; the data-interval timetable labels it the 8th.", "The logical date is always the day before."],
  ["Is retries=3 enough to make the task reliable?", "Only if a second attempt does no harm and the error is the passing kind.", "Yes, it retries."],
  ["The run is green. Did every task succeed?", "Not for certain. The run's state comes from its last tasks, so check their trigger rules.", "Green means all passed."],
  ["Catchup or backfill?", "Catchup is automatic when a Dag is on. A backfill is a request you make, with a date range and a rule for dates that already ran.", "They are the same."],
  ["Why not read the newest file in each task?", "Someone may change the input between reruns. Each task names the ride day and the input version it reads.", "The newest data is the most correct."],
] as const;

export const FollowUps = () => (
  <>
    {ASKED.map(([question, strong, weak]) => (
      <Reveal key={question} label={question}>
        <p>Strong: {strong}</p>
        <p>Weak: {weak}</p>
      </Reveal>
    ))}
  </>
);
