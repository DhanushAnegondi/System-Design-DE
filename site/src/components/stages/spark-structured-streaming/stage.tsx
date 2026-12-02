"use client";

// Top to bottom: the checkpoint, the query, and the same writes landing in two kinds of sink. Every slot is fixed, so
// only the values change while stepping.
import { Simulated } from "@/components/proto/readouts/simulated";
import { useStep } from "@/player/provider";
import { sink } from "./rules";
import { ATTEMPTS, MOMENTS, READY } from "./scenes";

const box = (live: boolean) => `rounded-md border p-2 motion-safe:transition-colors motion-safe:duration-500 ${live ? "border-accent bg-(--accent-tint)" : "border-edge bg-plate"}`;
const list = "m-0! grid grid-cols-[8rem_1fr] gap-x-2 [&_dd]:m-0!";

export function SparkStreamStage() {
  const step = useStep();
  const m = MOMENTS[step ? step.index : -1] ?? READY;
  const { keyed, appended } = sink(ATTEMPTS.slice(0, m.written));
  return (
    <div className="mx-auto flex w-full min-w-0 max-w-lg flex-col gap-2 font-mono text-mono-sm">
      <div className="flex justify-center">
        <Simulated />
      </div>
      <div className={box(m.focus === "checkpoint")}>
        <p className="m-0! font-semibold">Checkpoint</p>
        <dl className={list}>
          <dt>Offsets saved</dt>
          <dd data-recorded="">{m.recorded}</dd>
          <dt>Complete</dt>
          <dd data-complete="">{m.complete}</dd>
        </dl>
        <p className="m-0! min-h-[2lh] text-muted-foreground" data-offsets="">{m.offsets}</p>
      </div>
      <div className={box(m.focus === "query")}>
        <p className="m-0! font-semibold">Streaming query</p>
        <p className="m-0!" data-query="">{m.query}</p>
      </div>
      <div className={box(m.focus === "rows")}>
        <p className="m-0! font-semibold">Rows in ride_events</p>
        <dl className={list}>
          <dt>Keyed by id</dt>
          <dd data-keyed="">{`${keyed.length} rows`}</dd>
          <dt>Append only</dt>
          <dd data-appended="">{`${appended} rows`}</dd>
        </dl>
        <p className="m-0! min-h-[2lh] text-muted-foreground">{keyed.length ? `ids ${keyed.join(" ")}` : "no ids yet"}</p>
      </div>
    </div>
  );
}
