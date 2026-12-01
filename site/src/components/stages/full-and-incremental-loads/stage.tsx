"use client";

// One captured load at a time: where the watermark moved, the rows read and what the write did with each.
import { useStep } from "@/player/provider";
import { LOADS } from "./scenes";

const written = new Set(["inserted", "updated"]);

export function LoadStage() {
  const step = useStep();
  const load = step ? LOADS[step.index] : undefined;
  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[32rem] flex-col items-center gap-3">
      {load ? (
        <>
          <p data-mark="" className="font-mono text-mono-sm font-medium text-accent">{load.mark}</p>
          {load.read.length ? (
            <ul className="grid w-full grid-cols-2 gap-2 sm:grid-cols-3">
              {load.read.map((r) => (
                <li key={r.ride} data-ride={`${r.ride}:${r.outcome}`} className={`rounded-md border px-2 py-1 text-center font-mono text-mono-sm ${written.has(r.outcome) ? "border-accent bg-(--accent-tint)" : "border-edge bg-plate"}`}>
                  <span className="block text-ink">{r.ride}, v{r.version}</span>
                  <span className="block">{r.fare} at {r.stamp}</span>
                  <span className="block text-muted-foreground">{r.outcome}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-body text-muted-foreground">No rows read.</p>
          )}
        </>
      ) : (
        <p className="text-center text-body text-muted-foreground">Nothing loaded yet.</p>
      )}
    </div>
  );
}
