// The rules of content/claims/e6.md that decide a number or a build: the slot arithmetic (claims 14 and 15 and
// practice 2 and 4), the guarded ready row (publish protocol, practice 3) and what a consumer builds (practice 1).

/** Tasks that run at once: the smallest of the limits that apply. */
export const atOnce = (...limits: number[]) => Math.min(...limits);

/** Waves of tasks that share `slots` places: each wave takes one task length. */
export const waves = (tasks: number, slots: number) => Math.ceil(tasks / slots);

/** The most backfill runs that still leave a burst of `tasks` tasks `goal` waves: the burst needs ceil(tasks / goal) slots. */
export const backfillCeiling = (parallelism: number, tasks: number, goal: number) => parallelism - Math.ceil(tasks / goal);

/** The producer's guarded update: a version publishes only when it is higher than the one in the ready row. */
export const publishes = (ready: number | undefined, version: number) => version > (ready ?? 0);

/** Ready rows by input, then by day: the version each input is ready at. */
export type ReadyRows = Record<string, Record<string, number>>;
/** A consumer's record: for each day it built, the version of each input it built from. */
export type BuiltRecord = Record<string, Record<string, number>>;

/**
 * What a consumer does on a start. It reads every input ready row newer than its record, not the day of this run,
 * and builds a day only where every input has a ready row. Its own publish is refused unless no input version is
 * lower than recorded and at least one is higher.
 */
export function plan(ready: ReadyRows, record: BuiltRecord) {
  const inputs = Object.keys(ready);
  const days = [...new Set(inputs.flatMap((input) => Object.keys(ready[input])))].sort();
  const newer = days.filter((day) => inputs.some((input) => ready[input][day] !== undefined && ready[input][day] > (record[day]?.[input] ?? 0)));
  const whole = newer.filter((day) => inputs.every((input) => ready[input][day] !== undefined));
  const build = whole.filter((day) => {
    const before = record[day];
    return !before || (inputs.every((input) => ready[input][day] >= before[input]) && inputs.some((input) => ready[input][day] > before[input]));
  });
  return { read: newer, build, waiting: newer.filter((day) => !whole.includes(day)) };
}
