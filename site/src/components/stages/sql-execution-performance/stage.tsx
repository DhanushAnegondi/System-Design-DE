"use client";

// One plan as EXPLAIN nests it: indented rows, no wires. The player climbs from the bottom scan; the last step opens
// on the plan after ANALYZE. A picker compares the two before the walk starts.
import { useState } from "react";
import { Segmented } from "@/components/proto/controls/segmented";
import { useStep } from "@/player/provider";
import { planOf, STEPS, VERSIONS, type Version } from "./scenes";

export function PlanStage() {
  const step = useStep();
  const at = step ? STEPS[step.index] : null;
  const [picked, setPicked] = useState<Version>("before");
  // Each step's sentence names its plan, so the picker works only before the walk starts.
  const version = !at ? picked : at.at === "after" ? "after" : "before";
  // After ANALYZE the join is the step still furthest from its estimate in kind: it is the one to look at.
  const current = at?.at === "after" ? "join" : at?.at;

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[30rem] flex-col items-center gap-2">
      <Segmented label="Which plan" variant="pills" value={version} onChange={(v) => setPicked(v as Version)} options={VERSIONS} disabled={Boolean(at)} />
      <p className="text-center text-sm text-muted-foreground">Rides joined to payments for 21 March: 5,000 rows. Compare plans here before step 1, or after reset.</p>
      {/* Room for the five rows of the second plan, so the controls hold still. */}
      <ol aria-label={`Query plan ${VERSIONS.find((v) => v.value === version)!.label}, top step first`} className="flex min-h-[27rem] w-full flex-col gap-1.5">
        {planOf(version).map((node) => {
          const reached = at ? (at.reached as readonly string[]).includes(node.role) : false;
          const lit = node.role === current;
          return (
            <li
              key={node.role}
              data-node={node.role}
              data-reached={reached ? "" : undefined}
              data-current={lit ? "" : undefined}
              style={{ marginLeft: node.depth * 14 }}
              className={`rounded-md border px-3 py-1.5 font-mono text-[12px] leading-5 motion-safe:transition-opacity motion-safe:duration-500 ${lit ? "border-accent bg-(--accent-tint)" : "border-edge bg-plate"} ${at && !reached ? "opacity-[0.28]" : ""}`}
            >
              <span className="block font-semibold text-ink">{node.name}</span>
              <span className="block text-ink">
                estimated <span data-est>{node.estimate}</span> · actual <span data-actual>{node.actual}</span>
                {node.loops && ` ${node.loops}`}
              </span>
              <span className="block text-muted-foreground">
                {node.off ? <strong className="text-ink">{node.gap}</strong> : node.gap}
                {node.removed && ` · ${node.removed}`}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
