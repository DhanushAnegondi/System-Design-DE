"use client";

// The Delta block's 3D drawing alone, replaying captured commits and reads of db.orders.
import { deltaModel } from "@/components/proto/delta/delta-block/model";
import { Solid } from "@/components/proto/delta/delta-block/solid";
import { moment, stepLength } from "@/components/proto/delta/delta-block/timeline";
import { VIEWS } from "@/components/proto/iceberg/iceberg-block/views";
import captured from "@/generated/traces/delta-transaction-log.json";
import commit0 from "@/generated/views/captured/delta/commits/00000000000000000000.json";
import commit1 from "@/generated/views/captured/delta/commits/00000000000000000001.json";
import commit2 from "@/generated/views/captured/delta/commits/00000000000000000002.json";
import commit3 from "@/generated/views/captured/delta/commits/00000000000000000003.json";
import commit4 from "@/generated/views/captured/delta/commits/00000000000000000004.json";
import read from "@/generated/views/captured/delta/step_05_read/read.json";
import timeTravel from "@/generated/views/captured/delta/step_06_time_travel/read.json";
import type { Trace } from "@/player/types";
import { stateAfter, useLineClock } from "./replay";

const trace = captured as unknown as Trace;
const views = {
  ...Object.fromEntries([commit0, commit1, commit2, commit3, commit4].map((c, v) => [`captured/delta/commits/${String(v).padStart(20, "0")}.json`, c])),
  "captured/delta/step_05_read/read.json": read,
  "captured/delta/step_06_time_travel/read.json": timeTravel,
};
// Trace step shown at each process line: append, merge (add and remove), read, time travel to version 1.
const AT = [1, 2, 4, 5];

/** `line` is the lit process line, -1 before the first: the table is then only created (trace step 0). */
export default function DeltaModel({ line }: { line: number }) {
  const index = line < 0 ? 0 : AT[line];
  const model = deltaModel(trace, index, stateAfter(trace, index), views);
  const clock = useLineClock(line, stepLength(model));
  return (
    // As on the page at phone width: larger names, commits cut to their version, files told by their rows alone.
    <svg viewBox="56 22 688 578" className="block w-full font-mono [&_text]:text-[22px] [&_tspan+tspan]:hidden [&_[data-file]>text:first-of-type]:hidden">
      <Solid model={model} now={moment(model, clock)} angles={VIEWS["3d"].camera} itemProps={() => ({})} />
    </svg>
  );
}
