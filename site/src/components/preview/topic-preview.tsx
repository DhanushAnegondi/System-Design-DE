"use client";

// The preview card: the topic's model (its live drawing where that is cheap to reuse, else the page's still)
// above a few process lines lit in step. Each live model is its own chunk, fetched on its topic's first preview.
// Reduced motion: the finished model and all lines, nothing moves. Mount with key={slug}.
import { type ComponentType, lazy, Suspense, useCallback, useEffect, useState } from "react";
import { BrandIcon } from "@/components/icons/brand-icon";
import type { TopicArch } from "@/content/arch/types";
import { duration, reducedMotion } from "@/lib/motion";

export const STEP_MS = duration.view * 2;

/** `lines`: how many of the topic's process lines the captured run can show; all of them if not given. */
const LIVE: Record<string, { Model: ComponentType<{ line: number }>; lines?: number }> = {
  "iceberg-one-commit": { Model: lazy(() => import("./models/iceberg")) },
  // The capture runs no VACUUM, so that line is left out rather than lit against a model that does not show it.
  "delta-log-same-commit": { Model: lazy(() => import("./models/delta")), lines: 4 },
  "idempotency-keys": { Model: lazy(() => import("./models/keys")) },
};

/** Mounts together with the model beside it, so it reports when the model has arrived. */
function Arrived({ then }: { then: () => void }) {
  useEffect(then, [then]);
  return null;
}

export function TopicPreview({ topic, title }: { topic: TopicArch; title: string }) {
  // The card exists only after a hover, focus or tap, so this never differs from a server render.
  const [still] = useState(reducedMotion);
  const live = LIVE[topic.slug];
  const lines = topic.workflow.slice(0, live?.lines);
  const last = lines.length - 1;
  const [ready, setReady] = useState(!live);
  const arrived = useCallback(() => setReady(true), []);
  const [step, setStep] = useState(-1);

  useEffect(() => {
    if (still || !ready || step >= last) return;
    const timer = setTimeout(() => setStep(step + 1), step < 0 ? duration.fast : STEP_MS);
    return () => clearTimeout(timer);
  }, [still, ready, step, last]);

  const image = (
    // eslint-disable-next-line @next/next/no-img-element -- a static export serves the file as it is
    <img src={`/stills/${topic.slug}.png`} alt={`${title}: the page's main drawing`} className="block h-auto w-full rounded-sm" />
  );

  return (
    <div data-testid="preview" data-topic={topic.slug} data-brand="on" className="flex flex-col gap-2">
      <p className="text-name">{title}</p>
      {live ? (
        <Suspense fallback={image}>
          <div role="img" aria-label={`${title}: animated model`}>
            {/* A picture here: the drawing's own buttons are neither tab stops nor pointer targets. */}
            <div inert className="pointer-events-none">
              <live.Model line={still ? last : step} />
            </div>
          </div>
          <Arrived then={arrived} />
        </Suspense>
      ) : (
        image
      )}
      <ol aria-label="Process" className="flex flex-col">
        {lines.map((line, i) => {
          const now = !still && i === step;
          return (
            <li
              key={line.title}
              aria-current={now ? "step" : undefined}
              className={`flex items-center gap-2 rounded-sm px-2 py-1 text-body transition-colors duration-300 motion-reduce:transition-none ${
                now ? "bg-accent-tint text-foreground" : !still && i > step ? "text-muted-foreground" : "text-foreground"
              }`}
            >
              <span className="font-mono text-mono-sm text-muted-foreground">{i + 1}</span>
              <BrandIcon name={line.icon} size={16} />
              {line.title}
            </li>
          );
        })}
      </ol>
      {!still && (
        <button
          type="button"
          onClick={() => setStep(-1)}
          className="min-h-6 self-start rounded-sm px-2 py-1 font-mono text-mono-sm underline underline-offset-4 focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          Play again
        </button>
      )}
    </div>
  );
}
