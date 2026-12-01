"use client";

// Sam's four records keep their places; the customer id beside each one changes as records arrive and leave.
// Nothing moves at rest or under reduced motion.
import { StageBar } from "@/components/page/lesson";
import { PhaseList } from "@/components/proto/readouts/phase-list";
import { Simulated } from "@/components/proto/readouts/simulated";
import { PlayerProvider, usePlayerKeys, useStep } from "@/player/provider";
import { resolve, SAM, STEPS } from "./rules";
import { trace } from "./scenes";

const STAGE = "customer-360-stage";
const ORDER = ["S1", "B9", "H3", "A7"];

function Records() {
  const step = useStep();
  const index = step ? step.index + 1 : 0;
  const now = resolve(STEPS.slice(0, index));
  const before = resolve(STEPS.slice(0, Math.max(0, index - 1)));
  const total = new Set(Object.values(now.customers)).size;
  const aliases = Object.entries(now.aliases).map(([from, to]) => `${from} points to ${to}`);
  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[28rem] flex-col gap-3">
      <Simulated />
      {/* Lines, not boxes: a bordered pill reads as a button (SI-1). */}
      <ul className="m-0! flex list-none! flex-col divide-y divide-divider border-y border-divider pl-0!">
        {ORDER.map((key) => {
          const r = SAM.find((s) => s.key === key)!;
          const arrived = SAM.findIndex((s) => s.key === key) < index;
          const customer = now.customers[key] ?? (arrived ? "deleted" : "not yet");
          const changed = index > 0 && (now.customers[key] !== before.customers[key]);
          return (
            <li
              key={key}
              data-record={key}
              className={`grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 px-3 py-1 font-mono text-mono-md motion-safe:transition-colors ${changed ? "bg-(--accent-tint)" : ""} ${now.customers[key] ? "" : "text-muted-foreground"}`}
            >
              <span>
                {r.system} {key}
              </span>
              <span data-customer="" className="text-right">
                {customer}
              </span>
              <span className="col-span-2 text-muted-foreground">{[r.email, r.phone].filter(Boolean).join(", ")}</span>
            </li>
          );
        })}
      </ul>
      <dl className="grid grid-cols-2 gap-3 rounded-md bg-plate px-3 py-2">
        <div>
          <dt className="text-muted-foreground">customers</dt>
          <dd data-total="" className="font-mono text-mono-md">
            {total}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">old ids kept</dt>
          <dd data-alias="" className="font-mono text-mono-md">
            {aliases.join(", ") || "none"}
          </dd>
        </div>
      </dl>
    </div>
  );
}

function Walk() {
  const onKeyDown = usePlayerKeys();
  return (
    <section aria-label="Sam's records walkthrough" onKeyDown={onKeyDown} className="mx-auto mt-3 flex w-full max-w-2xl min-w-0 flex-col gap-3">
      <div id={STAGE} data-walkthrough-stage className="min-w-0">
        <Records />
      </div>
      <div data-stage-phases className="min-w-0 [&_[role=status]]:hidden">
        <PhaseList />
      </div>
      <StageBar playerId={STAGE} empty="No record has arrived yet." />
    </section>
  );
}

export function SamStage() {
  return (
    <PlayerProvider id="customer360" trace={trace}>
      <Walk />
    </PlayerProvider>
  );
}
