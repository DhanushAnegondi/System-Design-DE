"use client";

// The row count after each step on top, what the step kept and what it set aside below.
import { useStep } from "@/player/provider";
import { COUNT_LABELS, scene } from "./scenes";

export function TransformStage() {
  const step = useStep();
  const at = step ? step.index + 1 : 0;
  const { counts, boxes } = scene.frames[at];
  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[34rem] flex-col gap-3 font-mono text-mono-sm">
      <dl aria-label="Rows after each step" className="grid grid-cols-5 gap-1 text-center">
        {COUNT_LABELS.map((label, i) => (
          <div key={label} className={`min-w-0 rounded-md border py-2 ${i === at ? "border-accent bg-(--accent-tint)" : "border-edge"}`}>
            <dt className="text-muted-foreground">{label}</dt>
            <dd data-count="" className={i === at ? "text-accent" : "text-ink"}>{counts[i] ?? "–"}</dd>
          </div>
        ))}
      </dl>
      {boxes.map((box, i) => (
        <div key={i} data-box="" className="rounded-md border border-edge px-3 py-2">
          <p className="text-muted-foreground">{box.title}</p>
          <ul className="whitespace-pre-wrap text-ink">
            {box.lines.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
