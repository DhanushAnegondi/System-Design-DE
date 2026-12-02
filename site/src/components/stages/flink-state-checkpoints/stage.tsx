"use client";

// Flink's memory and its checkpoint on top, the same crash seen by three sinks below. Plain boxes: no connector.
import { Simulated } from "@/components/proto/readouts/simulated";
import { useStep } from "@/player/provider";
import { FRAMES } from "./scenes";

const OFFSETS = [100, 101, 102, 103];
const READ = ["not read yet", "read", "read, then forgotten", "to read again", "read again", "read again", "read again"];
const box = "m-0! rounded-md border border-edge bg-plate p-2 font-mono text-mono-sm [&_dd]:m-0! [&_dt]:text-muted-foreground";

export function CheckpointStage() {
  const step = useStep();
  const at = step ? step.index + 1 : 0;
  const frame = FRAMES[at];
  const lost = frame.state === "lost";
  const done = at === 1 || at >= 4;
  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[30rem] flex-col gap-2">
      <div className="flex justify-center">
        <Simulated />
      </div>
      <dl className={`${box} grid grid-cols-[8.5rem_1fr] gap-x-2 gap-y-1`}>
        <dt>Count in memory</dt>
        <dd className={lost ? "text-(--status-fail-text)" : "text-ink"}>
          <span data-state="">{frame.state}</span>
        </dd>
        <dt>Checkpoint</dt>
        <dd data-checkpoint="">{frame.checkpoint}</dd>
      </dl>
      <div className={box}>
        <p className="m-0! text-muted-foreground">Ride offsets for station S7: {READ[at]}</p>
        <ol className="m-0! mt-1! flex list-none gap-1 p-0!">
          {OFFSETS.map((offset) => (
            <li key={offset} className={`m-0! flex-1 rounded-sm border px-1 py-1 text-center motion-safe:transition-colors motion-safe:duration-500 ${done ? "border-accent text-ink" : "border-edge text-muted-foreground"}`}>
              {offset}
            </li>
          ))}
        </ol>
      </div>
      <p className="m-0! mt-1! text-center font-mono text-mono-sm text-muted-foreground">What each kind of sink shows</p>
      <dl className={box}>
        <dt>Append: new count records</dt>
        <dd data-append="" className="text-ink">{frame.append}</dd>
        <dt className="mt-2">Upsert: the row for S7</dt>
        <dd data-upsert="" className="text-ink">{frame.upsert}</dd>
        <dt className="mt-2">Kafka transaction: a committed-only reader sees</dt>
        <dd data-txn="" className="text-ink">{frame.txn}</dd>
      </dl>
    </div>
  );
}
