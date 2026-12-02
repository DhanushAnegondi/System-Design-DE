"use client";

// One captured moment at a time, as small labelled results.
import { useStep } from "@/player/provider";
import { NAMES, STEPS } from "./scenes";

export function CopyStage() {
  const step = useStep();
  const now = step ? STEPS[step.index] : undefined;
  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[32rem] flex-col items-center gap-3">
      {now ? (
        <ul className="grid w-full grid-cols-2 gap-2">
          {now.facts.map((f) => (
            <li key={f.id} data-fact={`${f.id}:${f.value}`} className="rounded-md border border-edge bg-plate px-2 py-1 text-center font-mono text-mono-sm">
              <span className="block text-muted-foreground">{NAMES[f.id] ?? f.id}</span>
              <span className="block text-ink">{f.said}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-center text-body text-muted-foreground">Nothing copied yet.</p>
      )}
    </div>
  );
}
