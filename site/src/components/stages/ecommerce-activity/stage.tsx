"use client";

// Visit v-81: its messages in arrival order, and what the daily and live paths hold under them. Rows keep their
// place; nothing moves at rest or under reduced motion.
import { StageBar } from "@/components/page/lesson";
import { PhaseList } from "@/components/proto/readouts/phase-list";
import { Simulated } from "@/components/proto/readouts/simulated";
import { PlayerProvider, usePlayerKeys, useStep } from "@/player/provider";
import { visitState } from "./rules";
import { trace } from "./scenes";

const STAGE = "shop-stage";

type State = "waiting" | "kept" | "resend" | "order";
const WORDS: Record<State, string> = { waiting: "not yet", kept: "kept", resend: "resend, no new row", order: "order database only" };

const ROWS: { name: string; from: number; state: State }[] = [
  { name: "view e1", from: 1, state: "kept" },
  { name: "view e2", from: 2, state: "kept" },
  { name: "add e3", from: 3, state: "kept" },
  { name: "add e3 again", from: 4, state: "resend" },
  { name: "checkout e4", from: 5, state: "kept" },
  { name: "order paid", from: 6, state: "order" },
];

function Visit() {
  const step = useStep();
  const index = step ? step.index + 1 : 0;
  const now = visitState(index);
  const totals = [
    ["kept rows", String(now.kept)],
    ["daily visits once rebuilt: view, add, checkout, confirmation", now.visits.join(", ")],
    ["live add count", String(now.liveAdds)],
    ["orders", now.orders],
    ["capture rate", now.capture],
  ];
  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[28rem] flex-col gap-3">
      <Simulated />
      <p className="font-mono text-mono-sm text-muted-foreground">visit v-81, all in one minute</p>
      {/* Lines, not boxes: a bordered pill reads as a button (SI-1). */}
      <ul className="m-0! flex list-none! flex-col divide-y divide-divider border-y border-divider pl-0!">
        {ROWS.map((r) => {
          const state = index >= r.from ? r.state : "waiting";
          return (
            <li
              key={r.name}
              data-message=""
              data-state={state}
              className={`grid grid-cols-[8rem_minmax(0,1fr)] gap-x-3 px-3 py-1 font-mono text-mono-md motion-safe:transition-colors ${index === r.from ? "bg-(--accent-tint)" : ""} ${state === "waiting" ? "text-muted-foreground" : ""}`}
            >
              <span>{r.name}</span>
              <span className="text-muted-foreground">{WORDS[state]}</span>
            </li>
          );
        })}
      </ul>
      <dl data-totals="" className="grid grid-cols-2 gap-x-3 gap-y-2 rounded-md bg-plate px-3 py-2">
        {totals.map(([term, value], i) => (
          <div key={term} className={i === 1 ? "col-span-2" : ""}>
            <dt className="text-muted-foreground">{term}</dt>
            <dd className="font-mono text-mono-md">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function Walk() {
  const onKeyDown = usePlayerKeys();
  return (
    <section aria-label="One visit, two counts walkthrough" onKeyDown={onKeyDown} className="mx-auto mt-3 flex w-full max-w-2xl min-w-0 flex-col gap-3">
      <div id={STAGE} data-walkthrough-stage className="min-w-0">
        <Visit />
      </div>
      <div data-stage-phases className="min-w-0 [&_[role=status]]:hidden">
        <PhaseList />
      </div>
      <StageBar playerId={STAGE} empty="Nothing has arrived from this visit yet." />
    </section>
  );
}

export function VisitStage() {
  return (
    <PlayerProvider id="shop" trace={trace}>
      <Walk />
    </PlayerProvider>
  );
}
