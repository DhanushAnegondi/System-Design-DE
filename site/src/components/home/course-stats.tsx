"use client";

// The home page's stat line: topics, step-by-step walkthroughs and practice questions, counted at build time (lib/course-stats.ts).
// The server renders the final numbers. On a first load they wait for the course map's packet (course-map.css keeps
// them unseen until it lands) and Count up from zero as it lands (DS 6.1 Count, 6.2 rule 2). Once hydrated, the
// digits are held at zero and unseen until the count starts, so a busy main thread delays the count but never shows
// zeros. Hydrated after the landing, under reduced motion or after a client navigation, the numbers simply stand.
import NumberFlow, { NumberFlowGroup } from "@number-flow/react";
import { useEffect, useState } from "react";

export type Stat = { label: string; value: number };

// --d-fast in styles/tokens.css: the Count move.
const timing = { duration: 260 };

/** The map's travelling packet animation, while it has not finished. */
function packetInFlight() {
  for (const el of document.querySelectorAll<SVGElement>("[data-map-packet]")) {
    const running = el.getAnimations?.().find((a) => a.playState !== "finished");
    if (running) return running;
  }
  return undefined;
}

export function CourseStats({ stats }: { stats: Stat[] }) {
  // held: hydrated before the landing, so the digits wait at zero, unseen, and Count when the packet lands.
  const [held, setHeld] = useState(false);

  useEffect(() => {
    const packet = packetInFlight();
    if (!packet) return;
    let live = true;
    const land = () => live && setHeld(false);
    queueMicrotask(() => live && setHeld(true));
    packet.finished.then(land, land);
    return () => {
      live = false;
    };
  }, []);

  return (
    <dl className="mt-6 flex flex-wrap gap-x-8 gap-y-3">
      <NumberFlowGroup>
        {stats.map((stat) => (
          <div key={stat.label} className="flex flex-col-reverse">
            <dt className="text-body text-muted-foreground">{stat.label}</dt>
            {/* Wide enough for the final number, so the words beside it never move while it counts. */}
            <dd data-held={held || undefined} className="course-stat-value font-mono text-h2 font-medium tabular-nums" style={{ minWidth: `${stat.value.toLocaleString("en").length}ch` }}>
              {/* NumberFlow's digits read one by one ("1 1 2"); a reader hears the whole number instead. */}
              <data value={stat.value}>
                <span className="sr-only">{stat.value.toLocaleString("en")}</span>
                <span aria-hidden>
                  <NumberFlow value={held ? 0 : stat.value} locales="en" animated={!held} transformTiming={timing} spinTiming={timing} opacityTiming={timing} />
                </span>
              </data>
            </dd>
          </div>
        ))}
      </NumberFlowGroup>
    </dl>
  );
}
