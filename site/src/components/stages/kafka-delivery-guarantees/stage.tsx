"use client";

// One fare top to bottom: the log, the writer, its delivery rows, the charges. Every slot is fixed, so only the
// values change while stepping.
import { Simulated } from "@/components/proto/readouts/simulated";
import { useStep } from "@/player/provider";
import { locate } from "./rules";
import { DELIVERIES, LOG, MOMENTS, READY } from "./scenes";

const box = (live: boolean) => `rounded-md border p-2 motion-safe:transition-colors motion-safe:duration-500 ${live ? "border-accent bg-(--accent-tint)" : "border-edge bg-plate"}`;
const charges = (n: number) => `${n} charge${n === 1 ? "" : "s"}`;

export function DeliveryStage() {
  const step = useStep();
  const index = step ? step.index : -1;
  const m = MOMENTS[index] ?? READY;
  const before = MOMENTS[index - 1] ?? READY;
  const rows = DELIVERIES.slice(0, m.delivered);
  const keyed = locate(rows).charges;
  // A repeat at a position already seen was read twice; a new position for a seen fare was written twice.
  const note = (i: number) => {
    const earlier = rows.slice(0, i).filter(([fare]) => fare === rows[i][0]);
    if (!earlier.length) return "";
    return earlier.some(([, partition, offset]) => partition === rows[i][1] && offset === rows[i][2]) ? " (read twice)" : " (written twice)";
  };
  return (
    <div className="mx-auto flex w-full min-w-0 max-w-lg flex-col gap-2 font-mono text-mono-sm">
      <div className="flex justify-center">
        <Simulated />
      </div>
      <div className={box(m.log > before.log)}>
        <p className="m-0! font-semibold">Kafka log, partition 0</p>
        <p className="m-0!" data-log="">{m.log ? LOG.slice(0, m.log).map((o) => `offset ${o}`).join(", ") : "empty"}</p>
      </div>
      <div className={box(m.writer !== before.writer)}>
        <p className="m-0! font-semibold">Ledger writer</p>
        <p className="m-0!" data-writer="">{m.writer}</p>
      </div>
      <div className={box(m.delivered > before.delivered)}>
        <p className="m-0! font-semibold">Delivery rows</p>
        <ul className="m-0! min-h-[3lh] list-none p-0! [&_li]:m-0!">
          {rows.length ? rows.map(([fare, , offset], i) => <li key={i} data-delivery="">{`${fare} at offset ${offset}${note(i)}`}</li>) : <li data-delivery="">no delivery yet</li>}
        </ul>
      </div>
      <div className={box(index === 2)}>
        <p className="m-0! font-semibold">Charges for fare f7</p>
        <dl className="m-0! grid grid-cols-[8rem_1fr] gap-x-2 [&_dd]:m-0!">
          <dt>Keyed ledger</dt>
          <dd data-charges="">{keyed ? `${charges(keyed)} of 350 cents` : charges(0)}</dd>
          <dt>Without a key</dt>
          <dd data-unkeyed="">{charges(rows.length)}</dd>
        </dl>
      </div>
    </div>
  );
}
