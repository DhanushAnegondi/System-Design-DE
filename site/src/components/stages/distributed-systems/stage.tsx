"use client";

// The same partition twice, left acks 1 and right acks all (stacked on a phone). Rows keep their place, so a
// change of state is seen where it happens; nothing moves at rest or under reduced motion.
import { Simulated } from "@/components/proto/readouts/simulated";
import { useStep } from "@/player/provider";
import { FRAMES, type Side } from "./scenes";

function Partition({ name, side }: { name: string; side: Side }) {
  return (
    <div data-side={name} className="min-w-0">
      <p className="font-mono text-mono-md">{name}</p>
      {/* Lines, not boxes: a bordered pill reads as a button (SI-1). */}
      <ul className="m-0! mt-1! flex list-none! flex-col divide-y divide-divider border-y border-divider pl-0!">
        {side.replicas.map(([replica, role, records]) => (
          <li
            key={replica}
            data-replica={`${replica} ${role}${records.length ? ` ${records.join(" ")}` : role === "down" ? "" : " none"}`}
            className={`grid grid-cols-[1.5rem_5.5rem_minmax(0,1fr)] gap-x-2 px-2 py-1 font-mono text-mono-md motion-safe:transition-colors ${role === "down" ? "text-muted-foreground" : ""} ${role === "leader" ? "bg-(--accent-tint)" : ""}`}
          >
            <span>{replica}</span>
            <span>{role}</span>
            <span>{records.length ? `record ${records.join(", ")}` : ""}</span>
          </li>
        ))}
      </ul>
      {/* Room for the longest sentence, so the drawing holds its height from step to step. */}
      <p data-said="" className={`mt-2! min-h-18 text-body ${side.lost ? "text-name" : ""}`}>
        {side.said}
      </p>
    </div>
  );
}

export function PartitionStage() {
  const step = useStep();
  const [one, all] = FRAMES[step ? step.index + 1 : 0];
  return (
    <div className="mx-auto flex w-full min-w-0 max-w-3xl flex-col gap-3">
      <Simulated />
      <p className="text-center font-mono text-mono-sm text-muted-foreground">one Kafka partition, copies A, B and C, min.insync.replicas 2</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <Partition name="acks 1" side={one} />
        <Partition name="acks all" side={all} />
      </div>
    </div>
  );
}
