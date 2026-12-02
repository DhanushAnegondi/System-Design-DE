"use client";

// One block per layout, one mark per row the correction rewrites. Plain boxes, so desk and phone share it.
import { useStep } from "@/player/provider";
import { capture, changed, count } from "./scenes";

// The walkthrough order: fewest rows rewritten first.
const STEPS = [
  { id: "snowflake", name: "Snowflake shape", table: "dim_country" },
  { id: "star", name: "Star", table: "dim_account" },
  { id: "obt", name: "One big table", table: "obt_invoice" },
] as const;

export function ShapesStage() {
  const current = useStep();
  const step = current ? current.index + 1 : 0;
  const done = Math.min(step, STEPS.length);
  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[32rem] flex-col gap-3">
      {STEPS.map((layout, i) => (
        <div key={layout.id} data-layout={layout.id} className={`rounded-md border p-3 transition-colors duration-500 motion-reduce:transition-none ${i < done ? "border-accent bg-(--accent-tint)" : "border-edge bg-plate"}`}>
          <p className="flex flex-wrap justify-between gap-x-3 font-mono text-mono-sm">
            <span className="font-medium">{layout.name}</span>
            <span>{layout.table}</span>
          </p>
          <div className="mt-2 flex min-h-5 flex-wrap items-center gap-2">
            {i < done ? (
              <>
                {Array.from({ length: changed(layout.id) }, (_, row) => <span key={row} data-changed aria-hidden="true" className="h-4 w-10 rounded-sm bg-accent" />)}
                <span className="font-mono text-mono-sm">{`${count(changed(layout.id), "row")} rewritten`}</span>
              </>
            ) : (
              <span className="font-mono text-mono-sm text-muted-foreground">not corrected yet</span>
            )}
          </div>
        </div>
      ))}
      <p className="text-center font-mono text-mono-sm" role="status">
        {done === STEPS.length ? `All three now give the same ${capture.practice.correction.star.rows.length} totals.` : `${done} of ${STEPS.length} layouts corrected.`}
      </p>
    </div>
  );
}
