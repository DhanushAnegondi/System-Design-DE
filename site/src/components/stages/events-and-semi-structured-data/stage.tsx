"use client";

// Four places, one chip per delivery in the place its captured outcome put it. Plain boxes, desk and phone alike.
import { useStep } from "@/player/provider";
import { capture, first, outcomes, PLACES, totals } from "./scenes";

const many = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export function EventsStage() {
  const step = useStep();
  const count = step ? step.index + 1 : 0;
  const reparsed = count > first.length;
  const seen = reparsed ? outcomes(capture.after_v2.outcome) : first.slice(0, count);
  const now = totals(reparsed ? "after_v2" : "first_run", reparsed ? first.length : count);
  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[32rem] flex-col gap-2">
      {PLACES.map((place) => (
        <div key={place} data-place={place} className="flex min-h-11 flex-wrap items-center gap-2 rounded-md border border-edge bg-plate px-3 py-2 font-mono text-mono-sm">
          <span className="w-24 font-medium">{place}</span>
          {seen.filter((o) => o.outcome === place).map((o) => (
            <span key={o.id} data-delivery="" className="rounded-sm border border-accent bg-(--accent-tint) px-2 py-0.5">d{o.id}</span>
          ))}
        </div>
      ))}
      <p className="text-center font-mono text-mono-sm" role="status">
        {count ? `${many(now.events, "event")}, ${many(now.readings, "reading row")}, door total ${now.door} s.` : "Four outcomes, still empty."}
      </p>
    </div>
  );
}
