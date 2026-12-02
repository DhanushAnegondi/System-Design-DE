"use client";

// Three rules side by side, each showing its answer over the month ends seen so far. Plain boxes, desk and phone alike.
import { useStep } from "@/player/provider";
import { MONTHS, soFar } from "./scenes";

const RULES = [
  { id: "sum", label: "sum of month ends" },
  { id: "closing", label: "closing month end" },
  { id: "average", label: "average of month ends" },
] as const;

export function MetricsStage() {
  const step = useStep();
  const count = step ? step.index + 1 : 0;
  const now = count ? soFar(count) : undefined;
  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[32rem] flex-col gap-2">
      {RULES.map((rule) => (
        <div key={rule.id} data-rule={rule.id} className="flex min-h-11 flex-wrap items-center justify-between gap-2 rounded-md border border-edge bg-plate px-3 py-2 font-mono text-mono-sm">
          <span className="font-medium">{rule.label}</span>
          <span data-value="" className={now ? "rounded-sm border border-accent bg-(--accent-tint) px-2 py-0.5" : ""}>{now?.[rule.id]}</span>
        </div>
      ))}
      <p className="text-center font-mono text-mono-sm" role="status">
        {count ? `Month ends seen: ${MONTHS.slice(0, count).map((m) => m.long).join(", ")}.` : "Three rules, no figures yet."}
      </p>
    </div>
  );
}
