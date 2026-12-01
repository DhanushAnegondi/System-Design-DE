// The estimates of content/claims/b7.md. All are arithmetic from stated assumptions; nothing is measured.

/** Read tasks for large splittable files packed to `maxMb` a partition. */
export const readTasks = (gb: number, maxMb = 128) => Math.ceil((gb * 1024) / maxMb);

/** The most partial rows that cross the exchange, if each read partition emits at most one per station. */
export const partialRows = (stations: number, partitions: number) => stations * partitions;

/** One station holds `share` of the rows; the rest spread evenly, shuffled bytes equal to file bytes. */
export const hotStation = (gb: number, share: number, partitions: number) => ({
  hotGb: Math.round(gb * share * 10) / 10,
  otherMb: Math.round(((gb * (1 - share) * 1024) / partitions) * 100) / 100,
});

/** `tasks` read tasks on `slots` task slots, each taking `seconds`. */
export function readStage(tasks: number, slots: number, seconds: number) {
  const rounds = Math.ceil(tasks / slots);
  return { rounds, minutes: (rounds * seconds) / 60 };
}
