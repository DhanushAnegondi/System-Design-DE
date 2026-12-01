"use client";

// Order O-42: what raw holds, the channel's token and the order row. Rows keep their place; nothing is drawn as a
// connector, and nothing moves at rest or under reduced motion.
import { useState } from "react";
import { StageBar } from "@/components/page/lesson";
import { Segmented } from "@/components/proto/controls/segmented";
import { PhaseList } from "@/components/proto/readouts/phase-list";
import { Simulated } from "@/components/proto/readouts/simulated";
import { PlayerProvider, usePlayerKeys, useStep } from "@/player/provider";
import { RECORDS, state, type Token } from "./rules";
import { trace } from "./scenes";

const STAGE = "g6-warehouse-stage";

function Order() {
  const step = useStep();
  const [mode, setMode] = useState<Token>("kept");
  const now = state(mode, step ? step.index + 1 : 0);
  const lines = [
    ["Channel token", now.token === null ? "none yet" : `${now.token}`],
    ["Restart reads from", now.resume === null ? "no restart yet" : mode === "lost" ? `${now.resume}, if it starts over` : `${now.resume}`],
  ];
  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[28rem] flex-col items-center gap-3">
      <Segmented
        label="Channel token at restart"
        variant="pills"
        value={mode}
        onChange={(value) => setMode(value as Token)}
        options={[
          { value: "kept", label: "Token kept" },
          { value: "lost", label: "Token lost" },
        ]}
      />
      <Simulated />
      <p className="m-0! font-mono text-mono-sm text-muted-foreground">raw rows of partition 0, offset and event</p>
      {/* Lines, not boxes: a bordered pill reads as a button (SI-1). */}
      <ul data-raw="" className="m-0! w-full list-none! divide-y divide-divider border-y border-divider p-0! font-mono text-mono-sm">
        {RECORDS.map(({ offset, event, version, status }, i) => (
          <li key={offset} className="m-0! flex justify-between gap-2 px-1 py-1">
            <span>{`${offset} ${event} ${status} v${version}`}</span>
            <span>{now.copies[i] === 0 ? "not yet" : now.copies[i] === 1 ? "1 copy" : `${now.copies[i]} copies`}</span>
          </li>
        ))}
      </ul>
      <dl data-state="" className="m-0! grid w-full grid-cols-[10rem_minmax(0,1fr)] gap-x-2 gap-y-1 font-mono text-mono-sm [&_dd]:m-0!">
        {lines.map(([term, value]) => (
          <div key={term} className="contents">
            <dt className="text-muted-foreground">{term}</dt>
            <dd className="min-h-[1lh]">{value}</dd>
          </div>
        ))}
        <dt className="text-muted-foreground">orders row O-42</dt>
        <dd data-order="" className="min-h-[1lh]">
          {now.order === null ? "none yet" : `version ${now.order}, ${now.status}`}
        </dd>
      </dl>
      <p className="m-0! flex w-full justify-between rounded-md bg-(--accent-tint) px-3 py-2 font-mono text-mono-md">
        <span>Revenue reads</span>
        <span>{now.revenue === null ? "no order yet" : `${now.revenue} euros`}</span>
      </p>
    </div>
  );
}

function Walk() {
  const onKeyDown = usePlayerKeys();
  return (
    <section aria-label="Loading and replaying one order walkthrough" onKeyDown={onKeyDown} className="mx-auto mt-3 flex w-full max-w-2xl min-w-0 flex-col gap-3">
      <div id={STAGE} data-walkthrough-stage className="min-w-0">
        <Order />
      </div>
      <div data-stage-phases className="min-w-0 [&_[role=status]]:hidden">
        <PhaseList />
      </div>
      <StageBar playerId={STAGE} empty="No records have loaded yet." />
    </section>
  );
}

export function OrderStage() {
  return (
    <PlayerProvider id="warehouseload" trace={trace}>
      <Walk />
    </PlayerProvider>
  );
}
