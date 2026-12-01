"use client";

// 24 partitions as bars of events a second. The reader picks the key; the player adds one consumer's limit, then
// what is left unread after an hour. Every part is always laid out, so the stage keeps its height.
import { useState } from "react";
import { Segmented } from "@/components/proto/controls/segmented";
import { Simulated } from "@/components/proto/readouts/simulated";
import { useStep } from "@/player/provider";
import { KEYS, loads, n, PARTITIONS, PER_CONSUMER, unreadAfterHour, type Key } from "./scenes";

const WIDTH = 340;
const HEIGHT = 168;
const FLOOR = 148;
/** Events a second at the top of the drawing. */
const TOP = 3_600;
const SLOT = WIDTH / PARTITIONS;
const high = (rate: number) => (rate / TOP) * (FLOOR - 8);

export function PartitionStage() {
  const step = useStep();
  const index = step ? step.index : -1;
  const [key, setKey] = useState<Key>("station");
  const rates = loads(key);
  const busiest = Math.max(...rates);
  const limit = index >= 1;
  const readouts = [
    { id: "busiest", term: "Busiest partition", value: index >= 0 ? `${n(busiest)} a second` : "-" },
    { id: "unread", term: "Unread on it after 1 hour", value: index >= 2 ? n(unreadAfterHour(busiest)) : "-" },
    { id: "order", term: "Order of events", value: KEYS[key].order },
  ];

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[30rem] flex-col items-center gap-2">
      <Segmented label="Which key" variant="pills" value={key} onChange={(v) => setKey(v as Key)} options={Object.entries(KEYS).map(([value, k]) => ({ value, label: k.label }))} />
      <Simulated />
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        className="block w-full"
        role="img"
        aria-label={`Events a second on ${PARTITIONS} partitions, keyed by ${KEYS[key].label.toLowerCase()}. The busiest gets ${n(busiest)} and the smallest ${n(Math.min(...rates))}. One consumer handles ${n(PER_CONSUMER)}.`}
      >
        {rates.map((rate, i) => {
          const over = limit && rate > PER_CONSUMER;
          const h = index >= 0 ? high(rate) : 0;
          return (
            <rect
              key={i}
              data-rate={Math.round(rate)}
              x={i * SLOT + 1.5}
              y={FLOOR - h}
              width={SLOT - 3}
              height={h}
              className={`motion-safe:transition-all motion-safe:duration-500 ${over ? "fill-accent" : "fill-muted-foreground"}`}
            />
          );
        })}
        <rect x={0} y={FLOOR} width={WIDTH} height={1} className="fill-ink" />
        {limit && (
          <g data-limit>
            <rect x={0} y={FLOOR - high(PER_CONSUMER)} width={WIDTH} height={1} className="fill-ink" />
            <text x={WIDTH} y={FLOOR - high(PER_CONSUMER) - 5} textAnchor="end" className="fill-ink font-mono text-[11px]">
              one consumer: {n(PER_CONSUMER)}
            </text>
          </g>
        )}
        {key === "station" && index >= 0 && <text x={SLOT + 4} y={14} className="fill-ink font-mono text-[11px]">the partition with S1</text>}
        <text x={WIDTH / 2} y={HEIGHT - 4} textAnchor="middle" className="fill-muted-foreground font-mono text-[11px]">
          {PARTITIONS} partitions
        </text>
      </svg>
      <dl className="grid w-full grid-cols-3 gap-2 text-center font-mono text-mono-sm">
        {readouts.map(({ id, term, value }) => (
          <div key={id} className="rounded-md border border-edge bg-plate px-1 py-2">
            <dt className="text-muted-foreground">{term}</dt>
            <dd {...{ [`data-${id}`]: true }} className="text-ink">{value}</dd>
          </div>
        ))}
      </dl>
      <p data-assumed className="min-h-18 text-center font-mono text-mono-sm text-muted-foreground">
        Estimated, assuming 10,000 events a second, one consumer on each partition, and {KEYS[key].assuming}.
      </p>
    </div>
  );
}
