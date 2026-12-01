"use client";

// Page /cart, hour 10:00: the six views, and what readers get under the chosen policy. Rows keep their place; nothing
// is drawn as a connector, and nothing moves at rest or under reduced motion.
import { useState } from "react";
import { StageBar } from "@/components/page/lesson";
import { Segmented } from "@/components/proto/controls/segmented";
import { PhaseList } from "@/components/proto/readouts/phase-list";
import { Simulated } from "@/components/proto/readouts/simulated";
import { PlayerProvider, usePlayerKeys, useStep } from "@/player/provider";
import { clock, state, VIEWS, type Policy } from "./rules";
import { trace } from "./scenes";

const STAGE = "late-clickstream-stage";

const GROUPS = [
  { title: "Views of hour 10:00", views: VIEWS.filter((v) => v.at < 60) },
  { title: "Next hour, moves the watermark", views: VIEWS.filter((v) => v.at >= 60) },
];

function Hour() {
  const step = useStep();
  const [policy, setPolicy] = useState<Policy>("repair");
  const now = state(policy, step ? step.index + 1 : 0);
  const lines = [
    ["Watermark", now.watermark === null ? "none yet" : clock(now.watermark)],
    ["10:00 live window", now.window],
    ["Final table", now.final],
  ];
  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[28rem] flex-col items-center gap-3">
      <Segmented
        label="Policy"
        variant="pills"
        value={policy}
        onChange={(value) => setPolicy(value as Policy)}
        options={[
          { value: "drop", label: "Drop" },
          { value: "lateness", label: "5 min late" },
          { value: "repair", label: "Repair" },
        ]}
      />
      <Simulated />
      <p className="m-0! font-mono text-mono-sm text-muted-foreground">page /cart: id, viewed, arrived (ids in arrival order)</p>
      {GROUPS.map(({ title, views }) => (
        <div key={title} className="w-full">
          <p className="m-0! text-muted-foreground">{title}</p>
          {/* Lines, not boxes: a bordered pill reads as a button (SI-1). */}
          <ul data-views="" className="m-0! list-none! divide-y divide-divider border-y border-divider p-0! font-mono text-mono-sm">
            {views.map(({ id, at, arrives }) => (
              <li key={id} className="m-0! flex justify-between gap-2 px-1 py-1">
                <span>{`${id} ${clock(at)}, ${clock(arrives)}`}</span>
                <span className="text-right">{now.fates[id] ?? "not here yet"}</span>
              </li>
            ))}
          </ul>
        </div>
      ))}
      <dl data-state="" className="m-0! grid w-full grid-cols-[9rem_minmax(0,1fr)] gap-x-2 gap-y-1 font-mono text-mono-sm [&_dd]:m-0!">
        {lines.map(([term, value]) => (
          <div key={term} className="contents">
            <dt className="text-muted-foreground">{term}</dt>
            <dd className="min-h-[1lh]">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="m-0! flex w-full justify-between rounded-md bg-(--accent-tint) px-3 py-2 font-mono text-mono-md">
        <span>Readers see</span>
        <span data-readers="">{now.readers}</span>
      </p>
    </div>
  );
}

function Walk() {
  const onKeyDown = usePlayerKeys();
  return (
    <section aria-label="Late views across the three policies walkthrough" onKeyDown={onKeyDown} className="mx-auto mt-3 flex w-full max-w-2xl min-w-0 flex-col gap-3">
      <div id={STAGE} data-walkthrough-stage className="min-w-0">
        <Hour />
      </div>
      <div data-stage-phases className="min-w-0 [&_[role=status]]:hidden">
        <PhaseList />
      </div>
      <StageBar playerId={STAGE} empty="No views have arrived yet." />
    </section>
  );
}

export function HourStage() {
  return (
    <PlayerProvider id="lateviews" trace={trace}>
      <Walk />
    </PlayerProvider>
  );
}
