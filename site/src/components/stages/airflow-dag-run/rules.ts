// The date and time arithmetic of content/claims/b6.md. Days are days of March, times 00:00 UTC.
export type Timetable = "trigger" | "interval";
export type Labels = { runAt: number; start: number; end: number; logical: number };

/** The labels of the daily run created at 00:00 on day `runAt`. The logical date is the interval start. */
export function runLabels(timetable: Timetable, runAt: number): Labels {
  const start = timetable === "trigger" ? runAt : runAt - 1;
  return { runAt, start, end: runAt, logical: start };
}

/** Our ride day rule, written for one timetable: the day that just ended. */
export const rideDay = (timetable: Timetable, run: Labels) => (timetable === "trigger" ? run.logical - 1 : run.start);

/** Every attempt runs to the timeout, with the delay between attempts; queue time is not counted. */
export const retryMinutes = (retries: number, timeout: number, delay: number) => (retries + 1) * timeout + retries * delay;

/** An hourly Dag with `runs` missed runs, `atOnce` active at a time, each round starting together. */
export function catchup(runs: number, atOnce: number, minutesPerRun: number) {
  const rounds = Math.ceil(runs / atOnce);
  return { runs, rounds, minutes: rounds * minutesPerRun };
}
