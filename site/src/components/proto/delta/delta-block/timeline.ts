// One step's motion on the step clock. A write: the new file drops in, then the commit lands, draws its edges and
// tombstones what it removes. A read: the log lights version by version, then the files.
import { progress } from "@/components/proto/iceberg/iceberg-block/motion";
import { duration } from "@/lib/motion";
import type { Commit, DataFile, DeltaModel } from "./model";

const COMMIT_AT = 400;
const LINK_MS = 550;

export function stepLength(model: DeltaModel) {
  if (model.reading !== null) return (model.reading + 1) * duration.scanPitch + duration.enter;
  return COMMIT_AT + duration.enter;
}

/** The commit and file as they look at this moment of the clock, and how far each part has moved (0 to 1). */
export function moment(model: DeltaModel, clock: number) {
  const landed = !model.wrote || clock >= COMMIT_AT;
  const isNew = (commit: Commit) => model.wrote && commit.version === model.version;
  return {
    commit: (c: Commit) => ({
      read: c.read && clock >= c.version * duration.scanPitch,
      shown: isNew(c) ? progress(clock, COMMIT_AT, duration.enter) : 1,
      edges: isNew(c) ? progress(clock, COMMIT_AT + 100, LINK_MS) : 1,
    }),
    file: (f: DataFile) => ({
      // Until its commit lands, a removed file keeps the look it had.
      state: !landed && f.removedAt === model.version ? ("live" as const) : f.state,
      read: f.read && clock >= (model.reading! + 1) * duration.scanPitch,
      arrival: f.state === "fresh" ? progress(clock, 0, duration.enter) : 1,
    }),
  };
}

export type Moment = ReturnType<typeof moment>;

export function fileWords(state: DataFile["state"], read: boolean, model: DeltaModel) {
  if (read) {
    return state === "tombstoned" ? `Removed from current v${model.version} · active in v${model.reading}` : "being read";
  }
  const words = { future: "not written yet", fresh: "written in this step", live: "active" };
  return state === "tombstoned" ? "removed from the current snapshot" : words[state];
}

export const commitWords = (state: Commit["state"], read: boolean) =>
  read ? "being replayed" : { future: "not written yet", done: "in the log", current: "latest" }[state];

/** Rows to bands: the prototype draws one per 4 of its 8 rows; the captured files hold about 40 times more. */
export const bandCount = (records: number) => Math.ceil(records / 40);
/** Bottom band 1, going up through the accent ramp. */
export const bandFill = (band: number, bands: number) => `var(--accent-ramp-${Math.min(4, bands - band)})`;
