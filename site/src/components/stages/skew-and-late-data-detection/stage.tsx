"use client";

// One day's events and the two ways of asking what is late, side by side. Every row is always there, so the
// stage keeps its height from step to step.
import { useStep } from "@/player/provider";
import { EARLIER, MOMENTS } from "./scenes";

const EVENTS = [
  { name: "Event A", began: "its load starts before the close" },
  { name: "Event B", began: "its load starts after it" },
  { name: "Event C", began: "its load starts after it" },
  { name: "Event D", began: "its load starts after it" },
];

export function LateStage() {
  const step = useStep();
  const index = step ? step.index : -1;
  const now = MOMENTS[Math.max(index, 0)];
  const before = MOMENTS[Math.max(index - 1, 0)];

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[30rem] flex-col gap-2 font-mono text-mono-sm">
      <p className="text-center">Monday 23 November</p>
      <p className="rounded-md border border-edge bg-plate px-3 py-2">
        {EARLIER} earlier events: {index >= 1 ? "published" : "in the table"}
      </p>
      <ul className="flex flex-col gap-1">
        {EVENTS.map((event, i) => {
          const state = i === 0 ? now.loader : now.later;
          const changed = index >= 0 && state !== (i === 0 ? before.loader : before.later);
          return (
            <li key={event.name} data-event className={`flex items-center justify-between gap-3 rounded-md border px-3 py-1 ${changed ? "border-accent bg-(--accent-tint)" : "border-edge bg-plate"}`}>
              <span className="min-w-0">
                <span className="block text-ink">{event.name}</span>
                <span className="block text-muted-foreground">{event.began}</span>
              </span>
              <span data-state className="shrink-0 text-right text-ink">{state}</span>
            </li>
          );
        })}
      </ul>
      <dl className="grid grid-cols-2 gap-2 text-center">
        <div className="rounded-md border border-edge bg-plate px-2 py-2">
          <dt>Late, by the id list</dt>
          <dd data-by-id className="text-body font-semibold text-ink">{index >= 0 ? now.byId : "-"}</dd>
        </div>
        <div className="rounded-md border border-edge bg-plate px-2 py-2">
          <dt>Late, by arrival time</dt>
          <dd data-by-arrival className="text-body font-semibold text-ink">{index >= 0 ? now.byArrival : "-"}</dd>
        </div>
      </dl>
      <p className="text-center">
        Published: <span data-published className="text-ink">{index >= 0 ? now.published : "not closed"}</span>
      </p>
    </div>
  );
}
