"use client";

// C16 phase list, ported from `.status`, `.steps` and `#stxt` in the Orders Pipeline Simulator prototype, with the
// N3 click-to-seek. Reads the enclosing player. Text of a pending phase is muted, not the prototype's --edge, which is
// below text contrast (02 section 2.2); the bullet keeps --edge.
import { usePlayer, useStep, useTrace } from "@/player/provider";
import { firstStepOfPhase } from "@/player/reduce";

const tone = {
  on: { text: "text-ink", dot: "border-ink bg-ink" },
  done: { text: "text-muted-foreground hover:text-ink", dot: "border-muted-foreground" },
  pending: { text: "text-muted-foreground hover:text-ink", dot: "border-edge" },
  // No step of this phase in the trace. It keeps its place, so the rail is the same across traces (07 section 6).
  // Label and marker are dimmed, not the button: its focus ring stays full strength.
  empty: { text: "text-muted-foreground/35 cursor-default", dot: "border-edge/35" },
};

export function PhaseList() {
  const trace = useTrace();
  const step = useStep();
  const { index, total, seek } = usePlayer();

  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2 font-mono text-mono-md">
      {/* Wraps on a phone, so no phase is cut off; the padding keeps the focus ring inside the box. */}
      <ol aria-label="Phases" className="flex max-w-full gap-4 overflow-x-auto p-1 max-sm:flex-wrap max-sm:gap-x-3 max-sm:gap-y-0">
        {trace.phases.map(({ id, label }) => {
          const at = firstStepOfPhase(trace, id);
          const state =
            step?.phase === id
              ? "on"
              : at === null
                ? "empty"
                : trace.steps.every((s, i) => s.phase !== id || i < index)
                  ? "done"
                  : "pending";
          return (
            <li key={id} className="shrink-0">
              <button
                type="button"
                data-state={state}
                aria-current={state === "on" ? "step" : undefined}
                aria-disabled={at === null || undefined}
                onClick={() => at !== null && seek(at)}
                className={`relative inline-flex min-h-6 cursor-pointer items-center gap-2 whitespace-nowrap transition-colors duration-(--d-fast) ease-hl focus-visible:outline-1 focus-visible:outline-offset-3 focus-visible:outline-focus max-sm:min-h-11 max-sm:min-w-11 ${tone[state].text}`}
              >
                <span
                  aria-hidden="true"
                  className={`size-[7px] rounded-full border transition-colors duration-(--d-fast) ease-hl ${tone[state].dot}`}
                />
                {label}
                {at === null && <span className="sr-only">, no steps in this run</span>}
              </button>
            </li>
          );
        })}
      </ol>
      <p role="status" className="min-w-0 text-muted-foreground tabular-nums">
        {step && (
          <>
            <span className="sr-only">
              step {index + 1} of {total}:{" "}
            </span>
            {step.caption}
          </>
        )}
      </p>
    </div>
  );
}
