// The tables and numbers the lesson names, read from the simulation (scripts/capture_patterns.py p20).
import { Rows } from "@/components/page/data-blocks";
import { Simulated } from "@/components/proto/readouts/simulated";
import { capture } from "./scenes";

const said: Record<string, string> = { crashed: "nothing saved", conflict: "conflict, held" };
const answer = (result: string) => said[result] ?? result;
const n = (value: number) => value.toLocaleString("en-US");

const RUNS: Record<string, string> = {
  d1: "d1",
  d1_again: "d1 again",
  d4_second_runner: "d4, runner B waits",
  d1_changed_input: "d1, file changed",
  rebuild_from_d1: "rebuild from d1",
  d5_crash: "d5, dies",
  d5_rerun: "d5 again",
  d6_code_2_before_rebuild: "d6, code 2",
  rebuild_code_2: "rebuild, code 2",
  d6_code_1_after_rebuild: "d6, code 1",
};

function Balance({ caption, cases }: { caption: string; cases: number[] }) {
  return (
    <>
      <Simulated />
      <Rows
        stack={false}
        caption={caption}
        rows={cases.map((i) => capture.balance[i]).map((c) => ({
          run: RUNS[c.case],
          // A rebuild "applied" is easier to tell from a day's run when it has its own word.
          answer: c.case.startsWith("rebuild") ? "rebuilt" : answer(c.result),
          s1: String(c.count),
        }))}
      />
    </>
  );
}

// d1, d1 again, the d4 runner that waits, the changed file and the rebuild.
export const KeyRuns = () => <Balance caption="Five moments for s1" cases={[1, 2, 7, 8, 9]} />;
export const AfterFix = () => (
  <>
    <Balance caption="A crash, then a code fix" cases={[10, 11, 12, 13, 14]} />
    <p>After that rebuild, a d6 run with code 2 is applied: s1 has {capture.balance[15].count} bikes.</p>
  </>
);
// The five attempts the sheet lists first, with the rides each one's input holds.
const ATTEMPTS = [
  { index: 1, run: "code 1, input 1", rides: 5 },
  { index: 2, run: "the same again", rides: 5 },
  { index: 3, run: "code 1, input 2", rides: 6 },
  { index: 4, run: "late: 1, input 1", rides: 5 },
  { index: 5, run: "code 1, input 2", rides: 7 },
];

export const DayLoad = () => (
  <>
    <Simulated />
    <Rows
      caption="One ride day, five attempts"
      rows={ATTEMPTS.map(({ index, run, rides }) => ({
        run,
        "rides in input": String(rides),
        answer: answer(capture.day[index].result),
        "rides published": String(capture.day[index].rows),
      }))}
    />
  </>
);

export const Backfill = () => (
  <>
    <p>Estimated, assuming equal days of 12 minutes, 8 connections for each run and no start-up time.</p>
    <Rows
      stack={false}
      caption="90 days, 12 minutes each"
      rows={(["1", "4", "16"] as const).map((r) => ({ backfill: `${r} at once`, connections: String(capture.backfill_90[r].connections), takes: `${n(capture.backfill_90[r].minutes)} min` }))}
    />
  </>
);

export function Hourly() {
  const { minutes_by_hours: m } = capture.hourly;
  return (
    <>
      <p>Estimated, assuming 20 minutes of fixed time, 50 minutes for each hour of data and one runner.</p>
      <Rows
        stack={false}
        caption="Catching up in bigger runs"
        rows={(["1", "2", "3"] as const).map((h) => ({ "per run": `${h} hour${h === "1" ? "" : "s"}`, "run takes": `${m[h]} min`, covers: `${Number(h) * 60} min` }))}
      />
    </>
  );
}

export function PracticeAnswer({ only }: { only: 1 | 2 }) {
  const { "1": one, "2": two } = capture.practice;
  if (only === 1) {
    return (
      <p>
        24 ÷ 6 = {one.runners} runs at once. 60 days ÷ {one.runners} is 15 rounds of 5 minutes, so {one.minutes} minutes, against {one.one_runner} minutes one at a time. This is an estimate that assumes equal days and no start-up time.
      </p>
    );
  }
  return (
    <p>
      Put both in one pool of 24 slots with pool_slots=6, and set the backfill&apos;s max_active_runs to {two.runners}: {two.runners} × 6 + 6 = {two.connections}. The backfill is then 20 rounds of 5 minutes: {two.minutes} minutes.
    </p>
  );
}
